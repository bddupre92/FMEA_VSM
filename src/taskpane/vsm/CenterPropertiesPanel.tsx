/**
 * CenterPropertiesPanel — Editable property form for the selected VSM center.
 *
 * Shows common fields (label, operation tag, notes) plus type-specific fields:
 *   - Activity: pharma type, all input variables from VARIABLE_REGISTRY
 *   - Inventory: quantity, days of supply
 *   - Customer/Supplier: role, demand rate, demand period
 *   - Kaizen Burst: description, priority
 */

import React from "react";
import { Button, Input, Label, Select } from "@fluentui/react-components";
import {
  VsmCenter,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  KaizenBurstCenter,
  PharmaActivityType,
} from "./types";
import { getInputVariables, getVariable, PHARMA_ACTIVITY_TYPES } from "./constants";

interface Props {
  center: VsmCenter | null;
  onUpdate: (id: string, updates: Partial<VsmCenter>) => void;
  onDelete: (id: string) => void;
}

export function CenterPropertiesPanel({ center, onUpdate, onDelete }: Props) {
  if (!center) {
    return (
      <div style={{ padding: 16, textAlign: "center", color: "#999", fontSize: 12 }}>
        Select a shape on the canvas to edit its properties.
      </div>
    );
  }

  /** Update a top-level field */
  const updateField = (key: string, value: unknown) => {
    onUpdate(center.id, { [key]: value } as Partial<VsmCenter>);
  };

  /** Update a variable value */
  const updateVariable = (varId: string, value: number) => {
    onUpdate(center.id, {
      variables: { ...center.variables, [varId]: value },
    } as Partial<VsmCenter>);
  };

  const inputVars = getInputVariables();

  return (
    <div style={{ fontSize: 12 }}>
      <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px 0" }}>
        Properties
      </h3>

      {/* Center type badge */}
      <div
        style={{
          display: "inline-block",
          padding: "2px 8px",
          borderRadius: 3,
          fontSize: 10,
          fontWeight: 600,
          background: center.type === "activity" ? "#DBEAFE" : "#F3F4F6",
          color: center.type === "activity" ? "#1D4ED8" : "#4B5563",
          marginBottom: 12,
          textTransform: "uppercase",
        }}
      >
        {center.type.replace("_", " ")}
      </div>

      {/* --- Common fields --- */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div>
          <Label size="small" htmlFor="centerLabel">Label</Label>
          <Input
            id="centerLabel"
            size="small"
            value={center.label}
            onChange={(_e, data) => updateField("label", data.value)}
            style={{ width: "100%" }}
          />
        </div>
        <div>
          <Label size="small" htmlFor="centerTag">Operation Tag (A-Z)</Label>
          <Input
            id="centerTag"
            size="small"
            value={center.operationTag || ""}
            onChange={(_e, data) => updateField("operationTag", data.value.toUpperCase().slice(0, 2))}
            placeholder="e.g., A, B, C..."
            style={{ width: 60 }}
          />
        </div>
      </div>

      {/* --- Activity-specific fields --- */}
      {center.type === "activity" && (
        <div style={{ marginTop: 12 }}>
          <div style={{ borderTop: "1px solid #eee", paddingTop: 8 }}>
            <Label size="small">Pharma Type</Label>
            <Select
              size="small"
              value={(center as ActivityCenter).pharmaType}
              onChange={(_e, data) => {
                const meta = PHARMA_ACTIVITY_TYPES.find((a) => a.type === data.value);
                updateField("pharmaType", data.value);
                if (meta) {
                  updateField("lineType", meta.lineType);
                }
              }}
              style={{ width: "100%" }}
            >
              <optgroup label="In-Line">
                {PHARMA_ACTIVITY_TYPES.filter((a) => a.lineType === "in_line").map((a) => (
                  <option key={a.type} value={a.type}>{a.label}</option>
                ))}
              </optgroup>
              <optgroup label="Off-Line">
                {PHARMA_ACTIVITY_TYPES.filter((a) => a.lineType === "off_line").map((a) => (
                  <option key={a.type} value={a.type}>{a.label}</option>
                ))}
              </optgroup>
            </Select>

            <div
              style={{
                marginTop: 4,
                fontSize: 10,
                color: (center as ActivityCenter).lineType === "in_line" ? "#2563EB" : "#6B7280",
                fontWeight: 600,
              }}
            >
              {(center as ActivityCenter).lineType === "in_line"
                ? "In-Line (contributes to lead time)"
                : "Off-Line (parallel, not in lead time)"}
            </div>
          </div>

          {/* Value Category (VA/BVA/NVA) */}
          <div style={{ marginTop: 8, borderTop: "1px solid #eee", paddingTop: 8 }}>
            <Label size="small">Value Category</Label>
            <Select
              size="small"
              value={(center as ActivityCenter).valueCategory || "va"}
              onChange={(_e, data) => updateField("valueCategory", data.value)}
              style={{ width: "100%" }}
            >
              <option value="va">Value Add (VA)</option>
              <option value="bva">Business Value Add (BVA)</option>
              <option value="nva">Non-Value Add (NVA)</option>
            </Select>
            <div style={{ marginTop: 2, fontSize: 9, color: "#888" }}>
              {(center as ActivityCenter).valueCategory === "bva"
                ? "Required by business but not valued by customer (e.g., documentation, QC testing)"
                : (center as ActivityCenter).valueCategory === "nva"
                  ? "Pure waste — waiting, rework, unnecessary transport"
                  : "Directly transforms the product for the customer"}
            </div>
          </div>

          {/* Variable inputs */}
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#555", marginBottom: 6 }}>
              Time Variables
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {inputVars.filter((v) => v.category === "time").map((v) => (
                <div key={v.id}>
                  <Label size="small" title={v.description}>
                    {v.abbreviation} ({v.unit})
                  </Label>
                  <Input
                    size="small"
                    type="number"
                    value={String(center.variables[v.id] ?? v.defaultValue)}
                    onChange={(_e, data) => updateVariable(v.id, parseFloat(data.value) || 0)}
                    style={{ width: "100%" }}
                  />
                </div>
              ))}
            </div>

            {/* Calculated Equipment Time (read-only display) */}
            {(() => {
              const vars = center.variables;
              const et = (vars.pre_time || 0) + (vars.process_time || 0) + (vars.post_time || 0) + (vars.cip_time || 0) + (vars.sip_time || 0);
              return (
                <div style={{ marginTop: 6, padding: "4px 8px", background: "#F0FFF4", borderRadius: 4, fontSize: 11, color: "#276749" }}>
                  <strong>Equipment Time:</strong> {et} min
                </div>
              );
            })()}
          </div>

          {/* Other input variables */}
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: "#555", marginBottom: 6 }}>
              Capacity & Quality
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {inputVars.filter((v) => ["percentage", "count", "quantity", "rate"].includes(v.category)).map((v) => (
                <div key={v.id}>
                  <Label size="small" title={v.description}>
                    {v.abbreviation} {v.unit ? `(${v.unit})` : ""}
                  </Label>
                  <Input
                    size="small"
                    type="number"
                    value={String(center.variables[v.id] ?? v.defaultValue)}
                    onChange={(_e, data) => updateVariable(v.id, parseFloat(data.value) || 0)}
                    style={{ width: "100%" }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* --- Inventory-specific fields --- */}
      {center.type === "inventory" && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div>
            <Label size="small">Quantity (batches/units)</Label>
            <Input
              size="small"
              type="number"
              value={String((center as InventoryCenter).quantity)}
              onChange={(_e, data) => updateField("quantity", parseFloat(data.value) || 0)}
              style={{ width: "100%" }}
            />
          </div>
          <div>
            <Label size="small">Days of Supply</Label>
            <Input
              size="small"
              type="number"
              value={String((center as InventoryCenter).daysOfSupply)}
              onChange={(_e, data) => updateField("daysOfSupply", parseFloat(data.value) || 0)}
              style={{ width: "100%" }}
            />
          </div>
        </div>
      )}

      {/* --- Customer/Supplier-specific fields --- */}
      {center.type === "customer_supplier" && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div>
            <Label size="small">Role</Label>
            <Select
              size="small"
              value={(center as CustomerSupplierCenter).role}
              onChange={(_e, data) => updateField("role", data.value)}
              style={{ width: "100%" }}
            >
              <option value="supplier">Supplier</option>
              <option value="customer">Customer</option>
            </Select>
          </div>
          <div>
            <Label size="small">Demand Rate</Label>
            <Input
              size="small"
              type="number"
              value={String((center as CustomerSupplierCenter).demandRate)}
              onChange={(_e, data) => updateField("demandRate", parseFloat(data.value) || 0)}
              style={{ width: "100%" }}
            />
          </div>
          <div>
            <Label size="small">Demand Period</Label>
            <Select
              size="small"
              value={(center as CustomerSupplierCenter).demandPeriod}
              onChange={(_e, data) => updateField("demandPeriod", data.value)}
              style={{ width: "100%" }}
            >
              <option value="day">Per Day</option>
              <option value="week">Per Week</option>
              <option value="month">Per Month</option>
            </Select>
          </div>
        </div>
      )}

      {/* --- Kaizen-specific fields --- */}
      {center.type === "kaizen_burst" && (
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div>
            <Label size="small">Improvement Description</Label>
            <Input
              size="small"
              value={(center as KaizenBurstCenter).improvementDescription}
              onChange={(_e, data) => updateField("improvementDescription", data.value)}
              style={{ width: "100%" }}
            />
          </div>
          <div>
            <Label size="small">Priority</Label>
            <Select
              size="small"
              value={(center as KaizenBurstCenter).priority}
              onChange={(_e, data) => updateField("priority", data.value)}
              style={{ width: "100%" }}
            >
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </div>
        </div>
      )}

      {/* --- Notes (all types) --- */}
      <div style={{ marginTop: 12 }}>
        <Label size="small">Notes</Label>
        <Input
          size="small"
          value={center.notes || ""}
          onChange={(_e, data) => updateField("notes", data.value)}
          placeholder="Optional notes..."
          style={{ width: "100%" }}
        />
      </div>

      {/* --- Delete button --- */}
      <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid #eee" }}>
        <Button
          size="small"
          appearance="subtle"
          onClick={() => onDelete(center.id)}
          style={{ color: "#E53E3E", fontSize: 11 }}
        >
          Delete Shape
        </Button>
      </div>
    </div>
  );
}
