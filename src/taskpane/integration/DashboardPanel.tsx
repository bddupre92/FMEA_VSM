/**
 * DashboardPanel -- Phase 5: FMEA-VSM Integration Dashboard.
 *
 * Shows combined metrics from both FMEA and VSM modules:
 *   1. Summary cards row (Total items, High-RPN count, Avg RPN, Lead Time, PCE, Bottleneck)
 *   2. Top-10 highest RPN items table
 *   3. Risk distribution summary (by Action Priority and Status)
 *   4. VSM performance summary (metrics + utilization bars)
 *   5. FMEA-VSM cross-links section (coverage gaps)
 *
 * Data sources:
 *   - VSM projects: VsmStorageService (localStorage)
 *   - FMEA items: optional props, or FmeaWorksheetService.readFmeaItems() fallback
 */

import React, { useEffect, useState, useCallback } from "react";
import { Button } from "@fluentui/react-components";
import { FmeaItem, ActionPriority, ActionStatus } from "../fmea/types";
import { VsmProject, VsmMetrics, ActivityCenter } from "../vsm/types";
import { VsmStorageService } from "../vsm/VsmStorageService";
import { RPN_THRESHOLDS, AP_COLORS, getActionPriority } from "../fmea/constants";
import { UTILIZATION_THRESHOLDS } from "../vsm/constants";
import { solve } from "../vsm/SolveEngine";
import { CrossLinkPanel } from "./CrossLinkPanel";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface DashboardPanelProps {
  /** Optional FMEA items passed from parent (avoids Excel read) */
  fmeaItems?: Partial<FmeaItem>[];
  /** Optional VSM project passed from parent */
  vsmProject?: VsmProject | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format minutes into human-readable duration */
function fmtDuration(mins: number): string {
  if (mins <= 0) return "0 min";
  if (mins < 60) return `${Math.round(mins)} min`;
  if (mins < 1440) return `${(mins / 60).toFixed(1)} hr`;
  return `${(mins / 1440).toFixed(1)} days`;
}

/** Format a percentage value */
function fmtPct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

/** Get RPN color band */
function rpnColor(rpn: number): string {
  if (rpn > 150) return RPN_THRESHOLDS.high.color;
  if (rpn > 50) return RPN_THRESHOLDS.medium.color;
  return RPN_THRESHOLDS.low.color;
}

function rpnFontColor(rpn: number): string {
  if (rpn > 150) return RPN_THRESHOLDS.high.fontColor;
  if (rpn > 50) return RPN_THRESHOLDS.medium.fontColor;
  return RPN_THRESHOLDS.low.fontColor;
}

/** Get utilization color */
function utilizationColor(u: number): string {
  if (u > 1.0) return UTILIZATION_THRESHOLDS.overloaded.color;
  if (u > 0.8) return UTILIZATION_THRESHOLDS.high.color;
  if (u > 0.6) return UTILIZATION_THRESHOLDS.normal.color;
  return UTILIZATION_THRESHOLDS.low.color;
}

/** AP badge color */
function apBadgeStyle(ap: ActionPriority): React.CSSProperties {
  const c = AP_COLORS[ap] || AP_COLORS.M;
  return {
    display: "inline-block",
    padding: "1px 6px",
    borderRadius: 3,
    fontSize: 10,
    fontWeight: 700,
    background: c.fill,
    color: c.font,
  };
}

// ---------------------------------------------------------------------------
// Styles (inline, matching the rest of the app)
// ---------------------------------------------------------------------------

const S = {
  container: { padding: 8, fontSize: 12, color: "#333", overflowY: "auto" as const, height: "100%" },
  header: { display: "flex", alignItems: "center" as const, justifyContent: "space-between" as const, marginBottom: 8 },
  title: { fontSize: 14, fontWeight: 700 as const, margin: 0, color: "#0078d4" },
  refreshBtn: {
    padding: "3px 10px", fontSize: 11, border: "1px solid #0078d4", borderRadius: 3,
    background: "#fff", color: "#0078d4", cursor: "pointer" as const,
  },
  cardsRow: { display: "flex", flexWrap: "wrap" as const, gap: 6, marginBottom: 10 },
  card: (accent: string): React.CSSProperties => ({
    flex: "1 1 100px", minWidth: 100, background: "#fff", border: "1px solid #e0e0e0",
    borderTop: `3px solid ${accent}`, borderRadius: 4, padding: "6px 8px",
  }),
  cardLabel: { fontSize: 10, color: "#666", marginBottom: 2 },
  cardValue: { fontSize: 16, fontWeight: 700 as const },
  sectionTitle: { fontSize: 12, fontWeight: 700 as const, margin: "10px 0 6px", borderBottom: "1px solid #e0e0e0", paddingBottom: 3 },
  table: { width: "100%", borderCollapse: "collapse" as const, fontSize: 10 },
  th: { textAlign: "left" as const, padding: "3px 4px", borderBottom: "2px solid #ccc", fontWeight: 600 as const, whiteSpace: "nowrap" as const },
  td: { padding: "3px 4px", borderBottom: "1px solid #eee" },
  emptyState: { textAlign: "center" as const, color: "#999", padding: 24, fontSize: 12 },
  bar: (width: number, color: string): React.CSSProperties => ({
    height: 12, borderRadius: 2, background: color,
    width: `${Math.min(Math.max(width, 0), 100)}%`,
    transition: "width 0.3s",
  }),
  barBg: { background: "#f0f0f0", borderRadius: 2, overflow: "hidden" as const, flex: 1 },
  badge: (bg: string, fg: string): React.CSSProperties => ({
    display: "inline-block", padding: "1px 8px", borderRadius: 10,
    fontSize: 10, fontWeight: 600 as const, background: bg, color: fg, marginRight: 6,
  }),
  gapBadge: {
    display: "inline-block", padding: "1px 8px", borderRadius: 10,
    fontSize: 10, fontWeight: 600 as const, background: "#FFF3CD", color: "#856404", marginRight: 6,
  } as React.CSSProperties,
  row: { display: "flex", alignItems: "center" as const, gap: 6, marginBottom: 4 },
  label: { width: 120, fontSize: 11, overflow: "hidden" as const, textOverflow: "ellipsis" as const, whiteSpace: "nowrap" as const },
  metricRow: { display: "flex", justifyContent: "space-between" as const, padding: "2px 0", borderBottom: "1px solid #f0f0f0" },
  metricLabel: { color: "#555", fontSize: 11 },
  metricValue: { fontWeight: 600 as const, fontSize: 11 },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DashboardPanel({ fmeaItems: propItems, vsmProject: propProject }: DashboardPanelProps = {}) {
  const [items, setItems] = useState<Partial<FmeaItem>[]>([]);
  const [project, setProject] = useState<VsmProject | null>(null);
  const [metrics, setMetrics] = useState<VsmMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCrossLinkPanel, setShowCrossLinkPanel] = useState(false);

  // -----------------------------------------------------------------------
  // Data loading
  // -----------------------------------------------------------------------

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      // --- VSM data ---
      let vsm: VsmProject | null = propProject || null;
      if (!vsm) {
        const index = VsmStorageService.listProjects();
        if (index.length > 0) {
          // Load the most recently updated project
          const sorted = [...index].sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          );
          vsm = VsmStorageService.loadProject(sorted[0].id);
        }
      }
      if (vsm) {
        const m = solve(vsm);
        vsm = { ...vsm, metrics: m };
        setProject(vsm);
        setMetrics(m);
      } else {
        setProject(null);
        setMetrics(null);
      }

      // --- FMEA data ---
      let fmea: Partial<FmeaItem>[] = propItems || [];
      if (fmea.length === 0) {
        // Load from FmeaStorageService (most recently updated project)
        try {
          const { FmeaStorageService } = await import("../fmea/FmeaStorageService");
          const fmeaIndex = FmeaStorageService.listProjects();
          if (fmeaIndex.length > 0) {
            const sorted = [...fmeaIndex].sort(
              (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
            );
            const fmeaProject = FmeaStorageService.loadProject(sorted[0].id);
            if (fmeaProject) {
              fmea = fmeaProject.items;
            }
          }
        } catch { /* ignore */ }
      }
      if (fmea.length === 0) {
        // Last resort: try Excel API if available
        try {
          if (typeof Excel !== "undefined") {
            const { FmeaWorksheetService } = await import("../fmea/FmeaWorksheetService");
            // We need a sheet name -- scan worksheets for FMEA_ prefix
            await Excel.run(async (context) => {
              const sheets = context.workbook.worksheets;
              sheets.load("items/name");
              await context.sync();
              const fmeaSheets = sheets.items.filter((s) => s.name.startsWith("FMEA_"));
              if (fmeaSheets.length > 0) {
                fmea = await FmeaWorksheetService.readFmeaItems(fmeaSheets[0].name);
              }
            });
          }
        } catch { /* Excel not available -- fine */ }
      }
      setItems(fmea);
    } catch (err) {
      console.warn("DashboardPanel: error loading data", err);
    } finally {
      setLoading(false);
    }
  }, [propItems, propProject]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // -----------------------------------------------------------------------
  // Derived data
  // -----------------------------------------------------------------------

  // Ensure each item has computed RPN & AP
  const enrichedItems: Partial<FmeaItem>[] = items.map((it) => {
    const s = it.severity || 0;
    const o = it.occurrence || 0;
    const d = it.detection || 0;
    const rpn = s * o * d;
    const ap: ActionPriority = s && o && d ? getActionPriority(s, o, d) : "L";
    return { ...it, rpn: rpn || it.rpn || 0, actionPriority: it.actionPriority || ap };
  });

  const validItems = enrichedItems.filter((it) => (it.rpn || 0) > 0);
  const totalItems = enrichedItems.length;
  const highRpnCount = validItems.filter((it) => (it.rpn || 0) > 150).length;
  const avgRpn = validItems.length > 0
    ? Math.round(validItems.reduce((sum, it) => sum + (it.rpn || 0), 0) / validItems.length)
    : 0;

  // Top 10
  const top10 = [...validItems].sort((a, b) => (b.rpn || 0) - (a.rpn || 0)).slice(0, 10);

  // Priority counts
  const priorityCounts = { H: 0, M: 0, L: 0 };
  enrichedItems.forEach((it) => {
    const ap = it.actionPriority as ActionPriority;
    if (ap && priorityCounts[ap] !== undefined) priorityCounts[ap]++;
  });

  // Status counts
  const statusCounts: Record<string, number> = { open: 0, in_progress: 0, completed: 0, verified: 0 };
  enrichedItems.forEach((it) => {
    const st = (it.status || "open").toLowerCase().replace(/ /g, "_") as string;
    if (statusCounts[st] !== undefined) statusCounts[st]++;
    else statusCounts[st] = 1;
  });

  // VSM derived
  const activityCenters = project
    ? (project.centers.filter((c) => c.type === "activity") as ActivityCenter[])
    : [];
  const bottleneckCenter = metrics
    ? activityCenters.find((c) => metrics.centerMetrics[c.id]?.isBottleneck)
    : null;

  // Cross-links: VSM centers linked to FMEA items via linkedVsmProcessId
  const crossLinks: { centerId: string; centerLabel: string; itemCount: number; highestRpn: number }[] = [];
  const linkedCenterIds = new Set<string>();
  if (project && enrichedItems.length > 0) {
    for (const center of activityCenters) {
      const linked = enrichedItems.filter(
        (it) => it.linkedVsmProcessId === center.id || (center as ActivityCenter).linkedFmeaItemId === it.id,
      );
      if (linked.length > 0) {
        linkedCenterIds.add(center.id);
        crossLinks.push({
          centerId: center.id,
          centerLabel: center.label,
          itemCount: linked.length,
          highestRpn: Math.max(...linked.map((it) => it.rpn || 0)),
        });
      }
    }
  }
  const unlinkedCenters = activityCenters.filter((c) => !linkedCenterIds.has(c.id));

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------

  if (loading) {
    return (
      <div style={S.emptyState}>
        <p>Loading dashboard data...</p>
      </div>
    );
  }

  const hasAnyData = totalItems > 0 || project !== null;

  return (
    <div style={S.container}>
      {/* Header */}
      <div style={S.header}>
        <h2 style={S.title}>Integration Dashboard</h2>
        <button style={S.refreshBtn} onClick={loadData} title="Refresh data">
          Refresh
        </button>
      </div>

      {!hasAnyData && (
        <div style={S.emptyState}>
          <div style={{ fontSize: 28, marginBottom: 8 }}>--</div>
          <p>No FMEA or VSM data available yet.</p>
          <p style={{ fontSize: 11, color: "#aaa", marginTop: 6 }}>
            Create an FMEA project or a VSM map, then return here to see combined metrics.
          </p>
        </div>
      )}

      {hasAnyData && (
        <>
          {/* ============================================================= */}
          {/* 1. SUMMARY CARDS */}
          {/* ============================================================= */}
          <div style={S.cardsRow}>
            <div style={S.card("#0078d4")}>
              <div style={S.cardLabel}>Total FMEA Items</div>
              <div style={S.cardValue}>{totalItems}</div>
            </div>
            <div style={S.card(highRpnCount > 0 ? "#d13438" : "#ccc")}>
              <div style={S.cardLabel}>High RPN (&gt;150)</div>
              <div style={{ ...S.cardValue, color: highRpnCount > 0 ? "#d13438" : "#333" }}>
                {highRpnCount}
              </div>
            </div>
            <div style={S.card("#8764b8")}>
              <div style={S.cardLabel}>Avg RPN</div>
              <div style={S.cardValue}>{avgRpn}</div>
            </div>
            {metrics && (
              <>
                <div style={S.card("#107c10")}>
                  <div style={S.cardLabel}>VSM Lead Time</div>
                  <div style={S.cardValue}>{fmtDuration(metrics.leadTime)}</div>
                </div>
                <div style={S.card(metrics.pce > 0.25 ? "#107c10" : "#d13438")}>
                  <div style={S.cardLabel}>PCE</div>
                  <div style={{ ...S.cardValue, color: metrics.pce > 0.25 ? "#107c10" : "#d13438" }}>
                    {fmtPct(metrics.pce)}
                  </div>
                </div>
                <div style={S.card("#ca5010")}>
                  <div style={S.cardLabel}>Bottleneck</div>
                  <div style={{ ...S.cardValue, fontSize: 12 }}>
                    {bottleneckCenter ? bottleneckCenter.label : "N/A"}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* ============================================================= */}
          {/* 2. TOP-10 HIGHEST RPN */}
          {/* ============================================================= */}
          {validItems.length > 0 && (
            <>
              <div style={S.sectionTitle}>Top-10 Highest RPN Items</div>
              <div style={{ overflowX: "auto" }}>
                <table style={S.table}>
                  <thead>
                    <tr>
                      <th style={S.th}>#</th>
                      <th style={S.th}>Item/Function</th>
                      <th style={S.th}>Failure Mode</th>
                      <th style={{ ...S.th, textAlign: "center" }}>S</th>
                      <th style={{ ...S.th, textAlign: "center" }}>O</th>
                      <th style={{ ...S.th, textAlign: "center" }}>D</th>
                      <th style={{ ...S.th, textAlign: "center" }}>RPN</th>
                      <th style={{ ...S.th, textAlign: "center" }}>AP</th>
                      <th style={S.th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {top10.map((it, idx) => (
                      <tr key={it.id || idx}>
                        <td style={S.td}>{idx + 1}</td>
                        <td style={{ ...S.td, maxWidth: 90, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.itemFunction}>
                          {it.itemFunction || "--"}
                        </td>
                        <td style={{ ...S.td, maxWidth: 90, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.potentialFailureMode}>
                          {it.potentialFailureMode || "--"}
                        </td>
                        <td style={{ ...S.td, textAlign: "center" }}>{it.severity}</td>
                        <td style={{ ...S.td, textAlign: "center" }}>{it.occurrence}</td>
                        <td style={{ ...S.td, textAlign: "center" }}>{it.detection}</td>
                        <td style={{
                          ...S.td, textAlign: "center", fontWeight: 700,
                          background: rpnColor(it.rpn || 0),
                          color: rpnFontColor(it.rpn || 0),
                        }}>
                          {it.rpn}
                        </td>
                        <td style={{ ...S.td, textAlign: "center" }}>
                          <span style={apBadgeStyle(it.actionPriority as ActionPriority)}>
                            {it.actionPriority}
                          </span>
                        </td>
                        <td style={{ ...S.td, fontSize: 10 }}>{it.status || "Open"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* ============================================================= */}
          {/* 3. RISK DISTRIBUTION */}
          {/* ============================================================= */}
          {totalItems > 0 && (
            <>
              <div style={S.sectionTitle}>Risk Distribution</div>

              {/* By Action Priority */}
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontSize: 10, color: "#666", marginBottom: 3 }}>By Action Priority</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <span style={S.badge(AP_COLORS.H.fill, AP_COLORS.H.font)}>H: {priorityCounts.H}</span>
                  <span style={S.badge(AP_COLORS.M.fill, AP_COLORS.M.font)}>M: {priorityCounts.M}</span>
                  <span style={S.badge(AP_COLORS.L.fill, AP_COLORS.L.font)}>L: {priorityCounts.L}</span>
                </div>
                {/* Stacked bar */}
                {totalItems > 0 && (
                  <div style={{ display: "flex", height: 10, borderRadius: 3, overflow: "hidden", marginTop: 4 }}>
                    {priorityCounts.H > 0 && (
                      <div style={{ width: `${(priorityCounts.H / totalItems) * 100}%`, background: AP_COLORS.H.fill }} />
                    )}
                    {priorityCounts.M > 0 && (
                      <div style={{ width: `${(priorityCounts.M / totalItems) * 100}%`, background: AP_COLORS.M.fill }} />
                    )}
                    {priorityCounts.L > 0 && (
                      <div style={{ width: `${(priorityCounts.L / totalItems) * 100}%`, background: AP_COLORS.L.fill }} />
                    )}
                  </div>
                )}
              </div>

              {/* By Status */}
              <div>
                <div style={{ fontSize: 10, color: "#666", marginBottom: 3 }}>By Status</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <span style={S.badge("#E8F4FD", "#0078d4")}>Open: {statusCounts.open || 0}</span>
                  <span style={S.badge("#FFF4CE", "#856404")}>In Progress: {statusCounts.in_progress || 0}</span>
                  <span style={S.badge("#D4EDDA", "#155724")}>Completed: {statusCounts.completed || 0}</span>
                  <span style={S.badge("#CCE5FF", "#004085")}>Verified: {statusCounts.verified || 0}</span>
                </div>
              </div>
            </>
          )}

          {/* ============================================================= */}
          {/* 4. VSM PERFORMANCE SUMMARY */}
          {/* ============================================================= */}
          {metrics && project && (
            <>
              <div style={S.sectionTitle}>VSM Performance Summary</div>
              <div style={{ fontSize: 11, color: "#555", marginBottom: 6 }}>
                Project: <strong>{project.name}</strong>
              </div>

              {/* Key metrics */}
              <div style={{ background: "#fafafa", border: "1px solid #eee", borderRadius: 4, padding: 6, marginBottom: 8 }}>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>Lead Time</span>
                  <span style={S.metricValue}>{fmtDuration(metrics.leadTime)}</span>
                </div>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>Processing Time</span>
                  <span style={S.metricValue}>{fmtDuration(metrics.processingTime)}</span>
                </div>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>PCE</span>
                  <span style={{ ...S.metricValue, color: metrics.pce > 0.25 ? "#107c10" : "#d13438" }}>
                    {fmtPct(metrics.pce)}
                  </span>
                </div>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>Takt Time</span>
                  <span style={S.metricValue}>{metrics.taktTime > 0 ? fmtDuration(metrics.taktTime) : "N/A"}</span>
                </div>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>Cumulative Yield</span>
                  <span style={S.metricValue}>{fmtPct(metrics.cumulativeYield)}</span>
                </div>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>Total WIP</span>
                  <span style={S.metricValue}>{metrics.totalWip}</span>
                </div>
                <div style={S.metricRow}>
                  <span style={S.metricLabel}>Inventory Turns</span>
                  <span style={S.metricValue}>{metrics.inventoryTurns > 0 ? metrics.inventoryTurns.toFixed(1) : "N/A"}</span>
                </div>
              </div>

              {/* Utilization bars */}
              {activityCenters.length > 0 && (
                <>
                  <div style={{ fontSize: 10, color: "#666", marginBottom: 4 }}>Utilization by Center</div>
                  {activityCenters
                    .filter((c) => c.lineType === "in_line" && metrics.centerMetrics[c.id])
                    .map((c) => {
                      const cm = metrics.centerMetrics[c.id];
                      const pctVal = Math.min(cm.utilization * 100, 150);
                      return (
                        <div key={c.id} style={S.row}>
                          <div style={S.label} title={c.label}>{c.label}</div>
                          <div style={S.barBg}>
                            <div style={S.bar(pctVal, utilizationColor(cm.utilization))} />
                          </div>
                          <div style={{ fontSize: 10, width: 40, textAlign: "right" as const }}>
                            {fmtPct(cm.utilization)}
                          </div>
                          {cm.isBottleneck && (
                            <span style={{ fontSize: 9, color: "#d13438", fontWeight: 700 }}>BN</span>
                          )}
                        </div>
                      );
                    })}
                </>
              )}
            </>
          )}

          {/* ============================================================= */}
          {/* 5. FMEA-VSM CROSS-LINKS */}
          {/* ============================================================= */}
          {project && (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div style={S.sectionTitle}>FMEA-VSM Cross-Links</div>
                <Button
                  appearance="subtle"
                  size="small"
                  onClick={() => setShowCrossLinkPanel(!showCrossLinkPanel)}
                >
                  {showCrossLinkPanel ? "Hide" : "Manage Links"}
                </Button>
              </div>

              {showCrossLinkPanel && (
                <div style={{ marginBottom: 8 }}>
                  <CrossLinkPanel onClose={() => setShowCrossLinkPanel(false)} />
                </div>
              )}

              {crossLinks.length === 0 && enrichedItems.length === 0 && (
                <div style={{ fontSize: 11, color: "#999", padding: "4px 0" }}>
                  No FMEA items to link. Create FMEA items and set linkedVsmProcessId to connect them.
                </div>
              )}

              {crossLinks.length === 0 && enrichedItems.length > 0 && (
                <div style={{ fontSize: 11, color: "#856404", background: "#FFF3CD", padding: 6, borderRadius: 4, marginBottom: 6 }}>
                  No cross-links found. Set the <code>linkedVsmProcessId</code> field on FMEA items to
                  link them to VSM process steps.
                </div>
              )}

              {crossLinks.length > 0 && (
                <div style={{ marginBottom: 8 }}>
                  <div style={{ fontSize: 10, color: "#666", marginBottom: 3 }}>Linked Centers</div>
                  <table style={S.table}>
                    <thead>
                      <tr>
                        <th style={S.th}>VSM Center</th>
                        <th style={{ ...S.th, textAlign: "center" }}>FMEA Items</th>
                        <th style={{ ...S.th, textAlign: "center" }}>Highest RPN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {crossLinks.map((cl) => (
                        <tr key={cl.centerId}>
                          <td style={S.td}>{cl.centerLabel}</td>
                          <td style={{ ...S.td, textAlign: "center" }}>{cl.itemCount}</td>
                          <td style={{
                            ...S.td, textAlign: "center", fontWeight: 600,
                            color: rpnFontColor(cl.highestRpn), background: rpnColor(cl.highestRpn),
                          }}>
                            {cl.highestRpn}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {unlinkedCenters.length > 0 && enrichedItems.length > 0 && (
                <div>
                  <div style={{ fontSize: 10, color: "#666", marginBottom: 3 }}>
                    Unlinked Centers (no FMEA coverage)
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                    {unlinkedCenters.map((c) => (
                      <span key={c.id} style={S.gapBadge}>{c.label}</span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
