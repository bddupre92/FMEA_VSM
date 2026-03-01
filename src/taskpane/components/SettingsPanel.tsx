/**
 * SettingsPanel — Comprehensive settings for the PharmFMEA-VSM add-in.
 *
 * Sections:
 *   1. Excel Connection — status indicator, test button, workbook info
 *   2. User Preferences — defaults for FMEA type, industry, auto-save, theme
 *   3. Data Management — export/import JSON, clear data, storage usage
 *   4. Compliance & Audit — version, timestamps, audit report placeholder
 *   5. About — tech stack, standards references
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import { Button, Select } from "@fluentui/react-components";
import { ExcelService } from "../services/ExcelService";
import { VsmStorageService } from "../vsm/VsmStorageService";
import { InstructionsPanel } from "./InstructionsPanel";

// ---------------------------------------------------------------------------
// Settings model
// ---------------------------------------------------------------------------

const SETTINGS_KEY = "pharmfmea_settings";

interface UserSettings {
  defaultFmeaType: "PFMEA" | "DFMEA";
  defaultIndustrySegment: string;
  autoSaveEnabled: boolean;
  themePreference: "auto" | "light";
}

const DEFAULT_SETTINGS: UserSettings = {
  defaultFmeaType: "PFMEA",
  defaultIndustrySegment: "drug_product",
  autoSaveEnabled: true,
  themePreference: "auto",
};

function loadSettings(): UserSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(s: UserSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const INDUSTRY_OPTIONS: { value: string; label: string }[] = [
  { value: "drug_product", label: "Drug Product" },
  { value: "drug_substance", label: "Drug Substance" },
  { value: "cell_gene_therapy", label: "Cell & Gene Therapy" },
  { value: "regulatory", label: "Regulatory" },
  { value: "clinical", label: "Clinical" },
  { value: "general", label: "General" },
];

function estimateStorageUsage(): { used: string; keys: number } {
  let total = 0;
  let count = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        total += key.length + (localStorage.getItem(key) || "").length;
        count++;
      }
    }
  } catch {
    /* ignore */
  }
  const bytes = total * 2; // JS strings are UTF-16
  if (bytes < 1024) return { used: `${bytes} B`, keys: count };
  if (bytes < 1024 * 1024) return { used: `${(bytes / 1024).toFixed(1)} KB`, keys: count };
  return { used: `${(bytes / (1024 * 1024)).toFixed(2)} MB`, keys: count };
}

function isInsideExcel(): boolean {
  try {
    return typeof Excel !== "undefined" && typeof Office !== "undefined";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Styles (inline, matching the rest of the app)
// ---------------------------------------------------------------------------

const sectionBox: React.CSSProperties = {
  padding: 12,
  background: "#fff",
  borderRadius: 6,
  border: "1px solid #e0e0e0",
  marginBottom: 12,
};

const sectionTitle: React.CSSProperties = {
  fontSize: 13,
  fontWeight: 600,
  margin: "0 0 8px 0",
};

const labelStyle: React.CSSProperties = {
  fontSize: 12,
  color: "#444",
  marginBottom: 2,
  display: "block",
};

const rowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  marginBottom: 8,
};

const smallText: React.CSSProperties = {
  fontSize: 11,
  color: "#888",
  lineHeight: 1.4,
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface SettingsPanelProps {
  showInstructions?: boolean;
}

export function SettingsPanel({ showInstructions: initialShowInstructions }: SettingsPanelProps = {}) {
  const [settings, setSettings] = useState<UserSettings>(loadSettings);
  const [excelConnected, setExcelConnected] = useState<boolean | null>(null);
  const [workbookName, setWorkbookName] = useState<string>("");
  const [testStatus, setTestStatus] = useState<"idle" | "testing" | "success" | "error">("idle");
  const [storageInfo, setStorageInfo] = useState(estimateStorageUsage);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showInstructions, setShowInstructions] = useState(initialShowInstructions ?? false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persist settings whenever they change
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Detect Excel on mount
  useEffect(() => {
    const inExcel = isInsideExcel();
    setExcelConnected(inExcel);
    if (inExcel) {
      (async () => {
        try {
          await Excel.run(async (ctx) => {
            const wb = ctx.workbook;
            wb.load("name");
            await ctx.sync();
            setWorkbookName(wb.name);
          });
        } catch {
          setWorkbookName("");
        }
      })();
    }
  }, []);

  // Refresh storage estimate on mount
  useEffect(() => {
    setStorageInfo(estimateStorageUsage());
  }, []);

  // --- Handlers ---

  const handleTestConnection = useCallback(async () => {
    setTestStatus("testing");
    try {
      const sheetName = "PharmFMEA_Test";
      await ExcelService.createWorksheet(sheetName);
      await ExcelService.writeToCell(sheetName, "A1", "PharmFMEA-VSM Connection Test");
      await ExcelService.writeToCell(sheetName, "A2", `Timestamp: ${new Date().toISOString()}`);
      await ExcelService.writeToCell(sheetName, "A3", "Status: Connected Successfully");
      await ExcelService.formatRange(sheetName, "A1", { bold: true, color: "#0078d4", fontSize: 14 });
      setTestStatus("success");
      setExcelConnected(true);
    } catch {
      setTestStatus("error");
    }
  }, []);

  const updateSetting = useCallback(
    <K extends keyof UserSettings>(key: K, value: UserSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  // Export all data as JSON
  const handleExport = useCallback(() => {
    const projects = VsmStorageService.listProjects();
    const vsmData = projects.map((p) => VsmStorageService.loadProject(p.id)).filter(Boolean);

    // Gather everything relevant from localStorage
    const exportPayload: Record<string, unknown> = {
      exportDate: new Date().toISOString(),
      version: "1.0.0",
      settings: loadSettings(),
      vsmProjects: vsmData,
      vsmIndex: projects,
    };

    // Include any FMEA-related localStorage keys
    const fmeaKeys: Record<string, unknown> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("fmea_") || key.startsWith("pharmfmea_"))) {
        try {
          fmeaKeys[key] = JSON.parse(localStorage.getItem(key) || "null");
        } catch {
          fmeaKeys[key] = localStorage.getItem(key);
        }
      }
    }
    exportPayload.fmeaData = fmeaKeys;

    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pharmfmea_vsm_export_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, []);

  // Import data from JSON
  const handleImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string);

        // Restore settings
        if (data.settings) {
          const merged = { ...DEFAULT_SETTINGS, ...data.settings };
          saveSettings(merged);
          setSettings(merged);
        }

        // Restore VSM projects
        if (Array.isArray(data.vsmProjects)) {
          for (const proj of data.vsmProjects) {
            if (proj && proj.id && proj.name && Array.isArray(proj.centers)) {
              VsmStorageService.saveProject(proj);
            }
          }
        }

        // Restore FMEA data (only allow known key prefixes)
        const ALLOWED_PREFIXES = ["fmea_", "pharmfmea_", "vsm_project_"];
        if (data.fmeaData && typeof data.fmeaData === "object") {
          for (const [key, val] of Object.entries(data.fmeaData)) {
            if (ALLOWED_PREFIXES.some((p) => key.startsWith(p))) {
              localStorage.setItem(key, typeof val === "string" ? val : JSON.stringify(val));
            }
          }
        }

        setStorageInfo(estimateStorageUsage());
        alert("Data imported successfully. Reload the page to see all changes.");
      } catch {
        alert("Import failed: file is not valid PharmFMEA-VSM JSON.");
      }
    };
    reader.readAsText(file);

    // Reset so the same file can be imported again
    e.target.value = "";
  }, []);

  // Clear all data
  const handleClearAll = useCallback(() => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    localStorage.clear();
    setSettings({ ...DEFAULT_SETTINGS });
    setStorageInfo(estimateStorageUsage());
    setConfirmClear(false);
    alert("All local data has been cleared.");
  }, [confirmClear]);

  // Audit report placeholder
  const handleAuditReport = useCallback(() => {
    const projects = VsmStorageService.listProjects();
    const report = [
      "=== PharmFMEA-VSM Audit Report ===",
      `Generated: ${new Date().toISOString()}`,
      `Version: 1.0.0`,
      "",
      `Total VSM Projects: ${projects.length}`,
      ...projects.map(
        (p) => `  - ${p.name} (${p.centerCount} centers, last updated ${p.updatedAt})`,
      ),
      "",
      `LocalStorage Keys: ${storageInfo.keys}`,
      `Storage Used: ${storageInfo.used}`,
      "",
      "Standards Applied:",
      "  - AIAG-VDA FMEA (Failure Mode & Effects Analysis)",
      "  - Lean Value Stream Mapping (Rother & Shook)",
      "  - eVSM QuickPharma variable model",
      "",
      "Note: A full compliance report would include FMEA revision history,",
      "action completion rates, RPN trend analysis, and VSM lead time metrics.",
    ].join("\n");

    const blob = new Blob([report], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit_report_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [storageInfo]);

  // --- Render ---

  const connectionDot = (connected: boolean | null) => {
    const color = connected === true ? "#38A169" : connected === false ? "#A0AEC0" : "#ECC94B";
    return (
      <span
        style={{
          display: "inline-block",
          width: 8,
          height: 8,
          borderRadius: "50%",
          background: color,
          marginRight: 6,
          verticalAlign: "middle",
        }}
      />
    );
  };

  // Show instructions panel if requested
  if (showInstructions) {
    return <InstructionsPanel onBack={() => setShowInstructions(false)} />;
  }

  return (
    <div>
      {/* Page heading */}
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 4px 0" }}>Settings</h2>
        <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
          Configure add-in preferences, manage data, and test Excel connectivity.
        </p>
      </div>

      {/* Instructions & Help button */}
      <div style={{ ...sectionBox, background: "#EBF8FF", borderColor: "#90CDF4" }}>
        <Button
          appearance="primary"
          onClick={() => setShowInstructions(true)}
          style={{ width: "100%" }}
        >
          Instructions & Help
        </Button>
        <div style={{ ...smallText, marginTop: 4, textAlign: "center" }}>
          Learn how to use FMEA, VSM, Push/Pull sync, and deployment options.
        </div>
      </div>

      {/* Hidden file input for import */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={handleFileSelected}
      />

      {/* ================================================================== */}
      {/* 1. Excel Connection */}
      {/* ================================================================== */}
      <div style={sectionBox}>
        <h3 style={sectionTitle}>Excel Connection</h3>

        <div style={{ ...rowStyle, marginBottom: 6 }}>
          <span style={{ fontSize: 12, color: "#444" }}>
            {connectionDot(excelConnected)}
            {excelConnected === true
              ? "Connected to Excel"
              : excelConnected === false
                ? "Browser-only mode"
                : "Detecting..."}
          </span>
        </div>

        {workbookName && (
          <div style={{ ...smallText, marginBottom: 8 }}>Workbook: {workbookName}</div>
        )}

        <Button
          appearance="secondary"
          onClick={handleTestConnection}
          disabled={testStatus === "testing"}
          style={{ width: "100%" }}
        >
          {testStatus === "testing"
            ? "Testing..."
            : testStatus === "success"
              ? "Connected"
              : testStatus === "error"
                ? "Retry Connection Test"
                : "Test Excel Connection"}
        </Button>

        {testStatus === "success" && (
          <div style={{ fontSize: 11, color: "#38A169", marginTop: 4 }}>
            Connection verified. Check the "PharmFMEA_Test" worksheet.
          </div>
        )}
        {testStatus === "error" && (
          <div style={{ fontSize: 11, color: "#E53E3E", marginTop: 4 }}>
            Could not connect. Open this add-in inside Excel to enable full functionality.
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* 2. User Preferences */}
      {/* ================================================================== */}
      <div style={sectionBox}>
        <h3 style={sectionTitle}>User Preferences</h3>

        {/* Default FMEA Type */}
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Default FMEA Type</label>
          <Select
            value={settings.defaultFmeaType}
            onChange={(_e, data) =>
              updateSetting("defaultFmeaType", data.value as "PFMEA" | "DFMEA")
            }
            style={{ width: "100%" }}
          >
            <option value="PFMEA">PFMEA (Process)</option>
            <option value="DFMEA">DFMEA (Design)</option>
          </Select>
        </div>

        {/* Default Industry Segment */}
        <div style={{ marginBottom: 10 }}>
          <label style={labelStyle}>Default Industry Segment</label>
          <Select
            value={settings.defaultIndustrySegment}
            onChange={(_e, data) => updateSetting("defaultIndustrySegment", data.value)}
            style={{ width: "100%" }}
          >
            {INDUSTRY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>

        {/* Auto-save toggle */}
        <div style={rowStyle}>
          <span style={{ fontSize: 12, color: "#444" }}>Auto-save</span>
          <button
            onClick={() => updateSetting("autoSaveEnabled", !settings.autoSaveEnabled)}
            style={{
              width: 40,
              height: 22,
              borderRadius: 11,
              border: "none",
              background: settings.autoSaveEnabled ? "#0078d4" : "#ccc",
              position: "relative",
              cursor: "pointer",
              transition: "background 0.2s",
            }}
          >
            <span
              style={{
                position: "absolute",
                top: 2,
                left: settings.autoSaveEnabled ? 20 : 2,
                width: 18,
                height: 18,
                borderRadius: "50%",
                background: "#fff",
                transition: "left 0.2s",
                boxShadow: "0 1px 2px rgba(0,0,0,0.2)",
              }}
            />
          </button>
        </div>

        {/* Theme preference */}
        <div style={{ marginBottom: 0 }}>
          <label style={labelStyle}>Theme</label>
          <Select
            value={settings.themePreference}
            onChange={(_e, data) =>
              updateSetting("themePreference", data.value as "auto" | "light")
            }
            style={{ width: "100%" }}
          >
            <option value="auto">Auto (System)</option>
            <option value="light">Light</option>
          </Select>
        </div>
      </div>

      {/* ================================================================== */}
      {/* 3. Data Management */}
      {/* ================================================================== */}
      <div style={sectionBox}>
        <h3 style={sectionTitle}>Data Management</h3>

        <div style={{ ...smallText, marginBottom: 8 }}>
          Storage used: <strong>{storageInfo.used}</strong> ({storageInfo.keys} keys)
        </div>

        <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
          <Button appearance="secondary" onClick={handleExport} style={{ flex: 1 }}>
            Export All Data
          </Button>
          <Button appearance="secondary" onClick={handleImport} style={{ flex: 1 }}>
            Import Data
          </Button>
        </div>

        <Button
          appearance="secondary"
          onClick={handleClearAll}
          style={{
            width: "100%",
            color: confirmClear ? "#fff" : "#C53030",
            borderColor: "#C53030",
            background: confirmClear ? "#C53030" : "transparent",
          }}
        >
          {confirmClear ? "Click again to confirm" : "Clear All Data"}
        </Button>

        {confirmClear && (
          <div style={{ fontSize: 11, color: "#C53030", marginTop: 4 }}>
            This will permanently delete all saved projects and settings.{" "}
            <span
              onClick={() => setConfirmClear(false)}
              style={{ textDecoration: "underline", cursor: "pointer" }}
            >
              Cancel
            </span>
          </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* 4. Compliance & Audit */}
      {/* ================================================================== */}
      <div style={sectionBox}>
        <h3 style={sectionTitle}>Compliance & Audit</h3>

        <div style={{ fontSize: 12, color: "#444", lineHeight: 1.6, marginBottom: 8 }}>
          <div>
            <strong>Version:</strong> 1.0.0
          </div>
          <div>
            <strong>VSM Projects:</strong> {VsmStorageService.listProjects().length}
          </div>
          {VsmStorageService.listProjects().length > 0 && (
            <div>
              <strong>Last VSM Update:</strong>{" "}
              {new Date(
                VsmStorageService.listProjects().sort(
                  (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
                )[0].updatedAt,
              ).toLocaleDateString()}
            </div>
          )}
        </div>

        <Button appearance="secondary" onClick={handleAuditReport} style={{ width: "100%" }}>
          Generate Audit Report
        </Button>
        <div style={{ ...smallText, marginTop: 4 }}>
          Downloads a text summary of projects, storage, and standards applied.
        </div>
      </div>

      {/* ================================================================== */}
      {/* 5. About */}
      {/* ================================================================== */}
      <div style={sectionBox}>
        <h3 style={sectionTitle}>About</h3>
        <p style={{ fontSize: 12, color: "#444", margin: 0, lineHeight: 1.6 }}>
          <strong>PharmFMEA-VSM</strong> v1.0.0
          <br />
          Excel Add-in for Pharmaceutical FMEA & Value Stream Mapping
        </p>
        <div
          style={{
            marginTop: 8,
            fontSize: 11,
            color: "#666",
            lineHeight: 1.6,
          }}
        >
          <div>
            <strong>Built with:</strong> React, Konva, Fluent UI, Office.js
          </div>
          <div style={{ marginTop: 4 }}>
            <strong>Standards:</strong>
          </div>
          <ul style={{ margin: "2px 0 0 16px", padding: 0 }}>
            <li>AIAG-VDA FMEA Handbook (1st Edition, 2019)</li>
            <li>Lean Value Stream Mapping (Rother & Shook)</li>
            <li>eVSM QuickPharma variable model</li>
          </ul>
        </div>
        <div
          style={{
            marginTop: 8,
            fontSize: 11,
            color: "#666",
            lineHeight: 1.6,
          }}
        >
          Supports Drug Product, Drug Substance, Cell & Gene Therapy, and enabling function
          (Regulatory, Clinical) workflows.
        </div>
      </div>
    </div>
  );
}
