/**
 * VSM Data Model — TypeScript interfaces for all Value Stream Mapping entities.
 *
 * Follows eVSM's Centers + Add-ons architecture:
 *   - Centers: primary shapes (Activity, Inventory, Customer/Supplier)
 *   - Add-ons: data shapes attached to centers
 *   - Connections: material and information flow arrows
 *   - Paths: ordered sequences of centers for calculation traversal
 *
 * Pharma-specific: In-Line vs Off-Line activity classification,
 * CIP/SIP/Pre/Post time variables, Equipment Time calculations.
 */

// =============================================================================
// ENUMS & LITERAL TYPES
// =============================================================================

/** Whether an activity is part of the main production line or off-line support */
export type ActivityLineType = "in_line" | "off_line";

/** Pharma-specific activity categories (from eVSM QuickPharma) */
export type PharmaActivityType =
  // In-Line (contribute to lead time)
  | "seed_train"
  | "upstream"
  | "hold"
  | "downstream"
  | "qa_release"
  | "transport"
  | "inventory"
  // Off-Line (parallel, don't add to lead time)
  | "cleaning"
  | "kit_prep"
  | "media_buffer_prep"
  | "batch_record_review";

/** Material flow type between centers */
export type MaterialFlowType = "push" | "pull" | "fifo" | "sequenced";

/** Information flow type */
export type InformationFlowType = "manual" | "electronic";

/** Connection types linking centers */
export type ConnectionType = "material" | "information";

/** Current state or future state VSM map */
export type VsmState = "current" | "future";

/** Discriminator for center types */
export type CenterType =
  | "activity"
  | "inventory"
  | "customer_supplier"
  | "kaizen_burst"
  | "data_box"
  | "swim_lane";

// =============================================================================
// GEOMETRY
// =============================================================================

/** 2D position on the canvas */
export interface Position {
  x: number;
  y: number;
}

/** Bounding dimensions */
export interface Size {
  width: number;
  height: number;
}

// =============================================================================
// VARIABLE SYSTEM (NUM-inspired)
// =============================================================================

/** Unit of measure categories */
export type VariableCategory =
  | "time"
  | "quantity"
  | "percentage"
  | "rate"
  | "count"
  | "ratio"
  | "custom";

/** A single variable definition in the registry */
export interface VariableDefinition {
  id: string;                    // e.g., "process_time"
  name: string;                  // e.g., "Process Time"
  abbreviation: string;          // e.g., "PT"
  unit: string;                  // e.g., "min"
  category: VariableCategory;
  description: string;
  /** Optional formula referencing other variable IDs.
   *  e.g., "pre_time + process_time + post_time + cip_time + sip_time" */
  equation?: string;
  /** Is this a user-entered value (true) or calculated from equation (false)? */
  isInput: boolean;
  /** Default value for new centers */
  defaultValue: number;
}

/** Classification of time as Value Add, Business Value Add, or Non-Value Add */
export type ValueCategory = "va" | "bva" | "nva";

// =============================================================================
// VSM CENTERS (shapes on the canvas)
// =============================================================================

/** Base properties shared by every center on the map */
export interface VsmCenterBase {
  id: string;
  type: CenterType;
  label: string;
  position: Position;
  size: Size;
  /** Operation tag A-Z linking this center to a path position */
  operationTag?: string;
  /** Arbitrary variable values keyed by VariableDefinition.id */
  variables: Record<string, number>;
  /** Free-form notes */
  notes?: string;
}

/** Activity Center — the primary process step shape (eVSM's workhorse) */
export interface ActivityCenter extends VsmCenterBase {
  type: "activity";
  lineType: ActivityLineType;
  pharmaType: PharmaActivityType;
  /** Number of operators required */
  operators: number;
  /** Number of parallel pieces of equipment */
  equipmentCount: number;
  /** Shifts per day */
  shifts: number;
  /** Equipment reliability/availability (0-1) */
  reliability: number;
  /** Quality rate / right-first-time (0-1) */
  qualityRate: number;
  /** Link to FMEA item ID for cross-module integration (Phase 5) */
  linkedFmeaItemId?: string;
  /** Value classification for this activity's process time */
  valueCategory?: ValueCategory;
}

/** Inventory triangle between activities (WIP buffer) */
export interface InventoryCenter extends VsmCenterBase {
  type: "inventory";
  /** Quantity of items/batches in the buffer */
  quantity: number;
  /** Days of supply this inventory represents */
  daysOfSupply: number;
}

/** Customer or Supplier icon */
export interface CustomerSupplierCenter extends VsmCenterBase {
  type: "customer_supplier";
  role: "customer" | "supplier";
  /** Demand rate (units per time period) */
  demandRate: number;
  /** Demand period (e.g., "day", "week", "month") */
  demandPeriod: string;
}

/** Kaizen burst improvement marker (future state) */
export interface KaizenBurstCenter extends VsmCenterBase {
  type: "kaizen_burst";
  improvementDescription: string;
  priority: "high" | "medium" | "low";
}

/** Standalone data box (configurable key-value table) */
export interface DataBoxCenter extends VsmCenterBase {
  type: "data_box";
  entries: Array<{ label: string; value: string }>;
}

/** Swim lane divider (horizontal lane separator) */
export interface SwimLaneCenter extends VsmCenterBase {
  type: "swim_lane";
  laneLabel: string;
}

/** Union of all center types (discriminated union on `type` field) */
export type VsmCenter =
  | ActivityCenter
  | InventoryCenter
  | CustomerSupplierCenter
  | KaizenBurstCenter
  | DataBoxCenter
  | SwimLaneCenter;

// =============================================================================
// CONNECTIONS (arrows/lines between centers)
// =============================================================================

/** A connection (arrow/line) between two centers */
export interface VsmConnection {
  id: string;
  connectionType: ConnectionType;
  fromCenterId: string;
  toCenterId: string;
  /** Material flow subtype (only when connectionType === "material") */
  materialFlowType?: MaterialFlowType;
  /** Information flow subtype (only when connectionType === "information") */
  informationFlowType?: InformationFlowType;
  /** Label on the connection */
  label?: string;
  /** Waypoints for routing the line (optional) */
  waypoints?: Position[];
}

// =============================================================================
// TIMELINE (VA/NVA bar at bottom of canvas)
// =============================================================================

/** A single segment of the VA/BVA/NVA timeline */
export interface TimelineSegment {
  centerId: string;
  label: string;
  /** Duration of this segment in minutes */
  duration: number;
  /** Whether this is value-add or non-value-add time (kept for backwards compat) */
  isValueAdd: boolean;
  /** 3-way classification: Value Add, Business Value Add, or Non-Value Add */
  valueCategory?: ValueCategory;
}

// =============================================================================
// ADD-ONS (extras attached to a center)
// =============================================================================

export type VsmAddOnType =
  | "supermarket"
  | "kanban_post"
  | "withdrawal_kanban"
  | "production_kanban"
  | "signal_kanban"
  | "safety_stock"
  | "fifo_lane";

export interface VsmAddOn {
  id: string;
  type: VsmAddOnType;
  parentCenterId: string;
  position: Position;
  label?: string;
}

// =============================================================================
// PATHS (ordered sequences of centers for calculation traversal)
// =============================================================================

/** An ordered list of center IDs representing one production path */
export interface VsmPath {
  id: string;
  name: string;
  /** Ordered array of center IDs along this path */
  centerIds: string[];
}

// =============================================================================
// CALCULATED METRICS (output of SolveEngine)
// =============================================================================

export interface VsmMetrics {
  /** Total lead time in minutes (sum of in-line processing + inventory wait) */
  leadTime: number;
  /** Total processing time in minutes (value-add only) */
  processingTime: number;
  /** Process Cycle Efficiency = processingTime / leadTime */
  pce: number;
  /** Takt time (available time / customer demand) in minutes */
  taktTime: number;
  /** Per-center metrics */
  centerMetrics: Record<string, CenterMetrics>;
  /** Rolled throughput yield (product of all in-line step yields) */
  cumulativeYield: number;
  /** Total WIP units across all inventory centers on the path */
  totalWip: number;
  /** Annual inventory turns = (demand × 365) / totalWip */
  inventoryTurns: number;
}

export interface CenterMetrics {
  centerId: string;
  /** Equipment Time = Pre + Process + Post + CIP + SIP + CO + SU */
  equipmentTime: number;
  /** Turnaround = Pre + Post + CIP + SIP + CO + SU */
  turnaround: number;
  /** Available time per day in minutes (shifts × shift_length) */
  availableTime: number;
  /** Raw capacity = Available / Equipment Time per Run × equipment count */
  capacity: number;
  /** Effective Capacity = Capacity × OEE (actual achievable output) */
  effectiveCapacity: number;
  /** Utilization = demand / effectiveCapacity (0-1+ scale) */
  utilization: number;
  /** OEE = Availability × Performance × Quality */
  oee: number;
  /** TEEP = OEE × Utilization (Total Effective Equipment Performance) */
  teep: number;
  /** Cycle Time Per Unit = Equipment Time / Batch Size (÷ equipment count) */
  cycleTimePerUnit: number;
  /** Demand adjusted for downstream yield losses (yield propagation) */
  adjustedDemand: number;
  /** Is this the bottleneck (highest utilization)? */
  isBottleneck: boolean;
}

// =============================================================================
// VSM PROJECT (top-level container)
// =============================================================================

export interface VsmProject {
  id: string;
  name: string;
  description?: string;
  state: VsmState;
  preparedBy: string;
  createdDate: string;
  revisedDate?: string;

  /** All centers (shapes) on the map */
  centers: VsmCenter[];
  /** All connections (arrows/lines) between centers */
  connections: VsmConnection[];
  /** Add-ons attached to centers */
  addOns: VsmAddOn[];
  /** Ordered paths for calculation traversal */
  paths: VsmPath[];
  /** Timeline segments for the VA/NVA bar */
  timeline: TimelineSegment[];

  /** Computed metrics (regenerated by SolveEngine) */
  metrics?: VsmMetrics;

  /** Canvas view state */
  canvasScale: number;
  canvasOffset: Position;

  /** Excel worksheet reference */
  worksheetName: string;
  tableName: string;

  /** Last sync timestamp (ISO 8601) */
  lastSyncAt?: string;
  /** Direction of last sync operation */
  lastSyncDirection?: "push" | "pull";
}

// =============================================================================
// WIZARD & TEMPLATES
// =============================================================================

export interface VsmWizardData {
  projectName: string;
  description: string;
  preparedBy: string;
  state: VsmState;
  templateId?: string;
}

export interface VsmTemplate {
  id: string;
  name: string;
  description: string;
  centers: Partial<VsmCenter>[];
  connections: Partial<VsmConnection>[];
  paths: Partial<VsmPath>[];
}

// =============================================================================
// VSM EXCEL COLUMN DEFINITION
// =============================================================================

export interface VsmColumn {
  header: string;
  key: string;
  width: number;
  type: "text" | "number" | "dropdown" | "formula";
  dropdownValues?: string[];
  formulaTemplate?: string;
}
