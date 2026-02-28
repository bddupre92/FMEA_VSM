import React, { useState } from "react";
import { FmeaPanel } from "./fmea/FmeaPanel";
import { VsmPanel } from "./vsm/VsmPanel";
import { DashboardPanel } from "./integration/DashboardPanel";
import { SettingsPanel } from "./components/SettingsPanel";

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

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>("fmea");

  const renderPanel = () => {
    switch (activeTab) {
      case "fmea":
        return <FmeaPanel />;
      case "vsm":
        return <VsmPanel />;
      case "dashboard":
        return <DashboardPanel />;
      case "settings":
        return <SettingsPanel />;
      default:
        return null;
    }
  };

  return (
    <div className="app-container">
      {/* Header */}
      <div className="app-header">
        <svg className="app-header-icon" viewBox="0 0 20 20" fill="white">
          <path d="M3 4h14v2H3V4zm0 5h14v2H3V9zm0 5h10v2H3v-2z" />
        </svg>
        <h1>PharmFMEA-VSM</h1>
      </div>

      {/* Tab Navigation */}
      <div className="nav-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`nav-tab ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="tab-content">
        {renderPanel()}
      </div>
    </div>
  );
}
