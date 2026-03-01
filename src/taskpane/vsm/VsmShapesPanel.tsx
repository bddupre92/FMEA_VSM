/**
 * VsmShapesPanel — Comprehensive shapes palette for VSM.
 *
 * Displays all standard VSM shapes organized by category:
 *   - Process: Process Box, Shared Process, Workcell, Pacemaker, etc.
 *   - Material Flow: Push, Pull, Shipment arrows
 *   - Inventory: Triangle, Supermarket, Safety Stock, Buffer
 *   - Pull System: FIFO, FEFO, Kanban, Heijunka
 *   - Information Flow: Manual, Electronic, Go-See, MRP/ERP
 *   - Lean: Kaizen Burst, Operator, Timeline, Inspection
 *   - General: Customer, Supplier, Data Box, Warehouse, Swim Lane
 *   - Pharma: Seed Train, Upstream, Hold, Downstream, CIP/SIP, QA, etc.
 *
 * Clicking a shape adds it to the canvas. Shapes that aren't yet
 * implemented as Konva renderers are shown dimmed.
 */

import React, { useState } from "react";
import {
  VsmShapeCategory,
  VsmShapeDefinition,
  getShapesGroupedByCategory,
} from "./vsmShapesLibrary";
import { CenterType, PharmaActivityType } from "./types";

// =============================================================================
// CATEGORY METADATA (display order, colors, icons)
// =============================================================================

const CATEGORY_META: Record<
  VsmShapeCategory,
  { label: string; color: string; icon: string }
> = {
  Process: { label: "Process", color: "#2563EB", icon: "\u2B1B" },
  MaterialFlow: { label: "Material Flow", color: "#059669", icon: "\u2192" },
  Inventory: { label: "Inventory", color: "#D97706", icon: "\u25B3" },
  PullSystem: { label: "Pull System", color: "#7C3AED", icon: "\u25CE" },
  InformationFlow: { label: "Information Flow", color: "#0891B2", icon: "\u21DD" },
  Lean: { label: "Lean / Improvement", color: "#DC2626", icon: "\u2605" },
  General: { label: "General", color: "#6B7280", icon: "\u25A1" },
  Pharma: { label: "Pharma / Biotech", color: "#0D9488", icon: "\u2695" },
};

const CATEGORY_ORDER: VsmShapeCategory[] = [
  "Process",
  "MaterialFlow",
  "Inventory",
  "PullSystem",
  "InformationFlow",
  "Lean",
  "General",
  "Pharma",
];

// =============================================================================
// SHAPE → CENTER TYPE MAPPING
// =============================================================================

/** Maps a shape library ID to addable center type + pharma subtype */
function mapShapeToAction(
  shape: VsmShapeDefinition,
): { centerType: CenterType; pharmaType?: PharmaActivityType } | null {
  // Direct activity mappings (pharma types)
  const pharmaMap: Record<string, PharmaActivityType> = {
    "process-box": "upstream",
    "shared-process": "upstream",
    "workcell": "upstream",
    "repeat-process": "upstream",
    "pacemaker-process": "upstream",
    "pharma-seed-train": "seed_train",
    "pharma-upstream": "upstream",
    "pharma-hold": "hold",
    "pharma-downstream": "downstream",
    "pharma-cip-sip": "cleaning",
    "pharma-qa-release": "qa_release",
    "pharma-qa-hold": "qa_release",
    "pharma-qc-test": "qa_release",
    "pharma-media-buffer-prep": "media_buffer_prep",
    "pharma-kit-prep": "kit_prep",
    "pharma-batch-record": "batch_record_review",
    "pharma-cleaning": "cleaning",
    "pharma-biosafety-cabinet": "upstream",
    "pharma-cleanroom-transfer": "transport",
    "pharma-env-monitoring": "qa_release",
    "pharma-sterilization": "cleaning",
    "pharma-cold-chain": "transport",
    "pharma-sampling": "qa_release",
    "pharma-deviation-capa": "batch_record_review",
    "pharma-regulatory-hold": "hold",
    "production-control": "batch_record_review",
    "quality-inspection": "qa_release",
  };

  if (pharmaMap[shape.id]) {
    return { centerType: "activity", pharmaType: pharmaMap[shape.id] };
  }

  // Inventory shapes
  const inventoryShapes = [
    "inventory-triangle",
    "supermarket",
    "safety-stock",
    "buffer-stock",
    "queue-triangle",
  ];
  if (inventoryShapes.includes(shape.id)) {
    return { centerType: "inventory" };
  }

  // Customer/Supplier shapes
  if (shape.id === "customer" || shape.id === "supplier") {
    return { centerType: "customer_supplier" };
  }

  // Lean shapes
  if (shape.id === "kaizen-burst" || shape.id === "idea-cloud") {
    return { centerType: "kaizen_burst" };
  }

  // Data box
  if (shape.id === "data-box" || shape.id === "other-info" || shape.id === "mrp-erp") {
    return { centerType: "data_box" };
  }

  // Swim lanes
  if (shape.id === "swim-lane") {
    return { centerType: "swim_lane" };
  }

  // Pull system shapes → map to inventory for now (with special labels)
  const pullShapes = [
    "fifo-lane",
    "fefo-lane",
    "kanban-post",
    "withdrawal-kanban",
    "production-kanban",
    "signal-kanban",
    "kanban-batch",
    "sequenced-pull-ball",
    "load-leveling",
  ];
  if (pullShapes.includes(shape.id)) {
    return { centerType: "inventory" };
  }

  // Warehouse, cross-dock, transport → inventory or activity
  if (shape.id === "warehouse" || shape.id === "cross-dock") {
    return { centerType: "inventory" };
  }
  if (shape.id === "transport-mode" || shape.id === "subprocess-link") {
    return { centerType: "activity", pharmaType: "transport" };
  }

  // Material flow and info flow are connection types, not centers
  if (shape.category === "MaterialFlow" || shape.category === "InformationFlow") {
    return null; // These are connections, not addable centers
  }

  // Operator icon, timeline, safety cross, constraint funnel → data box
  if (
    shape.id === "operator-icon" ||
    shape.id === "timeline-va-nva" ||
    shape.id === "safety-cross" ||
    shape.id === "constraint-funnel"
  ) {
    return { centerType: "data_box" };
  }

  return null;
}

// =============================================================================
// MINI SHAPE PREVIEW (SVG thumbnails)
// =============================================================================

function ShapePreview({
  shape,
  size = 28,
}: {
  shape: VsmShapeDefinition;
  size?: number;
}) {
  const s = size;
  const fill = shape.defaultColor;
  const stroke = shape.defaultBorderColor;

  // Draw different shapes based on visual representation
  switch (shape.visualRepresentation) {
    case "rectangle":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={2} y={6} width={24} height={16} fill={fill} stroke={stroke} strokeWidth={1.5} rx={2} />
          <text x={14} y={17} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "triangle":
    case "inverted-triangle":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <polygon
            points={shape.visualRepresentation === "triangle" ? "14,4 26,24 2,24" : "2,4 26,4 14,24"}
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <text x={14} y={18} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "starburst":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <polygon
            points="14,2 16,10 24,8 18,14 24,20 16,18 14,26 12,18 4,20 10,14 4,8 12,10"
            fill={fill}
            stroke={stroke}
            strokeWidth={1}
          />
        </svg>
      );

    case "thick-striped-arrow":
    case "thin-arrow-circle":
    case "thin-solid-arrow":
    case "broad-arrow-truck":
    case "dotted-arrow-airplane":
    case "sequenced-arrow":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <line x1={4} y1={14} x2={20} y2={14} stroke={stroke} strokeWidth={2} />
          <polygon points="20,10 26,14 20,18" fill={stroke} />
          <text x={14} y={24} textAnchor="middle" fontSize={6} fill={stroke}>
            {shape.icon}
          </text>
        </svg>
      );

    case "rectangle-shelf-lines":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={3} y={4} width={22} height={20} fill={fill} stroke={stroke} strokeWidth={1.5} rx={1} />
          <line x1={3} y1={12} x2={25} y2={12} stroke={stroke} strokeWidth={0.8} />
          <line x1={3} y1={16} x2={25} y2={16} stroke={stroke} strokeWidth={0.8} />
          <text x={14} y={10} textAnchor="middle" fontSize={6} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "hexagon":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <polygon
            points="8,4 20,4 26,14 20,24 8,24 2,14"
            fill={fill}
            stroke={stroke}
            strokeWidth={1.5}
          />
          <text x={14} y={17} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "fifo-lane-box":
    case "fefo-lane-box":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={2} y={8} width={24} height={12} fill={fill} stroke={stroke} strokeWidth={1.5} rx={1} />
          <text x={14} y={17} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
          <line x1={2} y1={20} x2={7} y2={25} stroke={stroke} strokeWidth={1} />
          <line x1={26} y1={20} x2={21} y2={25} stroke={stroke} strokeWidth={1} />
        </svg>
      );

    case "card-rectangle":
    case "stacked-cards":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          {shape.visualRepresentation === "stacked-cards" && (
            <rect x={5} y={4} width={18} height={14} fill="#f0f0f0" stroke={stroke} strokeWidth={0.8} rx={1} />
          )}
          <rect x={3} y={6} width={18} height={14} fill={fill} stroke={stroke} strokeWidth={1.5} rx={1} />
          <text x={12} y={16} textAnchor="middle" fontSize={6} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "filled-circle":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <circle cx={14} cy={14} r={10} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <text x={14} y={17} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "grid-rectangle":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={2} y={4} width={24} height={20} fill={fill} stroke={stroke} strokeWidth={1.5} rx={1} />
          <line x1={10} y1={4} x2={10} y2={24} stroke={stroke} strokeWidth={0.5} />
          <line x1={18} y1={4} x2={18} y2={24} stroke={stroke} strokeWidth={0.5} />
          <line x1={2} y1={12} x2={26} y2={12} stroke={stroke} strokeWidth={0.5} />
          <line x1={2} y1={18} x2={26} y2={18} stroke={stroke} strokeWidth={0.5} />
        </svg>
      );

    case "zigzag-arrow":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <polyline
            points="4,14 8,8 12,20 16,8 20,14"
            fill="none"
            stroke={stroke}
            strokeWidth={1.5}
          />
          <polygon points="20,10 26,14 20,18" fill={stroke} />
        </svg>
      );

    case "factory-icon":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={4} y={10} width={20} height={14} fill={fill} stroke={stroke} strokeWidth={1.5} rx={1} />
          <polygon points="6,10 6,4 12,10" fill={fill} stroke={stroke} strokeWidth={1} />
          <rect x={10} y={16} width={4} height={8} fill={stroke} opacity={0.3} />
        </svg>
      );

    case "person-silhouette":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <circle cx={14} cy={8} r={4} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <path d="M7,24 Q7,16 14,16 Q21,16 21,24" fill={fill} stroke={stroke} strokeWidth={1.5} />
        </svg>
      );

    case "cloud":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <ellipse cx={14} cy={14} rx={11} ry={8} fill={fill} stroke={stroke} strokeWidth={1.5} />
          <text x={14} y={17} textAnchor="middle" fontSize={6} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "diamond":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <polygon points="14,2 26,14 14,26 2,14" fill={fill} stroke={stroke} strokeWidth={1.5} />
          <text x={14} y={17} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );

    case "funnel":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <polygon points="2,4 26,4 18,16 18,24 10,24 10,16" fill={fill} stroke={stroke} strokeWidth={1.5} />
        </svg>
      );

    case "cross":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={10} y={2} width={8} height={24} fill={fill} stroke={stroke} strokeWidth={1} rx={1} />
          <rect x={2} y={8} width={24} height={10} fill={fill} stroke={stroke} strokeWidth={1} rx={1} />
        </svg>
      );

    case "stepped-bar":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={2} y={14} width={6} height={10} fill="#10B981" stroke="#059669" strokeWidth={0.8} />
          <rect x={8} y={8} width={6} height={4} fill="#F59E0B" stroke="#D97706" strokeWidth={0.8} />
          <rect x={14} y={14} width={6} height={10} fill="#10B981" stroke="#059669" strokeWidth={0.8} />
          <rect x={20} y={8} width={6} height={4} fill="#F59E0B" stroke="#D97706" strokeWidth={0.8} />
        </svg>
      );

    case "horizontal-line-with-label":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <line x1={0} y1={14} x2={28} y2={14} stroke={stroke} strokeWidth={1} strokeDasharray="4,2" />
          <rect x={2} y={8} width={16} height={12} fill={fill} stroke={stroke} strokeWidth={0.8} rx={2} />
          <text x={10} y={17} textAnchor="middle" fontSize={6} fill={stroke}>
            Lane
          </text>
        </svg>
      );

    case "rectangle-door":
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={2} y={4} width={24} height={20} fill={fill} stroke={stroke} strokeWidth={1.5} rx={1} />
          <rect x={10} y={14} width={8} height={10} fill={stroke} opacity={0.2} />
          <text x={14} y={10} textAnchor="middle" fontSize={6} fill={stroke} fontWeight="bold">
            WH
          </text>
        </svg>
      );

    default:
      return (
        <svg width={s} height={s} viewBox="0 0 28 28">
          <rect x={4} y={6} width={20} height={16} fill={fill} stroke={stroke} strokeWidth={1.5} rx={3} />
          <text x={14} y={17} textAnchor="middle" fontSize={7} fill={stroke} fontWeight="bold">
            {shape.icon}
          </text>
        </svg>
      );
  }
}

// =============================================================================
// PROPS
// =============================================================================

interface Props {
  onAddShape: (
    type: CenterType,
    pharmaType?: PharmaActivityType,
    label?: string,
  ) => void;
}

// =============================================================================
// MAIN COMPONENT
// =============================================================================

export function VsmShapesPanel({ onAddShape }: Props) {
  const [expandedCategories, setExpandedCategories] = useState<
    Record<string, boolean>
  >({
    Process: true,
    Inventory: true,
    PullSystem: true,
    Pharma: false,
    MaterialFlow: false,
    InformationFlow: false,
    Lean: false,
    General: false,
  });

  const grouped = getShapesGroupedByCategory();

  const toggleCategory = (cat: string) => {
    setExpandedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleShapeClick = (shape: VsmShapeDefinition) => {
    const action = mapShapeToAction(shape);
    if (!action) return;
    onAddShape(action.centerType, action.pharmaType, shape.name);
  };

  return (
    <div style={{ padding: 8 }}>
      <div
        style={{
          fontSize: 11,
          color: "#666",
          marginBottom: 8,
          lineHeight: 1.4,
        }}
      >
        Click a shape to add it to the canvas. Shapes are organized by standard
        VSM categories from eVSM, Visio, and Lean standards.
      </div>

      {CATEGORY_ORDER.map((cat) => {
        const meta = CATEGORY_META[cat];
        const shapes = grouped[cat] || [];
        const isExpanded = expandedCategories[cat] ?? false;
        const addableCount = shapes.filter(
          (s) => mapShapeToAction(s) !== null,
        ).length;

        return (
          <div key={cat} style={{ marginBottom: 4 }}>
            {/* Category header */}
            <div
              onClick={() => toggleCategory(cat)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 4px",
                cursor: "pointer",
                borderRadius: 4,
                background: isExpanded ? "#f0f6ff" : "transparent",
                borderLeft: `3px solid ${meta.color}`,
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  color: "#666",
                  transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)",
                  transition: "transform 0.15s",
                  display: "inline-block",
                }}
              >
                {"\u25B6"}
              </span>
              <span style={{ fontSize: 12, fontWeight: 600, color: meta.color }}>
                {meta.label}
              </span>
              <span style={{ fontSize: 10, color: "#999", marginLeft: "auto" }}>
                {addableCount}/{shapes.length}
              </span>
            </div>

            {/* Shape grid */}
            {isExpanded && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: 4,
                  padding: "6px 4px 6px 10px",
                }}
              >
                {shapes.map((shape) => {
                  const action = mapShapeToAction(shape);
                  const isAddable = action !== null;

                  return (
                    <div
                      key={shape.id}
                      onClick={() => isAddable && handleShapeClick(shape)}
                      title={
                        isAddable
                          ? `Add ${shape.name}\n${shape.description}`
                          : `${shape.name} (connection type — use Connect mode)`
                      }
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        padding: "6px 2px 4px",
                        borderRadius: 4,
                        border: "1px solid #e8e8e8",
                        cursor: isAddable ? "pointer" : "default",
                        opacity: isAddable ? 1 : 0.4,
                        background: "#fff",
                        transition: "all 0.1s",
                      }}
                      onMouseEnter={(e) => {
                        if (isAddable) {
                          e.currentTarget.style.background = "#f0f6ff";
                          e.currentTarget.style.borderColor = meta.color;
                          e.currentTarget.style.transform = "translateY(-1px)";
                        }
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "#fff";
                        e.currentTarget.style.borderColor = "#e8e8e8";
                        e.currentTarget.style.transform = "translateY(0)";
                      }}
                    >
                      <ShapePreview shape={shape} />
                      <span
                        style={{
                          fontSize: 8,
                          color: "#555",
                          textAlign: "center",
                          marginTop: 2,
                          lineHeight: 1.2,
                          maxWidth: "100%",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {shape.name.length > 16
                          ? shape.name.substring(0, 15) + "\u2026"
                          : shape.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Legend */}
      <div
        style={{
          marginTop: 8,
          padding: 6,
          background: "#f9f9f9",
          borderRadius: 4,
          fontSize: 9,
          color: "#888",
          lineHeight: 1.4,
        }}
      >
        Dimmed shapes are connection types (arrows/info flow) — use the Connect
        tool on the toolbar to draw those between shapes.
      </div>
    </div>
  );
}
