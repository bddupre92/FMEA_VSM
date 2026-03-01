/**
 * InstructionsPanel — In-app help and instructions for PharmFMEA-VSM.
 *
 * Collapsible sections covering:
 *   1. Getting Started
 *   2. Excel Features (Push/Pull, Import)
 *   3. How Sync Works
 *   4. Module Guide
 *   5. For Administrators (deployment methods)
 *   6. About & Compliance
 */

import React, { useState } from "react";
import { Button } from "@fluentui/react-components";

interface InstructionsPanelProps {
  onBack: () => void;
}

/** Collapsible section wrapper */
function Section({
  title,
  defaultOpen,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen ?? false);
  return (
    <div style={{ marginBottom: 10 }}>
      <div
        onClick={() => setOpen(!open)}
        style={{
          cursor: "pointer",
          padding: "8px 10px",
          background: open ? "#EBF8FF" : "#F7FAFC",
          border: "1px solid #E2E8F0",
          borderRadius: open ? "6px 6px 0 0" : 6,
          fontWeight: 600,
          fontSize: 13,
          color: "#2D3748",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        {title}
        <span style={{ fontSize: 11, color: "#718096" }}>{open ? "▲" : "▼"}</span>
      </div>
      {open && (
        <div
          style={{
            padding: "8px 10px",
            border: "1px solid #E2E8F0",
            borderTop: "none",
            borderRadius: "0 0 6px 6px",
            fontSize: 12,
            lineHeight: 1.6,
            color: "#4A5568",
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontWeight: 600, fontSize: 12, color: "#2B6CB0", marginTop: 6, marginBottom: 3 }}>
      {children}
    </div>
  );
}

export function InstructionsPanel({ onBack }: InstructionsPanelProps) {
  return (
    <div style={{ fontSize: 12 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <Button appearance="subtle" size="small" onClick={onBack}>
          ← Back
        </Button>
        <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, color: "#2D3748" }}>
          Instructions & Help
        </h2>
      </div>

      {/* 1. Getting Started */}
      <Section title="1. Getting Started" defaultOpen={true}>
        <p style={{ margin: "0 0 6px 0" }}>
          <strong>PharmFMEA-VSM</strong> is an Excel add-in for pharmaceutical manufacturing that
          combines Failure Mode & Effects Analysis (FMEA) with Value Stream Mapping (VSM) in a
          single integrated tool.
        </p>
        <Heading>Opening the Task Pane</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>In Excel, look for the <strong>FMEA / VSM</strong> ribbon tab at the top</li>
          <li>Click any button (New FMEA, New VSM, Dashboard, Settings, or Help) to open the task pane</li>
          <li>The task pane appears on the right side of your Excel window</li>
        </ul>
        <Heading>Connection Indicator</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li><span style={{ color: "#38A169" }}>●</span> <strong>Green</strong> — Connected to Excel. Push/Pull/Import features are available.</li>
          <li><span style={{ color: "#A0AEC0" }}>●</span> <strong>Gray</strong> — Browser-only mode. Data saved to localStorage only.</li>
          <li><span style={{ color: "#ECC94B" }}>●</span> <strong>Yellow</strong> — Detecting connection...</li>
        </ul>
      </Section>

      {/* 2. Excel Features */}
      <Section title="2. Excel Features">
        <Heading>FMEA in Excel</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>Create a new FMEA → a companion Excel worksheet is generated with all columns (Severity, Occurrence, Detection, RPN, Action Priority, etc.)</li>
          <li>Edit S, O, D values directly in Excel — RPN updates automatically via formula</li>
          <li>Click <strong>Push</strong> to send task pane data → Excel worksheet</li>
          <li>Click <strong>Pull</strong> to read Excel worksheet → update task pane</li>
        </ul>
        <Heading>VSM in Excel</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>Create a VSM → a companion worksheet stores process step data (times, yield, OEE, etc.)</li>
          <li>Push/Pull works the same way — edit in either place, sync when ready</li>
          <li>The interactive canvas and calculations live in the task pane</li>
        </ul>
        <Heading>Import Wizard (VSM)</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>Paste raw batch data (e.g., 50 process times) into any Excel sheet</li>
          <li>Select the data range, click <strong>Import</strong> in the VSM toolbar</li>
          <li>Choose a process step, variable, and summary method (mean, median, etc.)</li>
          <li>The wizard summarizes your data and applies it to the VSM variable</li>
        </ul>
        <Heading>Audit Trail</Heading>
        <p style={{ margin: "2px 0" }}>
          All Push, Pull, and Import operations are logged to a hidden <code>_AuditLog</code> sheet
          in the workbook. This supports GMP traceability requirements (who changed what, when, and why).
        </p>
      </Section>

      {/* 3. How Sync Works */}
      <Section title="3. How Sync Works">
        <div
          style={{
            padding: 8,
            background: "#F0FFF4",
            border: "1px solid #C6F6D5",
            borderRadius: 4,
            marginBottom: 8,
          }}
        >
          <strong>Key concept:</strong> The task pane is the source of truth. Excel is the data
          backbone for editing, sharing, and archiving.
        </div>
        <Heading>Push (Task Pane → Excel)</Heading>
        <p style={{ margin: "2px 0" }}>
          Writes all current data from the task pane into the companion Excel worksheet. Overwrites
          existing Excel data. Use after making changes in the task pane.
        </p>
        <Heading>Pull (Excel → Task Pane)</Heading>
        <p style={{ margin: "2px 0" }}>
          Reads data from the Excel worksheet and updates the task pane. Use after editing values
          directly in Excel. RPN and Action Priority are always recalculated from S/O/D values
          for data integrity.
        </p>
        <Heading>No Auto-Sync</Heading>
        <p style={{ margin: "2px 0" }}>
          Sync is on-demand only — you decide when to Push or Pull. This prevents accidental
          data overwrites and gives you full control.
        </p>
        <Heading>Offline / Browser Mode</Heading>
        <p style={{ margin: "2px 0" }}>
          Without Excel, data is saved to your browser's localStorage. Push/Pull buttons are
          disabled. To test the web interface without Excel, open{" "}
          <code>https://localhost:3005/taskpane.html</code> in a browser.
        </p>
      </Section>

      {/* 4. Module Guide */}
      <Section title="4. Module Guide">
        <Heading>FMEA Tab</Heading>
        <p style={{ margin: "2px 0" }}>
          Risk analysis using AIAG-VDA methodology. Create worksheets with pharma-specific rating
          scales (Severity, Occurrence, Detection), automatic RPN calculation, Action Priority
          classification (H/M/L), and action tracking with status workflow.
        </p>
        <Heading>VSM Tab</Heading>
        <p style={{ margin: "2px 0" }}>
          Interactive value stream mapping with drag-and-drop shapes (Activity, Inventory,
          Customer/Supplier, Kaizen Burst). Pharma-specific calculations: Equipment Time,
          OEE, Utilization, Takt Time, Lead Time, PCE, Cumulative Yield. Based on the eVSM
          QuickPharma variable model.
        </p>
        <Heading>Dashboard Tab</Heading>
        <p style={{ margin: "2px 0" }}>
          Combined view of FMEA risk metrics and VSM performance metrics. Shows top RPN items,
          risk distribution, utilization by center, and FMEA-VSM cross-link coverage.
        </p>
        <Heading>Settings Tab</Heading>
        <p style={{ margin: "2px 0" }}>
          User preferences (defaults, auto-save, theme), data management (export/import JSON,
          clear data), compliance tools (audit report generation), and connection testing.
        </p>
      </Section>

      {/* 5. For Administrators */}
      <Section title="5. For Administrators">
        <p style={{ margin: "0 0 6px 0" }}>
          PharmFMEA-VSM supports three deployment methods:
        </p>
        <Heading>Sideloading (Development / Testing)</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>For developers and testers on a single machine</li>
          <li>Run <code>npm install</code> then <code>npm start</code> from the project directory</li>
          <li>Excel opens automatically with the add-in loaded</li>
          <li>Requires Node.js and Excel Desktop installed</li>
        </ul>
        <Heading>Centralized Deployment (Organization)</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>Best for pharma organizations — IT admin controls distribution</li>
          <li>Upload <code>manifest.xml</code> to Microsoft 365 admin center → Integrated Apps</li>
          <li>Users see the add-in automatically in Excel (no install needed)</li>
          <li>Host the web app on your organization's server (HTTPS required)</li>
          <li>Update by replacing the manifest — users get the new version automatically</li>
        </ul>
        <Heading>Microsoft AppSource (Public Marketplace)</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>For public distribution to any Microsoft 365 user</li>
          <li>Submit via Microsoft Partner Center for validation</li>
          <li>Must meet accessibility, security, and functionality requirements</li>
          <li>Users install from Insert → Get Add-ins in Excel</li>
        </ul>
        <Heading>Production Hosting</Heading>
        <p style={{ margin: "2px 0" }}>
          For centralized or AppSource deployment, host the built web app on a server with
          HTTPS (e.g., Azure App Service, AWS, your own infrastructure). Update the URLs in{" "}
          <code>manifest.xml</code> to point to your production server. Build with{" "}
          <code>npm run build</code> and deploy the <code>dist/</code> folder.
        </p>
      </Section>

      {/* 6. About & Compliance */}
      <Section title="6. About & Compliance">
        <Heading>PharmFMEA-VSM v1.0.0</Heading>
        <p style={{ margin: "2px 0" }}>
          Excel Add-in for Pharmaceutical FMEA & Value Stream Mapping.
        </p>
        <Heading>Standards & References</Heading>
        <ul style={{ margin: "2px 0", paddingLeft: 18 }}>
          <li>AIAG-VDA FMEA Handbook (1st Edition, 2019)</li>
          <li>Lean Value Stream Mapping (Rother & Shook)</li>
          <li>eVSM QuickPharma variable model</li>
        </ul>
        <Heading>Built With</Heading>
        <p style={{ margin: "2px 0" }}>
          React, TypeScript, Konva.js (canvas), Fluent UI, Office.js
        </p>
        <Heading>21 CFR Part 11 Notice</Heading>
        <div
          style={{
            padding: 8,
            background: "#FFFBEB",
            border: "1px solid #F6E05E",
            borderRadius: 4,
            marginTop: 4,
            fontSize: 11,
          }}
        >
          This tool is intended for data analysis support and does not independently satisfy
          21 CFR Part 11 requirements for electronic records and signatures. GMP compliance
          depends on organizational procedural controls (SOPs, access control, backup procedures)
          layered around the tool. The audit trail feature supports but does not replace
          validated system controls.
        </div>
      </Section>
    </div>
  );
}
