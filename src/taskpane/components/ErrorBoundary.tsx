/**
 * ErrorBoundary — Catches unhandled React errors and shows a recovery UI.
 *
 * Wraps the entire app so a crash in one panel doesn't take down the add-in.
 * Offers a retry button (re-mounts children) and a reset button (clears localStorage).
 */

import React, { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, info.componentStack);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  handleReset = () => {
    if (confirm("This will clear all saved projects and settings. Continue?")) {
      localStorage.clear();
      this.setState({ hasError: false, error: null });
      window.location.reload();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, fontFamily: "Segoe UI, sans-serif" }}>
          <h2 style={{ color: "#C53030", fontSize: 16, marginBottom: 8 }}>
            Something went wrong
          </h2>
          <p style={{ fontSize: 12, color: "#555", marginBottom: 12 }}>
            An unexpected error occurred. You can try again or reset your data
            if the problem persists.
          </p>
          {this.state.error && (
            <pre
              style={{
                fontSize: 10,
                background: "#f5f5f5",
                padding: 8,
                borderRadius: 4,
                overflow: "auto",
                maxHeight: 120,
                marginBottom: 12,
                color: "#666",
              }}
            >
              {this.state.error.message}
            </pre>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={this.handleRetry}
              style={{
                padding: "6px 16px",
                background: "#0078D4",
                color: "#fff",
                border: "none",
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              Try Again
            </button>
            <button
              onClick={this.handleReset}
              style={{
                padding: "6px 16px",
                background: "transparent",
                color: "#C53030",
                border: "1px solid #C53030",
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
              }}
            >
              Reset Local Data
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
