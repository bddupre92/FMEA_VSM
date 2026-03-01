/**
 * App — Root shell for the PharmFMEA-VSM task pane.
 *
 * Handles:
 *   - Tab navigation (FMEA, VSM, Dashboard, Settings)
 *   - Excel connection status indicator in the header
 *   - Ribbon command messages (BroadcastChannel + localStorage fallback)
 *     so ribbon buttons can switch tabs and trigger wizards
 */

import React, { useState, useEffect, useCallback } from "react";
import { FmeaPanel } from "./fmea/FmeaPanel";
import { VsmPanel } from "./vsm/VsmPanel";
import { DashboardPanel } from "./integration/DashboardPanel";
import { SettingsPanel } from "./components/SettingsPanel";
import { ErrorBoundary } from "./components/ErrorBoundary";

export type TabId = "fmea" | "vsm" | "dashboard" | "settings";

interface Tab {
  id: TabId;
  label: string;
}

const tabs: Tab[] = [
  { id: "fmea", label: "FMEA" },
  { id: "vsm", label: "VSM" },
  { id: "dashboard", label: "Dashboard" },
  { id: "settings", label: "Settings" },
];

// ---------------------------------------------------------------------------
// Ribbon command message types (mirrors commands.ts protocol)
// ---------------------------------------------------------------------------

type RibbonCommand = "new-fmea" | "new-vsm" | "dashboard" | "refresh" | "help";

interface RibbonMessage {
  type: "ribbon-command";
  command: RibbonCommand;
}

function parseRibbonMessage(raw: string): RibbonMessage | null {
  try {
    const msg = JSON.parse(raw);
    if (msg && msg.type === "ribbon-command" && typeof msg.command === "string") {
      return msg as RibbonMessage;
    }
  } catch {
    /* not valid JSON */
  }
  return null;
}

// ---------------------------------------------------------------------------
// Welcome sheet on first sideload
// ---------------------------------------------------------------------------

async function createWelcomeSheetIfFirstRun() {
  try {
    await Excel.run(async (context) => {
      const props = context.workbook.properties.custom;
      props.load("items");
      await context.sync();

      // Check if we've already created the welcome sheet
      const existing = props.items.find(
        (p: { key: string }) => p.key === "PharmFMEA_WelcomeDone",
      );
      if (existing) return;

      // Check if a "Welcome" sheet already exists
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();
      if (sheets.items.some((s) => s.name === "Welcome")) {
        props.add("PharmFMEA_WelcomeDone", "1");
        await context.sync();
        return;
      }

      // Create welcome sheet
      const ws = sheets.add("Welcome");
      ws.activate();

      // Title
      const titleRange = ws.getRange("B2");
      titleRange.values = [["PharmFMEA-VSM"]];
      titleRange.format.font.size = 18;
      titleRange.format.font.bold = true;
      titleRange.format.font.color = "#0078D4";

      // Subtitle
      const subtitleRange = ws.getRange("B3");
      subtitleRange.values = [["Pharmaceutical FMEA + Value Stream Mapping for Excel"]];
      subtitleRange.format.font.size = 11;
      subtitleRange.format.font.color = "#555555";

      // Instructions
      const instructions = [
        [""],
        ["Getting Started"],
        [""],
        ["1. Open the Task Pane using the ribbon tab above (PharmFMEA-VSM)."],
        ["2. Choose FMEA to create a risk analysis worksheet."],
        ["3. Choose VSM to create a value stream map with canvas visualization."],
        ["4. Use Push to send data from the task pane to Excel."],
        ["5. Use Pull to load data from Excel back into the task pane."],
        [""],
        ["Key Features"],
        [""],
        ["  FMEA: Severity, Occurrence, Detection ratings with auto-calculated RPN."],
        ["  VSM: Interactive canvas with drag-and-drop process steps."],
        ["  Dashboard: Cross-module analytics and summary views."],
        ["  Import Wizard: Summarize batch data into VSM time variables."],
        [""],
        ["Standards: AIAG-VDA FMEA, eVSM QuickPharma methodology, Lean VSM."],
        [""],
        ["You can safely delete this sheet at any time."],
      ];

      const dataRange = ws.getRange(`B4:B${4 + instructions.length - 1}`);
      dataRange.values = instructions;
      dataRange.format.font.size = 10;

      // Bold the section headers
      const headerRows = [5, 11];
      for (const row of headerRows) {
        const headerRange = ws.getRange(`B${row}`);
        headerRange.format.font.bold = true;
        headerRange.format.font.size = 12;
        headerRange.format.font.color = "#333333";
      }

      // Set column width
      ws.getRange("B:B").format.columnWidth = 450;

      // Mark as done
      props.add("PharmFMEA_WelcomeDone", "1");
      await context.sync();
    });
  } catch {
    // Silently fail — welcome sheet is not critical
  }
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("fmea");
  const [excelConnected, setExcelConnected] = useState<boolean | null>(null);
  const [showHelpInstructions, setShowHelpInstructions] = useState(false);

  // Detect Excel on mount + create welcome sheet on first run
  useEffect(() => {
    try {
      const connected = typeof Excel !== "undefined" && typeof Office !== "undefined";
      setExcelConnected(connected);

      if (connected) {
        createWelcomeSheetIfFirstRun();
      }
    } catch {
      setExcelConnected(false);
    }
  }, []);

  // Process a ribbon command
  const handleRibbonCommand = useCallback((command: RibbonCommand) => {
    switch (command) {
      case "new-fmea":
        setActiveTab("fmea");
        // The FmeaPanel will detect it should open the wizard via a custom event
        window.dispatchEvent(new CustomEvent("pharmfmea:open-wizard", { detail: "fmea" }));
        break;
      case "new-vsm":
        setActiveTab("vsm");
        window.dispatchEvent(new CustomEvent("pharmfmea:open-wizard", { detail: "vsm" }));
        break;
      case "dashboard":
        setActiveTab("dashboard");
        break;
      case "refresh":
        window.dispatchEvent(new CustomEvent("pharmfmea:refresh"));
        break;
      case "help":
        setActiveTab("settings");
        setShowHelpInstructions(true);
        break;
    }
  }, []);

  // Listen for ribbon commands via BroadcastChannel
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel("pharmfmea_ribbon");
      channel.onmessage = (event) => {
        const msg = parseRibbonMessage(
          typeof event.data === "string" ? event.data : JSON.stringify(event.data),
        );
        if (msg) handleRibbonCommand(msg.command);
      };
    } catch {
      // BroadcastChannel not available — use localStorage fallback
    }

    // localStorage fallback listener (for older WebView runtimes)
    const handleStorage = (e: StorageEvent) => {
      if (e.key === "pharmfmea_ribbon_msg" && e.newValue) {
        const msg = parseRibbonMessage(e.newValue);
        if (msg) handleRibbonCommand(msg.command);
        // Clean up so the same message is not processed twice
        localStorage.removeItem("pharmfmea_ribbon_msg");
      }
    };
    window.addEventListener("storage", handleStorage);

    return () => {
      channel?.close();
      window.removeEventListener("storage", handleStorage);
    };
  }, [handleRibbonCommand]);

  const renderPanel = () => {
    switch (activeTab) {
      case "fmea":
        return <FmeaPanel />;
      case "vsm":
        return <VsmPanel />;
      case "dashboard":
        return <DashboardPanel />;
      case "settings":
        return <SettingsPanel showInstructions={showHelpInstructions} />;
      default:
        return null;
    }
  };

  // Connection indicator dot
  const dotColor =
    excelConnected === true ? "#38A169" : excelConnected === false ? "#A0AEC0" : "#ECC94B";

  return (
    <div className="app-container">
      {/* Header */}
      <div className="app-header">
        <svg className="app-header-icon" viewBox="0 0 20 20" fill="white">
          <path d="M3 4h14v2H3V4zm0 5h14v2H3V9zm0 5h10v2H3v-2z" />
        </svg>
        <h1>PharmFMEA-VSM</h1>
        {/* Connection status dot */}
        <span
          title={
            excelConnected === true
              ? "Connected to Excel"
              : "Browser-only mode"
          }
          style={{
            display: "inline-block",
            width: 8,
            height: 8,
            borderRadius: "50%",
            background: dotColor,
            marginLeft: "auto",
            marginRight: 4,
            flexShrink: 0,
          }}
        />
      </div>

      {/* Tab Navigation */}
      <div className="nav-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => {
              setActiveTab(tab.id);
              if (tab.id !== "settings") setShowHelpInstructions(false);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        <ErrorBoundary>{renderPanel()}</ErrorBoundary>
      </div>
    </div>
  );
}
