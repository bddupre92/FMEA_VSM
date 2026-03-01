/**
 * RatingScales — Interactive guidance panel showing pharma-specific rating tables.
 *
 * Displays Severity, Occurrence, and Detection scales side by side.
 * When a user selects an S/O/D cell in Excel, the relevant score is highlighted.
 * (Cell selection detection will be wired in a future update via Excel event handlers.)
 */

import React, { useState } from "react";
import { Tab, TabList } from "@fluentui/react-components";
import {
  SEVERITY_SCALE,
  OCCURRENCE_SCALE,
  DETECTION_SCALE,
} from "./constants";
import { RatingScale } from "./types";

interface Props {
  /** Currently highlighted score (from Excel cell selection) */
  activeScore?: { dimension: "severity" | "occurrence" | "detection"; value: number };
}

export function RatingScales({ activeScore }: Props) {
  const [activeTab, setActiveTab] = useState<string>("severity");

  const scales: Record<string, RatingScale> = {
    severity: SEVERITY_SCALE,
    occurrence: OCCURRENCE_SCALE,
    detection: DETECTION_SCALE,
  };

  const currentScale = scales[activeTab];

  return (
    <div>
      <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px 0" }}>
        Rating Guidance
      </h3>
      <p style={{ fontSize: 11, color: "#666", margin: "0 0 12px 0" }}>
        Pharma-specific scales calibrated for GMP environments.
      </p>

      <TabList
        selectedValue={activeTab}
        onTabSelect={(_e, data) => setActiveTab(data.value as string)}
        size="small"
      >
        <Tab value="severity">SEV</Tab>
        <Tab value="occurrence">OCC</Tab>
        <Tab value="detection">DET</Tab>
      </TabList>

      <div style={{ marginTop: 8, maxHeight: 400, overflowY: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 11,
          }}
        >
          <thead>
            <tr style={{ background: "#f5f5f5" }}>
              <th style={{ ...thStyle, width: 32 }}>Score</th>
              <th style={{ ...thStyle, width: 70 }}>Level</th>
              <th style={thStyle}>Description</th>
            </tr>
          </thead>
          <tbody>
            {currentScale.entries.map((entry) => {
              const isActive =
                activeScore?.dimension === activeTab &&
                activeScore?.value === entry.score;
              return (
                <tr
                  key={entry.score}
                  style={{
                    background: isActive ? "#FFF3CD" : undefined,
                    borderLeft: isActive ? "3px solid #0078d4" : "3px solid transparent",
                  }}
                >
                  <td style={{ ...tdStyle, textAlign: "center", fontWeight: 700 }}>
                    <span
                      style={{
                        display: "inline-block",
                        width: 24,
                        height: 24,
                        lineHeight: "24px",
                        borderRadius: "50%",
                        background: entry.color,
                        color: entry.score >= 7 ? "#fff" : "#333",
                        fontSize: 11,
                        textAlign: "center",
                      }}
                    >
                      {entry.score}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, fontWeight: 600, fontSize: 10 }}>
                    {entry.label}
                  </td>
                  <td style={tdStyle}>
                    <div style={{ fontSize: 11, lineHeight: 1.3 }}>{entry.description}</div>
                    <div style={{ fontSize: 10, color: "#888", marginTop: 2, fontStyle: "italic" }}>
                      e.g., {entry.example}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: "6px 4px",
  textAlign: "left",
  borderBottom: "1px solid #ddd",
  fontSize: 10,
  fontWeight: 600,
  color: "#555",
};

const tdStyle: React.CSSProperties = {
  padding: "6px 4px",
  borderBottom: "1px solid #eee",
  verticalAlign: "top",
};
