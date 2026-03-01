/**
 * ImportWizard — 4-step wizard to import raw batch data from Excel
 * and summarize it into a VSM variable value.
 *
 * Steps:
 *   1. Select an Excel range containing raw data
 *   2. Choose target center and variable
 *   3. Choose summary method and preview result
 *   4. Confirm and apply (re-reads range to detect stale data)
 */

import React, { useState, useCallback } from "react";
import { Button } from "@fluentui/react-components";
import { ActivityCenter } from "./types";
import { getInputVariables } from "./constants";
import { RawDataService, SelectedRangeData } from "../services/RawDataService";
import {
  filterNonNumeric,
  summarize,
  dataQualityWarnings,
  SUMMARY_METHOD_LABELS,
  SummaryMethod,
  FilterResult,
} from "../services/StatisticalUtils";

interface ImportWizardProps {
  /** Activity centers available for import */
  centers: ActivityCenter[];
  /** Called when user confirms the import */
  onApply: (centerId: string, variableId: string, value: number) => void;
  /** Called when user cancels */
  onCancel: () => void;
}

const inputVariables = getInputVariables();

export function ImportWizard({ centers, onApply, onCancel }: ImportWizardProps) {
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Range data
  const [rangeData, setRangeData] = useState<SelectedRangeData | null>(null);
  const [filterResult, setFilterResult] = useState<FilterResult | null>(null);

  // Step 2: Target
  const [selectedCenterId, setSelectedCenterId] = useState(
    centers.length > 0 ? centers[0].id : "",
  );
  const [selectedVariableId, setSelectedVariableId] = useState(
    inputVariables.length > 0 ? inputVariables[0].id : "",
  );

  // Step 3: Method
  const [method, setMethod] = useState<SummaryMethod>("mean");
  const [previewValue, setPreviewValue] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  // Step 4: Confirm
  const [applying, setApplying] = useState(false);

  // --- Step 1: Read Selection ---
  const handleReadSelection = useCallback(async () => {
    setError(null);
    try {
      const data = await RawDataService.readSelectedRange();
      if (data.values.length === 0) {
        setError("No data in the selected range. Select cells with numeric data.");
        return;
      }
      const filtered = filterNonNumeric(data.values);
      if (filtered.numbers.length === 0) {
        setError("No numeric values found in the selection.");
        return;
      }
      setRangeData(data);
      setFilterResult(filtered);
      setWarnings(dataQualityWarnings(filtered));
      setStep(2);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(`Could not read selection: ${msg}. Make sure Excel is connected.`);
    }
  }, []);

  // --- Step 3: Preview ---
  const handlePreview = useCallback(() => {
    if (!filterResult) return;
    const value = summarize(filterResult.numbers, method);
    setPreviewValue(value);
    setStep(4);
  }, [filterResult, method]);

  // --- Step 4: Apply ---
  const handleApply = useCallback(async () => {
    if (!rangeData || !filterResult || previewValue === null) return;

    setApplying(true);
    setError(null);

    try {
      // Re-read the range to detect stale data
      const freshValues = await RawDataService.readRangeByAddress(rangeData.address);
      const freshFiltered = filterNonNumeric(freshValues);
      const freshResult = summarize(freshFiltered.numbers, method);

      // Check if data changed
      if (Math.abs(freshResult - previewValue) > 0.001) {
        setError(
          `Data in ${rangeData.address} changed since you read it. ` +
            `Original result: ${previewValue.toFixed(2)}, new result: ${freshResult.toFixed(2)}. ` +
            `Go back to Step 1 to re-read.`,
        );
        setApplying(false);
        return;
      }

      // Write audit entry
      const center = centers.find((c) => c.id === selectedCenterId);
      const variable = inputVariables.find((v) => v.id === selectedVariableId);
      await RawDataService.createImportAuditEntry({
        variableId: selectedVariableId,
        variableName: variable?.name || selectedVariableId,
        centerId: selectedCenterId,
        centerLabel: center?.label || selectedCenterId,
        sourceRange: rangeData.address,
        method,
        result: previewValue,
        totalRows: filterResult.totalCount,
        excludedRows: filterResult.excludedCount,
      }).catch(() => {});

      onApply(selectedCenterId, selectedVariableId, previewValue);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      setError(`Apply failed: ${msg}`);
    } finally {
      setApplying(false);
    }
  }, [
    rangeData,
    filterResult,
    previewValue,
    method,
    selectedCenterId,
    selectedVariableId,
    centers,
    onApply,
  ]);

  // --- Styles ---
  const S = {
    container: { fontSize: 12 },
    stepHeader: {
      fontSize: 13,
      fontWeight: 600 as const,
      color: "#2B6CB0",
      marginBottom: 8,
    },
    stepIndicator: {
      display: "flex",
      gap: 4,
      marginBottom: 12,
      fontSize: 10,
    },
    stepDot: (active: boolean) => ({
      width: 20,
      height: 20,
      borderRadius: "50%",
      display: "flex",
      alignItems: "center" as const,
      justifyContent: "center" as const,
      background: active ? "#2B6CB0" : "#E2E8F0",
      color: active ? "#fff" : "#718096",
      fontWeight: 600 as const,
      fontSize: 10,
    }),
    field: { marginBottom: 10 },
    label: {
      display: "block",
      fontSize: 11,
      fontWeight: 500 as const,
      color: "#4A5568",
      marginBottom: 3,
    },
    select: {
      width: "100%",
      padding: "5px 8px",
      fontSize: 12,
      border: "1px solid #CBD5E0",
      borderRadius: 4,
    },
    warning: {
      padding: 6,
      background: "#FFFBEB",
      border: "1px solid #F6E05E",
      borderRadius: 4,
      fontSize: 11,
      color: "#744210",
      marginBottom: 8,
    },
    info: {
      padding: 6,
      background: "#EBF8FF",
      borderRadius: 4,
      fontSize: 11,
      color: "#2B6CB0",
      marginBottom: 8,
    },
    result: {
      padding: 10,
      background: "#F0FFF4",
      border: "1px solid #68D391",
      borderRadius: 6,
      fontSize: 14,
      fontWeight: 700 as const,
      textAlign: "center" as const,
      color: "#276749",
      marginBottom: 10,
    },
    buttons: {
      display: "flex",
      gap: 8,
      justifyContent: "flex-end" as const,
      marginTop: 12,
    },
  };

  return (
    <div style={S.container}>
      {/* Step indicator */}
      <div style={S.stepIndicator}>
        {[1, 2, 3, 4].map((s) => (
          <div key={s} style={S.stepDot(s <= step)}>
            {s}
          </div>
        ))}
        <span style={{ fontSize: 10, color: "#718096", marginLeft: 4 }}>
          {step === 1 && "Select Range"}
          {step === 2 && "Choose Target"}
          {step === 3 && "Summary Method"}
          {step === 4 && "Confirm & Apply"}
        </span>
      </div>

      {/* Error */}
      {error && (
        <div
          style={{
            padding: 6,
            background: "#FFF5F5",
            border: "1px solid #FC8181",
            borderRadius: 4,
            fontSize: 11,
            color: "#C53030",
            marginBottom: 8,
          }}
        >
          {error}
        </div>
      )}

      {/* Step 1: Select Range */}
      {step === 1 && (
        <div>
          <div style={S.stepHeader}>Step 1: Select Data Range</div>
          <p style={{ fontSize: 11, color: "#666", marginBottom: 8 }}>
            In Excel, select the cells containing your raw batch data (e.g., a
            column of process times), then click "Read Selection".
          </p>
          <Button appearance="primary" onClick={handleReadSelection}>
            Read Selection
          </Button>
        </div>
      )}

      {/* Step 2: Choose Target */}
      {step === 2 && rangeData && filterResult && (
        <div>
          <div style={S.stepHeader}>Step 2: Choose Target</div>
          <div style={S.info}>
            Source: <strong>{rangeData.address}</strong> — {filterResult.numbers.length}{" "}
            numeric values ({filterResult.excludedCount} excluded)
          </div>
          {warnings.map((w, i) => (
            <div key={i} style={S.warning}>
              {w}
            </div>
          ))}
          <div style={S.field}>
            <label style={S.label}>Process Step</label>
            <select
              style={S.select}
              value={selectedCenterId}
              onChange={(e) => setSelectedCenterId(e.target.value)}
            >
              {centers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div style={S.field}>
            <label style={S.label}>Variable</label>
            <select
              style={S.select}
              value={selectedVariableId}
              onChange={(e) => setSelectedVariableId(e.target.value)}
            >
              {inputVariables.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.abbreviation}, {v.unit})
                </option>
              ))}
            </select>
          </div>
          <div style={S.buttons}>
            <Button appearance="subtle" onClick={() => setStep(1)}>
              Back
            </Button>
            <Button appearance="primary" onClick={() => setStep(3)}>
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Summary Method */}
      {step === 3 && filterResult && (
        <div>
          <div style={S.stepHeader}>Step 3: Summary Method</div>
          <div style={S.info}>
            Source: <strong>{rangeData?.address}</strong> — {filterResult.numbers.length}{" "}
            values
          </div>
          <div style={S.field}>
            <label style={S.label}>How to summarize</label>
            <select
              style={S.select}
              value={method}
              onChange={(e) => setMethod(e.target.value as SummaryMethod)}
            >
              {(Object.keys(SUMMARY_METHOD_LABELS) as SummaryMethod[]).map(
                (m) => (
                  <option key={m} value={m}>
                    {SUMMARY_METHOD_LABELS[m]}
                  </option>
                ),
              )}
            </select>
          </div>
          <div style={S.field}>
            <div style={{ fontSize: 11, color: "#666", marginBottom: 3 }}>
              Preview:
            </div>
            <div style={{ ...S.result, fontSize: 12, fontWeight: 500 }}>
              {summarize(filterResult.numbers, method).toFixed(3)}
            </div>
          </div>
          <div style={S.buttons}>
            <Button appearance="subtle" onClick={() => setStep(2)}>
              Back
            </Button>
            <Button appearance="primary" onClick={handlePreview}>
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Step 4: Confirm */}
      {step === 4 && previewValue !== null && (
        <div>
          <div style={S.stepHeader}>Step 4: Confirm & Apply</div>
          <div style={S.info}>
            Source: <strong>{rangeData?.address}</strong>
          </div>
          <div
            style={{
              background: "#fafafa",
              border: "1px solid #e2e8f0",
              borderRadius: 4,
              padding: 8,
              fontSize: 11,
              marginBottom: 10,
            }}
          >
            <div>
              <strong>Center:</strong>{" "}
              {centers.find((c) => c.id === selectedCenterId)?.label || "?"}
            </div>
            <div>
              <strong>Variable:</strong>{" "}
              {inputVariables.find((v) => v.id === selectedVariableId)?.name || "?"}
            </div>
            <div>
              <strong>Method:</strong> {SUMMARY_METHOD_LABELS[method]}
            </div>
            <div>
              <strong>Data points:</strong> {filterResult?.numbers.length} (
              {filterResult?.excludedCount} excluded)
            </div>
          </div>
          <div style={S.result}>{previewValue.toFixed(3)}</div>
          {warnings.length > 0 && (
            <div style={S.warning}>
              Review warnings above before applying. In GMP environments,
              assumed values can be as dangerous as wrong values.
            </div>
          )}
          <div style={S.buttons}>
            <Button appearance="subtle" onClick={() => setStep(3)}>
              Back
            </Button>
            <Button appearance="subtle" onClick={onCancel}>
              Cancel
            </Button>
            <Button
              appearance="primary"
              disabled={applying}
              onClick={handleApply}
            >
              {applying ? "Applying..." : "Apply Value"}
            </Button>
          </div>
        </div>
      )}

      {/* Cancel button always visible at bottom */}
      {step === 1 && (
        <div style={{ ...S.buttons, marginTop: 20 }}>
          <Button appearance="subtle" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}
    </div>
  );
}
