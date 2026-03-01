/**
 * ContextMenu — Right-click context menu for VSM shapes.
 *
 * Actions: Replace With (submenu), Duplicate, Select Similar, Delete, Properties.
 * Renders as a positioned overlay above the canvas.
 */

import React, { useEffect, useRef } from "react";
import { CenterType, PharmaActivityType } from "./types";
import { PHARMA_ACTIVITY_TYPES } from "./constants";

export type ContextMenuAction =
  | { type: "replace"; centerType: CenterType; pharmaType?: PharmaActivityType }
  | { type: "duplicate" }
  | { type: "selectSimilar" }
  | { type: "delete" }
  | { type: "properties" };

interface Props {
  x: number;
  y: number;
  centerId: string;
  centerType: CenterType;
  onAction: (action: ContextMenuAction) => void;
  onClose: () => void;
}

export function ContextMenu({ x, y, centerId, centerType, onAction, onClose }: Props) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [showReplace, setShowReplace] = React.useState(false);

  // Close on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  const menuItemStyle: React.CSSProperties = {
    padding: "6px 12px",
    fontSize: 12,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 8,
    whiteSpace: "nowrap",
  };

  const inLineTypes = PHARMA_ACTIVITY_TYPES.filter((a) => a.lineType === "in_line");
  const offLineTypes = PHARMA_ACTIVITY_TYPES.filter((a) => a.lineType === "off_line");

  return (
    <div
      ref={menuRef}
      style={{
        position: "fixed",
        left: x,
        top: y,
        zIndex: 1000,
        background: "#fff",
        border: "1px solid #ddd",
        borderRadius: 6,
        boxShadow: "0 4px 16px rgba(0,0,0,0.18)",
        minWidth: 180,
        padding: "4px 0",
      }}
    >
      {/* Replace With submenu */}
      <div
        style={{ ...menuItemStyle, position: "relative" }}
        onMouseEnter={() => setShowReplace(true)}
        onMouseLeave={() => setShowReplace(false)}
      >
        <span style={{ flex: 1 }}>Replace With</span>
        <span style={{ color: "#999", fontSize: 10 }}>▸</span>

        {showReplace && (
          <div
            style={{
              position: "absolute",
              left: "100%",
              top: -4,
              background: "#fff",
              border: "1px solid #ddd",
              borderRadius: 6,
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
              minWidth: 180,
              maxHeight: 360,
              overflowY: "auto",
              padding: "4px 0",
            }}
          >
            {/* Activity types */}
            <div style={{ padding: "4px 8px 2px", fontSize: 10, fontWeight: 600, color: "#2563EB" }}>
              In-Line Activity
            </div>
            {inLineTypes.map((a) => (
              <div
                key={a.type}
                onClick={() => { onAction({ type: "replace", centerType: "activity", pharmaType: a.type }); onClose(); }}
                style={menuItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f0f6ff")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span style={{ width: 14, height: 10, borderRadius: 2, background: a.color, border: `1px solid ${a.borderColor}`, display: "inline-block" }} />
                {a.label}
              </div>
            ))}
            <div style={{ borderTop: "1px solid #eee", padding: "4px 8px 2px", fontSize: 10, fontWeight: 600, color: "#6B7280", marginTop: 2 }}>
              Off-Line Activity
            </div>
            {offLineTypes.map((a) => (
              <div
                key={a.type}
                onClick={() => { onAction({ type: "replace", centerType: "activity", pharmaType: a.type }); onClose(); }}
                style={menuItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                <span style={{ width: 14, height: 10, borderRadius: 2, background: a.color, border: `1px dashed ${a.borderColor}`, display: "inline-block" }} />
                {a.label}
              </div>
            ))}
            <div style={{ borderTop: "1px solid #eee", marginTop: 2 }} />
            {centerType !== "inventory" && (
              <div
                onClick={() => { onAction({ type: "replace", centerType: "inventory" }); onClose(); }}
                style={menuItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                Inventory
              </div>
            )}
            {centerType !== "customer_supplier" && (
              <div
                onClick={() => { onAction({ type: "replace", centerType: "customer_supplier" }); onClose(); }}
                style={menuItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                Customer/Supplier
              </div>
            )}
            {centerType !== "kaizen_burst" && (
              <div
                onClick={() => { onAction({ type: "replace", centerType: "kaizen_burst" }); onClose(); }}
                style={menuItemStyle}
                onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
                onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
              >
                Kaizen Burst
              </div>
            )}
          </div>
        )}
      </div>

      <div style={{ borderTop: "1px solid #eee", margin: "2px 0" }} />

      {/* Duplicate */}
      <div
        onClick={() => { onAction({ type: "duplicate" }); onClose(); }}
        style={menuItemStyle}
        onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
      >
        Duplicate
      </div>

      {/* Select Similar */}
      <div
        onClick={() => { onAction({ type: "selectSimilar" }); onClose(); }}
        style={menuItemStyle}
        onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
      >
        Select Similar
      </div>

      <div style={{ borderTop: "1px solid #eee", margin: "2px 0" }} />

      {/* Properties */}
      <div
        onClick={() => { onAction({ type: "properties" }); onClose(); }}
        style={menuItemStyle}
        onMouseEnter={(e) => (e.currentTarget.style.background = "#f5f5f5")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
      >
        Properties
      </div>

      {/* Delete */}
      <div
        onClick={() => { onAction({ type: "delete" }); onClose(); }}
        style={{ ...menuItemStyle, color: "#E53E3E" }}
        onMouseEnter={(e) => (e.currentTarget.style.background = "#FFF5F5")}
        onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
      >
        Delete
      </div>
    </div>
  );
}
