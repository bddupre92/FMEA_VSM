/**
 * MetricsPanel — Displays calculated VSM metrics in the task pane.
 *
 * Shows:
 *   - Summary cards: Lead Time, Processing Time, PCE, Takt Time,
 *     Cumulative Yield, Total WIP, Inventory Turns
 *   - Per-center table: Equipment Time, CT/Unit, Capacity, Eff Cap, Utilization, OEE
 *   - Utilization bars with color coding (green/yellow/orange/red)
 *   - Bottleneck highlighting
 *   - Recalculate button
 *
 * All data comes from the SolveEngine output (VsmMetrics).
 */

import React from "react";
import { Button } from "@fluentui/react-components";
import {
  VsmProject,
  VsmMetrics,
  CenterMetrics,
  ActivityCenter,
} from "./types";
import { UTILIZATION_THRESHOLDS } from "./constants";

interface Props {
  project: VsmProject;
  metrics: VsmMetrics | null;
  onRecalculate: () => void;
}

/** Get utilization color based on thresholds */
function getUtilizationColor(util: number): string {
  if (util <= UTILIZATION_THRESHOLDS.low.max) return UTILIZATION_THRESHOLDS.low.color;
  if (util <= UTILIZATION_THRESHOLDS.normal.max) return UTILIZATION_THRESHOLDS.normal.color;
  if (util <= UTILIZATION_THRESHOLDS.high.max) return UTILIZATION_THRESHOLDS.high.color;
  return UTILIZATION_THRESHOLDS.overloaded.color;
}

/** Get utilization label */
function getUtilizationLabel(util: number): string {
  if (util <= UTILIZATION_THRESHOLDS.low.max) return UTILIZATION_THRESHOLDS.low.label;
  if (util <= UTILIZATION_THRESHOLDS.normal.max) return UTILIZATION_THRESHOLDS.normal.label;
  if (util <= UTILIZATION_THRESHOLDS.high.max) return UTILIZATION_THRESHOLDS.high.label;
  return UTILIZATION_THRESHOLDS.overloaded.label;
}

/** Format time in minutes to human-readable */
function formatTime(minutes: number): string {
  if (minutes === 0) return "0 min";
  if (minutes < 60) return `${minutes.toFixed(1)} min`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)} hr`;
  return `${(minutes / 1440).toFixed(1)} days`;
}

export function MetricsPanel({ project, metrics, onRecalculate }: Props) {
  const activities = project.centers.filter(
    (c) => c.type === "activity",
  ) as ActivityCenter[];
  const inLineActivities = activities.filter((a) => a.lineType === "in_line");

  // --- No activities state ---
  if (activities.length === 0) {
    return (
      <div style={{ padding: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Metrics</h3>
        </div>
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
          Add activity centers with time data to see calculated metrics.
          <br />
          <span style={{ fontSize: 11, color: "#aaa" }}>
            The Solve Engine calculates lead time, PCE, capacity, and utilization.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: 8 }}>
      {/* Header + Recalculate */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
        }}
      >
        <h3 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Metrics</h3>
        <Button appearance="outline" size="small" onClick={onRecalculate}>
          Recalculate
        </Button>
      </div>

      {/* Summary Cards */}
      {metrics && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 6,
            marginBottom: 12,
          }}
        >
          <MetricCard
            label="Lead Time"
            value={formatTime(metrics.leadTime)}
            color="#2563EB"
            formula="Sum of in-line Equipment Times + inventory wait times"
          />
          <MetricCard
            label="Processing Time"
            value={formatTime(metrics.processingTime)}
            color="#10B981"
            formula="Sum of in-line Process Times (value-add only)"
          />
          <MetricCard
            label="PCE"
            value={`${(metrics.pce * 100).toFixed(1)}%`}
            color={metrics.pce > 0.25 ? "#10B981" : "#E53E3E"}
            subtitle="Process Cycle Efficiency"
            formula={`${formatTime(metrics.processingTime)} / ${formatTime(metrics.leadTime)}`}
          />
          <MetricCard
            label="Takt Time"
            value={metrics.taktTime > 0 ? formatTime(metrics.taktTime) : "N/A"}
            color="#8B5CF6"
            subtitle={metrics.taktTime > 0 ? "Available / Demand" : "Set demand rate"}
            formula="Available Time / Demand Rate"
          />
          <MetricCard
            label="Cumulative Yield"
            value={`${(metrics.cumulativeYield * 100).toFixed(1)}%`}
            color={metrics.cumulativeYield >= 0.8 ? "#10B981" : metrics.cumulativeYield >= 0.5 ? "#F59E0B" : "#E53E3E"}
            subtitle="Rolled throughput yield"
            formula="Product of all in-line step yields"
          />
          <MetricCard
            label="Total WIP"
            value={metrics.totalWip > 0 ? metrics.totalWip.toLocaleString() : "0"}
            color="#F59E0B"
            subtitle={metrics.inventoryTurns > 0 ? `${metrics.inventoryTurns.toFixed(1)} turns/yr` : "Set inventory qty"}
            formula={metrics.inventoryTurns > 0 ? `Turns = Demand x 365 / WIP` : "Sum of inventory quantities"}
          />
        </div>
      )}

      {/* Per-Center Table */}
      <div style={{ marginBottom: 8 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: "#555",
            marginBottom: 6,
          }}
        >
          Activity Centers ({inLineActivities.length} in-line, {activities.length - inLineActivities.length} off-line)
        </div>

        {/* Table header */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 42px 42px 42px 42px 60px",
            gap: 2,
            padding: "4px 0",
            borderBottom: "2px solid #ddd",
            fontSize: 8,
            fontWeight: 600,
            color: "#666",
          }}
        >
          <div>Process Step</div>
          <div style={{ textAlign: "center" }}>ET</div>
          <div style={{ textAlign: "center" }}>CT/U</div>
          <div style={{ textAlign: "center" }}>Cap</div>
          <div style={{ textAlign: "center" }}>ECap</div>
          <div style={{ textAlign: "center" }}>Util</div>
        </div>

        {/* Table rows */}
        {activities.map((center) => {
          const cm = metrics?.centerMetrics[center.id];
          const isInLine = center.lineType === "in_line";

          return (
            <div
              key={center.id}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 42px 42px 42px 42px 60px",
                gap: 2,
                padding: "4px 0",
                borderBottom: "1px solid #eee",
                fontSize: 10,
                opacity: isInLine ? 1 : 0.6,
                background: cm?.isBottleneck ? "#FFF5F5" : undefined,
              }}
            >
              {/* Process step name */}
              <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                {cm?.isBottleneck && (
                  <span
                    style={{
                      background: "#E53E3E",
                      color: "#fff",
                      fontSize: 7,
                      padding: "1px 3px",
                      borderRadius: 2,
                      fontWeight: 700,
                    }}
                  >
                    BN
                  </span>
                )}
                <span
                  style={{
                    fontWeight: isInLine ? 600 : 400,
                    color: isInLine ? "#333" : "#888",
                  }}
                >
                  {center.label}
                </span>
                {!isInLine && (
                  <span style={{ fontSize: 7, color: "#9CA3AF" }}>(off)</span>
                )}
              </div>

              {/* Equipment Time */}
              <div
                style={{ textAlign: "center", color: "#555", fontSize: 9 }}
                title={cm ? `ET = Pre(${center.variables.pre_time || 0}) + PT(${center.variables.process_time || 0}) + Post(${center.variables.post_time || 0}) + CIP(${center.variables.cip_time || 0}) + SIP(${center.variables.sip_time || 0}) + CO(${center.variables.changeover_time || 0}) + Setup(${center.variables.setup_time || 0})` : undefined}
              >
                {cm ? `${cm.equipmentTime.toFixed(0)}` : "-"}
              </div>

              {/* Cycle Time Per Unit */}
              <div
                style={{ textAlign: "center", color: "#555", fontSize: 9 }}
                title={cm && cm.cycleTimePerUnit > 0 ? `CT/U = ET(${cm.equipmentTime.toFixed(1)}) / BatchSize(${Math.max(center.variables.batch_size || 1, 1)}) / Equip(${center.equipmentCount || 1})` : undefined}
              >
                {cm && cm.cycleTimePerUnit > 0
                  ? cm.cycleTimePerUnit < 1
                    ? cm.cycleTimePerUnit.toFixed(2)
                    : cm.cycleTimePerUnit.toFixed(1)
                  : "-"}
              </div>

              {/* Raw Capacity */}
              <div
                style={{ textAlign: "center", color: "#999", fontSize: 9 }}
                title={cm && cm.capacity < 999999 ? `Cap = AvailTime(${cm.availableTime}) / ET(${cm.equipmentTime.toFixed(1)}) x Equip(${center.equipmentCount || 1})` : undefined}
              >
                {cm && cm.capacity < 999999
                  ? cm.capacity.toFixed(1)
                  : "-"}
              </div>

              {/* Effective Capacity */}
              <div
                style={{ textAlign: "center", color: "#555", fontSize: 9 }}
                title={cm && cm.effectiveCapacity < 999999 ? `ECap = Cap(${cm.capacity.toFixed(1)}) x OEE(${(cm.oee * 100).toFixed(1)}%)` : undefined}
              >
                {cm && cm.effectiveCapacity < 999999
                  ? cm.effectiveCapacity.toFixed(1)
                  : "-"}
              </div>

              {/* Utilization bar */}
              <div
                style={{ display: "flex", alignItems: "center", gap: 2 }}
                title={cm?.adjustedDemand ? `Adj. demand: ${cm.adjustedDemand.toFixed(1)}` : undefined}
              >
                {cm && cm.utilization > 0 ? (
                  <>
                    <div
                      style={{
                        flex: 1,
                        height: 10,
                        background: "#eee",
                        borderRadius: 2,
                        overflow: "hidden",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(cm.utilization * 100, 100)}%`,
                          height: "100%",
                          background: getUtilizationColor(cm.utilization),
                          borderRadius: 2,
                        }}
                      />
                    </div>
                    <span style={{ fontSize: 8, color: "#666", minWidth: 26 }}>
                      {(cm.utilization * 100).toFixed(0)}%
                    </span>
                  </>
                ) : (
                  <span style={{ color: "#ccc", fontSize: 9 }}>-</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* OEE & TEEP Summary */}
      {metrics && Object.values(metrics.centerMetrics).some((cm) => cm.oee > 0 && cm.oee < 1) && (
        <div style={{ marginTop: 8 }}>
          <div
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: "#555",
              marginBottom: 4,
            }}
          >
            OEE / TEEP Summary
          </div>
          {activities
            .filter((a) => {
              const cm = metrics.centerMetrics[a.id];
              return cm && cm.oee > 0 && cm.oee < 1;
            })
            .map((center) => {
              const cm = metrics.centerMetrics[center.id];
              return (
                <div
                  key={center.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: 10,
                    padding: "2px 0",
                    borderBottom: "1px solid #f0f0f0",
                  }}
                >
                  <span>{center.label}</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <span
                      style={{
                        fontWeight: 600,
                        color: cm.oee >= 0.85 ? "#10B981" : cm.oee >= 0.6 ? "#F59E0B" : "#E53E3E",
                      }}
                    >
                      OEE {(cm.oee * 100).toFixed(1)}%
                    </span>
                    {cm.teep > 0 && (
                      <span style={{ color: "#6B7280", fontSize: 9 }}>
                        TEEP {(cm.teep * 100).toFixed(1)}%
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Utilization Legend */}
      <div
        style={{
          marginTop: 12,
          padding: 6,
          background: "#f9f9f9",
          borderRadius: 4,
          fontSize: 9,
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        {Object.values(UTILIZATION_THRESHOLDS).map((t) => (
          <div key={t.label} style={{ display: "flex", alignItems: "center", gap: 3 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: 1,
                background: t.color,
              }}
            />
            <span style={{ color: "#666" }}>
              {t.label} {t.max < Infinity ? `≤${(t.max * 100).toFixed(0)}%` : ">100%"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// =============================================================================
// SUB-COMPONENTS
// =============================================================================

/** Summary metric card */
function MetricCard({
  label,
  value,
  color,
  subtitle,
  formula,
}: {
  label: string;
  value: string;
  color: string;
  subtitle?: string;
  formula?: string;
}) {
  return (
    <div
      style={{
        padding: 8,
        background: "#fff",
        border: "1px solid #e0e0e0",
        borderRadius: 6,
        borderLeft: `3px solid ${color}`,
      }}
      title={formula}
    >
      <div style={{ fontSize: 9, color: "#888", marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color }}>{value}</div>
      {subtitle && (
        <div style={{ fontSize: 8, color: "#aaa", marginTop: 1 }}>
          {subtitle}
        </div>
      )}
      {formula && (
        <div style={{ fontSize: 7, color: "#bbb", marginTop: 2, fontStyle: "italic" }}>
          {formula}
        </div>
      )}
    </div>
  );
}
