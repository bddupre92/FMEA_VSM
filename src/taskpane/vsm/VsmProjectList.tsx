/**
 * VsmProjectList — Displays saved VSM projects with Open/Delete actions.
 *
 * Shown when no project is currently loaded. Replaces the "Get Started"
 * empty state when saved projects exist in localStorage.
 */

import React, { useState } from "react";
import { Button, Input } from "@fluentui/react-components";
import { VsmStorageService, ProjectIndexEntry } from "./VsmStorageService";
import { VsmProject } from "./types";

interface Props {
  onOpenProject: (project: VsmProject) => void;
  onNewProject: () => void;
}

export function VsmProjectList({ onOpenProject, onNewProject }: Props) {
  const [projects, setProjects] = useState<ProjectIndexEntry[]>(
    () => VsmStorageService.listProjects(),
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [importJson, setImportJson] = useState("");
  const [importError, setImportError] = useState("");

  const handleOpen = (id: string) => {
    const project = VsmStorageService.loadProject(id);
    if (project) {
      onOpenProject(project);
    }
  };

  const handleDelete = (id: string) => {
    VsmStorageService.deleteProject(id);
    setProjects(VsmStorageService.listProjects());
    setConfirmDeleteId(null);
  };

  const handleImport = () => {
    const project = VsmStorageService.importProject(importJson);
    if (project) {
      VsmStorageService.saveProject(project);
      onOpenProject(project);
    } else {
      setImportError("Invalid JSON. Must contain id, name, and centers.");
    }
  };

  const formatDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString() + " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return iso;
    }
  };

  return (
    <div style={{ padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: "#1a1a1a" }}>
          VSM Projects
        </h2>
        <Button
          appearance="primary"
          size="small"
          onClick={onNewProject}
          style={{ background: "#10B981", borderColor: "#10B981" }}
        >
          + New VSM
        </Button>
      </div>

      {projects.length === 0 ? (
        <div
          style={{
            padding: 24,
            textAlign: "center",
            color: "#999",
            fontSize: 12,
            background: "#fafafa",
            borderRadius: 8,
            border: "1px solid #eee",
          }}
        >
          No saved projects yet.
          <br />
          <span style={{ fontSize: 11, color: "#bbb" }}>
            Click &quot;+ New VSM&quot; to create your first value stream map.
          </span>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {projects
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
            .map((entry) => (
              <div
                key={entry.id}
                style={{
                  padding: 10,
                  background: "#fff",
                  border: "1px solid #e0e0e0",
                  borderRadius: 6,
                  borderLeft: "3px solid #10B981",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "#333", marginBottom: 2 }}>
                      {entry.name}
                    </div>
                    <div style={{ fontSize: 10, color: "#888" }}>
                      {entry.centerCount} shapes &middot; {formatDate(entry.updatedAt)}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                    <Button
                      appearance="primary"
                      size="small"
                      onClick={() => handleOpen(entry.id)}
                      style={{ background: "#10B981", borderColor: "#10B981" }}
                    >
                      Open
                    </Button>
                    {confirmDeleteId === entry.id ? (
                      <>
                        <Button
                          appearance="subtle"
                          size="small"
                          onClick={() => handleDelete(entry.id)}
                          style={{ color: "#E53E3E" }}
                        >
                          Confirm
                        </Button>
                        <Button
                          appearance="subtle"
                          size="small"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        appearance="subtle"
                        size="small"
                        onClick={() => setConfirmDeleteId(entry.id)}
                        style={{ color: "#999" }}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Import section */}
      <div style={{ marginTop: 16, borderTop: "1px solid #eee", paddingTop: 12 }}>
        {showImport ? (
          <div>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#555", marginBottom: 4 }}>
              Import Project (paste JSON)
            </div>
            <Input
              value={importJson}
              onChange={(_e, data) => {
                setImportJson(data.value);
                setImportError("");
              }}
              placeholder='Paste exported project JSON...'
              style={{ width: "100%", marginBottom: 4 }}
            />
            {importError && (
              <div style={{ fontSize: 10, color: "#E53E3E", marginBottom: 4 }}>
                {importError}
              </div>
            )}
            <div style={{ display: "flex", gap: 4 }}>
              <Button appearance="primary" size="small" onClick={handleImport} disabled={!importJson.trim()}>
                Import
              </Button>
              <Button appearance="subtle" size="small" onClick={() => { setShowImport(false); setImportJson(""); setImportError(""); }}>
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <Button appearance="subtle" size="small" onClick={() => setShowImport(true)}>
            Import Project
          </Button>
        )}
      </div>
    </div>
  );
}
