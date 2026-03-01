/**
 * CrossLinkPanel — FMEA-VSM cross-linking UI.
 *
 * Allows users to link FMEA failure modes to VSM process steps.
 * Each FMEA item can link to one VSM activity center, and each
 * activity center can link to one FMEA item.
 *
 * Changes are saved to localStorage immediately via the respective
 * storage services. Cascading cleanup removes stale references
 * when items are deleted in either module.
 */

import React, { useState, useEffect, useCallback } from "react";
import { Button } from "@fluentui/react-components";
import { FmeaItem, FmeaProject } from "../fmea/types";
import { ActivityCenter, VsmProject } from "../vsm/types";
import { VsmStorageService } from "../vsm/VsmStorageService";
import { FmeaStorageService } from "../fmea/FmeaStorageService";

interface CrossLinkPanelProps {
  onClose?: () => void;
}

interface LinkPair {
  fmeaItemId: string;
  fmeaLabel: string;
  vsmCenterId: string;
  vsmLabel: string;
}

export function CrossLinkPanel({ onClose }: CrossLinkPanelProps) {
  const [vsmProject, setVsmProject] = useState<VsmProject | null>(null);
  const [fmeaProject, setFmeaProject] = useState<FmeaProject | null>(null);
  const [selectedFmeaId, setSelectedFmeaId] = useState<string>("");
  const [selectedVsmId, setSelectedVsmId] = useState<string>("");
  const [success, setSuccess] = useState<string | null>(null);

  // Load most recent VSM and FMEA projects
  useEffect(() => {
    const vsmList = VsmStorageService.listProjects();
    if (vsmList.length > 0) {
      const sorted = [...vsmList].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
      const proj = VsmStorageService.loadProject(sorted[0].id);
      setVsmProject(proj);
    }

    const fmeaList = FmeaStorageService.listProjects();
    if (fmeaList.length > 0) {
      const sorted = [...fmeaList].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
      const proj = FmeaStorageService.loadProject(sorted[0].id);
      setFmeaProject(proj);
    }
  }, []);

  // Activity centers from VSM
  const activityCenters: ActivityCenter[] = vsmProject
    ? (vsmProject.centers.filter((c) => c.type === "activity") as ActivityCenter[])
    : [];

  // FMEA items
  const fmeaItems: FmeaItem[] = fmeaProject?.items || [];

  // Build current link pairs
  const linkPairs: LinkPair[] = [];
  for (const item of fmeaItems) {
    if (item.linkedVsmProcessId) {
      const center = activityCenters.find((c) => c.id === item.linkedVsmProcessId);
      linkPairs.push({
        fmeaItemId: item.id,
        fmeaLabel: item.potentialFailureMode || item.itemFunction || item.id,
        vsmCenterId: item.linkedVsmProcessId,
        vsmLabel: center?.label || "(deleted center)",
      });
    }
  }

  // Unlinked items for the dropdowns
  const unlinkedFmeaItems = fmeaItems.filter((it) => !it.linkedVsmProcessId);
  const linkedVsmIds = new Set(fmeaItems.map((it) => it.linkedVsmProcessId).filter(Boolean));
  const unlinkedCenters = activityCenters.filter((c) => !linkedVsmIds.has(c.id));

  /** Create a new link between selected FMEA item and VSM center */
  const handleCreateLink = useCallback(() => {
    if (!selectedFmeaId || !selectedVsmId || !fmeaProject || !vsmProject) return;

    // Update FMEA item with linkedVsmProcessId
    const updatedItems = fmeaProject.items.map((it) =>
      it.id === selectedFmeaId ? { ...it, linkedVsmProcessId: selectedVsmId } : it,
    );
    const updatedFmea = { ...fmeaProject, items: updatedItems };
    setFmeaProject(updatedFmea);
    FmeaStorageService.saveProject(updatedFmea);

    // Update VSM center with linkedFmeaItemId
    const updatedCenters = vsmProject.centers.map((c) =>
      c.id === selectedVsmId && c.type === "activity"
        ? { ...c, linkedFmeaItemId: selectedFmeaId }
        : c,
    );
    const updatedVsm = { ...vsmProject, centers: updatedCenters };
    setVsmProject(updatedVsm);
    VsmStorageService.saveProject(updatedVsm);

    setSelectedFmeaId("");
    setSelectedVsmId("");
    setSuccess("Link created!");
    setTimeout(() => setSuccess(null), 2000);
  }, [selectedFmeaId, selectedVsmId, fmeaProject, vsmProject]);

  /** Remove an existing link */
  const handleRemoveLink = useCallback(
    (fmeaItemId: string, vsmCenterId: string) => {
      if (!fmeaProject || !vsmProject) return;

      // Clear FMEA side
      const updatedItems = fmeaProject.items.map((it) =>
        it.id === fmeaItemId ? { ...it, linkedVsmProcessId: undefined } : it,
      );
      const updatedFmea = { ...fmeaProject, items: updatedItems };
      setFmeaProject(updatedFmea);
      FmeaStorageService.saveProject(updatedFmea);

      // Clear VSM side
      const updatedCenters = vsmProject.centers.map((c) =>
        c.id === vsmCenterId && c.type === "activity"
          ? { ...c, linkedFmeaItemId: undefined }
          : c,
      );
      const updatedVsm = { ...vsmProject, centers: updatedCenters };
      setVsmProject(updatedVsm);
      VsmStorageService.saveProject(updatedVsm);

      setSuccess("Link removed.");
      setTimeout(() => setSuccess(null), 2000);
    },
    [fmeaProject, vsmProject],
  );

  /** Clean up orphaned references */
  const handleCleanupOrphans = useCallback(() => {
    if (!fmeaProject || !vsmProject) return;

    const vsmCenterIds = new Set(vsmProject.centers.map((c) => c.id));
    const fmeaItemIds = new Set(fmeaProject.items.map((it) => it.id));
    let cleanedCount = 0;

    // Clear FMEA items pointing to deleted VSM centers
    const cleanedItems = fmeaProject.items.map((it) => {
      if (it.linkedVsmProcessId && !vsmCenterIds.has(it.linkedVsmProcessId)) {
        cleanedCount++;
        return { ...it, linkedVsmProcessId: undefined };
      }
      return it;
    });

    // Clear VSM centers pointing to deleted FMEA items
    const cleanedCenters = vsmProject.centers.map((c) => {
      if (c.type === "activity") {
        const ac = c as ActivityCenter;
        if (ac.linkedFmeaItemId && !fmeaItemIds.has(ac.linkedFmeaItemId)) {
          cleanedCount++;
          return { ...ac, linkedFmeaItemId: undefined };
        }
      }
      return c;
    });

    if (cleanedCount > 0) {
      const updatedFmea = { ...fmeaProject, items: cleanedItems };
      setFmeaProject(updatedFmea);
      FmeaStorageService.saveProject(updatedFmea);

      const updatedVsm = { ...vsmProject, centers: cleanedCenters };
      setVsmProject(updatedVsm);
      VsmStorageService.saveProject(updatedVsm);

      setSuccess(`Cleaned ${cleanedCount} orphaned reference(s).`);
    } else {
      setSuccess("No orphaned references found.");
    }
    setTimeout(() => setSuccess(null), 3000);
  }, [fmeaProject, vsmProject]);

  // --- Styles ---
  const S = {
    container: { fontSize: 12, padding: 4 },
    header: { fontSize: 14, fontWeight: 600 as const, marginBottom: 8, color: "#2D3748" },
    section: { marginBottom: 12 },
    sectionLabel: {
      fontSize: 11,
      fontWeight: 600 as const,
      color: "#4A5568",
      marginBottom: 4,
      textTransform: "uppercase" as const,
      letterSpacing: 0.5,
    },
    select: {
      width: "100%",
      padding: "5px 8px",
      fontSize: 11,
      border: "1px solid #CBD5E0",
      borderRadius: 4,
      marginBottom: 6,
    },
    linkRow: {
      display: "flex",
      alignItems: "center" as const,
      gap: 6,
      padding: "6px 8px",
      background: "#F7FAFC",
      border: "1px solid #E2E8F0",
      borderRadius: 4,
      marginBottom: 4,
      fontSize: 11,
    },
    badge: (color: string) => ({
      display: "inline-block",
      padding: "1px 6px",
      borderRadius: 8,
      fontSize: 10,
      fontWeight: 600 as const,
      background: color,
      color: "#fff",
    }),
    empty: {
      padding: 12,
      background: "#F7FAFC",
      borderRadius: 4,
      fontSize: 11,
      color: "#718096",
      textAlign: "center" as const,
    },
    successMsg: {
      padding: 6,
      background: "#F0FFF4",
      border: "1px solid #68D391",
      borderRadius: 4,
      fontSize: 11,
      color: "#276749",
      marginBottom: 8,
    },
  };

  // No data available
  if (!vsmProject && !fmeaProject) {
    return (
      <div style={S.container}>
        <div style={S.header}>FMEA-VSM Cross-Links</div>
        <div style={S.empty}>
          Create a VSM and FMEA project first to enable cross-linking.
        </div>
      </div>
    );
  }

  return (
    <div style={S.container}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={S.header}>FMEA-VSM Cross-Links</div>
        {onClose && (
          <Button appearance="subtle" size="small" onClick={onClose}>
            Close
          </Button>
        )}
      </div>

      {success && <div style={S.successMsg}>{success}</div>}

      {/* Coverage summary */}
      <div style={S.section}>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <div style={{ flex: 1, padding: 6, background: "#EBF8FF", borderRadius: 4, textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#2B6CB0" }}>
              {linkPairs.length}
            </div>
            <div style={{ fontSize: 10, color: "#4A5568" }}>Linked Pairs</div>
          </div>
          <div style={{ flex: 1, padding: 6, background: "#FFF5F5", borderRadius: 4, textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#C53030" }}>
              {unlinkedFmeaItems.length}
            </div>
            <div style={{ fontSize: 10, color: "#4A5568" }}>Unlinked FMEA</div>
          </div>
          <div style={{ flex: 1, padding: 6, background: "#FFFBEB", borderRadius: 4, textAlign: "center" }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#D69E2E" }}>
              {unlinkedCenters.length}
            </div>
            <div style={{ fontSize: 10, color: "#4A5568" }}>Unlinked VSM</div>
          </div>
        </div>
      </div>

      {/* Create new link */}
      <div style={S.section}>
        <div style={S.sectionLabel}>Create New Link</div>
        <select
          style={S.select}
          value={selectedFmeaId}
          onChange={(e) => setSelectedFmeaId(e.target.value)}
        >
          <option value="">-- Select FMEA Item --</option>
          {unlinkedFmeaItems.map((it) => (
            <option key={it.id} value={it.id}>
              {it.potentialFailureMode || it.itemFunction || it.id} (RPN: {it.rpn})
            </option>
          ))}
        </select>
        <select
          style={S.select}
          value={selectedVsmId}
          onChange={(e) => setSelectedVsmId(e.target.value)}
        >
          <option value="">-- Select VSM Process Step --</option>
          {unlinkedCenters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <div style={{ display: "flex", gap: 6 }}>
          <Button
            appearance="primary"
            size="small"
            disabled={!selectedFmeaId || !selectedVsmId}
            onClick={handleCreateLink}
          >
            Link
          </Button>
          <Button
            appearance="subtle"
            size="small"
            onClick={handleCleanupOrphans}
            title="Remove references to deleted items"
          >
            Cleanup Orphans
          </Button>
        </div>
      </div>

      {/* Existing links */}
      <div style={S.section}>
        <div style={S.sectionLabel}>
          Existing Links ({linkPairs.length})
        </div>
        {linkPairs.length === 0 ? (
          <div style={S.empty}>No links yet. Select an FMEA item and VSM step above.</div>
        ) : (
          linkPairs.map((lp) => (
            <div key={`${lp.fmeaItemId}-${lp.vsmCenterId}`} style={S.linkRow}>
              <span style={S.badge("#C53030")}>FMEA</span>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {lp.fmeaLabel}
              </span>
              <span style={{ color: "#A0AEC0" }}>→</span>
              <span style={S.badge("#2B6CB0")}>VSM</span>
              <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {lp.vsmLabel}
              </span>
              <Button
                appearance="subtle"
                size="small"
                onClick={() => handleRemoveLink(lp.fmeaItemId, lp.vsmCenterId)}
                title="Remove this link"
                style={{ minWidth: 0, padding: "2px 6px", fontSize: 10 }}
              >
                ×
              </Button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
