/**
 * VsmCanvas — Interactive Konva canvas for Value Stream Mapping.
 *
 * Features:
 *   - Zoom via scroll wheel (0.1–2.0 scale)
 *   - Pan via stage dragging (when not dragging a shape)
 *   - Grid background
 *   - Renders all centers via extracted shape components
 *   - Renders connections as material or information flow arrows
 *   - Click-to-select, Shift+click for multi-select
 *   - Drag-to-move with group drag for multi-selection
 *   - Alignment guides when dragging near other shapes
 *   - Connection mode: click source → click target to draw flow arrow
 *   - Optional VA/NVA timeline bar at the bottom
 */

import React, { useRef, useCallback, useEffect, useState } from "react";
import { Stage, Layer, Rect, Line } from "react-konva";
import {
  VsmProject,
  VsmCenter,
  VsmConnection,
  Position,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  KaizenBurstCenter,
  DataBoxCenter,
  SwimLaneCenter,
  TimelineSegment,
  VsmMetrics,
} from "./types";
import { CANVAS_SETTINGS } from "./constants";
import {
  ActivityCenterShape,
  InventoryCenterShape,
  CustomerSupplierShape,
  KaizenBurstShape,
  DataBoxShape,
  SwimLaneShape,
  MaterialFlowShape,
  InformationFlowShape,
  TimelineShape,
} from "./shapes";

const SNAP_THRESHOLD = 5; // pixels for alignment guide snap

interface AlignmentGuide {
  orientation: "horizontal" | "vertical";
  position: number; // y for horizontal, x for vertical
}

interface Props {
  project: VsmProject;
  selectedCenterIds: string[];
  onSelectCenter: (id: string | null, addToSelection?: boolean) => void;
  onUpdateCenter: (id: string, updates: Partial<VsmCenter>) => void;
  connectionMode: boolean;
  onAddConnection: (fromId: string, toId: string) => void;
  connectionSourceId: string | null;
  onContextMenu?: (centerId: string, x: number, y: number) => void;
  onDoubleClick?: (centerId: string) => void;
  fitTrigger?: number;
  exportTrigger?: number;
}

export function VsmCanvas({
  project,
  selectedCenterIds,
  onSelectCenter,
  onUpdateCenter,
  connectionMode,
  onAddConnection,
  connectionSourceId,
  onContextMenu,
  onDoubleClick,
  fitTrigger,
  exportTrigger,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<any>(null);
  const [containerSize, setContainerSize] = useState({ width: 320, height: 400 });
  const [scale, setScale] = useState(project.canvasScale || CANVAS_SETTINGS.defaultScale);
  const [stagePos, setStagePos] = useState<Position>(project.canvasOffset || { x: 0, y: 0 });
  const [shiftHeld, setShiftHeld] = useState(false);
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);

  // Track shift key state
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Shift") setShiftHeld(true);
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Shift") setShiftHeld(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, []);

  // --- Measure container size ---
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerSize({
          width: entry.contentRect.width || 320,
          height: entry.contentRect.height || 400,
        });
      }
    });

    observer.observe(container);
    setContainerSize({
      width: container.clientWidth || 320,
      height: container.clientHeight || 400,
    });

    return () => observer.disconnect();
  }, []);

  // --- Fit-to-content when fitTrigger changes ---
  useEffect(() => {
    if (!fitTrigger || project.centers.length === 0) return;
    const PADDING = 40;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of project.centers) {
      minX = Math.min(minX, c.position.x);
      minY = Math.min(minY, c.position.y);
      maxX = Math.max(maxX, c.position.x + c.size.width);
      maxY = Math.max(maxY, c.position.y + c.size.height);
    }
    const contentW = maxX - minX + PADDING * 2;
    const contentH = maxY - minY + PADDING * 2;
    const fitScale = Math.min(
      containerSize.width / contentW,
      containerSize.height / contentH,
      CANVAS_SETTINGS.maxScale,
    );
    const clampedScale = Math.max(CANVAS_SETTINGS.minScale, Math.min(fitScale, CANVAS_SETTINGS.maxScale));
    setScale(clampedScale);
    setStagePos({
      x: (containerSize.width - contentW * clampedScale) / 2 - (minX - PADDING) * clampedScale,
      y: (containerSize.height - contentH * clampedScale) / 2 - (minY - PADDING) * clampedScale,
    });
  }, [fitTrigger]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Export canvas as PNG when exportTrigger changes ---
  useEffect(() => {
    if (!exportTrigger) return;
    const stage = stageRef.current;
    if (!stage) return;

    try {
      const dataUrl = stage.toDataURL({ pixelRatio: 2 });
      const link = document.createElement("a");
      link.download = `vsm_${project.name.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.warn("Export failed:", err);
    }
  }, [exportTrigger]); // eslint-disable-line react-hooks/exhaustive-deps

  // --- Zoom handler (zoom toward cursor position) ---
  const handleWheel = useCallback(
    (e: { evt: WheelEvent }) => {
      e.evt.preventDefault();
      const stage = stageRef.current;
      if (!stage) return;

      const scaleBy = 1.1;
      const oldScale = scale;
      const newScale =
        e.evt.deltaY > 0
          ? Math.max(CANVAS_SETTINGS.minScale, oldScale / scaleBy)
          : Math.min(CANVAS_SETTINGS.maxScale, oldScale * scaleBy);

      const pointer = stage.getPointerPosition();
      if (!pointer) {
        setScale(newScale);
        return;
      }

      // Keep the point under the cursor fixed during zoom
      const mousePointTo = {
        x: (pointer.x - stagePos.x) / oldScale,
        y: (pointer.y - stagePos.y) / oldScale,
      };
      const newPos = {
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      };

      setScale(newScale);
      setStagePos(newPos);
    },
    [scale, stagePos],
  );

  // --- Background click deselects ---
  const handleStageClick = useCallback(
    (e: { target: { getStage: () => unknown } }) => {
      if (e.target === e.target.getStage()) {
        onSelectCenter(null);
      }
    },
    [onSelectCenter],
  );

  // --- Center click handler (supports connection mode + multi-select) ---
  const handleCenterClick = useCallback(
    (centerId: string) => {
      if (connectionMode && connectionSourceId) {
        if (connectionSourceId !== centerId) {
          onAddConnection(connectionSourceId, centerId);
        }
      } else if (connectionMode) {
        onSelectCenter(centerId);
      } else {
        onSelectCenter(centerId, shiftHeld);
      }
    },
    [connectionMode, connectionSourceId, onSelectCenter, onAddConnection, shiftHeld],
  );

  // --- Center double-click handler (opens properties panel) ---
  const handleCenterDoubleClick = useCallback(
    (centerId: string) => {
      if (connectionMode) return;
      onSelectCenter(centerId);
      onDoubleClick?.(centerId);
    },
    [connectionMode, onSelectCenter, onDoubleClick],
  );

  // --- Calculate alignment guides for a dragged shape ---
  const calculateGuides = useCallback(
    (draggedId: string, dragX: number, dragY: number): { guides: AlignmentGuide[]; snapX: number; snapY: number } => {
      const dragged = project.centers.find((c) => c.id === draggedId);
      if (!dragged) return { guides: [], snapX: dragX, snapY: dragY };

      const dCx = dragX + dragged.size.width / 2;
      const dCy = dragY + dragged.size.height / 2;
      const dTop = dragY;
      const dBottom = dragY + dragged.size.height;
      const dLeft = dragX;
      const dRight = dragX + dragged.size.width;

      const foundGuides: AlignmentGuide[] = [];
      let snapX = dragX;
      let snapY = dragY;

      for (const other of project.centers) {
        if (other.id === draggedId) continue;
        if (selectedCenterIds.includes(other.id)) continue; // skip other selected shapes being dragged together

        const oCx = other.position.x + other.size.width / 2;
        const oCy = other.position.y + other.size.height / 2;
        const oTop = other.position.y;
        const oBottom = other.position.y + other.size.height;
        const oLeft = other.position.x;
        const oRight = other.position.x + other.size.width;

        // Vertical center alignment
        if (Math.abs(dCx - oCx) < SNAP_THRESHOLD) {
          foundGuides.push({ orientation: "vertical", position: oCx });
          snapX = oCx - dragged.size.width / 2;
        }
        // Left edge alignment
        if (Math.abs(dLeft - oLeft) < SNAP_THRESHOLD) {
          foundGuides.push({ orientation: "vertical", position: oLeft });
          snapX = oLeft;
        }
        // Right edge alignment
        if (Math.abs(dRight - oRight) < SNAP_THRESHOLD) {
          foundGuides.push({ orientation: "vertical", position: oRight });
          snapX = oRight - dragged.size.width;
        }
        // Horizontal center alignment
        if (Math.abs(dCy - oCy) < SNAP_THRESHOLD) {
          foundGuides.push({ orientation: "horizontal", position: oCy });
          snapY = oCy - dragged.size.height / 2;
        }
        // Top edge alignment
        if (Math.abs(dTop - oTop) < SNAP_THRESHOLD) {
          foundGuides.push({ orientation: "horizontal", position: oTop });
          snapY = oTop;
        }
        // Bottom edge alignment
        if (Math.abs(dBottom - oBottom) < SNAP_THRESHOLD) {
          foundGuides.push({ orientation: "horizontal", position: oBottom });
          snapY = oBottom - dragged.size.height;
        }
      }

      return { guides: foundGuides, snapX, snapY };
    },
    [project.centers, selectedCenterIds],
  );

  // --- Drag end handler (snap to grid + group drag + alignment) ---
  const handleDragEnd = useCallback(
    (centerId: string, x: number, y: number) => {
      // Calculate alignment guides and snap
      const { snapX, snapY } = calculateGuides(centerId, x, y);

      // Apply grid snap on top of alignment snap
      const finalPos = CANVAS_SETTINGS.snapToGrid
        ? {
            x: Math.round(snapX / CANVAS_SETTINGS.gridSize) * CANVAS_SETTINGS.gridSize,
            y: Math.round(snapY / CANVAS_SETTINGS.gridSize) * CANVAS_SETTINGS.gridSize,
          }
        : { x: snapX, y: snapY };

      // If this shape is part of a multi-selection, move all selected shapes by the same delta
      if (selectedCenterIds.length > 1 && selectedCenterIds.includes(centerId)) {
        const original = project.centers.find((c) => c.id === centerId);
        if (original) {
          const dx = finalPos.x - original.position.x;
          const dy = finalPos.y - original.position.y;
          for (const id of selectedCenterIds) {
            const center = project.centers.find((c) => c.id === id);
            if (center) {
              onUpdateCenter(id, {
                position: {
                  x: center.position.x + dx,
                  y: center.position.y + dy,
                },
              } as Partial<VsmCenter>);
            }
          }
        }
      } else {
        onUpdateCenter(centerId, { position: finalPos } as Partial<VsmCenter>);
      }

      setGuides([]); // Clear guides after drop
    },
    [onUpdateCenter, calculateGuides, selectedCenterIds, project.centers],
  );

  // --- Render grid (major lines every 100px) ---
  const renderGrid = () => {
    const lines: React.ReactElement[] = [];
    const gs = CANVAS_SETTINGS.gridSize;
    const w = CANVAS_SETTINGS.width;
    const h = CANVAS_SETTINGS.height;

    for (let i = 0; i <= w; i += gs * 5) {
      lines.push(
        <Line
          key={`gv-${i}`}
          points={[i, 0, i, h]}
          stroke={CANVAS_SETTINGS.colors.gridMajor}
          strokeWidth={0.5}
          listening={false}
        />,
      );
    }
    for (let i = 0; i <= h; i += gs * 5) {
      lines.push(
        <Line
          key={`gh-${i}`}
          points={[0, i, w, i]}
          stroke={CANVAS_SETTINGS.colors.gridMajor}
          strokeWidth={0.5}
          listening={false}
        />,
      );
    }
    return lines;
  };

  // --- Render a center shape (dispatches to type-specific component) ---
  const renderCenter = (center: VsmCenter) => {
    const isSelected = selectedCenterIds.includes(center.id);
    const isConnSource = center.id === connectionSourceId;
    const sharedProps = {
      isSelected,
      isConnectionSource: isConnSource,
      connectionMode,
      onClick: handleCenterClick,
      onDragEnd: handleDragEnd,
      onContextMenu: handleContextMenu,
      onDoubleClick: handleCenterDoubleClick,
    };

    switch (center.type) {
      case "activity":
        return (
          <ActivityCenterShape
            key={center.id}
            center={center as ActivityCenter}
            {...sharedProps}
          />
        );
      case "inventory":
        return (
          <InventoryCenterShape
            key={center.id}
            center={center as InventoryCenter}
            {...sharedProps}
          />
        );
      case "customer_supplier":
        return (
          <CustomerSupplierShape
            key={center.id}
            center={center as CustomerSupplierCenter}
            {...sharedProps}
          />
        );
      case "kaizen_burst":
        return (
          <KaizenBurstShape
            key={center.id}
            center={center as KaizenBurstCenter}
            {...sharedProps}
          />
        );
      case "data_box":
        return (
          <DataBoxShape
            key={center.id}
            center={center as DataBoxCenter}
            {...sharedProps}
          />
        );
      case "swim_lane":
        return (
          <SwimLaneShape
            key={center.id}
            center={center as SwimLaneCenter}
            {...sharedProps}
          />
        );
      default:
        return null;
    }
  };

  // --- Render a connection (material or information flow) ---
  const renderConnection = (conn: VsmConnection) => {
    const fromCenter = project.centers.find((c) => c.id === conn.fromCenterId);
    const toCenter = project.centers.find((c) => c.id === conn.toCenterId);
    if (!fromCenter || !toCenter) return null;

    if (conn.connectionType === "information") {
      return (
        <InformationFlowShape
          key={conn.id}
          connection={conn}
          fromCenter={fromCenter}
          toCenter={toCenter}
        />
      );
    }

    return (
      <MaterialFlowShape
        key={conn.id}
        connection={conn}
        fromCenter={fromCenter}
        toCenter={toCenter}
      />
    );
  };

  // --- Calculate timeline position (at bottom of all shapes) ---
  const getTimelineY = () => {
    if (project.centers.length === 0) return 400;
    const maxY = Math.max(
      ...project.centers.map((c) => c.position.y + c.size.height),
    );
    return maxY + 60;
  };

  // --- Handle right-click context menu on shapes ---
  const handleContextMenu = useCallback(
    (centerId: string, e: { evt: MouseEvent }) => {
      e.evt.preventDefault();
      if (onContextMenu) {
        onContextMenu(centerId, e.evt.clientX, e.evt.clientY);
      }
    },
    [onContextMenu],
  );

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 300,
        overflow: "hidden",
        background: CANVAS_SETTINGS.colors.background,
        border: connectionMode
          ? `2px solid ${CANVAS_SETTINGS.colors.selection}`
          : "1px solid #e0e0e0",
        borderRadius: 4,
        cursor: connectionMode ? "crosshair" : "default",
        position: "relative",
      }}
    >
      <Stage
        ref={stageRef}
        width={containerSize.width}
        height={containerSize.height}
        scaleX={scale}
        scaleY={scale}
        x={stagePos.x}
        y={stagePos.y}
        draggable
        onDragEnd={(e) =>
          setStagePos({ x: e.target.x(), y: e.target.y() })
        }
        onWheel={handleWheel}
        onClick={handleStageClick}
        onTap={handleStageClick}
      >
        {/* Background layer (grid) */}
        <Layer listening={false}>
          <Rect
            x={0}
            y={0}
            width={CANVAS_SETTINGS.width}
            height={CANVAS_SETTINGS.height}
            fill={CANVAS_SETTINGS.colors.background}
            listening={false}
          />
          {renderGrid()}
        </Layer>

        {/* Connections layer (behind shapes) */}
        <Layer listening={false}>
          {project.connections.map(renderConnection)}
        </Layer>

        {/* Centers layer (shapes) */}
        <Layer>{project.centers.map(renderCenter)}</Layer>

        {/* Alignment guides layer */}
        {guides.length > 0 && (
          <Layer listening={false}>
            {guides.map((guide, idx) =>
              guide.orientation === "vertical" ? (
                <Line
                  key={`guide-v-${idx}`}
                  points={[guide.position, 0, guide.position, CANVAS_SETTINGS.height]}
                  stroke="#0078D4"
                  strokeWidth={1}
                  dash={[4, 4]}
                  listening={false}
                />
              ) : (
                <Line
                  key={`guide-h-${idx}`}
                  points={[0, guide.position, CANVAS_SETTINGS.width, guide.position]}
                  stroke="#0078D4"
                  strokeWidth={1}
                  dash={[4, 4]}
                  listening={false}
                />
              ),
            )}
          </Layer>
        )}

        {/* Timeline layer (VA/NVA bar at bottom) */}
        {project.timeline && project.timeline.length > 0 && (
          <Layer listening={false}>
            <TimelineShape
              segments={project.timeline}
              metrics={project.metrics}
              x={50}
              y={getTimelineY()}
              totalWidth={Math.min(
                CANVAS_SETTINGS.width - 100,
                project.centers.length * 180,
              )}
            />
          </Layer>
        )}
      </Stage>

      {/* Connection mode hint overlay */}
      {connectionMode && (
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: 8,
            right: 8,
            padding: "4px 8px",
            background: "rgba(0, 120, 212, 0.9)",
            color: "#fff",
            fontSize: 11,
            borderRadius: 4,
            textAlign: "center",
            pointerEvents: "none",
          }}
        >
          {connectionSourceId
            ? "Click target shape to complete connection"
            : "Click source shape to start connection"}
        </div>
      )}

      {/* Multi-select count indicator */}
      {selectedCenterIds.length > 1 && (
        <div
          style={{
            position: "absolute",
            top: 8,
            right: 8,
            padding: "2px 8px",
            background: "rgba(16, 185, 129, 0.9)",
            color: "#fff",
            fontSize: 10,
            borderRadius: 10,
            pointerEvents: "none",
          }}
        >
          {selectedCenterIds.length} selected
        </div>
      )}
    </div>
  );
}
