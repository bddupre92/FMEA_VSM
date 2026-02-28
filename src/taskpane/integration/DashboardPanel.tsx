import React from "react";

export function DashboardPanel() {
  return (
    <div className="panel-placeholder">
      <div className="panel-placeholder-icon">📊</div>
      <h2>Dashboard</h2>
      <p>
        Combined FMEA + VSM metrics, risk distribution, top-10 highest RPN
        items, and VSM performance summary will appear here.
      </p>
      <p style={{ marginTop: 12, fontSize: 11, color: "#bbb" }}>
        Available after Phase 5
      </p>
    </div>
  );
}
