/**
 * VSM Constants — Variable registry, pharma activity types, column definitions,
 * shape defaults, canvas colors, and template definitions.
 *
 * The Variable Registry (inspired by eVSM's NUM — Name & Unit Manager) provides
 * standardized variable definitions for pharma manufacturing time studies.
 */

import {
  VariableDefinition,
  VsmColumn,
  PharmaActivityType,
  ActivityLineType,
  VsmTemplate,
} from "./types";

// =============================================================================
// VARIABLE REGISTRY (NUM-inspired standardized variables)
// =============================================================================

export const VARIABLE_REGISTRY: VariableDefinition[] = [
  // --- Time variables (user inputs) ---
  { id: "pre_time", name: "Pre-Use Prep Time", abbreviation: "Pre", unit: "min", category: "time", description: "Setup/preparation before processing", isInput: true, defaultValue: 0 },
  { id: "process_time", name: "Process Time", abbreviation: "PT", unit: "min", category: "time", description: "Active processing/cycle time", isInput: true, defaultValue: 0 },
  { id: "post_time", name: "Post-Use Time", abbreviation: "Post", unit: "min", category: "time", description: "Post-processing breakdown/teardown", isInput: true, defaultValue: 0 },
  { id: "cip_time", name: "CIP Time", abbreviation: "CIP", unit: "min", category: "time", description: "Clean-in-place duration", isInput: true, defaultValue: 0 },
  { id: "sip_time", name: "SIP Time", abbreviation: "SIP", unit: "min", category: "time", description: "Sterilize-in-place duration", isInput: true, defaultValue: 0 },
  { id: "changeover_time", name: "Changeover Time", abbreviation: "CO", unit: "min", category: "time", description: "Time to switch between batches/products", isInput: true, defaultValue: 0 },
  { id: "setup_time", name: "Setup Time", abbreviation: "SU", unit: "min", category: "time", description: "Equipment setup/preparation before changeover", isInput: true, defaultValue: 0 },
  { id: "wait_time", name: "Wait/Queue Time", abbreviation: "Wait", unit: "min", category: "time", description: "Non-value-add queue/wait time", isInput: true, defaultValue: 0 },

  // --- Calculated time variables ---
  { id: "equipment_time", name: "Equipment Time", abbreviation: "ET", unit: "min", category: "time", description: "Total time equipment is occupied per run = Pre + PT + Post + CIP + SIP + CO + SU", equation: "pre_time + process_time + post_time + cip_time + sip_time + changeover_time + setup_time", isInput: false, defaultValue: 0 },
  { id: "turnaround_time", name: "Turnaround Time", abbreviation: "TA", unit: "min", category: "time", description: "Non-process equipment time = Pre + Post + CIP + SIP + CO + SU", equation: "pre_time + post_time + cip_time + sip_time + changeover_time + setup_time", isInput: false, defaultValue: 0 },

  // --- Quantity variables ---
  { id: "batch_size", name: "Batch Size", abbreviation: "BS", unit: "units", category: "quantity", description: "Units per batch/lot", isInput: true, defaultValue: 1 },
  { id: "demand_rate", name: "Demand Rate", abbreviation: "DR", unit: "units/day", category: "rate", description: "Customer demand per day", isInput: true, defaultValue: 0 },

  // --- Percentage variables ---
  { id: "yield_rate", name: "Yield", abbreviation: "Y", unit: "%", category: "percentage", description: "Good output / total input", isInput: true, defaultValue: 100 },
  { id: "uptime", name: "Uptime / Availability", abbreviation: "Up", unit: "%", category: "percentage", description: "Planned production time that equipment is available", isInput: true, defaultValue: 100 },
  { id: "quality_rate", name: "Quality Rate", abbreviation: "QR", unit: "%", category: "percentage", description: "Right-first-time rate (no rework/reject)", isInput: true, defaultValue: 100 },
  { id: "performance_rate", name: "Performance Rate", abbreviation: "PR", unit: "%", category: "percentage", description: "Actual vs. ideal cycle time ratio", isInput: true, defaultValue: 100 },
  { id: "scrap_rate", name: "Scrap Rate", abbreviation: "SR", unit: "%", category: "percentage", description: "Material lost as scrap (separate from yield/quality)", isInput: true, defaultValue: 0 },

  // --- Calculated ratio variables ---
  { id: "oee", name: "OEE", abbreviation: "OEE", unit: "%", category: "ratio", description: "Overall Equipment Effectiveness = Uptime × Performance × Quality / 10000", equation: "uptime * performance_rate * quality_rate / 10000", isInput: false, defaultValue: 0 },

  // --- Count variables ---
  { id: "operators", name: "Operators", abbreviation: "Op", unit: "", category: "count", description: "Number of operators required", isInput: true, defaultValue: 1 },
  { id: "equipment_count", name: "Equipment Count", abbreviation: "Eq", unit: "", category: "count", description: "Parallel equipment available", isInput: true, defaultValue: 1 },
  { id: "shifts", name: "Shifts Per Day", abbreviation: "Sh", unit: "", category: "count", description: "Number of shifts per day", isInput: true, defaultValue: 1 },
  { id: "shift_length", name: "Shift Length", abbreviation: "SL", unit: "min", category: "time", description: "Minutes per shift", isInput: true, defaultValue: 480 },
];

/** Look up a variable definition by ID */
export function getVariable(id: string): VariableDefinition | undefined {
  return VARIABLE_REGISTRY.find((v) => v.id === id);
}

/** Get all input (user-entered) variables */
export function getInputVariables(): VariableDefinition[] {
  return VARIABLE_REGISTRY.filter((v) => v.isInput);
}

/** Get all calculated (equation-based) variables */
export function getCalculatedVariables(): VariableDefinition[] {
  return VARIABLE_REGISTRY.filter((v) => !v.isInput && v.equation);
}

// =============================================================================
// PHARMA ACTIVITY TYPES (from eVSM QuickPharma)
// =============================================================================

export interface PharmaActivityMeta {
  type: PharmaActivityType;
  label: string;
  lineType: ActivityLineType;
  color: string;        // Fill color for the shape header
  borderColor: string;  // Stroke color
  icon: string;         // 2-letter abbreviation for toolbar
  defaultVariables: string[]; // Variable IDs to show by default in the data box
}

export const PHARMA_ACTIVITY_TYPES: PharmaActivityMeta[] = [
  // --- In-Line Activities (blue/green palette, contribute to lead time) ---
  { type: "seed_train", label: "Seed Train", lineType: "in_line", color: "#DBEAFE", borderColor: "#3B82F6", icon: "ST", defaultVariables: ["process_time", "pre_time", "post_time", "yield_rate"] },
  { type: "upstream", label: "Upstream", lineType: "in_line", color: "#DBEAFE", borderColor: "#2563EB", icon: "US", defaultVariables: ["process_time", "pre_time", "post_time", "cip_time", "sip_time", "yield_rate"] },
  { type: "hold", label: "Hold", lineType: "in_line", color: "#E0E7FF", borderColor: "#6366F1", icon: "HD", defaultVariables: ["process_time", "wait_time"] },
  { type: "downstream", label: "Downstream", lineType: "in_line", color: "#DBEAFE", borderColor: "#1D4ED8", icon: "DS", defaultVariables: ["process_time", "pre_time", "post_time", "cip_time", "sip_time", "yield_rate"] },
  { type: "qa_release", label: "QA Release", lineType: "in_line", color: "#D1FAE5", borderColor: "#10B981", icon: "QA", defaultVariables: ["process_time", "wait_time"] },
  { type: "transport", label: "Transport", lineType: "in_line", color: "#FEF3C7", borderColor: "#F59E0B", icon: "TR", defaultVariables: ["process_time", "wait_time"] },
  { type: "inventory", label: "Inventory", lineType: "in_line", color: "#FEE2E2", borderColor: "#EF4444", icon: "INV", defaultVariables: ["wait_time"] },

  // --- Off-Line Activities (gray palette, parallel, don't add to lead time) ---
  { type: "cleaning", label: "Cleaning", lineType: "off_line", color: "#F3F4F6", borderColor: "#6B7280", icon: "CL", defaultVariables: ["process_time", "cip_time", "sip_time"] },
  { type: "kit_prep", label: "Kit Prep", lineType: "off_line", color: "#F3F4F6", borderColor: "#9CA3AF", icon: "KP", defaultVariables: ["process_time", "pre_time"] },
  { type: "media_buffer_prep", label: "Media/Buffer Prep", lineType: "off_line", color: "#F3F4F6", borderColor: "#4B5563", icon: "MB", defaultVariables: ["process_time", "pre_time", "post_time"] },
  { type: "batch_record_review", label: "Batch Record Review", lineType: "off_line", color: "#F3F4F6", borderColor: "#374151", icon: "BR", defaultVariables: ["process_time", "wait_time"] },
];

/** Look up pharma activity metadata by type */
export function getActivityMeta(type: PharmaActivityType): PharmaActivityMeta | undefined {
  return PHARMA_ACTIVITY_TYPES.find((a) => a.type === type);
}

// =============================================================================
// VSM EXCEL COLUMN DEFINITIONS (companion worksheet)
// =============================================================================

export const VSM_COLUMNS: VsmColumn[] = [
  { header: "ID", key: "id", width: 200, type: "text" },                                        // A
  { header: "Tag", key: "operationTag", width: 35, type: "text" },                               // B
  { header: "Process Step", key: "label", width: 160, type: "text" },                            // C
  { header: "Type", key: "pharmaType", width: 100, type: "dropdown", dropdownValues: PHARMA_ACTIVITY_TYPES.map((a) => a.label) }, // D
  { header: "Line", key: "lineType", width: 70, type: "dropdown", dropdownValues: ["In-Line", "Off-Line"] }, // E
  { header: "Pre (min)", key: "pre_time", width: 65, type: "number" },                           // F
  { header: "PT (min)", key: "process_time", width: 65, type: "number" },                        // G
  { header: "Post (min)", key: "post_time", width: 65, type: "number" },                         // H
  { header: "CIP (min)", key: "cip_time", width: 65, type: "number" },                           // I
  { header: "SIP (min)", key: "sip_time", width: 65, type: "number" },                           // J
  { header: "CO (min)", key: "changeover_time", width: 60, type: "number" },                     // K
  { header: "SU (min)", key: "setup_time", width: 60, type: "number" },                          // L
  { header: "ET (min)", key: "equipment_time", width: 70, type: "formula", formulaTemplate: "=F{row}+G{row}+H{row}+I{row}+J{row}+K{row}+L{row}" }, // M
  { header: "Yield (%)", key: "yield_rate", width: 65, type: "number" },                         // N
  { header: "Batch Size", key: "batch_size", width: 70, type: "number" },                        // O
  { header: "Operators", key: "operators", width: 65, type: "number" },                          // P
  { header: "Shifts", key: "shifts", width: 55, type: "number" },                                // Q
  { header: "Uptime (%)", key: "uptime", width: 70, type: "number" },                            // R
  { header: "Scrap (%)", key: "scrap_rate", width: 60, type: "number" },                         // S
  { header: "Notes", key: "notes", width: 200, type: "text" },                                   // T
];

export const VSM_HEADER_ROWS = 5;
export const VSM_TABLE_HEADER_ROW = VSM_HEADER_ROWS + 1;
export const VSM_FIRST_DATA_ROW = VSM_TABLE_HEADER_ROW + 1;

// =============================================================================
// SHAPE DEFAULT SIZES
// =============================================================================

export const DEFAULT_ACTIVITY_SIZE = { width: 140, height: 80 };
export const DEFAULT_INVENTORY_SIZE = { width: 60, height: 50 };
export const DEFAULT_CUSTOMER_SUPPLIER_SIZE = { width: 80, height: 70 };
export const DEFAULT_KAIZEN_SIZE = { width: 70, height: 50 };
export const DEFAULT_DATA_BOX_SIZE = { width: 120, height: 60 };
export const DEFAULT_SWIM_LANE_SIZE = { width: 3000, height: 30 };

// =============================================================================
// CANVAS COLORS & SETTINGS
// =============================================================================

export const CANVAS_SETTINGS = {
  width: 4000,                   // Virtual canvas width
  height: 3000,                  // Virtual canvas height
  gridSize: 20,                  // Grid spacing in px
  defaultScale: 0.6,             // Default zoom for narrow task pane
  minScale: 0.1,
  maxScale: 2.0,
  snapToGrid: true,
  colors: {
    background: "#FFFFFF",
    grid: "#F0F0F0",
    gridMajor: "#E0E0E0",
    selection: "#0078D4",
    selectionFill: "rgba(0, 120, 212, 0.1)",
    connectionMaterial: "#333333",
    connectionInfo: "#0078D4",
  },
};

/** Utilization thresholds for color coding */
export const UTILIZATION_THRESHOLDS = {
  low: { max: 0.6, color: "#48BB78", label: "Under-utilized" },
  normal: { max: 0.8, color: "#F6E05E", label: "Normal" },
  high: { max: 1.0, color: "#ED8936", label: "High" },
  overloaded: { max: Infinity, color: "#E53E3E", label: "Bottleneck" },
};

// =============================================================================
// VSM TEMPLATES (4 pharma-specific templates with realistic data)
// =============================================================================

export const VSM_TEMPLATES: VsmTemplate[] = [
  // -------------------------------------------------------------------------
  // Template 1: Drug Product Filling Line (9 centers)
  // -------------------------------------------------------------------------
  {
    id: "dp_filling",
    name: "Drug Product Filling Line",
    description:
      "Typical aseptic filling line: Supplier → Formulation → Sterile Filtration → Filling → Lyophilization → Capping → Inspection → Packaging → Customer. Includes CIP/SIP cycles.",
    centers: [
      {
        type: "customer_supplier",
        label: "Drug Substance Supplier",
        position: { x: 40, y: 160 },
        size: { width: 80, height: 70 },
      },
      {
        type: "activity",
        label: "Formulation",
        position: { x: 160, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 120, post_time: 15, cip_time: 45, sip_time: 30, yield_rate: 99, batch_size: 100 },
      },
      {
        type: "inventory",
        label: "Hold Tank",
        position: { x: 330, y: 160 },
        size: { width: 60, height: 50 },
      },
      {
        type: "activity",
        label: "Sterile Filtration",
        position: { x: 420, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 60, post_time: 15, cip_time: 30, sip_time: 25, yield_rate: 98, batch_size: 100 },
      },
      {
        type: "activity",
        label: "Aseptic Filling",
        position: { x: 600, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 45, process_time: 180, post_time: 30, cip_time: 60, sip_time: 30, yield_rate: 97, batch_size: 5000 },
      },
      {
        type: "activity",
        label: "Lyophilization",
        position: { x: 780, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 2880, post_time: 30, cip_time: 0, sip_time: 0, yield_rate: 99, batch_size: 5000 },
      },
      {
        type: "activity",
        label: "Capping & Inspection",
        position: { x: 960, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 120, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 96, batch_size: 5000 },
      },
      {
        type: "activity",
        label: "Packaging & Labeling",
        position: { x: 1140, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 90, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 99, batch_size: 5000 },
      },
      {
        type: "customer_supplier",
        label: "Distribution Center",
        position: { x: 1320, y: 160 },
        size: { width: 80, height: 70 },
      },
    ],
    connections: [
      { connectionType: "material", fromCenterId: "0", toCenterId: "1", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "1", toCenterId: "2", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "2", toCenterId: "3", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "3", toCenterId: "4", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "4", toCenterId: "5", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "5", toCenterId: "6", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "6", toCenterId: "7", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "7", toCenterId: "8", materialFlowType: "push" },
    ],
    paths: [{ name: "Primary Path", centerIds: ["0", "1", "2", "3", "4", "5", "6", "7", "8"] }],
  },

  // -------------------------------------------------------------------------
  // Template 2: mAb Drug Substance (12 centers incl. off-line)
  // -------------------------------------------------------------------------
  {
    id: "mab_ds",
    name: "mAb Drug Substance",
    description:
      "Monoclonal antibody production: Seed Train → Bioreactor → Harvest → Protein A → Ion Exchange → Viral Inactivation → UF/DF → Formulation. Off-line: Media Prep, Buffer Prep, CIP.",
    centers: [
      {
        type: "customer_supplier",
        label: "Cell Bank",
        position: { x: 40, y: 160 },
        size: { width: 80, height: 70 },
      },
      {
        type: "activity",
        label: "Seed Train",
        position: { x: 160, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 60, process_time: 10080, post_time: 30, cip_time: 0, sip_time: 0, yield_rate: 100, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Bioreactor",
        position: { x: 340, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 120, process_time: 20160, post_time: 60, cip_time: 120, sip_time: 60, yield_rate: 95, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Harvest",
        position: { x: 520, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 240, post_time: 30, cip_time: 60, sip_time: 0, yield_rate: 90, batch_size: 1 },
      },
      {
        type: "inventory",
        label: "Harvest Hold",
        position: { x: 690, y: 160 },
        size: { width: 60, height: 50 },
      },
      {
        type: "activity",
        label: "Protein A Chromatography",
        position: { x: 780, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 60, process_time: 360, post_time: 30, cip_time: 45, sip_time: 0, yield_rate: 92, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Viral Inactivation",
        position: { x: 960, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 60, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 99, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Ion Exchange",
        position: { x: 1140, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 45, process_time: 300, post_time: 30, cip_time: 45, sip_time: 0, yield_rate: 88, batch_size: 1 },
      },
      {
        type: "activity",
        label: "UF/DF",
        position: { x: 1320, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 180, post_time: 20, cip_time: 30, sip_time: 0, yield_rate: 95, batch_size: 1 },
      },
      {
        type: "customer_supplier",
        label: "Drug Product",
        position: { x: 1500, y: 160 },
        size: { width: 80, height: 70 },
      },
      // Off-line activities
      {
        type: "activity",
        label: "Media Prep",
        position: { x: 340, y: 300 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 120, post_time: 15, cip_time: 30, sip_time: 0, yield_rate: 100, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Buffer Prep",
        position: { x: 780, y: 300 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 90, post_time: 15, cip_time: 30, sip_time: 0, yield_rate: 100, batch_size: 1 },
      },
    ],
    connections: [
      { connectionType: "material", fromCenterId: "0", toCenterId: "1", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "1", toCenterId: "2", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "2", toCenterId: "3", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "3", toCenterId: "4", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "4", toCenterId: "5", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "5", toCenterId: "6", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "6", toCenterId: "7", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "7", toCenterId: "8", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "8", toCenterId: "9", materialFlowType: "push" },
    ],
    paths: [{ name: "Primary Path", centerIds: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] }],
  },

  // -------------------------------------------------------------------------
  // Template 3: Autologous CAR-T (9 centers)
  // -------------------------------------------------------------------------
  {
    id: "cart_auto",
    name: "Autologous CAR-T Manufacturing",
    description:
      "Patient-specific CAR-T cell therapy: Leukapheresis → T-Cell Isolation → Activation → Transduction → Expansion → Harvest → Formulation → QC Release → Infusion.",
    centers: [
      {
        type: "customer_supplier",
        label: "Patient / Apheresis Center",
        position: { x: 40, y: 160 },
        size: { width: 80, height: 70 },
      },
      {
        type: "activity",
        label: "T-Cell Isolation",
        position: { x: 160, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 120, post_time: 15, cip_time: 0, sip_time: 0, yield_rate: 85, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Activation",
        position: { x: 340, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 2880, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 95, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Viral Transduction",
        position: { x: 520, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 1440, post_time: 15, cip_time: 0, sip_time: 0, yield_rate: 60, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Expansion (Bioreactor)",
        position: { x: 700, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 14400, post_time: 20, cip_time: 0, sip_time: 0, yield_rate: 90, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Harvest & Wash",
        position: { x: 880, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 180, post_time: 15, cip_time: 0, sip_time: 0, yield_rate: 80, batch_size: 1 },
      },
      {
        type: "activity",
        label: "Formulation & Fill",
        position: { x: 1060, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 60, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 98, batch_size: 1 },
      },
      {
        type: "activity",
        label: "QC Release Testing",
        position: { x: 1240, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 0, process_time: 10080, post_time: 0, cip_time: 0, sip_time: 0, yield_rate: 95, batch_size: 1 },
      },
      {
        type: "customer_supplier",
        label: "Patient / Treatment Center",
        position: { x: 1420, y: 160 },
        size: { width: 80, height: 70 },
      },
    ],
    connections: [
      { connectionType: "material", fromCenterId: "0", toCenterId: "1", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "1", toCenterId: "2", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "2", toCenterId: "3", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "3", toCenterId: "4", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "4", toCenterId: "5", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "5", toCenterId: "6", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "6", toCenterId: "7", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "7", toCenterId: "8", materialFlowType: "push" },
    ],
    paths: [{ name: "Primary Path", centerIds: ["0", "1", "2", "3", "4", "5", "6", "7", "8"] }],
  },

  // -------------------------------------------------------------------------
  // Template 4: Clinical Trial Supply (7 centers)
  // -------------------------------------------------------------------------
  {
    id: "clinical_supply",
    name: "Clinical Trial Supply Chain",
    description:
      "Clinical supply chain from API receipt to site delivery: API Receipt → Compounding → Encapsulation → Blinding/Packaging → QA Release → Depot Storage → Site Delivery.",
    centers: [
      {
        type: "customer_supplier",
        label: "API Manufacturer",
        position: { x: 40, y: 160 },
        size: { width: 80, height: 70 },
      },
      {
        type: "activity",
        label: "Compounding",
        position: { x: 160, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 180, post_time: 20, cip_time: 30, sip_time: 0, yield_rate: 98, batch_size: 500 },
      },
      {
        type: "activity",
        label: "Encapsulation",
        position: { x: 340, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 240, post_time: 15, cip_time: 0, sip_time: 0, yield_rate: 96, batch_size: 5000 },
      },
      {
        type: "activity",
        label: "Blinding & Packaging",
        position: { x: 520, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 120, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 99, batch_size: 5000 },
      },
      {
        type: "activity",
        label: "QA Release",
        position: { x: 700, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 0, process_time: 4320, post_time: 0, cip_time: 0, sip_time: 0, yield_rate: 100, batch_size: 5000 },
      },
      {
        type: "inventory",
        label: "Depot Storage",
        position: { x: 870, y: 160 },
        size: { width: 60, height: 50 },
      },
      {
        type: "customer_supplier",
        label: "Clinical Sites",
        position: { x: 960, y: 160 },
        size: { width: 80, height: 70 },
      },
    ],
    connections: [
      { connectionType: "material", fromCenterId: "0", toCenterId: "1", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "1", toCenterId: "2", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "2", toCenterId: "3", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "3", toCenterId: "4", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "4", toCenterId: "5", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "5", toCenterId: "6", materialFlowType: "pull" },
    ],
    paths: [{ name: "Primary Path", centerIds: ["0", "1", "2", "3", "4", "5", "6"] }],
  },

  // -------------------------------------------------------------------------
  // Template 5: Cell & Gene Therapy — BSC Manual Operations
  // -------------------------------------------------------------------------
  {
    id: "cgt_bsc",
    name: "Cell & Gene Therapy (BSC)",
    description:
      "Manual cell processing in a Biologics Safety Cabinet (BSC). 98% manual operations with extensive documentation. Covers cell thaw → expansion → harvest → formulation → fill → QC release. Pre-tagged with VA/BVA/NVA categories for PCE analysis.",
    centers: [
      {
        type: "customer_supplier",
        label: "Donor / Cell Bank",
        position: { x: 40, y: 160 },
        size: { width: 80, height: 70 },
      },
      {
        type: "activity",
        label: "Cell Thaw & Wash",
        position: { x: 160, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 45, post_time: 15, cip_time: 0, sip_time: 0, yield_rate: 95, batch_size: 1, wait_time: 0 },
      },
      {
        type: "activity",
        label: "Cell Counting & QC",
        position: { x: 340, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 10, process_time: 30, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 100, batch_size: 1, wait_time: 0 },
        valueCategory: "bva",
      },
      {
        type: "activity",
        label: "Cell Expansion (D0-D7)",
        position: { x: 520, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 10080, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 90, batch_size: 1, wait_time: 0 },
      },
      {
        type: "activity",
        label: "Media Exchange (BSC)",
        position: { x: 700, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 45, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 98, batch_size: 1, wait_time: 0 },
      },
      {
        type: "activity",
        label: "Harvest & Wash",
        position: { x: 880, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 20, process_time: 60, post_time: 15, cip_time: 0, sip_time: 0, yield_rate: 92, batch_size: 1, wait_time: 0 },
      },
      {
        type: "activity",
        label: "Formulation & Fill",
        position: { x: 1060, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 15, process_time: 30, post_time: 10, cip_time: 0, sip_time: 0, yield_rate: 99, batch_size: 1, wait_time: 0 },
      },
      {
        type: "activity",
        label: "Documentation Review",
        position: { x: 520, y: 280 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 0, process_time: 120, post_time: 0, cip_time: 0, sip_time: 0, yield_rate: 100, batch_size: 1, wait_time: 0 },
        valueCategory: "bva",
      },
      {
        type: "activity",
        label: "QC Release Testing",
        position: { x: 1240, y: 140 },
        size: { width: 140, height: 80 },
        variables: { pre_time: 30, process_time: 2880, post_time: 30, cip_time: 0, sip_time: 0, yield_rate: 100, batch_size: 1, wait_time: 1440 },
        valueCategory: "bva",
      },
      {
        type: "customer_supplier",
        label: "Patient / Clinic",
        position: { x: 1420, y: 160 },
        size: { width: 80, height: 70 },
      },
    ],
    connections: [
      { connectionType: "material", fromCenterId: "0", toCenterId: "1", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "1", toCenterId: "2", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "2", toCenterId: "3", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "3", toCenterId: "4", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "4", toCenterId: "5", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "5", toCenterId: "6", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "6", toCenterId: "8", materialFlowType: "push" },
      { connectionType: "material", fromCenterId: "8", toCenterId: "9", materialFlowType: "push" },
      { connectionType: "information", fromCenterId: "7", toCenterId: "8" },
    ],
    paths: [{ name: "Primary Path", centerIds: ["0", "1", "2", "3", "4", "5", "6", "8", "9"] }],
  },
];
