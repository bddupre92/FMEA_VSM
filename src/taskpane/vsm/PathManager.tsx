/**
 * PathManager — Manages VSM path definitions.
 *
 * A "path" is an ordered sequence of centers that defines the production flow
 * for calculation traversal. The SolveEngine walks the primary path to calculate
 * lead time, PCE, and other aggregate metrics.
 *
 * Features:
 *   - List existing paths
 *   - Add/remove centers from a path
 *   - Auto-detect path by tracing connections from Supplier → Customer
 *   - Create new paths for parallel flows
 */

import React, { useCallback } from "react";
import { Button } from "@fluentui/react-components";
import { v4 as uuidv4 } from "uuid";
import {
  VsmProject,
  VsmCenter,
  VsmPath,
  VsmConnection,
  CustomerSupplierCenter,
} from "./types";

interface Props {
  project: VsmProject;
  onUpdateProject: (updates: Partial<VsmProject>) => void;
}

/**
 * Auto-detect the primary path by walking connections from Supplier → Customer.
 * Uses a BFS/DFS starting from the supplier (or first center with no inbound connections).
 */
function autoDetectPath(
  centers: VsmCenter[],
  connections: VsmConnection[],
): string[] {
  if (centers.length === 0) return [];

  // Find the starting center: prefer a supplier, otherwise the center with no inbound connections
  const supplier = centers.find(
    (c) =>
      c.type === "customer_supplier" &&
      (c as CustomerSupplierCenter).role === "supplier",
  );

  // Build adjacency list
  const outgoing = new Map<string, string[]>();
  for (const conn of connections) {
    if (conn.connectionType === "material") {
      const existing = outgoing.get(conn.fromCenterId) || [];
      existing.push(conn.toCenterId);
      outgoing.set(conn.fromCenterId, existing);
    }
  }

  // Find centers with no incoming material connections
  const allIds = new Set(centers.map((c) => c.id));
  const hasIncoming = new Set(
    connections
      .filter((c) => c.connectionType === "material")
      .map((c) => c.toCenterId),
  );
  const roots = [...allIds].filter((id) => !hasIncoming.has(id));

  const startId = supplier?.id || roots[0] || centers[0].id;

  // BFS traversal following material flow connections
  const visited = new Set<string>();
  const path: string[] = [];
  const queue = [startId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    path.push(current);

    const nexts = outgoing.get(current) || [];
    for (const next of nexts) {
      if (!visited.has(next)) {
        queue.push(next);
      }
    }
  }

  return path;
}

export function PathManager({ project, onUpdateProject }: Props) {
  const primaryPath = project.paths[0];

  /** Auto-detect path from connections */
  const handleAutoDetect = useCallback(() => {
    const detectedIds = autoDetectPath(
      project.centers,
      project.connections,
    );

    const updatedPaths = project.paths.map((p, i) =>
      i === 0 ? { ...p, centerIds: detectedIds } : p,
    );

    onUpdateProject({ paths: updatedPaths });
  }, [project, onUpdateProject]);

  /** Clear the primary path */
  const handleClearPath = useCallback(() => {
    const updatedPaths = project.paths.map((p, i) =>
      i === 0 ? { ...p, centerIds: [] } : p,
    );
    onUpdateProject({ paths: updatedPaths });
  }, [project, onUpdateProject]);

  /** Remove a center from the primary path */
  const handleRemoveFromPath = useCallback(
    (centerId: string) => {
      const updatedPaths = project.paths.map((p, i) =>
        i === 0
          ? { ...p, centerIds: p.centerIds.filter((id) => id !== centerId) }
          : p,
      );
      onUpdateProject({ paths: updatedPaths });
    },
    [project, onUpdateProject],
  );

  /** Move a center up in the path order */
  const handleMoveUp = useCallback(
    (index: number) => {
      if (index <= 0 || !primaryPath) return;
      const newIds = [...primaryPath.centerIds];
      [newIds[index - 1], newIds[index]] = [newIds[index], newIds[index - 1]];
      const updatedPaths = project.paths.map((p, i) =>
        i === 0 ? { ...p, centerIds: newIds } : p,
      );
      onUpdateProject({ paths: updatedPaths });
    },
    [project, primaryPath, onUpdateProject],
  );

  /** Move a center down in the path order */
  const handleMoveDown = useCallback(
    (index: number) => {
      if (!primaryPath || index >= primaryPath.centerIds.length - 1) return;
      const newIds = [...primaryPath.centerIds];
      [newIds[index], newIds[index + 1]] = [newIds[index + 1], newIds[index]];
      const updatedPaths = project.paths.map((p, i) =>
        i === 0 ? { ...p, centerIds: newIds } : p,
      );
      onUpdateProject({ paths: updatedPaths });
    },
    [project, primaryPath, onUpdateProject],
  );

  return (
    <div style={{ padding: 8 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 8,
        }}
      >
        <h3 style={{ fontSize: 13, fontWeight: 600, margin: 0 }}>
          Path Manager
        </h3>
        <div style={{ display: "flex", gap: 4 }}>
          <Button appearance="outline" size="small" onClick={handleAutoDetect}>
            Auto-Detect
          </Button>
          <Button appearance="subtle" size="small" onClick={handleClearPath}>
            Clear
          </Button>
        </div>
      </div>

      <p style={{ fontSize: 11, color: "#666", margin: "0 0 8px 0" }}>
        The primary path defines the order of centers for lead time and PCE
        calculations. Click &quot;Auto-Detect&quot; to trace the path from your
        connections.
      </p>

      {/* Path info */}
      <div
        style={{
          padding: 6,
          marginBottom: 8,
          background: "#F0FFF4",
          borderRadius: 4,
          border: "1px solid #C6F6D5",
          fontSize: 10,
        }}
      >
        <span style={{ fontWeight: 600, color: "#22543D" }}>
          {primaryPath?.name || "Primary Path"}
        </span>
        <span style={{ color: "#276749" }}>
          {" "}
          • {primaryPath?.centerIds.length || 0} centers
        </span>
      </div>

      {/* Path center list */}
      {primaryPath && primaryPath.centerIds.length > 0 ? (
        <div>
          {primaryPath.centerIds.map((centerId, idx) => {
            const center = project.centers.find((c) => c.id === centerId);
            if (!center) return null;

            return (
              <div
                key={centerId}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                  padding: "4px 0",
                  borderBottom: "1px solid #f0f0f0",
                  fontSize: 10,
                }}
              >
                {/* Order number */}
                <span
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: "50%",
                    background: "#10B981",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 8,
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </span>

                {/* Center label */}
                <span style={{ flex: 1, fontWeight: 500 }}>
                  {center.label}
                </span>

                {/* Center type badge */}
                <span
                  style={{
                    fontSize: 8,
                    padding: "1px 4px",
                    borderRadius: 3,
                    background:
                      center.type === "activity"
                        ? "#DBEAFE"
                        : center.type === "inventory"
                          ? "#FEE2E2"
                          : "#FEF3C7",
                    color: "#333",
                  }}
                >
                  {center.type === "activity"
                    ? "ACT"
                    : center.type === "inventory"
                      ? "INV"
                      : center.type === "customer_supplier"
                        ? "C/S"
                        : center.type}
                </span>

                {/* Move up/down */}
                <span
                  onClick={() => handleMoveUp(idx)}
                  style={{
                    cursor: idx > 0 ? "pointer" : "default",
                    color: idx > 0 ? "#666" : "#ddd",
                    fontSize: 12,
                  }}
                >
                  ↑
                </span>
                <span
                  onClick={() => handleMoveDown(idx)}
                  style={{
                    cursor:
                      idx < primaryPath.centerIds.length - 1
                        ? "pointer"
                        : "default",
                    color:
                      idx < primaryPath.centerIds.length - 1
                        ? "#666"
                        : "#ddd",
                    fontSize: 12,
                  }}
                >
                  ↓
                </span>

                {/* Remove */}
                <span
                  onClick={() => handleRemoveFromPath(centerId)}
                  style={{
                    cursor: "pointer",
                    color: "#E53E3E",
                    fontWeight: 600,
                    fontSize: 12,
                  }}
                >
                  ×
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          style={{
            padding: 16,
            textAlign: "center",
            color: "#999",
            fontSize: 11,
            background: "#fafafa",
            borderRadius: 4,
            border: "1px solid #eee",
          }}
        >
          No centers in the path.
          <br />
          <span style={{ fontSize: 10, color: "#bbb" }}>
            Connect shapes with arrows, then click &quot;Auto-Detect&quot;.
          </span>
        </div>
      )}

      {/* Centers not in path */}
      {project.centers.length > 0 &&
        project.centers.some(
          (c) => !primaryPath?.centerIds.includes(c.id),
        ) && (
          <div style={{ marginTop: 12 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: "#888",
                marginBottom: 4,
              }}
            >
              Not in path:
            </div>
            {project.centers
              .filter((c) => !primaryPath?.centerIds.includes(c.id))
              .map((c) => (
                <div
                  key={c.id}
                  style={{
                    fontSize: 10,
                    padding: "2px 0",
                    color: "#999",
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>{c.label}</span>
                  <span style={{ fontSize: 8 }}>{c.type}</span>
                </div>
              ))}
          </div>
        )}
    </div>
  );
}
