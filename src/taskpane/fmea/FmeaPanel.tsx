import React from "react";
import { Button } from "@fluentui/react-components";
import { ExcelService } from "../services/ExcelService";

export function FmeaPanel() {
  const handleNewFmea = async () => {
    try {
      await ExcelService.createWorksheet("FMEA_New");
      await ExcelService.writeToCell("FMEA_New", "A1", "PharmFMEA-VSM: New FMEA");
      await ExcelService.writeToCell("FMEA_New", "A2", "Project Name:");
      await ExcelService.writeToCell("FMEA_New", "A3", "FMEA Type:");
      await ExcelService.writeToCell("FMEA_New", "A4", "Date:");
      await ExcelService.writeToCell(
        "FMEA_New",
        "A4",
        new Date().toLocaleDateString()
      );
    } catch (error) {
      console.error("Error creating FMEA worksheet:", error);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
          Failure Mode & Effects Analysis
        </h2>
        <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
          Create and manage pharmaceutical FMEA worksheets with guided rating
          scales, RPN calculations, and action tracking.
        </p>
      </div>

      <Button appearance="primary" onClick={handleNewFmea} style={{ width: "100%", marginBottom: 8 }}>
        New FMEA
      </Button>

      <div
        style={{
          marginTop: 16,
          padding: 12,
          background: "#f0f6ff",
          borderRadius: 6,
          border: "1px solid #d0e2ff",
        }}
      >
        <p style={{ fontSize: 12, color: "#0050a0", margin: 0, lineHeight: 1.5 }}>
          <strong>Coming in Phase 2:</strong> Template wizard, pharma-specific
          rating scales (Severity, Occurrence, Detection), auto-calculated RPN,
          conditional formatting, risk matrix visualization, and action tracking.
        </p>
      </div>
    </div>
  );
}
