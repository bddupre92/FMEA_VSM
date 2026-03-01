/**
 * ActionTracker — Filtered view of FMEA items that have actions assigned.
 *
 * Groups items by status (Overdue, Open, In Progress, Completed, Verified).
 * Overdue items are highlighted with a red accent. Each item shows RPN, action
 * priority badge, responsible party, and target date.
 */

import React, { useMemo, useState } from "react";
import { FmeaItem, ActionStatus, ActionPriority } from "./types";
import { AP_COLORS } from "./constants";

interface Props {
  items: Partial<FmeaItem>[];
}

/** Display order and labels for action status groups */
const STATUS_GROUPS: { status: ActionStatus; label: string; emptyLabel: string }[] = [
  { status: "overdue", label: "Overdue", emptyLabel: "No overdue actions" },
  { status: "open", label: "Open", emptyLabel: "No open actions" },
  { status: "in_progress", label: "In Progress", emptyLabel: "No actions in progress" },
  { status: "completed", label: "Completed", emptyLabel: "No completed actions" },
  { status: "verified", label: "Verified", emptyLabel: "No verified actions" },
];

/** Color config for each status group header */
const STATUS_COLORS: Record<ActionStatus, { bg: string; border: string; text: string }> = {
  overdue: { bg: "#FFF5F5", border: "#FC8181", text: "#C53030" },
  open: { bg: "#FFF8E1", border: "#F6AD55", text: "#C05621" },
  in_progress: { bg: "#EBF8FF", border: "#63B3ED", text: "#2B6CB0" },
  completed: { bg: "#F0FFF4", border: "#68D391", text: "#276749" },
  verified: { bg: "#F0FFF4", border: "#48BB78", text: "#22543D" },
};

/** Action Priority badge */
function APBadge({ ap }: { ap?: ActionPriority }) {
  if (!ap) return null;
  const colors = AP_COLORS[ap] || AP_COLORS.L;
  return (
    <span
      style={{
        display: "inline-block",
        padding: "1px 6px",
        borderRadius: 3,
        fontSize: 10,
        fontWeight: 700,
        background: colors.fill,
        color: colors.font,
        marginRight: 4,
      }}
    >
      {ap}
    </span>
  );
}

export function ActionTracker({ items }: Props) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<ActionStatus>>(
    new Set(["completed", "verified"])
  );

  /** Filter items that have actions and group by status */
  const grouped = useMemo(() => {
    const groups: Record<ActionStatus, Partial<FmeaItem>[]> = {
      overdue: [],
      open: [],
      in_progress: [],
      completed: [],
      verified: [],
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    items.forEach((item) => {
      // Only include items that have recommended actions
      if (!item.recommendedActions?.trim()) return;

      let status: ActionStatus = (item.status as ActionStatus) || "open";

      // Auto-detect overdue: has a target date in the past and isn't completed/verified
      if (
        item.targetDate &&
        status !== "completed" &&
        status !== "verified"
      ) {
        const target = new Date(item.targetDate);
        if (target < today) {
          status = "overdue";
        }
      }

      if (groups[status]) {
        groups[status].push(item);
      } else {
        groups.open.push(item);
      }
    });

    // Sort overdue by target date (oldest first), others by RPN (highest first)
    groups.overdue.sort((a, b) => {
      const dateA = a.targetDate ? new Date(a.targetDate).getTime() : 0;
      const dateB = b.targetDate ? new Date(b.targetDate).getTime() : 0;
      return dateA - dateB;
    });

    ["open", "in_progress"].forEach((key) => {
      groups[key as ActionStatus].sort((a, b) => (b.rpn || 0) - (a.rpn || 0));
    });

    return groups;
  }, [items]);

  /** Count total actionable items */
  const totalActions = Object.values(grouped).reduce((sum, g) => sum + g.length, 0);

  const toggleGroup = (status: ActionStatus) => {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  };

  /** Format date for display */
  const formatDate = (dateStr?: string): string => {
    if (!dateStr) return "—";
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  /** Calculate days overdue */
  const daysOverdue = (dateStr?: string): number => {
    if (!dateStr) return 0;
    const target = new Date(dateStr);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    target.setHours(0, 0, 0, 0);
    const diff = today.getTime() - target.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  return (
    <div>
      <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 4px 0" }}>
        Action Tracker
      </h3>
      <p style={{ fontSize: 11, color: "#666", margin: "0 0 12px 0" }}>
        {totalActions} action{totalActions !== 1 ? "s" : ""} tracked
        {grouped.overdue.length > 0 && (
          <span style={{ color: "#C53030", fontWeight: 600 }}>
            {" "}— {grouped.overdue.length} overdue
          </span>
        )}
      </p>

      {totalActions === 0 ? (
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
          No actions found. Add recommended actions to FMEA items to track them here.
        </div>
      ) : (
        STATUS_GROUPS.map(({ status, label }) => {
          const groupItems = grouped[status];
          if (groupItems.length === 0) return null;
          const isCollapsed = collapsedGroups.has(status);
          const colors = STATUS_COLORS[status];

          return (
            <div key={status} style={{ marginBottom: 10 }}>
              {/* Group header — clickable to collapse/expand */}
              <div
                onClick={() => toggleGroup(status)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "6px 8px",
                  background: colors.bg,
                  borderLeft: `3px solid ${colors.border}`,
                  borderRadius: "0 4px 4px 0",
                  cursor: "pointer",
                  userSelect: "none",
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 600, color: colors.text }}>
                  {isCollapsed ? "▸" : "▾"} {label}
                </span>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: colors.text,
                    background: `${colors.border}33`,
                    padding: "1px 8px",
                    borderRadius: 10,
                  }}
                >
                  {groupItems.length}
                </span>
              </div>

              {/* Group items */}
              {!isCollapsed && (
                <div style={{ padding: "4px 0 0 6px" }}>
                  {groupItems.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      style={{
                        padding: "8px 8px",
                        marginBottom: 4,
                        background: "#fff",
                        border: "1px solid #eee",
                        borderRadius: 4,
                        fontSize: 12,
                      }}
                    >
                      {/* Row 1: Failure mode + badges */}
                      <div style={{ display: "flex", alignItems: "center", marginBottom: 4 }}>
                        <APBadge ap={item.actionPriority} />
                        {item.rpn != null && (
                          <span
                            style={{
                              fontSize: 10,
                              color: item.rpn > 150 ? "#C53030" : item.rpn > 50 ? "#C05621" : "#276749",
                              fontWeight: 600,
                              marginRight: 6,
                            }}
                          >
                            RPN {item.rpn}
                          </span>
                        )}
                        <span
                          style={{
                            flex: 1,
                            fontWeight: 500,
                            color: "#333",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {item.potentialFailureMode || "—"}
                        </span>
                      </div>

                      {/* Row 2: Item function */}
                      <div style={{ fontSize: 11, color: "#888", marginBottom: 4 }}>
                        {item.itemFunction || ""}
                      </div>

                      {/* Row 3: Recommended action */}
                      <div style={{ fontSize: 11, color: "#555", marginBottom: 6, lineHeight: 1.4 }}>
                        {item.recommendedActions}
                      </div>

                      {/* Row 4: Meta — responsible + target date */}
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontSize: 10,
                          color: "#999",
                        }}
                      >
                        <span>{item.responsible || "Unassigned"}</span>
                        <span
                          style={{
                            color: status === "overdue" ? "#C53030" : "#999",
                            fontWeight: status === "overdue" ? 600 : 400,
                          }}
                        >
                          {status === "overdue" && item.targetDate
                            ? `${daysOverdue(item.targetDate)}d overdue`
                            : formatDate(item.targetDate)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
