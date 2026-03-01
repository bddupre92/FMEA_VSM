/**
 * FmeaTemplateWizard — Step-by-step wizard for creating a new FMEA.
 *
 * Steps:
 *   1. Select FMEA type (DFMEA / PFMEA)
 *   2. Select industry segment
 *   3. Enter project info (name, prepared by)
 *   4. Optionally select a pre-built template
 */

import React, { useState } from "react";
import {
  Button,
  Input,
  Label,
  Radio,
  RadioGroup,
  Select,
} from "@fluentui/react-components";
import { FmeaType, IndustrySegment, FmeaWizardData } from "./types";
import { FMEA_TEMPLATES } from "./constants";

interface Props {
  onComplete: (data: FmeaWizardData) => void;
  onCancel: () => void;
}

const SEGMENTS: { value: IndustrySegment; label: string }[] = [
  { value: "drug_product", label: "Drug Product Operations" },
  { value: "drug_substance", label: "Drug Substance Operations" },
  { value: "cell_gene_therapy", label: "Cell & Gene Therapy" },
  { value: "regulatory", label: "Regulatory / Submissions" },
  { value: "clinical", label: "Clinical Process Mapping" },
  { value: "general", label: "General Manufacturing" },
];

export function FmeaTemplateWizard({ onComplete, onCancel }: Props) {
  const [step, setStep] = useState(1);
  const [fmeaType, setFmeaType] = useState<FmeaType>("PFMEA");
  const [segment, setSegment] = useState<IndustrySegment>("drug_product");
  const [projectName, setProjectName] = useState("");
  const [preparedBy, setPreparedBy] = useState("");
  const [description, setDescription] = useState("");
  const [templateId, setTemplateId] = useState<string>("");

  const availableTemplates = FMEA_TEMPLATES.filter(
    (t) => t.segment === segment && t.fmeaType === fmeaType
  );

  const canProceed = () => {
    if (step === 3) return projectName.trim().length > 0 && preparedBy.trim().length > 0;
    return true;
  };

  const handleFinish = () => {
    onComplete({
      fmeaType,
      industrySegment: segment,
      projectName: projectName.trim(),
      description: description.trim(),
      preparedBy: preparedBy.trim(),
      templateId: templateId || undefined,
    });
  };

  return (
    <div style={{ padding: 0 }}>
      {/* Progress indicator */}
      <div style={{ display: "flex", marginBottom: 16, gap: 4 }}>
        {[1, 2, 3, 4].map((s) => (
          <div
            key={s}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              background: s <= step ? "#0078d4" : "#e0e0e0",
              transition: "background 0.2s",
            }}
          />
        ))}
      </div>

      {/* Step 1: FMEA Type */}
      {step === 1 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 1: FMEA Type
          </h3>
          <RadioGroup
            value={fmeaType}
            onChange={(_e, data) => setFmeaType(data.value as FmeaType)}
          >
            <Radio value="PFMEA" label="Process FMEA (PFMEA) — Analyze manufacturing process risks" />
            <Radio value="DFMEA" label="Design FMEA (DFMEA) — Analyze product/device design risks" />
          </RadioGroup>
        </div>
      )}

      {/* Step 2: Industry Segment */}
      {step === 2 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 2: Industry Segment
          </h3>
          <RadioGroup
            value={segment}
            onChange={(_e, data) => {
              setSegment(data.value as IndustrySegment);
              setTemplateId(""); // reset template when segment changes
            }}
          >
            {SEGMENTS.map((seg) => (
              <Radio key={seg.value} value={seg.value} label={seg.label} />
            ))}
          </RadioGroup>
        </div>
      )}

      {/* Step 3: Project Info */}
      {step === 3 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 3: Project Information
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <Label htmlFor="projectName" required>Project Name</Label>
              <Input
                id="projectName"
                value={projectName}
                onChange={(_e, data) => setProjectName(data.value)}
                placeholder="e.g., Filling Line PFMEA - Building 3"
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <Label htmlFor="preparedBy" required>Prepared By</Label>
              <Input
                id="preparedBy"
                value={preparedBy}
                onChange={(_e, data) => setPreparedBy(data.value)}
                placeholder="e.g., Jane Smith, Process Engineer"
                style={{ width: "100%" }}
              />
            </div>
            <div>
              <Label htmlFor="description">Description (optional)</Label>
              <Input
                id="description"
                value={description}
                onChange={(_e, data) => setDescription(data.value)}
                placeholder="Brief description of scope..."
                style={{ width: "100%" }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Step 4: Template Selection */}
      {step === 4 && (
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 600, margin: "0 0 12px 0" }}>
            Step 4: Template (Optional)
          </h3>
          {availableTemplates.length > 0 ? (
            <div>
              <p style={{ fontSize: 12, color: "#666", margin: "0 0 12px 0" }}>
                Select a pre-built template with sample failure modes, or start blank.
              </p>
              <RadioGroup
                value={templateId}
                onChange={(_e, data) => setTemplateId(data.value)}
              >
                <Radio value="" label="Start blank (empty rows)" />
                {availableTemplates.map((tmpl) => (
                  <Radio
                    key={tmpl.id}
                    value={tmpl.id}
                    label={`${tmpl.name} (${tmpl.sampleItems.length} items)`}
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
                  {availableTemplates.find((t) => t.id === templateId)?.description}
                </div>
              )}
            </div>
          ) : (
            <div>
              <p style={{ fontSize: 12, color: "#666" }}>
                No templates available for this combination of FMEA type and segment.
                The worksheet will start with empty rows.
              </p>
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
        {step < 4 ? (
          <Button
            appearance="primary"
            disabled={!canProceed()}
            onClick={() => setStep(step + 1)}
          >
            Next
          </Button>
        ) : (
          <Button appearance="primary" onClick={handleFinish}>
            Create FMEA
          </Button>
        )}
      </div>
    </div>
  );
}
