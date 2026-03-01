/**
 * VsmTemplateWizard — Step-by-step wizard for creating a new VSM project.
 *
 * Steps:
 *   1. Project information (name, prepared by, description)
 *   2. Current vs Future state
 *   3. Optionally select a pre-built pharma template
 */

import React, { useState } from "react";
import { Button, Input, Label, Radio, RadioGroup } from "@fluentui/react-components";
import { VsmState, VsmWizardData } from "./types";
import { VSM_TEMPLATES } from "./constants";

interface Props {
  onComplete: (data: VsmWizardData) => void;
  onCancel: () => void;
}

export function VsmTemplateWizard({ onComplete, onCancel }: Props) {
  const [step, setStep] = useState(1);
  const [projectName, setProjectName] = useState("");
  const [preparedBy, setPreparedBy] = useState("");
  const [description, setDescription] = useState("");
  const [state, setState] = useState<VsmState>("current");
  const [templateId, setTemplateId] = useState<string>("");

  const canProceed = () => {
    if (step === 1) return projectName.trim().length > 0 && preparedBy.trim().length > 0;
    return true;
  };

  const handleFinish = () => {
    onComplete({
      projectName: projectName.trim(),
      description: description.trim(),
      preparedBy: preparedBy.trim(),
      state,
      templateId: templateId || undefined,
    });
  };

  return (
    <div style={{ padding: 0 }}>
      {/* Progress indicator */}
      <div style={{ display: "flex", marginBottom: 16, gap: 4 }}>
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              background: s <= step ? "#10B981" : "#e0e0e0",
              transition: "background 0.2s",
            }}
          />
        ))}
      </div>

      {/* Step 1: Project Info */}
      {step === 1 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 1: Project Information
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <Label htmlFor="vsmProjectName" required>Project Name</Label>
              <Input
                id="vsmProjectName"
                value={projectName}
                onChange={(_e, data) => setProjectName(data.value)}
                placeholder="e.g., mAb Drug Substance Value Stream"
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <Label htmlFor="vsmPreparedBy" required>Prepared By</Label>
              <Input
                id="vsmPreparedBy"
                value={preparedBy}
                onChange={(_e, data) => setPreparedBy(data.value)}
                placeholder="e.g., Jane Smith, Process Engineer"
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <Label htmlFor="vsmDescription">Description (optional)</Label>
              <Input
                id="vsmDescription"
                value={description}
                onChange={(_e, data) => setDescription(data.value)}
                placeholder="Brief description of scope..."
                style={{ width: "100%" }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 2: Current vs Future State */}
      {step === 2 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 2: Map State
          </h3>
          <p style={{ fontSize: 12, color: "#666", margin: "0 0 12px 0" }}>
            Are you mapping the current state (how things work today) or the future state (target improvements)?
          </p>
          <RadioGroup
            value={state}
            onChange={(_e, data) => setState(data.value as VsmState)}
          >
            <Radio value="current" label="Current State — Map the existing process as-is" />
            <Radio value="future" label="Future State — Design improved target process" />
          </RadioGroup>
        </div>
      )}

      {/* Step 3: Template Selection */}
      {step === 3 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 3: Template (Optional)
          </h3>
          {VSM_TEMPLATES.length > 0 ? (
            <div>
              <p style={{ fontSize: 12, color: "#666", margin: "0 0 12px 0" }}>
                Select a pre-built pharma VSM template, or start with a blank canvas.
              </p>
              <RadioGroup
                value={templateId}
                onChange={(_e, data) => setTemplateId(data.value)}
              >
                <Radio value="" label="Start blank (empty canvas)" />
                {VSM_TEMPLATES.map((tmpl) => (
                  <Radio
                    key={tmpl.id}
                    value={tmpl.id}
                    label={`${tmpl.name} (${tmpl.centers.length} steps)`}
                  />
                ))}
              </RadioGroup>
              {templateId && (
                <div
                  style={{
                    marginTop: 8,
                    padding: 8,
                    background: "#f5f5f5",
                    borderRadius: 4,
                    fontSize: 12,
                    color: "#555",
                  }}
                >
                  {VSM_TEMPLATES.find((t) => t.id === templateId)?.description}
                </div>
              )}
            </div>
          ) : (
            <div>
              <p style={{ fontSize: 12, color: "#666" }}>
                Templates are coming soon! For now, the map will start with a blank canvas.
                You can add process steps using the toolbar.
              </p>
              <div
                style={{
                  marginTop: 12,
                  padding: 10,
                  background: "#F0FFF4",
                  borderRadius: 4,
                  border: "1px solid #C6F6D5",
                  fontSize: 11,
                  color: "#276749",
                }}
              >
                <strong>Tip:</strong> After creating your map, use the toolbar to add Activity
                Centers, Inventory triangles, and connections. Each shape can be configured
                with pharma-specific data (CIP, SIP, Pre/Post times, etc.).
              </div>
            </div>
          )}
        </div>
      )}

      {/* Navigation buttons */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginTop: 20,
          paddingTop: 12,
          borderTop: "1px solid #e0e0e0",
        }}
      >
        <Button
          appearance="subtle"
          onClick={step === 1 ? onCancel : () => setStep(step - 1)}
        >
          {step === 1 ? "Cancel" : "Back"}
        </Button>
        {step < 3 ? (
          <Button
            appearance="primary"
            disabled={!canProceed()}
            onClick={() => setStep(step + 1)}
            style={{ background: "#10B981", borderColor: "#10B981" }}
          >
            Next
          </Button>
        ) : (
          <Button
            appearance="primary"
            onClick={handleFinish}
            style={{ background: "#10B981", borderColor: "#10B981" }}
          >
            Create VSM
          </Button>
        )}
      </div>
    </div>
  );
}
