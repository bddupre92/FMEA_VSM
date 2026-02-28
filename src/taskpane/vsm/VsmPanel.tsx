import React from "react";
import { Button } from "@fluentui/react-components";
import { ExcelService } from "../services/ExcelService";

export function VsmPanel() {
  const handleNewVsm = async () => {
    try {
      await ExcelService.createWorksheet("VSM_New_Data");
      await ExcelService.writeToCell("VSM_New_Data", "A1", "Process Step");
      await ExcelService.writeToCell("VSM_New_Data", "B1", "Type");
      await ExcelService.writeToCell("VSM_New_Data", "C1", "Cycle Time (min)");
      await ExcelService.writeToCell("VSM_New_Data", "D1", "Pre (min)");
      await ExcelService.writeToCell("VSM_New_Data", "E1", "Post (min)");
      await ExcelService.writeToCell("VSM_New_Data", "F1", "CIP (min)");
      await ExcelService.writeToCell("VSM_New_Data", "G1", "SIP (min)");
      await ExcelService.writeToCell("VSM_New_Data", "H1", "Equipment Time (min)");
      await ExcelService.writeToCell("VSM_New_Data", "I1", "Yield (%)");
      await ExcelService.writeToCell("VSM_New_Data", "J1", "Batch Size");
    } catch (error) {
      console.error("Error creating VSM worksheet:", error);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
          Value Stream Mapping
        </h2>
        <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
          Create interactive value stream maps with pharma-specific activity
          types, CIP/SIP tracking, and automated lean calculations.
        </p>
      </div>

      <Button appearance="primary" onClick={handleNewVsm} style={{ width: "100%", marginBottom: 8 }}>
        New VSM
      </Button>

      <div
        style={{
          marginTop: 16,
          padding: 12,
          background: "#f0fff0",
          borderRadius: 6,
          border: "1px solid #d0e2d0",
        }}
      >
        <p style={{ fontSize: 12, color: "#005020", margin: 0, lineHeight: 1.5 }}>
          <strong>Coming in Phase 3:</strong> Interactive Konva canvas with
          drag-and-drop activity centers (In-Line/Off-Line), eVSM-inspired Solve
          engine, equipment time calculations (Pre + Process + Post + CIP + SIP),
          capacity/utilization analysis, and pharma VSM templates.
        </p>
      </div>
    </div>
  );
}
