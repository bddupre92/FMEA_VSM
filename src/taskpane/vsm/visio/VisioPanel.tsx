/**
 * VisioPanel — UI for Visio VSDX export and import.
 *
 * Provides:
 *   - Export current VSM project to downloadable .vsdx file
 *   - Import shapes from an uploaded .vsdx file
 *   - All shape data (process times, yields, calculated metrics) embedded as
 *     Visio Shape Data properties (visible in Visio's "Shape Data" window)
 *   - No Visio license needed for export (VSDX is open format)
 *   - Users can edit the diagram in Visio desktop, then re-import
 */

import React, { useState, useCallback, useRef } from "react";
import { Button } from "@fluentui/react-components";
import { VsmProject, VsmMetrics } from "../types";
import { exportToVsdx, downloadVsdx, importFromVsdx } from "./VisioService";
import { visioToCanvas } from "./VisioTypes";

interface VisioPanelProps {
  project: VsmProject;
  metrics?: VsmMetrics;
  onProjectUpdate: (project: Partial<VsmProject>) => void;
}

export const VisioPanel: React.FC<VisioPanelProps> = ({
  project,
  metrics,
  onProjectUpdate,
}) => {
  const [exportStatus, setExportStatus] = useState<"idle" | "exporting" | "success" | "error">("idle");
  const [importStatus, setImportStatus] = useState<"idle" | "importing" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ─── Export to VSDX ─────────────────────────────────────────────────
  const handleExport = useCallback(async () => {
    setError("");
    setMessage("");
    setExportStatus("exporting");

    try {
      const blob = await exportToVsdx(project, metrics || undefined);
      downloadVsdx(blob, project.name);
      setExportStatus("success");
      setMessage(
        `Exported ${project.centers.length} shapes and ${project.connections.length} connections to VSDX.`
      );
    } catch (err) {
      setExportStatus("error");
      setError(err instanceof Error ? err.message : "Export failed");
    }
  }, [project, metrics]);

  // ─── Import from VSDX ──────────────────────────────────────────────
  const handleImportClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setError("");
      setMessage("");
      setImportStatus("importing");

      try {
        const result = await importFromVsdx(file);

        if (result.shapes.length === 0) {
          setImportStatus("error");
          setError("No shapes found in the VSDX file.");
          return;
        }

        // Convert Visio shapes to partial center updates
        // For now, update positions and text from the Visio shapes
        let updatedCount = 0;
        const updatedCenters = project.centers.map((center) => {
          // Try to match by PharmFMEA ID in shape data
          const match = result.shapes.find((s) =>
            s.dataItems.some(
              (d) => d.label === "PharmFMEA ID" && d.value === center.id
            )
          );
          if (!match) return center;

          const { x, y, w, h } = visioToCanvas(
            match.geometry.pinX,
            match.geometry.pinY,
            match.geometry.width,
            match.geometry.height
          );

          updatedCount++;
          return {
            ...center,
            label: match.text || center.label,
            position: { x, y },
            size: { width: w, height: h },
          };
        });

        onProjectUpdate({ centers: updatedCenters as VsmProject["centers"] });
        setImportStatus("success");
        setMessage(
          `Imported ${result.shapes.length} shapes from VSDX. ${updatedCount} existing shapes updated.`
        );
      } catch (err) {
        setImportStatus("error");
        setError(err instanceof Error ? err.message : "Import failed");
      }

      // Reset file input so the same file can be re-selected
      if (fileInputRef.current) fileInputRef.current.value = "";
    },
    [project, onProjectUpdate]
  );

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <div style={{ padding: 12, fontSize: 12 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          marginBottom: 12,
          paddingBottom: 8,
          borderBottom: "1px solid #e0e0e0",
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 13 }}>
          Visio Integration
        </span>
        <span
          style={{
            fontSize: 10,
            padding: "2px 6px",
            borderRadius: 10,
            background: "#EFF6FF",
            color: "#1E40AF",
          }}
        >
          VSDX Export/Import
        </span>
      </div>

      <p style={{ margin: "0 0 12px", color: "#555" }}>
        Export your VSM to a Visio file (.vsdx) for editing in Microsoft Visio,
        or import shape updates from a Visio file back into PharmFMEA-VSM.
      </p>

      {/* Export Section */}
      <div
        style={{
          padding: 10,
          marginBottom: 10,
          background: "#F8FAFC",
          borderRadius: 6,
          border: "1px solid #E2E8F0",
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 6 }}>
          Export to Visio
        </div>
        <p style={{ margin: "0 0 8px", fontSize: 11, color: "#666" }}>
          Downloads a .vsdx file with all {project.centers.length} shapes and
          their data properties. Open it in Visio Professional to use the full
          VSM stencil experience. Shape Data includes all process times, yields,
          and calculated metrics (OEE, utilization, bottleneck status).
        </p>
        <Button
          appearance="primary"
          size="small"
          onClick={handleExport}
          disabled={exportStatus === "exporting" || project.centers.length === 0}
        >
          {exportStatus === "exporting" ? "Exporting..." : "Export VSDX"}
        </Button>
      </div>

      {/* Import Section */}
      <div
        style={{
          padding: 10,
          marginBottom: 10,
          background: "#F8FAFC",
          borderRadius: 6,
          border: "1px solid #E2E8F0",
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 6 }}>
          Import from Visio
        </div>
        <p style={{ margin: "0 0 8px", fontSize: 11, color: "#666" }}>
          Upload a .vsdx file to update shape positions, labels, and data.
          Shapes are matched by their embedded PharmFMEA ID. Edit your diagram
          layout in Visio, then re-import to update the canvas.
        </p>
        <Button
          appearance="outline"
          size="small"
          onClick={handleImportClick}
          disabled={importStatus === "importing"}
        >
          {importStatus === "importing" ? "Importing..." : "Import VSDX"}
        </Button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".vsdx"
          style={{ display: "none" }}
          onChange={handleFileSelected}
        />
      </div>

      {/* Data flow info */}
      <div
        style={{
          padding: 8,
          background: "#FFFBEB",
          borderRadius: 4,
          border: "1px solid #FCD34D",
          fontSize: 10,
          color: "#92400E",
          marginBottom: 10,
        }}
      >
        <strong>How it works:</strong>
        <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
          <li>
            <strong>Export:</strong> Creates a .vsdx with shapes positioned to
            match your canvas. All variable values and calculated metrics are
            stored as Shape Data properties.
          </li>
          <li>
            <strong>Edit in Visio:</strong> Open the .vsdx in Visio Professional
            to rearrange shapes, use VSM stencils, add connectors, and customize
            the layout.
          </li>
          <li>
            <strong>Import:</strong> Upload the edited .vsdx back. Positions and
            labels are updated while PharmFMEA-VSM keeps the calculation engine.
          </li>
          <li>
            No Visio license needed for export — .vsdx is an open file format.
          </li>
        </ul>
      </div>

      {/* Requirements note */}
      <div
        style={{
          padding: 8,
          background: "#F0F4FF",
          borderRadius: 4,
          border: "1px solid #C7D2FE",
          fontSize: 10,
          color: "#3730A3",
        }}
      >
        <strong>Requirements for full VSM experience:</strong>
        <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
          <li>
            Visio Professional (desktop) or Visio Plan 2 — includes built-in VSM
            stencils
          </li>
          <li>Visio Standard does not include VSM shapes</li>
          <li>
            Free viewers (Visio Web) can open the file but cannot edit
          </li>
        </ul>
      </div>

      {/* Status / Error display */}
      {message && !error && (
        <div
          style={{
            marginTop: 8,
            padding: 6,
            background: "#F0FDF4",
            borderRadius: 4,
            fontSize: 10,
            color: "#166534",
          }}
        >
          {message}
        </div>
      )}
      {error && (
        <div
          style={{
            marginTop: 8,
            padding: 6,
            background: "#FEF2F2",
            borderRadius: 4,
            fontSize: 10,
            color: "#991B1B",
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
};
