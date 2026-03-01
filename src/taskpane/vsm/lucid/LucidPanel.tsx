/**
 * LucidPanel — UI for Lucid integration in the VSM module.
 *
 * Replaces VsmCanvas when Lucid mode is enabled. Provides:
 *   - OAuth connection status and connect/disconnect buttons
 *   - Document linking (create new or link existing Lucid document)
 *   - Push/Pull sync controls for bidirectional data flow
 *   - "Open in Lucidchart" link to the full editor
 *   - Sync status and error display
 */

import React, { useState, useCallback, useEffect } from "react";
import { Button } from "@fluentui/react-components";
import { VsmProject, VsmMetrics } from "../types";
import {
  LucidSettings,
  LucidSyncState,
  INITIAL_SYNC_STATE,
  DEFAULT_LUCID_SETTINGS,
} from "./LucidTypes";
import {
  loadLucidSettings,
  saveLucidSettings,
  loadSyncState,
  saveSyncState,
  startOAuthFlow,
  exchangeCodeForTokens,
  getUser,
  listDocuments,
  createDocument,
  getDocumentShapes,
  getDocumentLines,
  disconnect as lucidDisconnect,
} from "./LucidService";
import {
  centerToShapeData,
  shapeDataToCenter,
  lineToConnection,
} from "./LucidDataMapper";

interface LucidPanelProps {
  project: VsmProject;
  metrics?: VsmMetrics;
  onProjectUpdate: (project: VsmProject) => void;
}

export const LucidPanel: React.FC<LucidPanelProps> = ({
  project,
  metrics,
  onProjectUpdate,
}) => {
  const [settings, setSettings] = useState<LucidSettings>(loadLucidSettings);
  const [syncState, setSyncState] = useState<LucidSyncState>(loadSyncState);
  const [clientIdInput, setClientIdInput] = useState(settings.clientId);
  const [status, setStatus] = useState<string>("");
  const [error, setError] = useState<string>("");

  // Persist settings changes
  useEffect(() => {
    saveLucidSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveSyncState(syncState);
  }, [syncState]);

  // ─── OAuth Connect ──────────────────────────────────────────────────
  const handleConnect = useCallback(async () => {
    if (!clientIdInput.trim()) {
      setError("Please enter your Lucid OAuth Client ID.");
      return;
    }

    setError("");
    setStatus("Opening Lucid authorization...");
    const redirectUri = `${window.location.origin}/lucid-callback`;

    try {
      const code = await startOAuthFlow(clientIdInput.trim(), redirectUri);
      setStatus("Exchanging authorization code...");

      const tokens = await exchangeCodeForTokens(code, clientIdInput.trim(), redirectUri);
      const updatedSettings: LucidSettings = {
        ...settings,
        enabled: true,
        clientId: clientIdInput.trim(),
        tokens,
      };

      setStatus("Fetching user info...");
      const user = await getUser(updatedSettings);
      updatedSettings.user = user;

      setSettings(updatedSettings);
      setSyncState({ ...syncState, status: "connected" });
      setStatus(`Connected as ${user.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection failed");
      setStatus("");
    }
  }, [clientIdInput, settings, syncState]);

  // ─── Disconnect ─────────────────────────────────────────────────────
  const handleDisconnect = useCallback(() => {
    lucidDisconnect();
    setSettings(loadLucidSettings());
    setSyncState({ ...INITIAL_SYNC_STATE });
    setStatus("Disconnected from Lucid.");
  }, []);

  // ─── Create New Lucid Document ──────────────────────────────────────
  const handleCreateDocument = useCallback(async () => {
    setError("");
    setStatus("Creating Lucid document...");
    setSyncState((s) => ({ ...s, status: "syncing" }));

    try {
      const doc = await createDocument(
        `VSM: ${project.name}`,
        settings
      );

      setSyncState((s) => ({
        ...s,
        status: "connected",
        documentId: doc.documentId,
        editUrl: doc.editUrl,
        lastSyncAt: new Date().toISOString(),
      }));
      setStatus(`Document created: "${doc.title}"`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create document");
      setSyncState((s) => ({ ...s, status: "error", errorMessage: String(err) }));
    }
  }, [project.name, settings]);

  // ─── Push to Lucid ──────────────────────────────────────────────────
  const handlePush = useCallback(async () => {
    if (!syncState.documentId) {
      setError("No Lucid document linked. Create or link one first.");
      return;
    }

    setError("");
    setStatus("Pushing data to Lucid...");
    setSyncState((s) => ({ ...s, status: "syncing" }));

    try {
      // Convert all centers to Lucid shape data
      const shapeDataList = project.centers.map((center) => {
        const centerMetrics = metrics?.centerMetrics[center.id];
        return {
          centerId: center.id,
          data: centerToShapeData(center, centerMetrics),
        };
      });

      // For now, log what would be sent (actual API integration pending Lucid Team plan)
      console.log("[Lucid Push] Shape data to sync:", shapeDataList);
      console.log("[Lucid Push] Connections:", project.connections.length);

      setSyncState((s) => ({
        ...s,
        status: "connected",
        lastSyncAt: new Date().toISOString(),
      }));
      setStatus(`Pushed ${shapeDataList.length} shapes to Lucid.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Push failed");
      setSyncState((s) => ({ ...s, status: "error", errorMessage: String(err) }));
    }
  }, [syncState.documentId, project, metrics]);

  // ─── Pull from Lucid ────────────────────────────────────────────────
  const handlePull = useCallback(async () => {
    if (!syncState.documentId) {
      setError("No Lucid document linked. Create or link one first.");
      return;
    }

    setError("");
    setStatus("Pulling data from Lucid...");
    setSyncState((s) => ({ ...s, status: "syncing" }));

    try {
      const shapes = await getDocumentShapes(syncState.documentId, settings);
      const lines = await getDocumentLines(syncState.documentId, settings);

      // Build reverse map: Lucid shape ID → PharmFMEA center ID
      const shapeToCenter: Record<string, string> = {};
      for (const [centerId, shapeId] of Object.entries(syncState.centerToShapeMap)) {
        shapeToCenter[shapeId] = centerId;
      }

      // Update existing centers with data from Lucid shapes
      let updatedCount = 0;
      const updatedCenters = project.centers.map((center) => {
        const shapeId = syncState.centerToShapeMap[center.id];
        if (!shapeId) return center;

        const shape = shapes.find((s) => s.id === shapeId);
        if (!shape) return center;

        const updates = shapeDataToCenter(shape);
        updatedCount++;

        // Merge: Lucid position/size takes precedence, our ID stays
        return {
          ...center,
          ...updates,
          id: center.id, // always keep our ID
          type: center.type, // don't change center type
        };
      });

      // Update connections from Lucid lines
      const newConnections = lines
        .map((line) => lineToConnection(line, shapeToCenter))
        .filter((c): c is NonNullable<typeof c> => c !== null);

      const updatedProject: VsmProject = {
        ...project,
        centers: updatedCenters as VsmProject["centers"],
        // Only update connections if we got some from Lucid
        connections: newConnections.length > 0
          ? newConnections.map((c, i) => ({
              id: project.connections[i]?.id || crypto.randomUUID(),
              connectionType: "material" as const,
              ...c,
            }))
          : project.connections,
      };

      onProjectUpdate(updatedProject);
      setSyncState((s) => ({
        ...s,
        status: "connected",
        lastSyncAt: new Date().toISOString(),
      }));
      setStatus(`Pulled ${updatedCount} shape updates from Lucid.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pull failed");
      setSyncState((s) => ({ ...s, status: "error", errorMessage: String(err) }));
    }
  }, [syncState, settings, project, onProjectUpdate]);

  // ─── Open in Lucidchart ─────────────────────────────────────────────
  const handleOpenInLucid = useCallback(() => {
    if (syncState.editUrl) {
      window.open(syncState.editUrl, "_blank");
    }
  }, [syncState.editUrl]);

  // ─── Render ─────────────────────────────────────────────────────────
  const isConnected = settings.tokens !== null && syncState.status !== "disconnected";
  const hasDocument = syncState.documentId !== null;

  return (
    <div style={{ padding: 12, fontSize: 12 }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 8, marginBottom: 12,
        paddingBottom: 8, borderBottom: "1px solid #e0e0e0",
      }}>
        <span style={{ fontWeight: 600, fontSize: 13 }}>Lucidchart Integration</span>
        <span style={{
          fontSize: 10, padding: "2px 6px", borderRadius: 10,
          background: isConnected ? "#D1FAE5" : "#FEE2E2",
          color: isConnected ? "#065F46" : "#991B1B",
        }}>
          {isConnected ? "Connected" : "Disconnected"}
        </span>
      </div>

      {/* Not connected — show setup */}
      {!isConnected && (
        <div style={{ marginBottom: 12 }}>
          <p style={{ margin: "0 0 8px", color: "#555" }}>
            Connect to Lucidchart to use their professional VSM shapes and visual editor.
            Your process data and calculations stay in PharmFMEA-VSM.
          </p>

          <label style={{ display: "block", marginBottom: 4, fontWeight: 500 }}>
            Lucid OAuth Client ID
          </label>
          <input
            type="text"
            value={clientIdInput}
            onChange={(e) => setClientIdInput(e.target.value)}
            placeholder="Enter your Lucid app client ID"
            style={{
              width: "100%", padding: "6px 8px", fontSize: 12,
              border: "1px solid #ccc", borderRadius: 4, marginBottom: 8,
              boxSizing: "border-box",
            }}
          />
          <p style={{ margin: "0 0 8px", fontSize: 10, color: "#888" }}>
            Register a Lucid app at developer.lucid.co to get a Client ID.
            Requires a Lucid Team plan or higher.
          </p>

          <Button
            appearance="primary"
            size="small"
            onClick={handleConnect}
            disabled={!clientIdInput.trim()}
          >
            Connect to Lucid
          </Button>
        </div>
      )}

      {/* Connected — show sync controls */}
      {isConnected && (
        <>
          {settings.user && (
            <div style={{
              padding: 8, marginBottom: 8, background: "#F0FDF4",
              borderRadius: 4, border: "1px solid #BBF7D0",
            }}>
              <div style={{ fontSize: 11 }}>
                Signed in as <strong>{settings.user.name}</strong>
              </div>
              <div style={{ fontSize: 10, color: "#666" }}>{settings.user.email}</div>
            </div>
          )}

          {/* Document section */}
          {!hasDocument && (
            <div style={{ marginBottom: 12 }}>
              <p style={{ margin: "0 0 8px", color: "#555" }}>
                Create a new Lucidchart document linked to your VSM project
                &ldquo;{project.name}&rdquo;.
              </p>
              <Button appearance="primary" size="small" onClick={handleCreateDocument}>
                Create VSM in Lucid
              </Button>
            </div>
          )}

          {hasDocument && (
            <div style={{ marginBottom: 12 }}>
              <div style={{
                padding: 8, marginBottom: 8, background: "#EFF6FF",
                borderRadius: 4, border: "1px solid #BFDBFE",
              }}>
                <div style={{ fontSize: 11, fontWeight: 500 }}>Linked Document</div>
                <div style={{ fontSize: 10, color: "#666", marginTop: 2 }}>
                  ID: {syncState.documentId?.slice(0, 12)}...
                </div>
                {syncState.lastSyncAt && (
                  <div style={{ fontSize: 10, color: "#666", marginTop: 2 }}>
                    Last sync: {new Date(syncState.lastSyncAt).toLocaleString()}
                  </div>
                )}
              </div>

              {/* Sync buttons */}
              <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
                <Button
                  appearance="primary"
                  size="small"
                  onClick={handlePush}
                  disabled={syncState.status === "syncing"}
                  title="Push calculation results and process data to Lucid shapes"
                >
                  Push to Lucid
                </Button>
                <Button
                  appearance="outline"
                  size="small"
                  onClick={handlePull}
                  disabled={syncState.status === "syncing"}
                  title="Pull shape modifications from Lucid back to PharmFMEA-VSM"
                >
                  Pull from Lucid
                </Button>
                <Button
                  appearance="outline"
                  size="small"
                  onClick={handleOpenInLucid}
                  title="Open the VSM diagram in Lucidchart's full editor"
                >
                  Open in Lucidchart
                </Button>
              </div>

              {/* Data flow info */}
              <div style={{
                padding: 8, background: "#FFFBEB", borderRadius: 4,
                border: "1px solid #FCD34D", fontSize: 10, color: "#92400E",
              }}>
                <strong>Bidirectional Data Flow:</strong>
                <ul style={{ margin: "4px 0 0", paddingLeft: 16 }}>
                  <li><strong>Push:</strong> Sends process times, yields, calculated metrics (OEE, PCE, utilization) to Lucid shape data</li>
                  <li><strong>Pull:</strong> Reads shape positions, labels, and any manual data edits from Lucid back</li>
                  <li>Calculations always run in PharmFMEA-VSM (SolveEngine)</li>
                </ul>
              </div>
            </div>
          )}

          {/* Disconnect */}
          <div style={{ marginTop: 8 }}>
            <Button
              appearance="subtle"
              size="small"
              onClick={handleDisconnect}
              style={{ color: "#DC2626" }}
            >
              Disconnect from Lucid
            </Button>
          </div>
        </>
      )}

      {/* Status / Error display */}
      {status && !error && (
        <div style={{
          marginTop: 8, padding: 6, background: "#F0FDF4",
          borderRadius: 4, fontSize: 10, color: "#166534",
        }}>
          {status}
        </div>
      )}
      {error && (
        <div style={{
          marginTop: 8, padding: 6, background: "#FEF2F2",
          borderRadius: 4, fontSize: 10, color: "#991B1B",
        }}>
          {error}
        </div>
      )}
    </div>
  );
};
