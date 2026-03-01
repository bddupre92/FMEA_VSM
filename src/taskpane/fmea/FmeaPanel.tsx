/**
 * FmeaPanel — Main FMEA module container.
 *
 * Orchestrates the FMEA workflow:
 *   - On mount, checks localStorage for saved FMEA projects
 *   - Shows inline project list if saved projects exist
 *   - "New FMEA" opens the template wizard
 *   - After worksheet creation, shows rating guidance, risk matrix, and action tracker
 *   - Auto-saves to FmeaStorageService with debounce
 *   - Push/Pull buttons for bidirectional Excel sync (uses SyncCoordinator)
 */

import React, { useState, useCallback, useEffect, useRef } from "react";
import { Button, Tab, TabList } from "@fluentui/react-components";
import { FmeaItem, FmeaProject, FmeaWizardData } from "./types";
import { FMEA_TEMPLATES, getActionPriority } from "./constants";
import { FmeaWorksheetService } from "./FmeaWorksheetService";
import { FmeaStorageService } from "./FmeaStorageService";
import { FmeaTemplateWizard } from "./FmeaTemplateWizard";
import { RatingScales } from "./RatingScales";
import { RiskMatrix } from "./RiskMatrix";
import { ActionTracker } from "./ActionTracker";
import { SyncCoordinator } from "../services/SyncCoordinator";
import { v4 as uuidv4 } from "uuid";

/** Which sub-panel is visible in the lower half of the FMEA panel */
type SubView = "scales" | "matrix" | "actions";

/** Module-level SyncCoordinator singleton for FMEA */
const syncCoordinator = new SyncCoordinator();

export function FmeaPanel() {
  // --- State ---
  const [showWizard, setShowWizard] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [excelConnected, setExcelConnected] = useState(false);

  /** Full FMEA project (persisted to localStorage) */
  const [project, setProject] = useState<FmeaProject | null>(null);

  /** Saved projects index for the project list */
  const [savedProjects, setSavedProjects] = useState(
    FmeaStorageService.listProjects(),
  );

  /** Active score highlighted in the rating scales (from Excel cell selection — future) */
  const [activeScore] = useState<
    { dimension: "severity" | "occurrence" | "detection"; value: number } | undefined
  >(undefined);

  /** Which sub-view tab is active */
  const [subView, setSubView] = useState<SubView>("scales");

  // Refs for async safety
  const projectRef = useRef(project);
  projectRef.current = project;

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- Detect Excel ---
  useEffect(() => {
    try {
      if (typeof Excel !== "undefined" && Excel.run) {
        Excel.run(async (context) => {
          context.workbook.load("name");
          await context.sync();
          setExcelConnected(true);
        }).catch(() => setExcelConnected(false));
      }
    } catch {
      setExcelConnected(false);
    }
  }, []);

  // --- Auto-save debounce ---
  useEffect(() => {
    if (!project) return;

    // Bump SyncCoordinator version on every change
    syncCoordinator.bumpVersion();

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      try {
        FmeaStorageService.saveProject(project);
        setSavedProjects(FmeaStorageService.listProjects());
      } catch (err) {
        console.warn("FMEA auto-save failed:", err);
      }
      saveTimerRef.current = null;
    }, 500);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, [project]);

  // --- Handlers ---

  /** Handle wizard completion: create full FmeaProject, then attempt Excel */
  const handleWizardComplete = useCallback(async (data: FmeaWizardData) => {
    setError(null);
    setSuccess(null);

    const sheetName = `FMEA_${data.projectName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 20)}`;
    const tableName = `FMEA_${sheetName}`;

    // Load template items
    const template = data.templateId
      ? FMEA_TEMPLATES.find((t) => t.id === data.templateId)
      : undefined;

    const items: FmeaItem[] = template
      ? template.sampleItems.map((item, idx) => ({
          id: uuidv4(),
          rowIndex: idx + 1,
          itemFunction: item.itemFunction || "",
          potentialFailureMode: item.potentialFailureMode || "",
          potentialEffects: item.potentialEffects || "",
          severity: item.severity || 1,
          potentialCauses: item.potentialCauses || "",
          occurrence: item.occurrence || 1,
          preventionControls: item.preventionControls || "",
          detectionControls: item.detectionControls || "",
          detection: item.detection || 1,
          rpn:
            (item.severity || 1) * (item.occurrence || 1) * (item.detection || 1),
          actionPriority: getActionPriority(
            item.severity || 1,
            item.occurrence || 1,
            item.detection || 1,
          ),
          recommendedActions: item.recommendedActions || "",
          responsible: item.responsible || "",
          targetDate: item.targetDate || "",
          status: item.status || "open",
          notes: item.notes || "",
        }))
      : [];

    // Create full FmeaProject
    const newProject: FmeaProject = {
      id: uuidv4(),
      name: data.projectName,
      fmeaType: data.fmeaType,
      industrySegment: data.industrySegment,
      description: data.description || "",
      preparedBy: data.preparedBy,
      createdDate: new Date().toISOString(),
      version: "1.0",
      items,
      worksheetName: sheetName,
      tableName,
    };

    setProject(newProject);
    setShowWizard(false);

    // Save immediately
    try {
      FmeaStorageService.saveProject(newProject);
      setSavedProjects(FmeaStorageService.listProjects());
    } catch {
      // Will be retried by auto-save
    }

    // Try to create Excel worksheet (gracefully fails in browser preview)
    setIsCreating(true);
    try {
      await FmeaWorksheetService.createFmeaWorksheet(data);
      setSuccess(`FMEA worksheet "${sheetName}" created successfully!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.warn("Excel worksheet creation skipped:", msg);
      setSuccess(
        `FMEA project "${data.projectName}" created! (Excel sync available in add-in mode)`,
      );
    } finally {
      setIsCreating(false);
    }
  }, []);

  /** Open a saved project from localStorage */
  const handleOpenProject = useCallback((id: string) => {
    const loaded = FmeaStorageService.loadProject(id);
    if (loaded) {
      setProject(loaded);
      setError(null);
      setSuccess(null);
    } else {
      setError("Could not load project. It may have been deleted.");
    }
  }, []);

  /** Delete a saved project */
  const handleDeleteProject = useCallback((id: string) => {
    FmeaStorageService.deleteProject(id);
    setSavedProjects(FmeaStorageService.listProjects());
    if (projectRef.current?.id === id) {
      setProject(null);
    }
  }, []);

  /** Close current project (return to project list) */
  const handleCloseProject = useCallback(() => {
    // Flush pending save
    if (saveTimerRef.current && projectRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      FmeaStorageService.saveProject(projectRef.current);
      setSavedProjects(FmeaStorageService.listProjects());
    }
    setProject(null);
    setError(null);
    setSuccess(null);
  }, []);

  /** Push FMEA data to Excel */
  const handlePushToExcel = useCallback(async () => {
    const proj = projectRef.current;
    if (!proj || !excelConnected) return;

    // Flush pending auto-save
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      FmeaStorageService.saveProject(proj);
    }

    setSyncing(true);
    setError(null);
    try {
      const { result, versionBefore } = await syncCoordinator.runExclusive(
        "pushing",
        async () => {
          const pushResult = await FmeaWorksheetService.pushToExcel(proj);
          await FmeaWorksheetService.writeAuditEntry(
            "push",
            pushResult.rowsWritten,
            `Pushed ${pushResult.rowsWritten} FMEA items to Excel`,
          ).catch(() => {});
          return pushResult;
        },
      );

      if (result.warnings.length > 0) {
        setSuccess(`Pushed ${result.rowsWritten} items. Warnings: ${result.warnings.join("; ")}`);
      } else {
        setSuccess(`Pushed ${result.rowsWritten} FMEA items to Excel.`);
      }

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

  /** Pull FMEA data from Excel */
  const handlePullFromExcel = useCallback(async () => {
    const proj = projectRef.current;
    if (!proj || !excelConnected) return;

    setSyncing(true);
    setError(null);
    try {
      const { result, versionBefore } = await syncCoordinator.runExclusive(
        "pulling",
        async () => {
          const pullResult = await FmeaWorksheetService.pullFromExcel(
            proj.worksheetName,
          );
          await FmeaWorksheetService.writeAuditEntry(
            "pull",
            pullResult.items.length,
            `Pulled ${pullResult.items.length} items (${pullResult.newIds.length} new, ${pullResult.updatedIds.length} updated)`,
          ).catch(() => {});
          return pullResult;
        },
      );

      // Apply pulled items to project
      setProject((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: result.items,
          lastSyncAt: new Date().toISOString(),
          lastSyncDirection: "pull",
        };
      });

      const parts: string[] = [`Pulled ${result.items.length} items from Excel.`];
      if (result.newIds.length > 0) parts.push(`${result.newIds.length} new.`);
      if (result.invalidRows.length > 0) {
        parts.push(`${result.invalidRows.length} row(s) had warnings.`);
      }
      setSuccess(parts.join(" "));

      // Suppress stale version marker since we intentionally changed state
      void versionBefore;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(`Pull failed: ${msg}`);
    } finally {
      setSyncing(false);
    }
  }, [excelConnected]);

  // --- Derived ---
  const items = project?.items || [];

  // --- Render ---

  // Full-screen wizard overlay
  if (showWizard) {
    return (
      <div>
        <div style={{ marginBottom: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
            New FMEA
          </h2>
          <p style={{ fontSize: 12, color: "#666", margin: 0 }}>
            Follow the steps below to set up your FMEA worksheet.
          </p>
        </div>
        <FmeaTemplateWizard
          onComplete={handleWizardComplete}
          onCancel={() => setShowWizard(false)}
        />
        {isCreating && (
          <div
            style={{
              marginTop: 12,
              padding: 10,
              background: "#EBF8FF",
              borderRadius: 4,
              fontSize: 12,
              color: "#2B6CB0",
            }}
          >
            Creating worksheet... This may take a moment.
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {/* --- Header --- */}
      <div style={{ marginBottom: 12 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
          Failure Mode & Effects Analysis
        </h2>
        <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
          Create and manage pharmaceutical FMEA worksheets with guided rating
          scales, RPN calculations, and action tracking.
        </p>
      </div>

      {/* --- Error / Success messages --- */}
      {error && (
        <div
          style={{
            padding: 8,
            marginBottom: 8,
            background: "#FFF5F5",
            border: "1px solid #FC8181",
            borderRadius: 4,
            fontSize: 12,
            color: "#C53030",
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
            marginBottom: 8,
            background: "#F0FFF4",
            border: "1px solid #68D391",
            borderRadius: 4,
            fontSize: 12,
            color: "#276749",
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
      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <Button
          appearance="primary"
          onClick={() => {
            setShowWizard(true);
            setError(null);
            setSuccess(null);
          }}
          style={{ flex: 1, minWidth: 100 }}
        >
          New FMEA
        </Button>
        {project && (
          <>
            <Button
              appearance="outline"
              onClick={handleCloseProject}
              style={{ flex: 0 }}
              title="Close project and return to project list"
            >
              Close
            </Button>
            <Button
              appearance="outline"
              disabled={!excelConnected || syncing}
              onClick={handlePushToExcel}
              style={{
                flex: 0,
                background: excelConnected && !syncing ? "#2563EB" : undefined,
                color: excelConnected && !syncing ? "#fff" : undefined,
              }}
              title={
                excelConnected
                  ? "Push FMEA data to the Excel worksheet"
                  : "Connect to Excel to sync"
              }
            >
              {syncing && syncCoordinator.state === "pushing"
                ? "Pushing..."
                : "Push"}
            </Button>
            <Button
              appearance="outline"
              disabled={!excelConnected || syncing}
              onClick={handlePullFromExcel}
              style={{
                flex: 0,
                background: excelConnected && !syncing ? "#7C3AED" : undefined,
                color: excelConnected && !syncing ? "#fff" : undefined,
              }}
              title={
                excelConnected
                  ? "Pull FMEA data from the Excel worksheet"
                  : "Connect to Excel to sync"
              }
            >
              {syncing && syncCoordinator.state === "pulling"
                ? "Pulling..."
                : "Pull"}
            </Button>
          </>
        )}
      </div>

      {/* --- Active Project Summary --- */}
      {project && (
        <div
          style={{
            padding: 8,
            marginBottom: 12,
            background: "#E8F4FD",
            borderRadius: 6,
            border: "1px solid #BEE3F8",
            fontSize: 12,
          }}
        >
          <div style={{ fontWeight: 600, color: "#2B6CB0", marginBottom: 2 }}>
            {project.name}
          </div>
          <div style={{ color: "#4A5568", fontSize: 11 }}>
            {project.fmeaType} • Sheet: {project.worksheetName} •{" "}
            {items.length} item{items.length !== 1 ? "s" : ""}
            {project.lastSyncAt && (
              <>
                {" "}
                • Last sync: {new Date(project.lastSyncAt).toLocaleTimeString()}{" "}
                ({project.lastSyncDirection})
              </>
            )}
          </div>
        </div>
      )}

      {/* --- Saved Projects List (shown when no active project) --- */}
      {!project && savedProjects.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: "#4A5568",
              marginBottom: 6,
            }}
          >
            Saved Projects
          </div>
          {savedProjects.map((entry) => (
            <div
              key={entry.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 8px",
                marginBottom: 4,
                background: "#f8f9fa",
                borderRadius: 4,
                border: "1px solid #e2e8f0",
                fontSize: 12,
              }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 500 }}>{entry.name}</div>
                <div style={{ fontSize: 10, color: "#718096" }}>
                  {entry.itemCount} items •{" "}
                  {new Date(entry.updatedAt).toLocaleDateString()}
                </div>
              </div>
              <Button
                appearance="subtle"
                size="small"
                onClick={() => handleOpenProject(entry.id)}
              >
                Open
              </Button>
              <Button
                appearance="subtle"
                size="small"
                onClick={() => handleDeleteProject(entry.id)}
                style={{ color: "#E53E3E" }}
              >
                Delete
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* --- Sub-View Tabs --- */}
      <TabList
        selectedValue={subView}
        onTabSelect={(_e, data) => setSubView(data.value as SubView)}
        size="small"
        style={{ marginBottom: 8 }}
      >
        <Tab value="scales">Rating Scales</Tab>
        <Tab value="matrix">Risk Matrix</Tab>
        <Tab value="actions">Actions</Tab>
      </TabList>

      {/* --- Sub-View Content --- */}
      <div style={{ minHeight: 200 }}>
        {subView === "scales" && <RatingScales activeScore={activeScore} />}

        {subView === "matrix" && (
          <div>
            {items.length > 0 ? (
              <RiskMatrix items={items} width={320} height={320} />
            ) : (
              <div
                style={{
                  padding: 20,
                  textAlign: "center",
                  color: "#999",
                  fontSize: 12,
                  background: "#fafafa",
                  borderRadius: 6,
                  border: "1px solid #eee",
                }}
              >
                Create a new FMEA with a template to see items plotted on the risk matrix.
                <br />
                <span style={{ fontSize: 11, color: "#aaa" }}>
                  Or use "Pull" to load data from the Excel worksheet.
                </span>
              </div>
            )}
          </div>
        )}

        {subView === "actions" && (
          <div>
            {items.length > 0 ? (
              <ActionTracker items={items} />
            ) : (
              <div
                style={{
                  padding: 20,
                  textAlign: "center",
                  color: "#999",
                  fontSize: 12,
                  background: "#fafafa",
                  borderRadius: 6,
                  border: "1px solid #eee",
                }}
              >
                Create a new FMEA with a template to see recommended actions here.
                <br />
                <span style={{ fontSize: 11, color: "#aaa" }}>
                  Or use "Pull" to load data from the Excel worksheet.
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* --- Info Box (shown when no active project and no saved projects) --- */}
      {!project && savedProjects.length === 0 && (
        <div
          style={{
            marginTop: 16,
            padding: 12,
            background: "#f0f6ff",
            borderRadius: 6,
            border: "1px solid #d0e2ff",
          }}
        >
          <p style={{ fontSize: 12, color: "#0050a0", margin: 0, lineHeight: 1.5 }}>
            <strong>Getting started:</strong> Click "New FMEA" to launch the setup wizard.
            Choose your FMEA type, industry segment, and optionally select a pre-built
            pharma template with sample failure modes.
          </p>
        </div>
      )}
    </div>
  );
}
