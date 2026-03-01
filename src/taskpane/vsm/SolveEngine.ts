/**
 * SolveEngine — Pure-function VSM metrics calculator.
 *
 * Takes a VsmProject and returns VsmMetrics with:
 *   - Lead Time: sum of in-line activity Equipment Times + inventory wait times
 *   - Processing Time: sum of in-line Process Times (value-add only)
 *   - PCE (Process Cycle Efficiency): Processing Time / Lead Time
 *   - Takt Time: Available Time / Demand Rate
 *   - Per-center metrics: Equipment Time, Turnaround, Capacity, Utilization, OEE
 *   - Effective Capacity (Capacity × OEE)
 *   - TEEP (OEE × Utilization)
 *   - Cycle Time Per Unit (ET / Batch Size)
 *   - Yield propagation (adjusted demand upstream)
 *   - Cumulative Yield (rolled throughput yield)
 *   - WIP and Inventory Turns
 *   - Bottleneck identification (highest utilization)
 *   - Timeline segments for VA/NVA bar
 *
 * Design: No side effects, no mutations, no React/Office.js dependencies.
 * Runs on every center update — must be fast (arithmetic only).
 */

import {
  VsmProject,
  VsmMetrics,
  CenterMetrics,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  VsmCenter,
  TimelineSegment,
} from "./types";
import { VARIABLE_REGISTRY } from "./constants";

// =============================================================================
// MAIN SOLVE FUNCTION
// =============================================================================

/**
 * Calculate all VSM metrics from the current project state.
 *
 * @param project The full VsmProject (in-memory state)
 * @returns VsmMetrics with per-center and aggregate calculations
 */
export function solve(project: VsmProject): VsmMetrics {
  const centerMetrics: Record<string, CenterMetrics> = {};

  // Find demand rate from customer/supplier centers
  const demandRate = findDemandRate(project);

  // Get the primary path (or use all centers if no path defined)
  const primaryPath = project.paths[0];
  const pathCenterIds = primaryPath?.centerIds.length
    ? primaryPath.centerIds
    : project.centers.map((c) => c.id);

  // Calculate per-center metrics for all activity centers
  const activityCenters = project.centers.filter(
    (c) => c.type === "activity",
  ) as ActivityCenter[];

  for (const center of activityCenters) {
    centerMetrics[center.id] = calculateCenterMetrics(center, demandRate);
  }

  // --- Yield Propagation (reverse walk along path) ---
  propagateYield(pathCenterIds, project.centers, centerMetrics, demandRate);

  // Calculate aggregate metrics (traversing in-line path only)
  const pathCenters = pathCenterIds
    .map((id) => project.centers.find((c) => c.id === id))
    .filter(Boolean) as VsmCenter[];

  const { leadTime, processingTime, timeline } = calculatePathMetrics(
    pathCenters,
    centerMetrics,
  );

  // PCE = Processing Time / Lead Time
  const pce = leadTime > 0 ? processingTime / leadTime : 0;

  // Takt Time = Available Time / Demand Rate
  const taktTime = calculateTaktTime(activityCenters, demandRate);

  // --- Cumulative Yield (rolled throughput yield across all in-line activities) ---
  const cumulativeYield = calculateCumulativeYield(pathCenters);

  // --- Total WIP (sum of inventory quantities on path) ---
  const totalWip = calculateTotalWip(pathCenters);

  // --- Inventory Turns = (demand × 365) / totalWip ---
  const inventoryTurns =
    totalWip > 0 && demandRate > 0 ? (demandRate * 365) / totalWip : 0;

  // Identify bottleneck (highest utilization among in-line centers)
  let maxUtil = 0;
  let bottleneckId = "";
  for (const [id, cm] of Object.entries(centerMetrics)) {
    const center = activityCenters.find((c) => c.id === id);
    if (center?.lineType === "in_line" && cm.utilization > maxUtil) {
      maxUtil = cm.utilization;
      bottleneckId = id;
    }
  }
  if (bottleneckId && centerMetrics[bottleneckId]) {
    centerMetrics[bottleneckId].isBottleneck = true;
  }

  return {
    leadTime,
    processingTime,
    pce,
    taktTime,
    centerMetrics,
    cumulativeYield,
    totalWip,
    inventoryTurns,
  };
}

// =============================================================================
// PER-CENTER METRICS
// =============================================================================

/**
 * Calculate metrics for a single activity center.
 */
function calculateCenterMetrics(
  center: ActivityCenter,
  demandRate: number,
): CenterMetrics {
  const vars = center.variables;

  // Equipment Time = Pre + Process + Post + CIP + SIP + Changeover + Setup
  const equipmentTime =
    (vars.pre_time || 0) +
    (vars.process_time || 0) +
    (vars.post_time || 0) +
    (vars.cip_time || 0) +
    (vars.sip_time || 0) +
    (vars.changeover_time || 0) +
    (vars.setup_time || 0);

  // Turnaround = Pre + Post + CIP + SIP + Changeover + Setup (non-process equipment time)
  const turnaround =
    (vars.pre_time || 0) +
    (vars.post_time || 0) +
    (vars.cip_time || 0) +
    (vars.sip_time || 0) +
    (vars.changeover_time || 0) +
    (vars.setup_time || 0);

  // Available Time per day = shifts × shift_length
  const shifts = center.shifts || vars.shifts || 1;
  const shiftLength = vars.shift_length || 480; // default 8hr shift
  const availableTime = shifts * shiftLength;

  // Raw Capacity = (Available Time / Equipment Time) × Equipment Count
  const equipmentCount = center.equipmentCount || vars.equipment_count || 1;
  const capacity =
    equipmentTime > 0
      ? (availableTime / equipmentTime) * equipmentCount
      : 999999;

  // OEE = Availability × Performance × Quality
  const availability = (vars.uptime || 100) / 100;
  const performance = (vars.performance_rate || 100) / 100;
  const quality = (vars.quality_rate || 100) / 100;
  const oee = availability * performance * quality;

  // Effective Capacity = Raw Capacity × OEE
  const effectiveCapacity = capacity < 999999 ? capacity * oee : 999999;

  // Utilization = Demand Rate / Effective Capacity
  const utilization =
    effectiveCapacity > 0 && effectiveCapacity < 999999 && demandRate > 0
      ? demandRate / effectiveCapacity
      : 0;

  // TEEP = OEE × Utilization (capped at 1.0 for utilization component)
  const teep = oee * Math.min(utilization, 1.0);

  // Cycle Time Per Unit = Equipment Time / Batch Size (÷ equipment count for parallel stations)
  const batchSize = Math.max(vars.batch_size || 1, 1);
  const cycleTimePerUnit = (equipmentTime / batchSize) / equipmentCount;

  return {
    centerId: center.id,
    equipmentTime,
    turnaround,
    availableTime,
    capacity,
    effectiveCapacity,
    utilization,
    oee,
    teep,
    cycleTimePerUnit,
    adjustedDemand: demandRate, // updated later by propagateYield
    isBottleneck: false, // set later
  };
}

// =============================================================================
// YIELD PROPAGATION
// =============================================================================

/**
 * Walk the path in reverse, adjusting each step's demand for downstream yield losses.
 *
 * Example: If final demand is 100 and last step has 90% yield, the step before
 * it needs to produce 100 / 0.9 = 111.1 to meet demand after losses.
 */
function propagateYield(
  pathCenterIds: string[],
  allCenters: VsmCenter[],
  centerMetrics: Record<string, CenterMetrics>,
  finalDemand: number,
): void {
  if (finalDemand <= 0) return;

  // Walk in reverse (from customer back to supplier)
  let requiredOutput = finalDemand;
  for (let i = pathCenterIds.length - 1; i >= 0; i--) {
    const center = allCenters.find((c) => c.id === pathCenterIds[i]);
    if (!center || center.type !== "activity") continue;

    const ac = center as ActivityCenter;
    if (ac.lineType !== "in_line") continue;

    const cm = centerMetrics[ac.id];
    if (!cm) continue;

    // This step's adjusted demand = the output required downstream
    cm.adjustedDemand = requiredOutput;

    // Account for yield loss: upstream needs more input
    const yieldRate = (ac.variables.yield_rate || 100) / 100;
    if (yieldRate > 0 && yieldRate < 1) {
      requiredOutput = requiredOutput / yieldRate;
    }
  }
}

// =============================================================================
// PATH-LEVEL METRICS
// =============================================================================

/**
 * Calculate path-level aggregate metrics (lead time, processing time, timeline).
 *
 * Lead Time = sum of in-line Equipment Times + inventory wait/days
 * Processing Time = sum of in-line Process Times only (value-add)
 */
function calculatePathMetrics(
  pathCenters: VsmCenter[],
  centerMetricsMap: Record<string, CenterMetrics>,
): {
  leadTime: number;
  processingTime: number;
  timeline: TimelineSegment[];
} {
  let leadTime = 0;
  let processingTime = 0;
  const timeline: TimelineSegment[] = [];

  for (const center of pathCenters) {
    if (center.type === "activity") {
      const ac = center as ActivityCenter;

      // Only in-line activities contribute to lead time
      if (ac.lineType === "in_line") {
        const cm = centerMetricsMap[center.id];
        const et = cm?.equipmentTime || 0;
        const pt = ac.variables.process_time || 0;
        const waitTime = ac.variables.wait_time || 0;

        leadTime += et + waitTime;
        processingTime += pt;

        // Value-add segment (process time) — use activity's valueCategory if set
        const actCategory = ac.valueCategory || "va";
        if (pt > 0) {
          timeline.push({
            centerId: center.id,
            label: actCategory === "bva" ? `${center.label} (BVA)` : center.label,
            duration: pt,
            isValueAdd: actCategory === "va",
            valueCategory: actCategory,
          });
        }

        // Non-value-add segment (turnaround + wait)
        const nvaTime = et - pt + waitTime;
        if (nvaTime > 0) {
          timeline.push({
            centerId: center.id,
            label: `${center.label} (NVA)`,
            duration: nvaTime,
            isValueAdd: false,
            valueCategory: "nva",
          });
        }
      }
    } else if (center.type === "inventory") {
      const inv = center as InventoryCenter;
      // Inventory wait time: use wait_time variable or calculate from days of supply
      const waitTime = inv.variables.wait_time || inv.daysOfSupply * 480; // days × 8hr
      if (waitTime > 0) {
        leadTime += waitTime;
        timeline.push({
          centerId: center.id,
          label: `${center.label} (Wait)`,
          duration: waitTime,
          isValueAdd: false,
          valueCategory: "nva",
        });
      }
    }
  }

  return { leadTime, processingTime, timeline };
}

// =============================================================================
// CUMULATIVE YIELD
// =============================================================================

/**
 * Calculate rolled throughput yield = product of (yield/100) for all in-line activities.
 * Returns a value between 0 and 1.
 */
function calculateCumulativeYield(pathCenters: VsmCenter[]): number {
  let cumulativeYield = 1;
  let hasYieldData = false;

  for (const center of pathCenters) {
    if (center.type === "activity") {
      const ac = center as ActivityCenter;
      if (ac.lineType === "in_line") {
        const yieldRate = (ac.variables.yield_rate || 100) / 100;
        cumulativeYield *= yieldRate;
        if (ac.variables.yield_rate !== undefined && ac.variables.yield_rate < 100) {
          hasYieldData = true;
        }
      }
    }
  }

  return hasYieldData ? cumulativeYield : 1;
}

// =============================================================================
// WIP & INVENTORY
// =============================================================================

/**
 * Calculate total WIP (sum of inventory quantities on the path).
 */
function calculateTotalWip(pathCenters: VsmCenter[]): number {
  let totalWip = 0;

  for (const center of pathCenters) {
    if (center.type === "inventory") {
      totalWip += (center as InventoryCenter).quantity || 0;
    }
  }

  return totalWip;
}

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Find the demand rate from customer/supplier centers in the project.
 * If multiple customers exist, use the one with the highest demand.
 */
function findDemandRate(project: VsmProject): number {
  const customers = project.centers.filter(
    (c) => c.type === "customer_supplier" && (c as CustomerSupplierCenter).role === "customer",
  ) as CustomerSupplierCenter[];

  if (customers.length === 0) return 0;

  // Use highest demand rate among customers
  return Math.max(...customers.map((c) => c.demandRate || 0));
}

/**
 * Calculate Takt Time = Available Time / Demand Rate.
 *
 * Uses the maximum available time across all in-line activities
 * (assumes all stations share the same production schedule).
 */
function calculateTaktTime(
  activities: ActivityCenter[],
  demandRate: number,
): number {
  if (demandRate <= 0) return 0;

  // Find typical available time (from the first in-line activity)
  const inLineActivities = activities.filter((a) => a.lineType === "in_line");
  if (inLineActivities.length === 0) return 0;

  const firstInLine = inLineActivities[0];
  const shifts = firstInLine.shifts || firstInLine.variables.shifts || 1;
  const shiftLength = firstInLine.variables.shift_length || 480;
  const availableTime = shifts * shiftLength;

  return availableTime / demandRate;
}

// =============================================================================
// VARIABLE EQUATION EVALUATOR
// =============================================================================

/**
 * Evaluate a simple arithmetic equation string referencing variable IDs.
 *
 * Supports: +, -, *, /
 * Example: "pre_time + process_time + post_time + cip_time + sip_time"
 *
 * Used to calculate derived variables (Equipment Time, Turnaround, OEE)
 * from the VARIABLE_REGISTRY equations.
 */
export function evaluateEquation(
  equation: string,
  variables: Record<string, number>,
): number {
  // Replace variable IDs with their numeric values
  let expr = equation;
  for (const [id, val] of Object.entries(variables)) {
    // Use word boundary replacement to avoid partial matches
    expr = expr.replace(new RegExp(`\\b${id}\\b`, "g"), String(val || 0));
  }

  // Simple safe arithmetic evaluator (no eval)
  try {
    return safeEvaluate(expr);
  } catch {
    return 0;
  }
}

/**
 * Safely evaluate a simple arithmetic expression (numbers, +, -, *, /, parens).
 * No eval() — parses token by token.
 */
function safeEvaluate(expr: string): number {
  // Tokenize: numbers, operators, parens
  const tokens = expr.match(/(\d+\.?\d*|[+\-*/()])/g);
  if (!tokens) return 0;

  let pos = 0;

  function parseExpression(): number {
    let result = parseTerm();
    while (pos < tokens!.length && (tokens![pos] === "+" || tokens![pos] === "-")) {
      const op = tokens![pos++];
      const right = parseTerm();
      result = op === "+" ? result + right : result - right;
    }
    return result;
  }

  function parseTerm(): number {
    let result = parseFactor();
    while (pos < tokens!.length && (tokens![pos] === "*" || tokens![pos] === "/")) {
      const op = tokens![pos++];
      const right = parseFactor();
      result = op === "*" ? result * right : right !== 0 ? result / right : 0;
    }
    return result;
  }

  function parseFactor(): number {
    if (tokens![pos] === "(") {
      pos++; // skip '('
      const result = parseExpression();
      pos++; // skip ')'
      return result;
    }
    const value = parseFloat(tokens![pos++] || "0");
    return isNaN(value) ? 0 : value;
  }

  return parseExpression();
}

/**
 * Calculate all derived (equation-based) variables for a center.
 * Returns the updated variables record with calculated values filled in.
 */
export function calculateDerivedVariables(
  variables: Record<string, number>,
): Record<string, number> {
  const result = { ...variables };

  for (const varDef of VARIABLE_REGISTRY) {
    if (varDef.equation) {
      result[varDef.id] = evaluateEquation(varDef.equation, result);
    }
  }

  return result;
}
