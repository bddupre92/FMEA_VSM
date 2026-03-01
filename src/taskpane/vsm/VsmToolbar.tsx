/**
 * VsmToolbar — Compact toolbar for adding shapes and controlling the canvas.
 *
 * Provides:
 *   - Activity Center dropdown (11 pharma types grouped as In-Line / Off-Line)
 *   - Inventory, Customer/Supplier, Kaizen Burst quick-add buttons
 *   - Connection mode toggle
 *   - Zoom controls (+, -, fit)
 */

import React, { useState } from "react";
import { Button } from "@fluentui/react-components";
import { CenterType, PharmaActivityType } from "./types";
import { PHARMA_ACTIVITY_TYPES } from "./constants";

interface Props {
  onAddShape: (type: CenterType, pharmaType?: PharmaActivityType) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  currentZoom: number;
  connectionMode: boolean;
  onToggleConnectionMode: () => void;
  selectedCount: number;
  onSelectSimilar: () => void;
  onDeleteSelected: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
}

export function VsmToolbar({
  onAddShape,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  currentZoom,
  connectionMode,
  onToggleConnectionMode,
  selectedCount,
  onSelectSimilar,
  onDeleteSelected,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: Props) {
  const [showActivityMenu, setShowActivityMenu] = useState(false);

  const inLineTypes = PHARMA_ACTIVITY_TYPES.filter((a) => a.lineType === "in_line");
  const offLineTypes = PHARMA_ACTIVITY_TYPES.filter((a) => a.lineType === "off_line");

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: 4,
        padding: "6px 4px",
        background: "#f8f8f8",
        borderBottom: "1px solid #e0e0e0",
        alignItems: "center",
        position: "relative",
      }}
    >
      {/* Activity Center dropdown */}
      <div style={{ position: "relative" }}>
        <Button
          size="small"
          appearance="subtle"
          onClick={() => setShowActivityMenu(!showActivityMenu)}
          style={{
            fontSize: 11,
            padding: "2px 8px",
            minWidth: 0,
            background: showActivityMenu ? "#e0e0e0" : undefined,
          }}
          title="Add Activity Center"
        >
          + Activity
        </Button>

        {showActivityMenu && (
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: 0,
              zIndex: 100,
              background: "#fff",
              border: "1px solid #ddd",
              borderRadius: 4,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
              minWidth: 180,
              maxHeight: 320,
              overflowY: "auto",
            }}
          >
            {/* In-Line group */}
            <div style={{ padding: "6px 8px 2px", fontSize: 10, fontWeight: 600, color: "#2563EB", textTransform: "uppercase" }}>
              In-Line
            </div>
            {inLineTypes.map((a) => (
              <div
                key={a.type}
                onClick={() => {
                  onAddShape("activity", a.type);
                  setShowActivityMenu(false);
                }}
                style={{
                  padding: "6px 12px",
                  fontSize: 12,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f0f6ff")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span
                  style={{
                    width: 20,
                    height: 14,
                    borderRadius: 2,
                    background: a.color,
                    border: `1.5px solid ${a.borderColor}`,
                    display: "inline-block",
                    flexShrink: 0,
                  }}
                />
                {a.label}
              </div>
            ))}

            {/* Off-Line group */}
            <div style={{ borderTop: "1px solid #eee", padding: "6px 8px 2px", fontSize: 10, fontWeight: 600, color: "#6B7280", textTransform: "uppercase", marginTop: 4 }}>
              Off-Line
            </div>
            {offLineTypes.map((a) => (
              <div
                key={a.type}
                onClick={() => {
                  onAddShape("activity", a.type);
                  setShowActivityMenu(false);
                }}
                style={{
                  padding: "6px 12px",
                  fontSize: 12,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span
                  style={{
                    width: 20,
                    height: 14,
                    borderRadius: 2,
                    background: a.color,
                    border: `1.5px dashed ${a.borderColor}`,
                    display: "inline-block",
                    flexShrink: 0,
                  }}
                />
                {a.label}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick-add buttons */}
      <Button
        size="small"
        appearance="subtle"
        onClick={() => onAddShape("inventory")}
        style={{ fontSize: 11, padding: "2px 8px", minWidth: 0 }}
        title="Add Inventory Triangle"
      >
        + Inv
      </Button>

      <Button
        size="small"
        appearance="subtle"
        onClick={() => onAddShape("customer_supplier")}
        style={{ fontSize: 11, padding: "2px 8px", minWidth: 0 }}
        title="Add Customer/Supplier"
      >
        + C/S
      </Button>

      <Button
        size="small"
        appearance="subtle"
        onClick={() => onAddShape("kaizen_burst")}
        style={{ fontSize: 11, padding: "2px 8px", minWidth: 0 }}
        title="Add Kaizen Burst"
      >
        + Kaizen
      </Button>

      {/* Separator */}
      <div style={{ width: 1, height: 20, background: "#ddd", margin: "0 2px" }} />

      {/* Connection mode */}
      <Button
        size="small"
        appearance={connectionMode ? "primary" : "subtle"}
        onClick={onToggleConnectionMode}
        style={{ fontSize: 11, padding: "2px 8px", minWidth: 0 }}
        title="Toggle connection mode: click source → click target to draw arrow"
      >
        {connectionMode ? "Connect ON" : "Connect"}
      </Button>

      {/* Selection actions */}
      {selectedCount === 1 && (
        <Button
          size="small"
          appearance="subtle"
          onClick={onSelectSimilar}
          style={{ fontSize: 11, padding: "2px 8px", minWidth: 0 }}
          title="Select all shapes of the same type"
        >
          Similar
        </Button>
      )}
      {selectedCount > 0 && (
        <Button
          size="small"
          appearance="subtle"
          onClick={onDeleteSelected}
          style={{ fontSize: 11, padding: "2px 8px", minWidth: 0, color: "#E53E3E" }}
          title={`Delete ${selectedCount} selected shape(s)`}
        >
          Del ({selectedCount})
        </Button>
      )}

      {/* Undo/Redo */}
      {onUndo && (
        <Button
          size="small"
          appearance="subtle"
          onClick={onUndo}
          disabled={!canUndo}
          style={{ fontSize: 11, padding: "2px 6px", minWidth: 0 }}
          title="Undo (Ctrl+Z)"
        >
          Undo
        </Button>
      )}
      {onRedo && (
        <Button
          size="small"
          appearance="subtle"
          onClick={onRedo}
          disabled={!canRedo}
          style={{ fontSize: 11, padding: "2px 6px", minWidth: 0 }}
          title="Redo (Ctrl+Y)"
        >
          Redo
        </Button>
      )}

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Zoom controls */}
      <Button
        size="small"
        appearance="subtle"
        onClick={onZoomOut}
        style={{ fontSize: 13, padding: "2px 6px", minWidth: 0 }}
        title="Zoom out"
      >
        −
      </Button>
      <span style={{ fontSize: 10, color: "#888", minWidth: 32, textAlign: "center" }}>
        {Math.round(currentZoom * 100)}%
      </span>
      <Button
        size="small"
        appearance="subtle"
        onClick={onZoomIn}
        style={{ fontSize: 13, padding: "2px 6px", minWidth: 0 }}
        title="Zoom in"
      >
        +
      </Button>
      <Button
        size="small"
        appearance="subtle"
        onClick={onZoomFit}
        style={{ fontSize: 11, padding: "2px 6px", minWidth: 0 }}
        title="Fit to view"
      >
        Fit
      </Button>
    </div>
  );
}
