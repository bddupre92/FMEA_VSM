/**
 * FMEA Constants — Rating scales, column definitions, templates, and lookup tables.
 *
 * Pharma-specific severity, occurrence, and detection scales are calibrated for
 * GMP manufacturing environments with patient safety as the highest concern.
 */

import {
  FmeaColumn,
  FmeaTemplate,
  RatingScale,
  ActionPriority,
} from "./types";

// =============================================================================
// PHARMA-SPECIFIC RATING SCALES
// =============================================================================

export const SEVERITY_SCALE: RatingScale = {
  dimension: "severity",
  title: "Severity Rating Scale (Pharma)",
  entries: [
    { score: 10, label: "Hazardous", description: "Patient death or life-threatening injury. Class I recall. Consent decree.", example: "Wrong drug dispensed, lethal contamination", color: "#8B0000" },
    { score: 9, label: "Serious", description: "Serious patient injury or illness. FDA Warning Letter. Class I recall potential.", example: "Potency out of spec, endotoxin failure, sterility failure", color: "#CC0000" },
    { score: 8, label: "Major", description: "Significant GMP deviation requiring CAPA. Regulatory filing impact. Product reject.", example: "Particulate contamination, wrong label, failed stability", color: "#E53E3E" },
    { score: 7, label: "High", description: "Major batch deviation. Extended investigation. Potential field alert.", example: "Fill weight OOS, container closure defect, pH out of range", color: "#ED8936" },
    { score: 6, label: "Moderate-High", description: "Moderate deviation requiring investigation. Potential batch disposition delay.", example: "Environmental excursion, equipment malfunction during batch", color: "#ECC94B" },
    { score: 5, label: "Moderate", description: "Batch record deviation. Rework possible. Minor regulatory observation.", example: "Documentation error, minor process parameter excursion", color: "#F6E05E" },
    { score: 4, label: "Low-Moderate", description: "Minor deviation, product still meets spec. Additional testing required.", example: "Cosmetic defect, minor yield loss, in-process adjustment needed", color: "#C6F6D5" },
    { score: 3, label: "Low", description: "Minor quality event. No product impact. Internal corrective action.", example: "Cleaning verification retest, minor equipment adjustment", color: "#9AE6B4" },
    { score: 2, label: "Very Low", description: "Negligible effect. Noticed by trained operators only. No product risk.", example: "Slight process variation within limits, cosmetic-only issue", color: "#68D391" },
    { score: 1, label: "None", description: "No discernible effect on product, process, or patient.", example: "No observable failure effect", color: "#48BB78" },
  ],
};

export const OCCURRENCE_SCALE: RatingScale = {
  dimension: "occurrence",
  title: "Occurrence Rating Scale (Pharma)",
  entries: [
    { score: 10, label: "Very High", description: "Almost certain. Cpk < 0.33. Failure in >1 in 2 batches.", example: "Known systematic issue, no controls in place", color: "#8B0000" },
    { score: 9, label: "High", description: "Frequent. Cpk ~ 0.33. Failure in ~1 in 3 batches.", example: "Recurring issue, inadequate process controls", color: "#CC0000" },
    { score: 8, label: "High", description: "Repeated. Cpk ~ 0.51. Failure in ~1 in 8 batches.", example: "Sporadic but frequent failures, aging equipment", color: "#E53E3E" },
    { score: 7, label: "Moderately High", description: "Occasional. Cpk ~ 0.67. Failure in ~1 in 20 batches.", example: "Quarterly occurrence, material variability", color: "#ED8936" },
    { score: 6, label: "Moderate", description: "Infrequent. Cpk ~ 0.83. Failure in ~1 in 80 batches.", example: "Semi-annual occurrence, known weak point", color: "#ECC94B" },
    { score: 5, label: "Low-Moderate", description: "Uncommon. Cpk ~ 1.00. Failure in ~1 in 400 batches.", example: "Annual occurrence, well-controlled process with occasional upset", color: "#F6E05E" },
    { score: 4, label: "Low", description: "Rare. Cpk ~ 1.17. Failure in ~1 in 2,000 batches.", example: "Multi-year occurrence, mature process with robust controls", color: "#C6F6D5" },
    { score: 3, label: "Very Low", description: "Very rare. Cpk ~ 1.33. Failure in ~1 in 15,000 batches.", example: "Isolated historical event, strong preventive controls", color: "#9AE6B4" },
    { score: 2, label: "Remote", description: "Nearly impossible. Cpk ~ 1.50. Failure in ~1 in 150,000 batches.", example: "Only theoretical, validated process with redundant controls", color: "#68D391" },
    { score: 1, label: "Eliminated", description: "Impossible. Cpk > 1.67. Failure mode eliminated through design.", example: "Physically impossible, poka-yoke in place", color: "#48BB78" },
  ],
};

export const DETECTION_SCALE: RatingScale = {
  dimension: "detection",
  title: "Detection Rating Scale (Pharma)",
  entries: [
    { score: 10, label: "Undetectable", description: "No known detection method. Failure will reach patient.", example: "No test exists for this failure mode", color: "#8B0000" },
    { score: 9, label: "Very Remote", description: "Detection only after product release. Post-market surveillance only.", example: "Adverse event reporting, stability failure at patient site", color: "#CC0000" },
    { score: 8, label: "Remote", description: "Detection at final QA release only. No in-process detection.", example: "Final lot release testing only, no IPC checks", color: "#E53E3E" },
    { score: 7, label: "Very Low", description: "Detection at final inspection/testing. Late in process.", example: "Visual inspection at end of line, final analytical testing", color: "#ED8936" },
    { score: 6, label: "Low", description: "Detection via manual inspection/sampling. Human-dependent.", example: "Manual visual inspection, periodic grab samples", color: "#ECC94B" },
    { score: 5, label: "Moderate", description: "Detection via in-process checks or SPC with moderate confidence.", example: "In-process weight checks, environmental monitoring", color: "#F6E05E" },
    { score: 4, label: "Moderately High", description: "Detection via validated analytical method or automated IPC.", example: "HPLC assay, automated fill weight check, PAT sensor", color: "#C6F6D5" },
    { score: 3, label: "High", description: "Detection via automated 100% inspection or continuous monitoring.", example: "100% vision inspection, continuous bioburden monitor", color: "#9AE6B4" },
    { score: 2, label: "Very High", description: "Detection via multiple redundant automated systems.", example: "Redundant sensors + automated reject + reconciliation", color: "#68D391" },
    { score: 1, label: "Certain", description: "Detection guaranteed. Failure cannot pass to next step.", example: "Physical prevention (poka-yoke), interlock prevents progression", color: "#48BB78" },
  ],
};

// =============================================================================
// AIAG-VDA ACTION PRIORITY TABLE
// =============================================================================

/**
 * AIAG-VDA Action Priority lookup.
 * Based on the combination of Severity, Occurrence, and Detection scores.
 * Returns H (High), M (Medium), or L (Low) priority.
 */
export function getActionPriority(s: number, o: number, d: number): ActionPriority {
  // High priority: any of these conditions
  if (s >= 9 && o >= 4) return "H";
  if (s >= 9 && d >= 7) return "H";
  if (s >= 7 && o >= 7) return "H";
  if (s >= 7 && o >= 5 && d >= 5) return "H";
  if (o >= 8 && d >= 8) return "H";

  // Low priority: all scores are low
  if (s <= 4 && o <= 4 && d <= 4) return "L";
  if (s <= 3) return "L";
  if (s <= 5 && o <= 3) return "L";
  if (s <= 5 && o <= 4 && d <= 3) return "L";

  // Everything else is Medium
  return "M";
}

// =============================================================================
// FMEA TABLE COLUMN DEFINITIONS
// =============================================================================

export const FMEA_COLUMNS: FmeaColumn[] = [
  { header: "ID", key: "id", width: 200, type: "text" },
  { header: "Item / Function", key: "itemFunction", width: 180, type: "text" },
  { header: "Potential Failure Mode", key: "potentialFailureMode", width: 180, type: "text" },
  { header: "Potential Effect(s) of Failure", key: "potentialEffects", width: 200, type: "text" },
  { header: "SEV", key: "severity", width: 45, type: "dropdown", dropdownValues: ["1","2","3","4","5","6","7","8","9","10"] },
  { header: "Potential Cause(s)", key: "potentialCauses", width: 200, type: "text" },
  { header: "OCC", key: "occurrence", width: 45, type: "dropdown", dropdownValues: ["1","2","3","4","5","6","7","8","9","10"] },
  { header: "Prevention Controls", key: "preventionControls", width: 180, type: "text" },
  { header: "Detection Controls", key: "detectionControls", width: 180, type: "text" },
  { header: "DET", key: "detection", width: 45, type: "dropdown", dropdownValues: ["1","2","3","4","5","6","7","8","9","10"] },
  { header: "RPN", key: "rpn", width: 55, type: "formula", formulaTemplate: "=E{row}*G{row}*J{row}" },
  { header: "AP", key: "actionPriority", width: 35, type: "text" },
  { header: "Recommended Actions", key: "recommendedActions", width: 200, type: "text" },
  { header: "Responsible", key: "responsible", width: 120, type: "text" },
  { header: "Target Date", key: "targetDate", width: 100, type: "date" },
  { header: "Status", key: "status", width: 90, type: "dropdown", dropdownValues: ["Open", "In Progress", "Completed", "Verified", "Overdue"] },
  { header: "New SEV", key: "newSeverity", width: 55, type: "dropdown", dropdownValues: ["1","2","3","4","5","6","7","8","9","10"] },
  { header: "New OCC", key: "newOccurrence", width: 55, type: "dropdown", dropdownValues: ["1","2","3","4","5","6","7","8","9","10"] },
  { header: "New DET", key: "newDetection", width: 55, type: "dropdown", dropdownValues: ["1","2","3","4","5","6","7","8","9","10"] },
  { header: "New RPN", key: "newRpn", width: 65, type: "formula", formulaTemplate: "=IF(AND(Q{row}<>\"\",R{row}<>\"\",S{row}<>\"\"),Q{row}*R{row}*S{row},\"\")" },
  { header: "Notes", key: "notes", width: 200, type: "text" },
];

/** Header row offset: rows 1-5 are the project header block, data table starts at row 6 */
export const HEADER_ROWS = 5;
/** Data table header is at row 6, first data row is row 7 */
export const TABLE_HEADER_ROW = HEADER_ROWS + 1;
export const FIRST_DATA_ROW = TABLE_HEADER_ROW + 1;

// =============================================================================
// CONDITIONAL FORMATTING RULES
// =============================================================================

export const RPN_THRESHOLDS = {
  low: { max: 50, color: "#C6EFCE", fontColor: "#006100" },      // Green
  medium: { max: 150, color: "#FFEB9C", fontColor: "#9C5700" },  // Yellow
  high: { max: 1000, color: "#FFC7CE", fontColor: "#9C0006" },   // Red
};

export const AP_COLORS = {
  H: { fill: "#FFC7CE", font: "#9C0006" },  // Red
  M: { fill: "#FFEB9C", font: "#9C5700" },  // Yellow
  L: { fill: "#C6EFCE", font: "#006100" },  // Green
};

// =============================================================================
// PHARMA FMEA TEMPLATES
// =============================================================================

export const FMEA_TEMPLATES: FmeaTemplate[] = [
  {
    id: "dp_filling",
    name: "Drug Product — Filling Line",
    description: "Vial washing, filling, stoppering, lyophilization, capping, visual inspection, labeling",
    segment: "drug_product",
    fmeaType: "PFMEA",
    sampleItems: [
      { itemFunction: "Vial Washing", potentialFailureMode: "Residual contaminants on vial interior", potentialEffects: "Particulate contamination in final product", severity: 8, potentialCauses: "Inadequate wash cycle parameters", occurrence: 3, preventionControls: "Validated wash cycle, WFI quality monitoring", detectionControls: "Rinse water TOC/conductivity testing", detection: 4 },
      { itemFunction: "Aseptic Filling", potentialFailureMode: "Fill volume out of specification", potentialEffects: "Patient receives incorrect dose", severity: 9, potentialCauses: "Pump calibration drift, tubing wear", occurrence: 3, preventionControls: "Pre-batch pump calibration, IPC weight checks", detectionControls: "100% in-process weight check, SPC monitoring", detection: 2 },
      { itemFunction: "Aseptic Filling", potentialFailureMode: "Microbial contamination during fill", potentialEffects: "Non-sterile product, patient infection risk", severity: 10, potentialCauses: "Aseptic technique failure, HEPA filter breach", occurrence: 2, preventionControls: "Grade A environment, media fill validation", detectionControls: "Environmental monitoring, sterility testing", detection: 7 },
      { itemFunction: "Stoppering", potentialFailureMode: "Incomplete stopper seating", potentialEffects: "Container closure integrity failure, sterility loss", severity: 9, potentialCauses: "Incorrect stopper dimensions, machine misalignment", occurrence: 2, preventionControls: "Incoming component inspection, machine setup verification", detectionControls: "100% visual/camera inspection for stopper position", detection: 3 },
      { itemFunction: "Lyophilization", potentialFailureMode: "Cake collapse or meltback", potentialEffects: "Product potency loss, reconstitution issues", severity: 7, potentialCauses: "Shelf temperature excursion, vacuum loss", occurrence: 3, preventionControls: "Validated lyo cycle, redundant vacuum system", detectionControls: "Pirani gauge monitoring, post-lyo visual inspection", detection: 4 },
      { itemFunction: "Visual Inspection", potentialFailureMode: "Defective vial passes inspection", potentialEffects: "Particulate or defective unit reaches patient", severity: 8, potentialCauses: "Inspector fatigue, inadequate lighting", occurrence: 4, preventionControls: "AQL-based inspection, inspector qualification", detectionControls: "100% manual or automated visual inspection", detection: 3 },
      { itemFunction: "Labeling", potentialFailureMode: "Wrong label applied to product", potentialEffects: "Patient receives wrong drug — Class I recall", severity: 10, potentialCauses: "Label mix-up, incorrect label selection", occurrence: 2, preventionControls: "Line clearance, barcode verification", detectionControls: "100% barcode scan verification", detection: 2 },
    ],
  },
  {
    id: "ds_downstream",
    name: "Drug Substance — Downstream Processing",
    description: "Protein A chromatography, viral inactivation, UF/DF, polishing, bulk fill",
    segment: "drug_substance",
    fmeaType: "PFMEA",
    sampleItems: [
      { itemFunction: "Protein A Chromatography", potentialFailureMode: "Low product recovery / yield loss", potentialEffects: "Batch yield below acceptance criteria", severity: 6, potentialCauses: "Column channeling, resin degradation", occurrence: 3, preventionControls: "Resin lifetime tracking, HETP testing", detectionControls: "UV/conductivity monitoring, yield calculation", detection: 3 },
      { itemFunction: "Protein A Chromatography", potentialFailureMode: "Host cell protein (HCP) carryover", potentialEffects: "Product purity failure, immunogenicity risk", severity: 8, potentialCauses: "Overloaded column, insufficient wash", occurrence: 3, preventionControls: "Validated loading capacity, wash volume controls", detectionControls: "HCP ELISA on eluate pool", detection: 4 },
      { itemFunction: "Viral Inactivation (Low pH)", potentialFailureMode: "Incomplete viral inactivation", potentialEffects: "Viral safety concern — patient risk", severity: 10, potentialCauses: "pH not reaching target, hold time insufficient", occurrence: 2, preventionControls: "Validated pH/time parameters, calibrated pH probe", detectionControls: "pH recording, timer verification", detection: 3 },
      { itemFunction: "UF/DF (Ultrafiltration/Diafiltration)", potentialFailureMode: "Product aggregation during concentration", potentialEffects: "High molecular weight species, efficacy/safety concern", severity: 7, potentialCauses: "Excessive TMP, temperature excursion", occurrence: 3, preventionControls: "TMP limits, temperature monitoring", detectionControls: "SEC-HPLC for aggregates", detection: 4 },
      { itemFunction: "Bulk Fill", potentialFailureMode: "Bioburden exceedance in bulk drug substance", potentialEffects: "Batch rejection, endotoxin risk", severity: 8, potentialCauses: "Extended hold time, inadequate cleaning", occurrence: 3, preventionControls: "Hold time limits, validated cleaning procedures", detectionControls: "Pre-fill bioburden testing", detection: 5 },
    ],
  },
  {
    id: "cgt_autologous",
    name: "Cell & Gene Therapy — Autologous CAR-T",
    description: "Apheresis receipt, cell selection, transduction, expansion, harvest, cryopreservation, QA release",
    segment: "cell_gene_therapy",
    fmeaType: "PFMEA",
    sampleItems: [
      { itemFunction: "Apheresis Receipt & Chain of Identity", potentialFailureMode: "Patient identity mismatch", potentialEffects: "Wrong cells processed — catastrophic patient safety event", severity: 10, potentialCauses: "Labeling error at collection site, transcription error", occurrence: 2, preventionControls: "Dual verification, barcode/RFID tracking", detectionControls: "Identity verification at receipt, HLA typing confirmation", detection: 2 },
      { itemFunction: "T-Cell Selection", potentialFailureMode: "Low CD3+ cell recovery", potentialEffects: "Insufficient starting material for manufacturing", severity: 7, potentialCauses: "Poor apheresis quality, reagent failure", occurrence: 4, preventionControls: "Incoming QC on apheresis, reagent lot qualification", detectionControls: "Post-selection cell count and viability", detection: 3 },
      { itemFunction: "Viral Vector Transduction", potentialFailureMode: "Low transduction efficiency", potentialEffects: "Sub-therapeutic CAR expression, treatment failure", severity: 8, potentialCauses: "Vector titer variability, MOI miscalculation", occurrence: 4, preventionControls: "Vector titer QC, validated MOI range", detectionControls: "Flow cytometry for CAR expression", detection: 3 },
      { itemFunction: "Cell Expansion", potentialFailureMode: "Microbial contamination during culture", potentialEffects: "Batch loss — no replacement for autologous product", severity: 10, potentialCauses: "Aseptic technique failure, media contamination", occurrence: 2, preventionControls: "Closed system processing, sterile connections", detectionControls: "Daily sterility checks, visual inspection", detection: 5 },
      { itemFunction: "Cryopreservation", potentialFailureMode: "Post-thaw viability below specification", potentialEffects: "Non-viable product, patient does not receive treatment", severity: 9, potentialCauses: "Controlled-rate freezer malfunction, DMSO concentration error", occurrence: 3, preventionControls: "CRF qualification, DMSO concentration verification", detectionControls: "Thaw sample viability testing from retention vials", detection: 4 },
      { itemFunction: "QA Release", potentialFailureMode: "Release of out-of-specification product", potentialEffects: "Patient receives non-conforming product", severity: 10, potentialCauses: "Data entry error, transcription mistake in CoA", occurrence: 2, preventionControls: "Second-person review, LIMS data integrity", detectionControls: "Independent QA review of all release data", detection: 2 },
    ],
  },
  {
    id: "regulatory_submission",
    name: "Regulatory — Submission Process",
    description: "IND/NDA/BLA preparation, submission, review response",
    segment: "regulatory",
    fmeaType: "PFMEA",
    sampleItems: [
      { itemFunction: "CMC Module 3 Preparation", potentialFailureMode: "Incomplete or inconsistent data package", potentialEffects: "FDA Refuse to File, 6+ month delay", severity: 7, potentialCauses: "Missing stability data, inconsistent batch records", occurrence: 4, preventionControls: "Submission checklist, gap analysis review", detectionControls: "QA review of CMC dossier, mock audit", detection: 4 },
      { itemFunction: "eCTD Compilation", potentialFailureMode: "Technical validation errors in eCTD", potentialEffects: "Rejection at gateway, submission delay", severity: 5, potentialCauses: "Incorrect hyperlinks, PDF formatting issues", occurrence: 5, preventionControls: "eCTD publishing tool validation checks", detectionControls: "Pre-submission technical validation", detection: 2 },
      { itemFunction: "Clinical Data Submission", potentialFailureMode: "Safety signal not adequately addressed", potentialEffects: "Clinical hold, REMS requirement", severity: 9, potentialCauses: "Incomplete adverse event analysis", occurrence: 3, preventionControls: "Pharmacovigilance review, DSMB oversight", detectionControls: "Independent safety review prior to submission", detection: 4 },
    ],
  },
];
