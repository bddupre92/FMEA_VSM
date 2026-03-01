/**
 * LucidDataMapper — Bidirectional data mapping between PharmFMEA-VSM centers
 * and Lucid shape data.
 *
 * Push direction: VsmCenter → LucidShapeData (flatten our model into key-value pairs)
 * Pull direction: LucidShapeData → Partial<VsmCenter> (reconstruct from shape data)
 *
 * The mapper uses a flat key-value structure because Lucid's Data Linking only
 * supports scalar values on shapes (strings, numbers, booleans).
 */

import {
  VsmCenter,
  VsmConnection,
  VsmProject,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  KaizenBurstCenter,
  CenterType,
  VsmMetrics,
  CenterMetrics,
} from "../types";
import {
  LucidShapeData,
  LucidShape,
  LucidLine,
  LUCID_VSM_SHAPE_MAP,
  LUCID_TO_CENTER_TYPE_MAP,
  LucidDataRecord,
  LucidDataField,
} from "./LucidTypes";

// =============================================================================
// CENTER → LUCID SHAPE DATA (Push direction)
// =============================================================================

/**
 * Converts a VsmCenter into flat key-value data for a Lucid shape.
 * All variable values are prefixed with "var_" to avoid collisions.
 */
export function centerToShapeData(center: VsmCenter, metrics?: CenterMetrics): LucidShapeData {
  const data: LucidShapeData = {
    // Core fields (present on all centers)
    pfv_id: center.id,
    pfv_type: center.type,
    pfv_label: center.label,
    pfv_operation_tag: center.operationTag || "",
    pfv_notes: center.notes || "",
  };

  // Variable values
  for (const [key, value] of Object.entries(center.variables)) {
    data[`var_${key}`] = value;
  }

  // Type-specific fields
  switch (center.type) {
    case "activity": {
      const ac = center as ActivityCenter;
      data.pfv_line_type = ac.lineType;
      data.pfv_pharma_type = ac.pharmaType;
      data.pfv_operators = ac.operators;
      data.pfv_equipment_count = ac.equipmentCount;
      data.pfv_shifts = ac.shifts;
      data.pfv_reliability = ac.reliability;
      data.pfv_quality_rate = ac.qualityRate;
      if (ac.valueCategory) data.pfv_value_category = ac.valueCategory;
      break;
    }
    case "inventory": {
      const ic = center as InventoryCenter;
      data.pfv_quantity = ic.quantity;
      data.pfv_days_of_supply = ic.daysOfSupply;
      break;
    }
    case "customer_supplier": {
      const cs = center as CustomerSupplierCenter;
      data.pfv_role = cs.role;
      data.pfv_demand_rate = cs.demandRate;
      data.pfv_demand_period = cs.demandPeriod;
      break;
    }
    case "kaizen_burst": {
      const kb = center as KaizenBurstCenter;
      data.pfv_improvement = kb.improvementDescription;
      data.pfv_priority = kb.priority;
      break;
    }
  }

  // Calculated metrics (read-only on Lucid side, for display)
  if (metrics) {
    data.calc_equipment_time = Math.round(metrics.equipmentTime * 100) / 100;
    data.calc_oee = Math.round(metrics.oee * 10000) / 100; // as percentage
    data.calc_utilization = Math.round(metrics.utilization * 10000) / 100;
    data.calc_capacity = Math.round(metrics.capacity * 100) / 100;
    data.calc_cycle_time = Math.round(metrics.cycleTimePerUnit * 100) / 100;
    data.calc_is_bottleneck = metrics.isBottleneck;
  }

  return data;
}

/**
 * Returns the Lucid VSM shape class name for a given center type.
 */
export function centerTypeToLucidClass(type: CenterType): string {
  return LUCID_VSM_SHAPE_MAP[type] || "ValueStreamProcessBlock";
}

// =============================================================================
// LUCID SHAPE DATA → CENTER (Pull direction)
// =============================================================================

/**
 * Extracts PharmFMEA-VSM center data from a Lucid shape's data properties.
 * Returns a partial update object that can be merged with the existing center.
 */
export function shapeDataToCenter(shape: LucidShape): Partial<VsmCenter> & { id?: string } {
  const d = shape.data;
  const vars: Record<string, number> = {};

  // Extract variable values (prefixed with "var_")
  for (const [key, value] of Object.entries(d)) {
    if (key.startsWith("var_") && typeof value === "number") {
      vars[key.slice(4)] = value;
    }
  }

  // Determine center type from shape class or stored type
  const storedType = d.pfv_type as string | undefined;
  const inferredType = LUCID_TO_CENTER_TYPE_MAP[shape.className];
  const type = (storedType || inferredType || "activity") as CenterType;

  const base: Partial<VsmCenter> = {
    id: d.pfv_id as string | undefined,
    type: type as never,
    label: (d.pfv_label as string) || shape.text || "",
    position: { x: shape.boundingBox.x, y: shape.boundingBox.y },
    size: { width: shape.boundingBox.width, height: shape.boundingBox.height },
    operationTag: (d.pfv_operation_tag as string) || undefined,
    variables: vars,
    notes: (d.pfv_notes as string) || undefined,
  };

  // Type-specific field extraction
  if (type === "activity") {
    const activity = base as Partial<ActivityCenter>;
    if (d.pfv_line_type) activity.lineType = d.pfv_line_type as ActivityCenter["lineType"];
    if (d.pfv_pharma_type) activity.pharmaType = d.pfv_pharma_type as ActivityCenter["pharmaType"];
    if (typeof d.pfv_operators === "number") activity.operators = d.pfv_operators;
    if (typeof d.pfv_equipment_count === "number") activity.equipmentCount = d.pfv_equipment_count;
    if (typeof d.pfv_shifts === "number") activity.shifts = d.pfv_shifts;
    if (typeof d.pfv_reliability === "number") activity.reliability = d.pfv_reliability;
    if (typeof d.pfv_quality_rate === "number") activity.qualityRate = d.pfv_quality_rate;
    if (d.pfv_value_category) activity.valueCategory = d.pfv_value_category as ActivityCenter["valueCategory"];
  } else if (type === "inventory") {
    const inv = base as Partial<InventoryCenter>;
    if (typeof d.pfv_quantity === "number") inv.quantity = d.pfv_quantity;
    if (typeof d.pfv_days_of_supply === "number") inv.daysOfSupply = d.pfv_days_of_supply;
  } else if (type === "customer_supplier") {
    const cs = base as Partial<CustomerSupplierCenter>;
    if (d.pfv_role) cs.role = d.pfv_role as CustomerSupplierCenter["role"];
    if (typeof d.pfv_demand_rate === "number") cs.demandRate = d.pfv_demand_rate;
    if (d.pfv_demand_period) cs.demandPeriod = d.pfv_demand_period as string;
  } else if (type === "kaizen_burst") {
    const kb = base as Partial<KaizenBurstCenter>;
    if (d.pfv_improvement) kb.improvementDescription = d.pfv_improvement as string;
    if (d.pfv_priority) kb.priority = d.pfv_priority as KaizenBurstCenter["priority"];
  }

  return base;
}

/**
 * Converts a Lucid line into a partial VsmConnection.
 */
export function lineToConnection(
  line: LucidLine,
  shapeToCenter: Record<string, string>
): { fromCenterId: string; toCenterId: string; label?: string } | null {
  const from = shapeToCenter[line.endpoint1.shapeId];
  const to = shapeToCenter[line.endpoint2.shapeId];
  if (!from || !to) return null;
  return {
    fromCenterId: from,
    toCenterId: to,
    label: line.text,
  };
}

// =============================================================================
// DATA COLLECTION SCHEMA (for Lucid Data Linking)
// =============================================================================

/**
 * Returns the schema for a PharmFMEA-VSM data collection in Lucid.
 * This collection links calculation results and process data to shapes.
 */
export function getDataCollectionSchema(): LucidDataField[] {
  return [
    { name: "pfv_id", type: "string" },
    { name: "pfv_type", type: "string" },
    { name: "pfv_label", type: "string" },
    { name: "pfv_operation_tag", type: "string" },
    { name: "pfv_line_type", type: "string" },
    { name: "pfv_pharma_type", type: "string" },
    { name: "pfv_operators", type: "number" },
    { name: "pfv_equipment_count", type: "number" },
    { name: "pfv_shifts", type: "number" },
    { name: "pfv_reliability", type: "number" },
    { name: "pfv_quality_rate", type: "number" },
    { name: "pfv_value_category", type: "string" },
    // Variable values (common ones)
    { name: "var_process_time", type: "number" },
    { name: "var_pre_time", type: "number" },
    { name: "var_post_time", type: "number" },
    { name: "var_cip_time", type: "number" },
    { name: "var_sip_time", type: "number" },
    { name: "var_changeover_time", type: "number" },
    { name: "var_setup_time", type: "number" },
    { name: "var_batch_size", type: "number" },
    { name: "var_yield_rate", type: "number" },
    // Calculated metrics
    { name: "calc_equipment_time", type: "number" },
    { name: "calc_oee", type: "number" },
    { name: "calc_utilization", type: "number" },
    { name: "calc_capacity", type: "number" },
    { name: "calc_cycle_time", type: "number" },
    { name: "calc_is_bottleneck", type: "boolean" },
  ];
}

/**
 * Converts all project centers into Lucid data records for bulk sync.
 */
export function projectToDataRecords(
  project: VsmProject,
  metrics?: VsmMetrics
): LucidDataRecord[] {
  return project.centers.map((center) => {
    const centerMetrics = metrics?.centerMetrics[center.id];
    const shapeData = centerToShapeData(center, centerMetrics);
    const values: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(shapeData)) {
      if (v !== undefined) values[k] = v;
    }
    return {
      primaryKey: center.id,
      values,
    };
  });
}
