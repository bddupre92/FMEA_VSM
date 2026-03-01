/**
 * FmeaWorksheetService — Creates and manages FMEA worksheets in Excel.
 *
 * Generates a fully formatted FMEA worksheet with:
 *   - Header block (rows 1-5): project metadata
 *   - 21-column Excel Table with frozen header row
 *   - Data validation dropdowns for S/O/D (1-10) and Status
 *   - Auto-calculated RPN formula (S × O × D)
 *   - Conditional formatting: RPN heatmap, AP colors, severity gradient
 *   - Pre-populated template data (if selected)
 */

/* global Excel */

import { FmeaWizardData, FmeaItem, FmeaProject } from "./types";
import {
  FMEA_COLUMNS,
  FMEA_TEMPLATES,
  HEADER_ROWS,
  TABLE_HEADER_ROW,
  FIRST_DATA_ROW,
  RPN_THRESHOLDS,
  AP_COLORS,
  getActionPriority,
} from "./constants";
import { v4 as uuidv4 } from "uuid";
import { sanitizeString, validateNumeric } from "../services/ValidationUtils";

/**
 * Parse a cell value to a number, returning `fallback` only when the cell
 * is empty/blank/NaN. Correctly preserves intentional zeros.
 */
function parseNum(val: unknown, fallback: number): number {
  if (val === null || val === undefined || val === "") return fallback;
  const n = Number(val);
  return Number.isNaN(n) ? fallback : n;
}

export class FmeaWorksheetService {
  /**
   * Create a new FMEA worksheet with full formatting.
   */
  static async createFmeaWorksheet(wizardData: FmeaWizardData): Promise<string> {
    const sheetName = `FMEA_${wizardData.projectName.replace(/[^a-zA-Z0-9]/g, "_").substring(0, 20)}`;

    await Excel.run(async (context) => {
      // 1. Create worksheet
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();

      const existing = sheets.items.find(
        (s) => s.name.toLowerCase() === sheetName.toLowerCase()
      );
      if (existing) existing.delete();

      const sheet = sheets.add(sheetName);
      sheet.activate();

      // 2. Write header block (rows 1-5)
      await this.writeHeaderBlock(sheet, context, wizardData);

      // 3. Write table headers (row 6)
      await this.writeTableHeaders(sheet, context);

      // 4. Get template data if selected
      const template = wizardData.templateId
        ? FMEA_TEMPLATES.find((t) => t.id === wizardData.templateId)
        : undefined;

      // 5. Write template data rows (if any)
      const dataRowCount = template ? template.sampleItems.length : 5; // 5 empty rows if no template
      await this.writeDataRows(sheet, context, template?.sampleItems || [], dataRowCount);

      // 6. Create Excel Table
      const lastCol = this.columnLetter(FMEA_COLUMNS.length);
      const tableRange = `A${HEADER_ROWS + 1}:${lastCol}${HEADER_ROWS + 1 + dataRowCount}`;
      const table = sheet.tables.add(tableRange, true);
      table.name = `FMEA_${sheetName}`;
      table.style = "TableStyleMedium2";

      // 7. Apply column widths
      for (let i = 0; i < FMEA_COLUMNS.length; i++) {
        const colLetter = this.columnLetter(i + 1);
        sheet.getRange(`${colLetter}:${colLetter}`).format.columnWidth = FMEA_COLUMNS[i].width;
      }

      // 8. Apply data validation dropdowns
      await this.applyDataValidation(sheet, context, dataRowCount);

      // 9. Apply conditional formatting
      await this.applyConditionalFormatting(sheet, context, dataRowCount);

      // 10. Freeze header rows + table header
      sheet.freezePanes.freezeRows(HEADER_ROWS + 1);

      // 11. Format header block
      await this.formatHeaderBlock(sheet, context);

      await context.sync();
    });

    return sheetName;
  }

  /**
   * Write the project header block (rows 1-5).
   */
  private static async writeHeaderBlock(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    data: FmeaWizardData
  ): Promise<void> {
    const headers: [string, string][] = [
      ["Project Name:", data.projectName],
      ["FMEA Type:", data.fmeaType === "DFMEA" ? "Design FMEA" : "Process FMEA"],
      ["Industry Segment:", this.formatSegment(data.industrySegment)],
      ["Prepared By:", data.preparedBy],
      ["Date:", new Date().toLocaleDateString()],
    ];

    for (let i = 0; i < headers.length; i++) {
      const row = i + 1;
      sheet.getRange(`A${row}`).values = [[headers[i][0]]];
      sheet.getRange(`B${row}`).values = [[headers[i][1]]];
      sheet.getRange(`A${row}`).format.font.bold = true;
      sheet.getRange(`A${row}`).format.font.color = "#333333";
    }

    // Merge and style the title area
    sheet.getRange("A1").format.font.size = 12;
    sheet.getRange("B1").format.font.size = 12;
    sheet.getRange("B1").format.font.bold = true;
    sheet.getRange("B1").format.font.color = "#0078d4";

    await context.sync();
  }

  /**
   * Write table column headers (row 6).
   */
  private static async writeTableHeaders(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext
  ): Promise<void> {
    const headerRow = HEADER_ROWS + 1;
    const headers = FMEA_COLUMNS.map((col) => col.header);

    for (let i = 0; i < headers.length; i++) {
      const colLetter = this.columnLetter(i + 1);
      sheet.getRange(`${colLetter}${headerRow}`).values = [[headers[i]]];
    }

    // Format header row
    const lastCol = this.columnLetter(FMEA_COLUMNS.length);
    const headerRange = sheet.getRange(`A${headerRow}:${lastCol}${headerRow}`);
    headerRange.format.font.bold = true;
    headerRange.format.font.size = 10;
    headerRange.format.horizontalAlignment = "Center";
    headerRange.format.wrapText = true;

    await context.sync();
  }

  /**
   * Write data rows with template data or empty rows.
   */
  private static async writeDataRows(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    sampleItems: Partial<FmeaItem>[],
    totalRows: number
  ): Promise<void> {
    for (let rowIdx = 0; rowIdx < totalRows; rowIdx++) {
      const excelRow = HEADER_ROWS + 2 + rowIdx; // +2 for header block + table header
      const item = sampleItems[rowIdx] || {};
      const id = (rowIdx + 1).toString();

      // Map data to column order
      const rowData: (string | number)[] = [
        id,
        item.itemFunction || "",
        item.potentialFailureMode || "",
        item.potentialEffects || "",
        item.severity || "",
        item.potentialCauses || "",
        item.occurrence || "",
        item.preventionControls || "",
        item.detectionControls || "",
        item.detection || "",
        "", // RPN — will be formula
        "", // AP — will be calculated
        item.recommendedActions || "",
        item.responsible || "",
        item.targetDate || "",
        item.status || "Open",
        "", // New SEV
        "", // New OCC
        "", // New DET
        "", // New RPN — will be formula
        item.notes || "",
      ];

      for (let colIdx = 0; colIdx < rowData.length; colIdx++) {
        const col = FMEA_COLUMNS[colIdx];
        const colLetter = this.columnLetter(colIdx + 1);
        const cellAddr = `${colLetter}${excelRow}`;

        if (col.type === "formula" && col.formulaTemplate) {
          // Insert formula
          const formula = col.formulaTemplate.replace(/\{row\}/g, excelRow.toString());
          sheet.getRange(cellAddr).formulas = [[formula]];
        } else if (rowData[colIdx] !== "") {
          sheet.getRange(cellAddr).values = [[rowData[colIdx]]];
        }
      }

      // Calculate and write Action Priority for template items with S/O/D data
      if (item.severity && item.occurrence && item.detection) {
        const ap = getActionPriority(item.severity, item.occurrence, item.detection);
        const apColLetter = this.columnLetter(12); // AP column (L)
        sheet.getRange(`${apColLetter}${excelRow}`).values = [[ap]];
      }
    }

    await context.sync();
  }

  /**
   * Apply data validation dropdowns for S/O/D and Status columns.
   */
  private static async applyDataValidation(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    dataRowCount: number
  ): Promise<void> {
    const firstRow = HEADER_ROWS + 2;
    const lastRow = firstRow + dataRowCount - 1;

    for (let colIdx = 0; colIdx < FMEA_COLUMNS.length; colIdx++) {
      const col = FMEA_COLUMNS[colIdx];
      if (col.type === "dropdown" && col.dropdownValues) {
        const colLetter = this.columnLetter(colIdx + 1);
        const range = sheet.getRange(`${colLetter}${firstRow}:${colLetter}${lastRow}`);
        range.dataValidation.rule = {
          list: {
            inCellDropDown: true,
            source: col.dropdownValues.join(","),
          },
        };
      }
    }

    await context.sync();
  }

  /**
   * Apply conditional formatting: RPN heatmap, AP colors, severity gradient.
   */
  private static async applyConditionalFormatting(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    dataRowCount: number
  ): Promise<void> {
    const firstRow = HEADER_ROWS + 2;
    const lastRow = firstRow + dataRowCount - 1;

    // --- RPN Column (K) ---
    const rpnColLetter = this.columnLetter(11); // RPN column
    const rpnRange = sheet.getRange(`${rpnColLetter}${firstRow}:${rpnColLetter}${lastRow}`);

    // Red for high RPN (>150)
    const rpnHighFormat = rpnRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    rpnHighFormat.cellValue.format.fill.color = RPN_THRESHOLDS.high.color;
    rpnHighFormat.cellValue.format.font.color = RPN_THRESHOLDS.high.fontColor;
    rpnHighFormat.cellValue.rule = { formula1: "150", operator: Excel.ConditionalCellValueOperator.greaterThan };

    // Yellow for medium RPN (51-150)
    const rpnMedFormat = rpnRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    rpnMedFormat.cellValue.format.fill.color = RPN_THRESHOLDS.medium.color;
    rpnMedFormat.cellValue.format.font.color = RPN_THRESHOLDS.medium.fontColor;
    rpnMedFormat.cellValue.rule = { formula1: "50", formula2: "150", operator: Excel.ConditionalCellValueOperator.between };

    // Green for low RPN (1-50)
    const rpnLowFormat = rpnRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    rpnLowFormat.cellValue.format.fill.color = RPN_THRESHOLDS.low.color;
    rpnLowFormat.cellValue.format.font.color = RPN_THRESHOLDS.low.fontColor;
    rpnLowFormat.cellValue.rule = { formula1: "1", formula2: "50", operator: Excel.ConditionalCellValueOperator.between };

    // --- Action Priority Column (L) ---
    const apColLetter = this.columnLetter(12);
    const apRange = sheet.getRange(`${apColLetter}${firstRow}:${apColLetter}${lastRow}`);

    const apHigh = apRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    apHigh.cellValue.format.fill.color = AP_COLORS.H.fill;
    apHigh.cellValue.format.font.color = AP_COLORS.H.font;
    apHigh.cellValue.rule = { formula1: '"H"', operator: Excel.ConditionalCellValueOperator.equalTo };

    const apMed = apRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    apMed.cellValue.format.fill.color = AP_COLORS.M.fill;
    apMed.cellValue.format.font.color = AP_COLORS.M.font;
    apMed.cellValue.rule = { formula1: '"M"', operator: Excel.ConditionalCellValueOperator.equalTo };

    const apLow = apRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    apLow.cellValue.format.fill.color = AP_COLORS.L.fill;
    apLow.cellValue.format.font.color = AP_COLORS.L.font;
    apLow.cellValue.rule = { formula1: '"L"', operator: Excel.ConditionalCellValueOperator.equalTo };

    // --- Severity Column (E) — color gradient ---
    const sevColLetter = this.columnLetter(5);
    const sevRange = sheet.getRange(`${sevColLetter}${firstRow}:${sevColLetter}${lastRow}`);

    const sevFormat = sevRange.conditionalFormats.add(Excel.ConditionalFormatType.colorScale);
    sevFormat.colorScale.criteria = [
      { color: "#48BB78", type: Excel.ConditionalFormatColorCriterionType.lowestValue },
      { color: "#ECC94B", type: Excel.ConditionalFormatColorCriterionType.percentile, value: "50" },
      { color: "#E53E3E", type: Excel.ConditionalFormatColorCriterionType.highestValue },
    ];

    // --- New RPN Column (T) — same as RPN ---
    const newRpnColLetter = this.columnLetter(20);
    const newRpnRange = sheet.getRange(`${newRpnColLetter}${firstRow}:${newRpnColLetter}${lastRow}`);

    const newRpnHigh = newRpnRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    newRpnHigh.cellValue.format.fill.color = RPN_THRESHOLDS.high.color;
    newRpnHigh.cellValue.format.font.color = RPN_THRESHOLDS.high.fontColor;
    newRpnHigh.cellValue.rule = { formula1: "150", operator: Excel.ConditionalCellValueOperator.greaterThan };

    const newRpnMed = newRpnRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    newRpnMed.cellValue.format.fill.color = RPN_THRESHOLDS.medium.color;
    newRpnMed.cellValue.format.font.color = RPN_THRESHOLDS.medium.fontColor;
    newRpnMed.cellValue.rule = { formula1: "50", formula2: "150", operator: Excel.ConditionalCellValueOperator.between };

    const newRpnLow = newRpnRange.conditionalFormats.add(Excel.ConditionalFormatType.cellValue);
    newRpnLow.cellValue.format.fill.color = RPN_THRESHOLDS.low.color;
    newRpnLow.cellValue.format.font.color = RPN_THRESHOLDS.low.fontColor;
    newRpnLow.cellValue.rule = { formula1: "1", formula2: "50", operator: Excel.ConditionalCellValueOperator.between };

    await context.sync();
  }

  /**
   * Format the header block with colors and spacing.
   */
  private static async formatHeaderBlock(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext
  ): Promise<void> {
    // Light blue background for header block
    const headerBlock = sheet.getRange(`A1:${this.columnLetter(FMEA_COLUMNS.length)}${HEADER_ROWS}`);
    headerBlock.format.fill.color = "#E8F4FD";
    headerBlock.format.font.size = 11;

    // Center-align S/O/D and RPN data columns
    const firstRow = HEADER_ROWS + 2;
    const lastRow = firstRow + 20; // cover plenty of rows
    const numericCols = [5, 7, 10, 11, 12, 17, 18, 19, 20]; // SEV, OCC, DET, RPN, AP, New S/O/D/RPN
    for (const colNum of numericCols) {
      const colLetter = this.columnLetter(colNum);
      sheet.getRange(`${colLetter}${firstRow}:${colLetter}${lastRow}`).format.horizontalAlignment = "Center";
    }

    await context.sync();
  }

  /**
   * Read all FMEA items from an existing worksheet.
   */
  static async readFmeaItems(sheetName: string): Promise<Partial<FmeaItem>[]> {
    const items: Partial<FmeaItem>[] = [];

    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const usedRange = sheet.getUsedRange();
      usedRange.load("values, rowCount");
      await context.sync();

      const startRow = HEADER_ROWS + 1; // table header row (0-indexed in values array = row 6)
      for (let i = startRow; i < usedRange.rowCount; i++) {
        const row = usedRange.values[i];
        if (!row[0] && !row[1]) continue; // skip empty rows

        items.push({
          id: String(row[0] || ""),
          itemFunction: String(row[1] || ""),
          potentialFailureMode: String(row[2] || ""),
          potentialEffects: String(row[3] || ""),
          severity: parseNum(row[4], 0),
          potentialCauses: String(row[5] || ""),
          occurrence: parseNum(row[6], 0),
          preventionControls: String(row[7] || ""),
          detectionControls: String(row[8] || ""),
          detection: parseNum(row[9], 0),
          rpn: parseNum(row[10], 0),
          actionPriority: (row[11] as "H" | "M" | "L") || undefined,
          recommendedActions: String(row[12] || ""),
          responsible: String(row[13] || ""),
          targetDate: String(row[14] || ""),
          status: String(row[15] || "Open") as FmeaItem["status"],
          newSeverity: parseNum(row[16], 0) || undefined,
          newOccurrence: parseNum(row[17], 0) || undefined,
          newDetection: parseNum(row[18], 0) || undefined,
          newRpn: parseNum(row[19], 0) || undefined,
          notes: String(row[20] || ""),
        });
      }
    });

    return items;
  }

  // ==========================================================================
  // VALIDATE WORKSHEET STRUCTURE
  // ==========================================================================

  /**
   * Validate that the FMEA worksheet has expected columns, building a
   * dynamic column-index map by header name (tolerates extra user columns).
   */
  static async validateFmeaWorksheetStructure(
    sheetName: string,
  ): Promise<{
    valid: boolean;
    columnMap: Record<string, number>;
    errors: string[];
  }> {
    const errors: string[] = [];
    const columnMap: Record<string, number> = {};

    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
      await context.sync();

      if (sheet.isNullObject) {
        errors.push(`Worksheet "${sheetName}" not found.`);
        return;
      }

      // Read the table header row (row 6)
      const headerRange = sheet.getRange(
        `A${TABLE_HEADER_ROW}:Z${TABLE_HEADER_ROW}`,
      );
      headerRange.load("values");
      await context.sync();

      const headers = headerRange.values[0].map((h) =>
        String(h || "").trim(),
      );

      // Build column map by matching expected header names
      for (const col of FMEA_COLUMNS) {
        const idx = headers.findIndex(
          (h) => h.toLowerCase() === col.header.toLowerCase(),
        );
        if (idx >= 0) {
          columnMap[col.key] = idx;
        } else {
          errors.push(`Missing required column: "${col.header}"`);
        }
      }
    });

    return { valid: errors.length === 0, columnMap, errors };
  }

  // ==========================================================================
  // PUSH TO EXCEL (task pane → Excel)
  // ==========================================================================

  /**
   * Push the full FmeaProject to its companion Excel worksheet.
   * Uses a single Excel.run with batch 2D-array writes for performance.
   * RPN column uses Excel formula: =SEV*OCC*DET.
   */
  static async pushToExcel(
    project: FmeaProject,
  ): Promise<{
    success: boolean;
    rowsWritten: number;
    warnings: string[];
  }> {
    const warnings: string[] = [];
    let rowsWritten = 0;

    await Excel.run(async (context) => {
      context.application.suspendApiCalculationUntilNextSync();

      const sheet = context.workbook.worksheets.getItemOrNullObject(
        project.worksheetName,
      );
      await context.sync();

      if (sheet.isNullObject) {
        throw new Error(
          `Worksheet "${project.worksheetName}" not found. Create the worksheet first.`,
        );
      }

      // Read current Excel data to detect unsynced edits
      const usedRange = sheet.getUsedRange();
      usedRange.load("values, rowCount");
      await context.sync();

      const existingRowCount = Math.max(0, usedRange.rowCount - TABLE_HEADER_ROW);
      if (existingRowCount > 0) {
        const excelIds = new Set<string>();
        for (let i = TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
          const id = String(usedRange.values[i][0] || "").trim();
          if (id) excelIds.add(id);
        }
        const taskPaneIds = new Set(project.items.map((item) => item.id));
        const excelOnlyIds = [...excelIds].filter((id) => !taskPaneIds.has(id));
        if (excelOnlyIds.length > 0) {
          warnings.push(
            `${excelOnlyIds.length} row(s) in Excel not in task pane will be overwritten.`,
          );
        }
      }

      // Migrate sequential IDs to UUIDs
      const items = project.items.map((item) => {
        if (!item.id || /^\d+$/.test(item.id) || item.id.length < 8) {
          return { ...item, id: uuidv4() };
        }
        return item;
      });

      // Build 2D values array from all FMEA items
      const values: (string | number)[][] = items.map((item) => [
        item.id,
        item.itemFunction || "",
        item.potentialFailureMode || "",
        item.potentialEffects || "",
        item.severity || "",
        item.potentialCauses || "",
        item.occurrence || "",
        item.preventionControls || "",
        item.detectionControls || "",
        item.detection || "",
        0, // RPN placeholder — will be overwritten by formula
        item.actionPriority || "",
        item.recommendedActions || "",
        item.responsible || "",
        item.targetDate || "",
        item.status || "Open",
        item.newSeverity || "",
        item.newOccurrence || "",
        item.newDetection || "",
        0, // New RPN placeholder — will be overwritten by formula
        item.notes || "",
      ]);

      if (values.length === 0) {
        warnings.push("No FMEA items to push.");
        return;
      }

      // Clear existing data rows
      const lastCol = this.columnLetter(FMEA_COLUMNS.length);
      const clearRange = sheet.getRange(
        `A${FIRST_DATA_ROW}:${lastCol}${FIRST_DATA_ROW + Math.max(existingRowCount, values.length) + 5}`,
      );
      clearRange.clear(Excel.ClearApplyTo.contents);

      // Write all data in a single batch operation
      const dataRange = sheet.getRange(
        `A${FIRST_DATA_ROW}:${lastCol}${FIRST_DATA_ROW + values.length - 1}`,
      );
      dataRange.values = values;

      // Insert formulas for RPN and New RPN columns
      for (const col of FMEA_COLUMNS) {
        if (col.type === "formula" && col.formulaTemplate) {
          const colIdx = FMEA_COLUMNS.indexOf(col);
          const colLetter = this.columnLetter(colIdx + 1);
          for (let i = 0; i < values.length; i++) {
            const row = FIRST_DATA_ROW + i;
            const formula = col.formulaTemplate.replace(/\{row\}/g, row.toString());
            sheet.getRange(`${colLetter}${row}`).formulas = [[formula]];
          }
        }
      }

      // Recalculate AP from S/O/D and write static values
      const apColIdx = FMEA_COLUMNS.findIndex((c) => c.key === "actionPriority");
      if (apColIdx >= 0) {
        const apColLetter = this.columnLetter(apColIdx + 1);
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.severity && item.occurrence && item.detection) {
            const ap = getActionPriority(item.severity, item.occurrence, item.detection);
            const row = FIRST_DATA_ROW + i;
            sheet.getRange(`${apColLetter}${row}`).values = [[ap]];
          }
        }
      }

      rowsWritten = values.length;
      await context.sync();
    });

    return { success: true, rowsWritten, warnings };
  }

  // ==========================================================================
  // PULL FROM EXCEL (Excel → task pane)
  // ==========================================================================

  /**
   * Pull FMEA items from the companion Excel worksheet.
   * Always recalculates RPN and AP from S/O/D values (never trusts formula cells).
   * Items with sequential numeric IDs get assigned UUIDv4.
   */
  static async pullFromExcel(
    sheetName: string,
  ): Promise<{
    items: FmeaItem[];
    newIds: string[];
    updatedIds: string[];
    invalidRows: Array<{ row: number; errors: string[] }>;
  }> {
    const pulledItems: FmeaItem[] = [];
    const newIds: string[] = [];
    const updatedIds: string[] = [];
    const invalidRows: Array<{ row: number; errors: string[] }> = [];

    await Excel.run(async (context) => {
      // Force recalculation so formula results are current
      context.application.calculate(Excel.CalculationType.full);

      const sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
      await context.sync();

      if (sheet.isNullObject) {
        throw new Error(`Worksheet "${sheetName}" not found.`);
      }

      const usedRange = sheet.getUsedRange();
      usedRange.load("values, rowCount");
      await context.sync();

      // Read each data row (skip header block + table header)
      for (let i = TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
        const row = usedRange.values[i];
        const rowErrors: string[] = [];

        // Skip completely empty rows
        if (!row[0] && !row[1] && !row[2]) continue;

        // Parse ID — assign UUID if missing or numeric-only
        let itemId = sanitizeString(row[0], 36);
        const isNewRow = !itemId || /^\d+$/.test(itemId) || itemId.length < 8;
        if (isNewRow) {
          itemId = uuidv4();
          newIds.push(itemId);
        } else {
          updatedIds.push(itemId);
        }

        // Parse S/O/D with validation (1-10 range)
        const severity = validateNumeric(row[4], 1, 10, 0);
        const occurrence = validateNumeric(row[6], 1, 10, 0);
        const detection = validateNumeric(row[9], 1, 10, 0);

        // Flag incomplete S/O/D
        if (severity === 0 || occurrence === 0 || detection === 0) {
          rowErrors.push("Incomplete S/O/D scores (must be 1-10)");
        }

        // Always recalculate RPN and AP from S/O/D (never trust formula cell)
        const rpn = severity * occurrence * detection;
        const actionPriority =
          severity > 0 && occurrence > 0 && detection > 0
            ? getActionPriority(severity, occurrence, detection)
            : ("L" as const);

        // Parse new S/O/D (re-evaluation)
        const newSeverity = validateNumeric(row[16], 1, 10, 0) || undefined;
        const newOccurrence = validateNumeric(row[17], 1, 10, 0) || undefined;
        const newDetection = validateNumeric(row[18], 1, 10, 0) || undefined;
        const newRpn =
          newSeverity && newOccurrence && newDetection
            ? newSeverity * newOccurrence * newDetection
            : undefined;
        const newActionPriority =
          newSeverity && newOccurrence && newDetection
            ? getActionPriority(newSeverity, newOccurrence, newDetection)
            : undefined;

        // Parse status
        const rawStatus = sanitizeString(row[15], 50).toLowerCase();
        const statusMap: Record<string, FmeaItem["status"]> = {
          open: "open",
          "in progress": "in_progress",
          in_progress: "in_progress",
          completed: "completed",
          verified: "verified",
          overdue: "overdue",
        };
        const status = statusMap[rawStatus] || "open";

        if (rowErrors.length > 0) {
          invalidRows.push({ row: i + 1, errors: rowErrors });
          // Still include item but with flag
        }

        const item: FmeaItem = {
          id: itemId,
          rowIndex: pulledItems.length + 1,
          itemFunction: sanitizeString(row[1], 500),
          potentialFailureMode: sanitizeString(row[2], 500),
          potentialEffects: sanitizeString(row[3], 500),
          severity,
          potentialCauses: sanitizeString(row[5], 500),
          occurrence,
          preventionControls: sanitizeString(row[7], 500),
          detectionControls: sanitizeString(row[8], 500),
          detection,
          rpn,
          actionPriority,
          recommendedActions: sanitizeString(row[12], 1000),
          responsible: sanitizeString(row[13], 200),
          targetDate: sanitizeString(row[14], 50),
          status,
          newSeverity,
          newOccurrence,
          newDetection,
          newRpn,
          newActionPriority,
          notes: sanitizeString(row[20], 1000),
        };

        pulledItems.push(item);
      }
    });

    return { items: pulledItems, newIds, updatedIds, invalidRows };
  }

  // ==========================================================================
  // GMP AUDIT LOG
  // ==========================================================================

  /**
   * Append an entry to the _AuditLog hidden sheet (shared with VSM).
   * Creates the sheet if it doesn't exist.
   */
  static async writeAuditEntry(
    direction: "push" | "pull",
    itemsAffected: number,
    summary: string,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const auditSheetName = "_AuditLog";
      let sheet = context.workbook.worksheets.getItemOrNullObject(auditSheetName);
      await context.sync();

      if (sheet.isNullObject) {
        sheet = context.workbook.worksheets.add(auditSheetName);
        sheet.visibility = Excel.SheetVisibility.veryHidden;
        sheet.getRange("A1:D1").values = [
          ["Timestamp", "Direction", "Items", "Summary"],
        ];
        sheet.getRange("A1:D1").format.font.bold = true;
        await context.sync();
      }

      const usedRange = sheet.getUsedRange();
      usedRange.load("rowCount");
      await context.sync();

      const nextRow = usedRange.rowCount + 1;
      sheet.getRange(`A${nextRow}:D${nextRow}`).values = [
        [new Date().toISOString(), `FMEA-${direction.toUpperCase()}`, itemsAffected, summary],
      ];

      await context.sync();
    });
  }

  // --- Utilities ---

  private static formatSegment(segment: string): string {
    const map: Record<string, string> = {
      drug_product: "Drug Product Operations",
      drug_substance: "Drug Substance Operations",
      cell_gene_therapy: "Cell & Gene Therapy",
      regulatory: "Regulatory / Submissions",
      clinical: "Clinical Process Mapping",
      general: "General Manufacturing",
    };
    return map[segment] || segment;
  }

  /** Convert 1-based column number to Excel letter (1=A, 2=B, ..., 27=AA) */
  private static columnLetter(colNum: number): string {
    let letter = "";
    let num = colNum;
    while (num > 0) {
      const remainder = (num - 1) % 26;
      letter = String.fromCharCode(65 + remainder) + letter;
      num = Math.floor((num - 1) / 26);
    }
    return letter;
  }
}
