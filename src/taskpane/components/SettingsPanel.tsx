import React from "react";
import { Button } from "@fluentui/react-components";
import { ExcelService } from "../services/ExcelService";

export function SettingsPanel() {
  const handleTestConnection = async () => {
    try {
      const sheetName = "PharmFMEA_Test";
      await ExcelService.createWorksheet(sheetName);
      await ExcelService.writeToCell(sheetName, "A1", "PharmFMEA-VSM Connection Test");
      await ExcelService.writeToCell(sheetName, "A2", `Timestamp: ${new Date().toISOString()}`);
      await ExcelService.writeToCell(sheetName, "A3", "Status: Connected Successfully");
      await ExcelService.formatRange(sheetName, "A1", {
        bold: true,
        color: "#0078d4",
        fontSize: 14,
      });
      alert("Connection test successful! Check the 'PharmFMEA_Test' worksheet.");
    } catch (error) {
      alert(`Connection test failed: ${error}`);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>
          Settings
        </h2>
        <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
          Configure add-in preferences and test Excel connectivity.
        </p>
      </div>

      <div
        style={{
          padding: 12,
          background: "#fff",
          borderRadius: 6,
          border: "1px solid #e0e0e0",
          marginBottom: 12,
        }}
      >
        <h3 style={{ fontSize: 13, fontWeight: 600, margin: "0 0 8px 0" }}>
          Excel Connection
        </h3>
        <Button appearance="secondary" onClick={handleTestConnection} style={{ width: "100%" }}>
          Test Excel Connection
        </Button>
      </div>

      <div
        style={{
          padding: 12,
          background: "#fff",
          borderRadius: 6,
          border: "1px solid #e0e0e0",
        }}
      >
        <h3 style={{ fontSize: 13, fontWeight: 600, margin: "0 0 8px 0" }}>
          About
        </h3>
        <p style={{ fontSize: 12, color: "#666", margin: 0, lineHeight: 1.5 }}>
          <strong>PharmFMEA-VSM</strong> v1.0.0
          <br />
          Excel Add-in for Pharmaceutical FMEA & Value Stream Mapping
          <br />
          <br />
          Inspired by eVSM. Supports Drug Product, Drug Substance, Cell & Gene
          Therapy, and enabling function workflows.
        </p>
      </div>
    </div>
  );
}
