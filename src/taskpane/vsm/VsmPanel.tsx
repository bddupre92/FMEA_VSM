/**
 * VsmPanel — Main VSM module container.
 *
 * Orchestrates the VSM workflow:
 *   - "New VSM" opens the template wizard
 *   - After project creation, shows canvas + toolbar + properties/metrics tabs
 *   - Manages all center CRUD operations
 *   - Coordinates between canvas, toolbar, properties panel, and metrics
 *   - Creates companion Excel worksheet via VsmWorksheetService
 *   - Syncs center data bidirectionally with Excel
 */

import React, { useState, useCallback, useEffect, useRef } from "react";
import { Button, Tab, TabList } from "@fluentui/react-components";
import { v4 as uuidv4 } from "uuid";
import {
  VsmProject,
  VsmCenter,
  VsmConnection,
  VsmWizardData,
  VsmMetrics,
  CenterType,
  PharmaActivityType,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  KaizenBurstCenter,
  TimelineSegment,
} from "./types";
import {
  CANVAS_SETTINGS,
  DEFAULT_ACTIVITY_SIZE,
  DEFAULT_INVENTORY_SIZE,
  DEFAULT_CUSTOMER_SUPPLIER_SIZE,
  DEFAULT_KAIZEN_SIZE,
  PHARMA_ACTIVITY_TYPES,
  VARIABLE_REGISTRY,
  VSM_TEMPLATES,
} from "./constants";
import { VsmTemplateWizard } from "./VsmTemplateWizard";
import { VsmCanvas } from "./VsmCanvas";
import { VsmToolbar } from "./VsmToolbar";
import { CenterPropertiesPanel } from "./CenterPropertiesPanel";
import { VsmWorksheetService } from "./VsmWorksheetService";
import { MetricsPanel } from "./MetricsPanel";
import { PathManager } from "./PathManager";
import { solve } from "./SolveEngine";
import { VsmStorageService } from "./VsmStorageService";
import { VsmProjectList } from "./VsmProjectList";
import { ContextMenu, ContextMenuAction } from "./ContextMenu";
import { VsmShapesPanel } from "./VsmShapesPanel";
import { SyncCoordinator } from "../services/SyncCoordinator";
import { ImportWizard } from "./ImportWizard";
import { LucidPanel } from "./lucid/LucidPanel";
import { VisioPanel } from "./visio/VisioPanel";

type SubView = "map" | "properties" | "metrics" | "paths" | "shapes" | "lucid" | "visio";

/** Counter for placing shapes at staggered positions */
let placementCounter = 0;

/** Shared sync coordinator (module-level singleton) */
const syncCoordinator = new SyncCoordinator();

/** Build timeline segments from solve engine metrics */
function buildTimeline(metricsData: VsmMetrics, proj: VsmProject): TimelineSegment[] {
  const segments: TimelineSegment[] = [];
  const pathCenterIds = proj.paths[0]?.centerIds || proj.centers.map((c) => c.id);

  for (const id of pathCenterIds) {
    const center = proj.centers.find((c) => c.id === id);
    if (!center) continue;

    if (center.type === "activity" && (center as ActivityCenter).lineType === "in_line") {
      const cm = metricsData.centerMetrics[center.id];
      const pt = (center as ActivityCenter).variables.process_time || 0;
      const wait = (center as ActivityCenter).variables.wait_time || 0;
      const nva = (cm?.equipmentTime || 0) - pt + wait;

      const cat = (center as ActivityCenter).valueCategory || "va";
      if (pt > 0) segments.push({ centerId: center.id, label: cat === "bva" ? `${center.label} (BVA)` : center.label, duration: pt, isValueAdd: cat === "va", valueCategory: cat });
      if (nva > 0) segments.push({ centerId: center.id, label: `${center.label} (NVA)`, duration: nva, isValueAdd: false, valueCategory: "nva" });
    } else if (center.type === "inventory") {
      const inv = center as InventoryCenter;
      const waitTime = inv.variables.wait_time || inv.daysOfSupply * 480;
      if (waitTime > 0) segments.push({ centerId: center.id, label: `${center.label} (Wait)`, duration: waitTime, isValueAdd: false, valueCategory: "nva" });
    }
  }

  return segments;
}

export function VsmPanel() {
  // --- State ---
  const [project, setProject] = useState<VsmProject | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [selectedCenterIds, setSelectedCenterIds] = useState<string[]>([]);
  const [connectionMode, setConnectionMode] = useState(false);
  const [connectionSourceId, setConnectionSourceId] = useState<string | null>(null);
  const [subView, setSubView] = useState<SubView>("map");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [zoom, setZoom] = useState(CANVAS_SETTINGS.defaultScale);
  const [metrics, setMetrics] = useState<VsmMetrics | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; centerId: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [excelConnected, setExcelConnected] = useState(false);
  const [showImportWizard, setShowImportWizard] = useState(false);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [exportTrigger, setExportTrigger] = useState(0);

  // --- Refs for async safety ---
  const projectRef = useRef(project);
  projectRef.current = project;
  const selectedIdsRef = useRef(selectedCenterIds);
  selectedIdsRef.current = selectedCenterIds;

  // --- Undo/Redo history stack ---
  const MAX_HISTORY = 50;
  const historyRef = useRef<string[]>([]);
  const historyIndexRef = useRef(-1);
  const skipHistoryRef = useRef(false);

  // Push current state to history on project change
  useEffect(() => {
    if (!project || skipHistoryRef.current) {
      skipHistoryRef.current = false;
      return;
    }
    const snapshot = JSON.stringify(project);
    const idx = historyIndexRef.current;
    // Trim any redo states beyond current index
    historyRef.current = historyRef.current.slice(0, idx + 1);
    historyRef.current.push(snapshot);
    // Cap history size
    if (historyRef.current.length > MAX_HISTORY) {
      historyRef.current.shift();
    }
    historyIndexRef.current = historyRef.current.length - 1;
  }, [project]);

  const canUndo = historyIndexRef.current > 0;
  const canRedo = historyIndexRef.current < historyRef.current.length - 1;

  const handleUndo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current--;
    skipHistoryRef.current = true;
    setProject(JSON.parse(historyRef.current[historyIndexRef.current]));
  }, []);

  const handleRedo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current++;
    skipHistoryRef.current = true;
    setProject(JSON.parse(historyRef.current[historyIndexRef.current]));
  }, []);

  // Detect Excel on mount
  useEffect(() => {
    try {
      setExcelConnected(typeof Excel !== "undefined" && typeof Office !== "undefined");
    } catch {
      setExcelConnected(false);
    }
  }, []);

  // --- Auto-save project to localStorage on every change ---
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!project) return;
    syncCoordinator.bumpVersion();
    // Debounce saves to avoid hammering localStorage on rapid edits
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      VsmStorageService.saveProject(project);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    }, 300);
  }, [project]);

  // --- Get selected center object (first selected for properties panel) ---
  const selectedCenterId = selectedCenterIds.length > 0 ? selectedCenterIds[0] : null;
  const selectedCenter = project?.centers.find((c) => c.id === selectedCenterId) || null;

  // --- Handlers ---

  /** Create a new VSM project from wizard data, then create Excel companion worksheet */
  const handleWizardComplete = useCallback(async (data: VsmWizardData) => {
    // Build default variable values from the registry
    const defaultVars: Record<string, number> = {};
    VARIABLE_REGISTRY.forEach((v) => {
      defaultVars[v.id] = v.defaultValue;
    });

    // Apply template if selected
    const template = data.templateId
      ? VSM_TEMPLATES.find((t) => t.id === data.templateId)
      : undefined;

    let centers: VsmCenter[] = [];
    let connections: VsmConnection[] = [];
    let paths: VsmProject["paths"] = [{ id: uuidv4(), name: "Primary Path", centerIds: [] }];

    if (template) {
      // Generate real IDs for template centers
      const idMap = new Map<string, string>(); // template index → real UUID
      centers = template.centers.map((tc, idx) => {
        const realId = uuidv4();
        idMap.set(String(idx), realId);

        const mergedVars = { ...defaultVars, ...(tc.variables || {}) };
        const base = {
          id: realId,
          type: tc.type!,
          label: tc.label || "Step",
          position: tc.position || { x: 100 + idx * 180, y: 160 },
          size: tc.size || { width: 140, height: 80 },
          variables: mergedVars,
        };

        switch (tc.type) {
          case "activity": {
            const meta = PHARMA_ACTIVITY_TYPES.find(
              (a) => a.label === tc.label,
            );
            return {
              ...base,
              lineType: meta?.lineType || "in_line",
              pharmaType: meta?.type || "upstream",
              operators: 1,
              equipmentCount: 1,
              shifts: 1,
              reliability: 1,
              qualityRate: 1,
              valueCategory: (tc as Partial<ActivityCenter>).valueCategory,
            } as ActivityCenter;
          }
          case "inventory":
            return {
              ...base,
              quantity: 0,
              daysOfSupply: 0,
            } as InventoryCenter;
          case "customer_supplier":
            return {
              ...base,
              role: tc.label?.toLowerCase().includes("customer") || tc.label?.toLowerCase().includes("patient") || tc.label?.toLowerCase().includes("distribution") || tc.label?.toLowerCase().includes("clinical") || tc.label?.toLowerCase().includes("drug product") ? "customer" : "supplier",
              demandRate: 0,
              demandPeriod: "day",
            } as CustomerSupplierCenter;
          default:
            return { ...base, quantity: 0, daysOfSupply: 0 } as InventoryCenter;
        }
      });

      // Map template connections to real IDs
      connections = (template.connections || [])
        .map((tc) => {
          const fromId = idMap.get(tc.fromCenterId || "");
          const toId = idMap.get(tc.toCenterId || "");
          if (!fromId || !toId) return null;
          return {
            id: uuidv4(),
            connectionType: tc.connectionType || "material",
            fromCenterId: fromId,
            toCenterId: toId,
            materialFlowType: tc.materialFlowType || "push",
          } as VsmConnection;
        })
        .filter(Boolean) as VsmConnection[];

      // Map template paths to real IDs
      if (template.paths && template.paths.length > 0) {
        paths = template.paths.map((tp) => ({
          id: uuidv4(),
          name: tp.name || "Primary Path",
          centerIds: (tp.centerIds || [])
            .map((idx) => idMap.get(idx) || "")
            .filter(Boolean),
        }));
      } else {
        paths = [{ id: uuidv4(), name: "Primary Path", centerIds: centers.map((c) => c.id) }];
      }

      placementCounter = centers.length;
    }

    const newProject: VsmProject = {
      id: uuidv4(),
      name: data.projectName,
      description: data.description,
      state: data.state,
      preparedBy: data.preparedBy,
      createdDate: new Date().toISOString(),
      centers,
      connections,
      addOns: [],
      paths,
      timeline: [],
      canvasScale: CANVAS_SETTINGS.defaultScale,
      canvasOffset: { x: 0, y: 0 },
      worksheetName: `VSM_${data.projectName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 20)}`,
      tableName: `VSM_Table`,
    };

    setProject(newProject);
    setShowWizard(false);
    setError(null);
    placementCounter = newProject.centers.length;

    // Save immediately so it appears in the project list
    VsmStorageService.saveProject(newProject);

    // Try to create the companion Excel worksheet (gracefully fails in browser preview)
    setIsCreating(true);
    try {
      await VsmWorksheetService.createVsmWorksheet(newProject);
      setSuccess(`VSM project "${data.projectName}" created with Excel worksheet!`);
    } catch (err: unknown) {
      // Expected in browser dev — Excel.run not available
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.warn("Excel worksheet creation skipped:", msg);
      setSuccess(`VSM project "${data.projectName}" created! (Excel sync available in add-in mode)`);
    } finally {
      setIsCreating(false);
    }
  }, []);

  /** Add a new center to the canvas */
  const handleAddCenter = useCallback(
    (type: CenterType, pharmaType?: PharmaActivityType, labelOverride?: string) => {
      if (!project) return;

      // Calculate placement position (staggered grid)
      const baseX = 100 + (placementCounter % 5) * 180;
      const baseY = 100 + Math.floor(placementCounter / 5) * 120;
      placementCounter++;

      // Build default variable values from the registry
      const defaultVars: Record<string, number> = {};
      VARIABLE_REGISTRY.forEach((v) => {
        defaultVars[v.id] = v.defaultValue;
      });

      let newCenter: VsmCenter;

      switch (type) {
        case "activity": {
          const meta = PHARMA_ACTIVITY_TYPES.find(
            (a) => a.type === (pharmaType || "upstream"),
          );
          newCenter = {
            id: uuidv4(),
            type: "activity",
            label: labelOverride || meta?.label || "New Activity",
            position: { x: baseX, y: baseY },
            size: { ...DEFAULT_ACTIVITY_SIZE },
            variables: defaultVars,
            lineType: meta?.lineType || "in_line",
            pharmaType: pharmaType || "upstream",
            operators: 1,
            equipmentCount: 1,
            shifts: 1,
            reliability: 1,
            qualityRate: 1,
          } as ActivityCenter;
          break;
        }
        case "inventory":
          newCenter = {
            id: uuidv4(),
            type: "inventory",
            label: labelOverride || "WIP",
            position: { x: baseX, y: baseY },
            size: { ...DEFAULT_INVENTORY_SIZE },
            variables: defaultVars,
            quantity: 0,
            daysOfSupply: 0,
          } as InventoryCenter;
          break;
        case "customer_supplier":
          newCenter = {
            id: uuidv4(),
            type: "customer_supplier",
            label: labelOverride || "Customer",
            position: { x: baseX, y: baseY },
            size: { ...DEFAULT_CUSTOMER_SUPPLIER_SIZE },
            variables: defaultVars,
            role: "customer",
            demandRate: 0,
            demandPeriod: "day",
          } as CustomerSupplierCenter;
          break;
        case "kaizen_burst":
          newCenter = {
            id: uuidv4(),
            type: "kaizen_burst",
            label: labelOverride || "Improve",
            position: { x: baseX, y: baseY },
            size: { ...DEFAULT_KAIZEN_SIZE },
            variables: defaultVars,
            improvementDescription: "",
            priority: "medium",
          } as KaizenBurstCenter;
          break;
        default:
          return;
      }

      const updatedProject = {
        ...project,
        centers: [...project.centers, newCenter],
      };
      setProject(updatedProject);
      setSelectedCenterIds([newCenter.id]);
    },
    [project],
  );

  /** Update a center's properties */
  const handleUpdateCenter = useCallback(
    (centerId: string, updates: Partial<VsmCenter>) => {
      if (!project) return;

      const updatedCenters = project.centers.map((c) =>
        c.id === centerId ? ({ ...c, ...updates } as VsmCenter) : c,
      );
      setProject({ ...project, centers: updatedCenters });
    },
    [project],
  );

  /** Delete a center and its connections */
  const handleDeleteCenter = useCallback(
    (centerId: string) => {
      if (!project) return;

      setProject({
        ...project,
        centers: project.centers.filter((c) => c.id !== centerId),
        connections: project.connections.filter(
          (conn) =>
            conn.fromCenterId !== centerId && conn.toCenterId !== centerId,
        ),
        paths: project.paths.map((path) => ({
          ...path,
          centerIds: path.centerIds.filter((id) => id !== centerId),
        })),
      });

      setSelectedCenterIds((prev) => prev.filter((id) => id !== centerId));
    },
    [project],
  );

  /** Select a center (or set connection source in connection mode) */
  const handleSelectCenter = useCallback(
    (id: string | null, addToSelection?: boolean) => {
      if (connectionMode && id) {
        if (!connectionSourceId) {
          setConnectionSourceId(id);
        }
      } else if (id === null) {
        setSelectedCenterIds([]);
      } else if (addToSelection) {
        // Toggle in selection (Shift+click)
        setSelectedCenterIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
      } else {
        setSelectedCenterIds([id]);
      }
    },
    [connectionMode, connectionSourceId],
  );

  /** Select all centers of the same type as the current selection */
  const handleSelectByType = useCallback(() => {
    if (!project || selectedCenterIds.length === 0) return;
    const firstCenter = project.centers.find((c) => c.id === selectedCenterIds[0]);
    if (!firstCenter) return;
    const sameType = project.centers
      .filter((c) => c.type === firstCenter.type)
      .map((c) => c.id);
    setSelectedCenterIds(sameType);
  }, [project, selectedCenterIds]);

  /** Delete all selected centers and their connections */
  const handleDeleteSelected = useCallback(() => {
    if (!project || selectedCenterIds.length === 0) return;
    const idsToDelete = new Set(selectedCenterIds);
    setProject({
      ...project,
      centers: project.centers.filter((c) => !idsToDelete.has(c.id)),
      connections: project.connections.filter(
        (conn) => !idsToDelete.has(conn.fromCenterId) && !idsToDelete.has(conn.toCenterId),
      ),
      paths: project.paths.map((path) => ({
        ...path,
        centerIds: path.centerIds.filter((id) => !idsToDelete.has(id)),
      })),
    });
    setSelectedCenterIds([]);
  }, [project, selectedCenterIds]);

  // --- Keyboard shortcuts ---
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const mod = e.metaKey || e.ctrlKey;

      if (mod && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if (mod && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedIdsRef.current.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }
      if (mod && e.key === "a" && projectRef.current) {
        e.preventDefault();
        setSelectedCenterIds(projectRef.current.centers.map((c) => c.id));
        return;
      }
      if (e.key === "Escape") {
        setSelectedCenterIds([]);
        setConnectionMode(false);
        return;
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [handleUndo, handleRedo, handleDeleteSelected]);

  /** Add a connection between two centers */
  const handleAddConnection = useCallback(
    (fromId: string, toId: string) => {
      if (!project) return;

      // Don't duplicate existing connections
      const exists = project.connections.some(
        (c) => c.fromCenterId === fromId && c.toCenterId === toId,
      );
      if (exists) {
        setConnectionSourceId(null);
        return;
      }

      const newConn: VsmConnection = {
        id: uuidv4(),
        connectionType: "material",
        fromCenterId: fromId,
        toCenterId: toId,
        materialFlowType: "push",
      };

      setProject({
        ...project,
        connections: [...project.connections, newConn],
      });

      // Auto-add to primary path
      const primaryPath = project.paths[0];
      if (primaryPath) {
        const fromIdx = primaryPath.centerIds.indexOf(fromId);
        const toIdx = primaryPath.centerIds.indexOf(toId);
        const newCenterIds = [...primaryPath.centerIds];

        if (fromIdx === -1) newCenterIds.push(fromId);
        if (toIdx === -1) newCenterIds.push(toId);

        setProject((prev) =>
          prev
            ? {
                ...prev,
                paths: prev.paths.map((p, i) =>
                  i === 0 ? { ...p, centerIds: newCenterIds } : p,
                ),
              }
            : prev,
        );
      }

      setConnectionSourceId(null);
    },
    [project],
  );

  /** Toggle connection mode */
  const handleToggleConnectionMode = useCallback(() => {
    setConnectionMode(!connectionMode);
    setConnectionSourceId(null);
  }, [connectionMode]);

  // Zoom handlers
  const handleZoomIn = useCallback(
    () => setZoom((z) => Math.min(CANVAS_SETTINGS.maxScale, z * 1.2)),
    [],
  );
  const handleZoomOut = useCallback(
    () => setZoom((z) => Math.max(CANVAS_SETTINGS.minScale, z / 1.2)),
    [],
  );
  const handleZoomFit = useCallback(
    () => setFitTrigger((n) => n + 1),
    [],
  );

  /** Update project-level properties (used by PathManager) */
  const handleUpdateProject = useCallback(
    (updates: Partial<VsmProject>) => {
      if (!project) return;
      setProject({ ...project, ...updates });
    },
    [project],
  );

  /** Recalculate all VSM metrics via the SolveEngine */
  const handleRecalculate = useCallback(() => {
    if (!project) return;
    try {
      const newMetrics = solve(project);
      setMetrics(newMetrics);

      // Also update the project's timeline for the canvas TimelineShape
      setProject((prev) =>
        prev
          ? {
              ...prev,
              metrics: newMetrics,
              timeline: buildTimeline(newMetrics, prev),
            }
          : prev,
      );
    } catch (err: unknown) {
      console.error("SolveEngine error:", err);
      setError("Metrics calculation failed. Check your data.");
    }
  }, [project]);

  /** Open a saved project from the project list */
  const handleOpenProject = useCallback((proj: VsmProject) => {
    setProject(proj);
    setSelectedCenterIds([]);
    setError(null);
    setSuccess(null);
    placementCounter = proj.centers.length;
  }, []);

  /** Close current project, return to project list */
  const handleCloseProject = useCallback(() => {
    setProject(null);
    setSelectedCenterIds([]);
    setConnectionMode(false);
    setConnectionSourceId(null);
    setMetrics(null);
    setSubView("map");
  }, []);

  /** Export current project as JSON to clipboard */
  const handleExportProject = useCallback(() => {
    if (!project) return;
    const json = VsmStorageService.exportProject(project);
    navigator.clipboard.writeText(json).then(
      () => setSuccess("Project JSON copied to clipboard!"),
      () => setError("Could not copy to clipboard."),
    );
  }, [project]);

  /** Push task pane data → Excel worksheet */
  const handlePushToExcel = useCallback(async () => {
    const proj = projectRef.current;
    if (!proj || !excelConnected) return;

    // Flush any pending auto-save
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      VsmStorageService.saveProject(proj);
    }

    setSyncing(true);
    setError(null);
    try {
      const { result, versionBefore } = await syncCoordinator.runExclusive(
        "pushing",
        async () => {
          const pushResult = await VsmWorksheetService.pushToExcel(proj);

          // Write audit log
          await VsmWorksheetService.writeAuditEntry(
            "push",
            pushResult.rowsWritten,
            `Pushed ${pushResult.rowsWritten} activity centers to Excel`,
          ).catch(() => { /* Audit log is best-effort */ });

          return pushResult;
        },
      );

      const warnings = result.warnings.length > 0
        ? ` (${result.warnings.join("; ")})`
        : "";
      setSuccess(
        `Pushed ${result.rowsWritten} centers to Excel.${warnings}`,
      );

      // Mark synced only if no edits happened during push
      if (syncCoordinator.stateVersion === versionBefore) {
        setProject((prev) =>
          prev
            ? {
                ...prev,
                lastSyncAt: new Date().toISOString(),
                lastSyncDirection: "push",
              }
            : prev,
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(`Push failed: ${msg}`);
    } finally {
      setSyncing(false);
    }
  }, [excelConnected]);

  /** Pull Excel worksheet data → task pane */
  const handlePullFromExcel = useCallback(async () => {
    const proj = projectRef.current;
    if (!proj || !excelConnected) return;

    setSyncing(true);
    setError(null);
    try {
      const { result } = await syncCoordinator.runExclusive(
        "pulling",
        async () => {
          const pullResult = await VsmWorksheetService.pullFromExcel(proj);

          // Write audit log
          const summary = [
            pullResult.updatedIds.length > 0 && `${pullResult.updatedIds.length} updated`,
            pullResult.newIds.length > 0 && `${pullResult.newIds.length} new`,
            pullResult.deletedIds.length > 0 && `${pullResult.deletedIds.length} removed`,
          ].filter(Boolean).join(", ");

          await VsmWorksheetService.writeAuditEntry(
            "pull",
            pullResult.centers.filter((c) => c.type === "activity").length,
            `Pulled from Excel: ${summary || "no changes"}`,
          ).catch(() => { /* Audit log is best-effort */ });

          return pullResult;
        },
      );

      // Apply pulled centers to project
      const updatedProject: VsmProject = {
        ...proj,
        centers: result.centers,
        lastSyncAt: new Date().toISOString(),
        lastSyncDirection: "pull",
      };

      // Preserve connections that still have valid endpoints
      const centerIds = new Set(result.centers.map((c) => c.id));
      updatedProject.connections = proj.connections.filter(
        (conn) => centerIds.has(conn.fromCenterId) && centerIds.has(conn.toCenterId),
      );

      // Update paths: remove deleted center IDs
      updatedProject.paths = proj.paths.map((path) => ({
        ...path,
        centerIds: path.centerIds.filter((id) => centerIds.has(id)),
      }));

      setProject(updatedProject);

      // Build status message
      const parts: string[] = [];
      if (result.updatedIds.length > 0) parts.push(`${result.updatedIds.length} updated`);
      if (result.newIds.length > 0) parts.push(`${result.newIds.length} new`);
      if (result.deletedIds.length > 0) parts.push(`${result.deletedIds.length} removed`);
      if (result.invalidRows.length > 0) {
        parts.push(`${result.invalidRows.length} rows skipped`);
        const details = result.invalidRows
          .slice(0, 3)
          .map((r) => `Row ${r.row}: ${r.errors.join(", ")}`)
          .join("; ");
        setError(`Validation warnings: ${details}`);
      }
      setSuccess(`Pulled from Excel: ${parts.join(", ") || "no changes"}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(`Pull failed: ${msg}`);
    } finally {
      setSyncing(false);
    }
  }, [excelConnected]);

  /** Handle right-click context menu opening */
  const handleContextMenu = useCallback(
    (centerId: string, x: number, y: number) => {
      setSelectedCenterIds([centerId]);
      setContextMenu({ x, y, centerId });
    },
    [],
  );

  /** Handle context menu action */
  const handleContextMenuAction = useCallback(
    (action: ContextMenuAction) => {
      if (!project || !contextMenu) return;
      const center = project.centers.find((c) => c.id === contextMenu.centerId);
      if (!center) return;

      switch (action.type) {
        case "replace": {
          const defaultVars: Record<string, number> = {};
          VARIABLE_REGISTRY.forEach((v) => { defaultVars[v.id] = v.defaultValue; });

          let replaced: VsmCenter;
          if (action.centerType === "activity") {
            const meta = PHARMA_ACTIVITY_TYPES.find((a) => a.type === (action.pharmaType || "upstream"));
            // If replacing activity→activity, keep variable values
            const keepVars = center.type === "activity" ? center.variables : defaultVars;
            replaced = {
              id: center.id,
              type: "activity",
              label: meta?.label || center.label,
              position: center.position,
              size: { ...DEFAULT_ACTIVITY_SIZE },
              variables: keepVars,
              lineType: meta?.lineType || "in_line",
              pharmaType: action.pharmaType || "upstream",
              operators: 1,
              equipmentCount: 1,
              shifts: 1,
              reliability: 1,
              qualityRate: 1,
            } as ActivityCenter;
          } else if (action.centerType === "inventory") {
            replaced = {
              id: center.id,
              type: "inventory",
              label: "WIP",
              position: center.position,
              size: { ...DEFAULT_INVENTORY_SIZE },
              variables: defaultVars,
              quantity: 0,
              daysOfSupply: 0,
            } as InventoryCenter;
          } else if (action.centerType === "customer_supplier") {
            replaced = {
              id: center.id,
              type: "customer_supplier",
              label: "Customer",
              position: center.position,
              size: { ...DEFAULT_CUSTOMER_SUPPLIER_SIZE },
              variables: defaultVars,
              role: "customer",
              demandRate: 0,
              demandPeriod: "day",
            } as CustomerSupplierCenter;
          } else if (action.centerType === "kaizen_burst") {
            replaced = {
              id: center.id,
              type: "kaizen_burst",
              label: "Improve",
              position: center.position,
              size: { ...DEFAULT_KAIZEN_SIZE },
              variables: defaultVars,
              improvementDescription: "",
              priority: "medium",
            } as KaizenBurstCenter;
          } else {
            return;
          }

          setProject({
            ...project,
            centers: project.centers.map((c) => (c.id === center.id ? replaced : c)),
          });
          break;
        }

        case "duplicate": {
          const clone = {
            ...JSON.parse(JSON.stringify(center)),
            id: uuidv4(),
            position: {
              x: center.position.x + 20,
              y: center.position.y + 20,
            },
          } as VsmCenter;
          setProject({
            ...project,
            centers: [...project.centers, clone],
          });
          setSelectedCenterIds([clone.id]);
          break;
        }

        case "selectSimilar":
          handleSelectByType();
          break;

        case "delete":
          handleDeleteCenter(contextMenu.centerId);
          break;

        case "properties":
          setSubView("properties");
          break;
      }
      setContextMenu(null);
    },
    [project, contextMenu, handleSelectByType, handleDeleteCenter],
  );

  /** Handle import wizard applying a summarized value to a center's variable */
  const handleImportApply = useCallback(
    (centerId: string, variableId: string, value: number) => {
      if (!project) return;
      const center = project.centers.find((c) => c.id === centerId);
      if (!center) return;

      const updatedVars = { ...center.variables, [variableId]: value };
      handleUpdateCenter(centerId, { variables: updatedVars });
      setShowImportWizard(false);
      setSuccess(`Imported ${variableId} = ${value.toFixed(3)} into "${center.label}"`);
    },
    [project, handleUpdateCenter],
  );

  // --- Render ---

  // Wizard overlay
  if (showWizard) {
    return (
      <div>
        <div style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
            New Value Stream Map
          </h2>
          <p style={{ fontSize: 12, color: "#666", margin: 0 }}>
            Follow the steps below to set up your VSM project.
          </p>
        </div>
        <VsmTemplateWizard
          onComplete={handleWizardComplete}
          onCancel={() => setShowWizard(false)}
        />
        {isCreating && (
          <div
            style={{
              marginTop: 12,
              padding: 10,
              background: "#ECFDF5",
              borderRadius: 4,
              fontSize: 12,
              color: "#065F46",
            }}
          >
            Creating Excel worksheet... This may take a moment.
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* --- Header --- */}
      <div style={{ marginBottom: 8, flexShrink: 0 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
          Value Stream Mapping
        </h2>
        <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
          Interactive pharma VSM with eVSM-inspired calculations.
        </p>
      </div>

      {/* --- Error / Success --- */}
      {error && (
        <div
          style={{
            padding: 8,
            marginBottom: 6,
            background: "#FFF5F5",
            border: "1px solid #FC8181",
            borderRadius: 4,
            fontSize: 12,
            color: "#C53030",
            flexShrink: 0,
          }}
        >
          {error}
          <span
            onClick={() => setError(null)}
            style={{ float: "right", cursor: "pointer", fontWeight: 600 }}
          >
            ×
          </span>
        </div>
      )}
      {success && (
        <div
          style={{
            padding: 8,
            marginBottom: 6,
            background: "#F0FFF4",
            border: "1px solid #68D391",
            borderRadius: 4,
            fontSize: 12,
            color: "#276749",
            flexShrink: 0,
          }}
        >
          {success}
          <span
            onClick={() => setSuccess(null)}
            style={{ float: "right", cursor: "pointer", fontWeight: 600 }}
          >
            ×
          </span>
        </div>
      )}

      {/* --- Action Buttons --- */}
      <div style={{ display: "flex", gap: 4, marginBottom: 8, flexShrink: 0, alignItems: "center" }}>
        {!project && (
          <Button
            appearance="primary"
            onClick={() => {
              setShowWizard(true);
              setError(null);
              setSuccess(null);
            }}
            style={{ flex: 1, background: "#10B981", borderColor: "#10B981" }}
          >
            New VSM
          </Button>
        )}
        {project && (
          <>
            <Button
              appearance="subtle"
              size="small"
              onClick={handleCloseProject}
              title="Close project and return to project list"
            >
              Close
            </Button>
            <Button
              appearance="outline"
              size="small"
              onClick={handleExportProject}
              title="Copy project JSON to clipboard"
            >
              Export
            </Button>
            <Button
              appearance="outline"
              size="small"
              onClick={() => setExportTrigger((t) => t + 1)}
              title="Download canvas as PNG image"
            >
              PNG
            </Button>
            <Button
              appearance="primary"
              size="small"
              onClick={handlePushToExcel}
              disabled={syncing || !excelConnected}
              title={excelConnected ? "Push task pane data to Excel" : "Connect to Excel to sync"}
              style={{ background: "#2563EB", borderColor: "#2563EB" }}
            >
              {syncing && syncCoordinator.state === "pushing" ? "Pushing..." : "Push"}
            </Button>
            <Button
              appearance="primary"
              size="small"
              onClick={handlePullFromExcel}
              disabled={syncing || !excelConnected}
              title={excelConnected ? "Pull data from Excel worksheet" : "Connect to Excel to sync"}
              style={{ background: "#7C3AED", borderColor: "#7C3AED" }}
            >
              {syncing && syncCoordinator.state === "pulling" ? "Pulling..." : "Pull"}
            </Button>
            <Button
              appearance="outline"
              size="small"
              onClick={() => setShowImportWizard(true)}
              disabled={!excelConnected || project.centers.length === 0}
              title={excelConnected ? "Import raw batch data from Excel selection" : "Connect to Excel to import"}
            >
              Import
            </Button>
            {saved && (
              <span style={{ fontSize: 10, color: "#10B981", marginLeft: "auto" }}>
                Saved
              </span>
            )}
          </>
        )}
      </div>

      {/* --- Project Summary --- */}
      {project && (
        <div
          style={{
            padding: 6,
            marginBottom: 8,
            background: "#ECFDF5",
            borderRadius: 4,
            border: "1px solid #A7F3D0",
            fontSize: 11,
            flexShrink: 0,
          }}
        >
          <div style={{ fontWeight: 600, color: "#065F46" }}>
            {project.name}
          </div>
          <div style={{ color: "#047857" }}>
            {project.state === "current" ? "Current State" : "Future State"} •{" "}
            {project.centers.length} shapes • {project.connections.length}{" "}
            connections
            {project.lastSyncAt && (
              <span style={{ marginLeft: 6, color: "#065F46" }}>
                • Last {project.lastSyncDirection === "push" ? "pushed" : "pulled"}{" "}
                {new Date(project.lastSyncAt).toLocaleTimeString()}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Browser-only mode banner */}
      {project && !excelConnected && (
        <div
          style={{
            padding: "4px 8px",
            marginBottom: 4,
            background: "#FFFBEB",
            borderRadius: 4,
            border: "1px solid #FCD34D",
            fontSize: 10,
            color: "#92400E",
            flexShrink: 0,
          }}
        >
          Browser Preview Mode — Push/Pull disabled. Open this add-in inside Excel for full functionality.
        </div>
      )}

      {/* --- Import Wizard overlay --- */}
      {showImportWizard && project && (
        <ImportWizard
          centers={project.centers.filter((c) => c.type === "activity") as ActivityCenter[]}
          onApply={handleImportApply}
          onCancel={() => setShowImportWizard(false)}
        />
      )}

      {/* --- Content area --- */}
      {!project ? (
        <VsmProjectList
          onOpenProject={handleOpenProject}
          onNewProject={() => {
            setShowWizard(true);
            setError(null);
            setSuccess(null);
          }}
        />
      ) : showImportWizard ? null : (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            minHeight: 0,
          }}
        >
          {/* Sub-view tabs */}
          <TabList
            selectedValue={subView}
            onTabSelect={(_e, data) => setSubView(data.value as SubView)}
            size="small"
            style={{ marginBottom: 4, flexShrink: 0 }}
          >
            <Tab value="map">Map</Tab>
            <Tab value="shapes">Shapes</Tab>
            <Tab value="properties">Properties</Tab>
            <Tab value="metrics">Metrics</Tab>
            <Tab value="paths">Paths</Tab>
            <Tab value="lucid">Lucid</Tab>
            <Tab value="visio">Visio</Tab>
          </TabList>

          {subView === "map" && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                flex: 1,
                minHeight: 0,
              }}
            >
              <VsmToolbar
                onAddShape={handleAddCenter}
                onZoomIn={handleZoomIn}
                onZoomOut={handleZoomOut}
                onZoomFit={handleZoomFit}
                currentZoom={zoom}
                connectionMode={connectionMode}
                onToggleConnectionMode={handleToggleConnectionMode}
                selectedCount={selectedCenterIds.length}
                onSelectSimilar={handleSelectByType}
                onDeleteSelected={handleDeleteSelected}
                onUndo={handleUndo}
                onRedo={handleRedo}
                canUndo={canUndo}
                canRedo={canRedo}
              />
              <div style={{ flex: 1, minHeight: 250, position: "relative" }}>
                <VsmCanvas
                  project={project}
                  selectedCenterIds={selectedCenterIds}
                  onSelectCenter={handleSelectCenter}
                  onUpdateCenter={handleUpdateCenter}
                  connectionMode={connectionMode}
                  onAddConnection={handleAddConnection}
                  connectionSourceId={connectionSourceId}
                  onDoubleClick={(centerId) => {
                    setSelectedCenterIds([centerId]);
                    setSubView("properties");
                  }}
                  fitTrigger={fitTrigger}
                  exportTrigger={exportTrigger}
                  onContextMenu={handleContextMenu}
                />
                {contextMenu && (() => {
                  const center = project.centers.find((c) => c.id === contextMenu.centerId);
                  if (!center) return null;
                  return (
                    <ContextMenu
                      x={contextMenu.x}
                      y={contextMenu.y}
                      centerId={contextMenu.centerId}
                      centerType={center.type}
                      onAction={handleContextMenuAction}
                      onClose={() => setContextMenu(null)}
                    />
                  );
                })()}
              </div>
            </div>
          )}

          {subView === "shapes" && (
            <div style={{ flex: 1, overflowY: "auto" }}>
              <VsmShapesPanel onAddShape={handleAddCenter} />
            </div>
          )}

          {subView === "properties" && (
            <div style={{ flex: 1, overflowY: "auto" }}>
              <CenterPropertiesPanel
                center={selectedCenter}
                onUpdate={handleUpdateCenter}
                onDelete={handleDeleteCenter}
              />
            </div>
          )}

          {subView === "metrics" && (
            <div style={{ flex: 1, overflowY: "auto" }}>
              <MetricsPanel
                project={project}
                metrics={metrics}
                onRecalculate={handleRecalculate}
              />
            </div>
          )}

          {subView === "paths" && (
            <div style={{ flex: 1, overflowY: "auto" }}>
              <PathManager
                project={project}
                onUpdateProject={handleUpdateProject}
              />
            </div>
          )}

          {subView === "lucid" && (
            <div style={{ flex: 1, overflowY: "auto" }}>
              <LucidPanel
                project={project}
                metrics={metrics || undefined}
                onProjectUpdate={handleUpdateProject}
              />
            </div>
          )}

          {subView === "visio" && (
            <div style={{ flex: 1, overflowY: "auto" }}>
              <VisioPanel
                project={project}
                metrics={metrics || undefined}
                onProjectUpdate={handleUpdateProject}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
