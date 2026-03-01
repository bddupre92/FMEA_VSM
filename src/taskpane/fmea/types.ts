/**
 * FMEA Data Model — TypeScript interfaces for all FMEA entities.
 *
 * Supports DFMEA (Design) and PFMEA (Process) with pharma-specific
 * industry segments: Drug Product, Drug Substance, Cell & Gene Therapy,
 * and enabling functions (Regulatory, Clinical, etc.).
 */

/** FMEA type classification */
export type FmeaType = "DFMEA" | "PFMEA";

/** Industry segment for pharma-specific templates and rating scales */
export type IndustrySegment =
  | "drug_product"        // Packaging, filling, lyophilization, visual inspection
  | "drug_substance"      // Cell culture, downstream (Protein A, UF/DF, viral inactivation)
  | "cell_gene_therapy"   // Autologous, allogeneic (apheresis, transduction, expansion)
  | "regulatory"          // Submission processes, audit readiness
  | "clinical"            // Clinical process mapping, patient flow
  | "general";            // Generic manufacturing

/** AIAG-VDA Action Priority levels */
export type ActionPriority = "H" | "M" | "L";

/** Action status tracking */
export type ActionStatus =
  | "open"
  | "in_progress"
  | "completed"
  | "verified"
  | "overdue";

/** A single FMEA line item (one row in the FMEA table) */
export interface FmeaItem {
  id: string;
  /** Row number in Excel (1-based, excluding header) */
  rowIndex: number;

  // --- Failure Analysis ---
  itemFunction: string;         // What is the item/process step?
  potentialFailureMode: string; // How could it fail?
  potentialEffects: string;     // What happens if it fails?
  severity: number;             // 1-10: How severe is the effect?
  potentialCauses: string;      // Why would it fail?
  occurrence: number;           // 1-10: How often does the cause occur?

  // --- Controls ---
  preventionControls: string;   // What prevents the cause?
  detectionControls: string;    // What detects the failure?
  detection: number;            // 1-10: How likely is detection?

  // --- Risk Assessment ---
  rpn: number;                  // Calculated: S × O × D (1-1000)
  actionPriority: ActionPriority; // AIAG-VDA: H/M/L based on S, O, D combination

  // --- Actions ---
  recommendedActions: string;
  responsible: string;
  targetDate: string;           // ISO date string
  status: ActionStatus;

  // --- Re-evaluation (after actions taken) ---
  newSeverity?: number;
  newOccurrence?: number;
  newDetection?: number;
  newRpn?: number;
  newActionPriority?: ActionPriority;

  // --- Metadata ---
  notes?: string;
  linkedVsmProcessId?: string;  // Links to VSM ActivityCenter ID (Phase 5)
}

/** FMEA Project metadata (header block in the worksheet) */
export interface FmeaProject {
  id: string;
  name: string;
  fmeaType: FmeaType;
  industrySegment: IndustrySegment;
  description?: string;

  // Team
  preparedBy: string;
  reviewedBy?: string;
  approvedBy?: string;

  // Dates
  createdDate: string;         // ISO date
  revisedDate?: string;
  targetCompletionDate?: string;

  // Document control
  version: string;
  documentNumber?: string;

  // Data
  items: FmeaItem[];

  // Worksheet reference
  worksheetName: string;
  tableName: string;

  // Sync metadata
  lastSyncAt?: string;
  lastSyncDirection?: "push" | "pull";
}

/** Column definition for the FMEA Excel table */
export interface FmeaColumn {
  header: string;
  key: keyof FmeaItem;
  width: number;
  type: "text" | "number" | "dropdown" | "formula" | "date";
  /** For dropdown type: allowed values */
  dropdownValues?: string[];
  /** For formula type: Excel formula template (use {row} for current row number) */
  formulaTemplate?: string;
}

/** Wizard step data for creating a new FMEA */
export interface FmeaWizardData {
  fmeaType: FmeaType;
  industrySegment: IndustrySegment;
  projectName: string;
  description: string;
  preparedBy: string;
  templateId?: string;  // If using a pre-built template
}

/** Pre-built template with sample failure modes */
export interface FmeaTemplate {
  id: string;
  name: string;
  description: string;
  segment: IndustrySegment;
  fmeaType: FmeaType;
  sampleItems: Partial<FmeaItem>[];
}

/** Rating scale entry for the guidance panel */
export interface RatingScaleEntry {
  score: number;
  label: string;
  description: string;
  example: string;
  color: string;  // Hex color for visual indicator
}

/** Complete rating scale for a dimension (Severity, Occurrence, or Detection) */
export interface RatingScale {
  dimension: "severity" | "occurrence" | "detection";
  title: string;
  entries: RatingScaleEntry[];
}
