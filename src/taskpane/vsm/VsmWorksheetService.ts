/**
 * VsmWorksheetService — Creates and manages VSM companion worksheets in Excel.
 *
 * Generates a formatted companion worksheet with:
 *   - Header block (rows 1-5): project metadata
 *   - 17-column Excel Table: one row per activity center
 *   - Equipment Time formula (Pre + PT + Post + CIP + SIP)
 *   - Data validation dropdowns for Type and Line columns
 *   - Conditional formatting: ET gradient, Yield/Uptime thresholds
 *   - Bidirectional sync: push center changes → Excel, read Excel → centers
 *
 * The in-memory VsmProject (React state) is the source of truth.
 * The Excel worksheet is a companion view for data entry and reporting.
 */

/* global Excel */

import { v4 as uuidv4 } from "uuid";
import {
  VsmProject,
  VsmCenter,
  ActivityCenter,
  InventoryCenter,
  CustomerSupplierCenter,
  KaizenBurstCenter,
  VsmMetrics,
} from "./types";
import {
  VSM_COLUMNS,
  VSM_HEADER_ROWS,
  VSM_TABLE_HEADER_ROW,
  VSM_FIRST_DATA_ROW,
  PHARMA_ACTIVITY_TYPES,
  UTILIZATION_THRESHOLDS,
  DEFAULT_ACTIVITY_SIZE,
  VARIABLE_REGISTRY,
} from "./constants";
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

export class VsmWorksheetService {
  // ==========================================================================
  // CREATE WORKSHEET
  // ==========================================================================

  /**
   * Create a new VSM companion worksheet for the given project.
   * Returns the created sheet name.
   */
  static async createVsmWorksheet(project: VsmProject): Promise<string> {
    const sheetName = project.worksheetName;

    await Excel.run(async (context) => {
      // 1. Create or replace worksheet
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();

      const existing = sheets.items.find(
        (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
      );
      if (existing) existing.delete();

      const sheet = sheets.add(sheetName);
      sheet.activate();

      // 2. Write header block (rows 1-5)
      await this.writeHeaderBlock(sheet, context, project);

      // 3. Write table headers (row 6)
      await this.writeTableHeaders(sheet, context);

      // 4. Write activity center data rows
      const activities = project.centers.filter((c) => c.type === "activity") as ActivityCenter[];
      const dataRowCount = Math.max(activities.length, 3); // minimum 3 rows
      await this.writeDataRows(sheet, context, activities, dataRowCount);

      // 5. Create Excel Table
      const lastCol = this.columnLetter(VSM_COLUMNS.length);
      const tableRange = `A${VSM_TABLE_HEADER_ROW}:${lastCol}${VSM_TABLE_HEADER_ROW + dataRowCount}`;
      const table = sheet.tables.add(tableRange, true);
      table.name = project.tableName || "VSM_Table";
      table.style = "TableStyleMedium9"; // Green theme for VSM

      // 6. Apply column widths
      for (let i = 0; i < VSM_COLUMNS.length; i++) {
        const colLetter = this.columnLetter(i + 1);
        sheet.getRange(`${colLetter}:${colLetter}`).format.columnWidth =
          VSM_COLUMNS[i].width;
      }

      // 7. Apply data validation dropdowns
      await this.applyDataValidation(sheet, context, dataRowCount);

      // 8. Apply conditional formatting
      await this.applyConditionalFormatting(sheet, context, dataRowCount);

      // 9. Freeze header rows + table header
      sheet.freezePanes.freezeRows(VSM_TABLE_HEADER_ROW);

      // 10. Format header block
      await this.formatHeaderBlock(sheet, context);

      await context.sync();
    });

    return sheetName;
  }

  // ==========================================================================
  // HEADER BLOCK
  // ==========================================================================

  /**
   * Write the project metadata header block (rows 1-5).
   */
  private static async writeHeaderBlock(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    project: VsmProject,
  ): Promise<void> {
    const headers: [string, string][] = [
      ["VSM Project:", project.name],
      ["State:", project.state === "current" ? "Current State" : "Future State"],
      ["Prepared By:", project.preparedBy],
      ["Date:", new Date().toLocaleDateString()],
      ["Description:", project.description || ""],
    ];

    for (let i = 0; i < headers.length; i++) {
      const row = i + 1;
      sheet.getRange(`A${row}`).values = [[headers[i][0]]];
      sheet.getRange(`B${row}`).values = [[headers[i][1]]];
      sheet.getRange(`A${row}`).format.font.bold = true;
      sheet.getRange(`A${row}`).format.font.color = "#333333";
    }

    // Style the project name prominently
    sheet.getRange("A1").format.font.size = 12;
    sheet.getRange("B1").format.font.size = 12;
    sheet.getRange("B1").format.font.bold = true;
    sheet.getRange("B1").format.font.color = "#10B981"; // Green accent for VSM

    await context.sync();
  }

  /**
   * Format the header block background.
   */
  private static async formatHeaderBlock(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
  ): Promise<void> {
    const lastCol = this.columnLetter(VSM_COLUMNS.length);
    const headerBlock = sheet.getRange(`A1:${lastCol}${VSM_HEADER_ROWS}`);
    headerBlock.format.fill.color = "#ECFDF5"; // Light green for VSM
    headerBlock.format.font.size = 11;

    // Center-align numeric data columns
    const firstRow = VSM_FIRST_DATA_ROW;
    const lastRow = firstRow + 20; // cover plenty of rows
    const numericColIndices = VSM_COLUMNS
      .map((col, idx) => (col.type === "number" || col.type === "formula" ? idx + 1 : -1))
      .filter((idx) => idx > 0);

    for (const colNum of numericColIndices) {
      const colLetter = this.columnLetter(colNum);
      sheet
        .getRange(`${colLetter}${firstRow}:${colLetter}${lastRow}`)
        .format.horizontalAlignment = "Center";
    }

    await context.sync();
  }

  // ==========================================================================
  // TABLE HEADERS & DATA ROWS
  // ==========================================================================

  /**
   * Write the table column headers (row 6).
   */
  private static async writeTableHeaders(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
  ): Promise<void> {
    const headerRow = VSM_TABLE_HEADER_ROW;
    const headers = VSM_COLUMNS.map((col) => col.header);

    for (let i = 0; i < headers.length; i++) {
      const colLetter = this.columnLetter(i + 1);
      sheet.getRange(`${colLetter}${headerRow}`).values = [[headers[i]]];
    }

    // Format header row
    const lastCol = this.columnLetter(VSM_COLUMNS.length);
    const headerRange = sheet.getRange(`A${headerRow}:${lastCol}${headerRow}`);
    headerRange.format.font.bold = true;
    headerRange.format.font.size = 10;
    headerRange.format.horizontalAlignment = "Center";
    headerRange.format.wrapText = true;

    await context.sync();
  }

  /**
   * Write activity center data rows. One row per activity.
   */
  private static async writeDataRows(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    activities: ActivityCenter[],
    totalRows: number,
  ): Promise<void> {
    for (let rowIdx = 0; rowIdx < totalRows; rowIdx++) {
      const excelRow = VSM_FIRST_DATA_ROW + rowIdx;
      const center = activities[rowIdx];

      if (center) {
        await this.writeCenterRow(sheet, excelRow, center);
      } else {
        // Write an ID for empty placeholder rows
        const idCol = this.columnLetter(1);
        sheet.getRange(`${idCol}${excelRow}`).values = [[(rowIdx + 1).toString()]];
      }
    }

    await context.sync();
  }

  /**
   * Write a single activity center to a specific Excel row.
   */
  private static writeCenterRow(
    sheet: Excel.Worksheet,
    excelRow: number,
    center: ActivityCenter,
  ): void {
    const meta = PHARMA_ACTIVITY_TYPES.find((a) => a.type === center.pharmaType);

    // Map center data to column order matching VSM_COLUMNS
    // A:ID B:Tag C:Label D:Type E:Line F:Pre G:PT H:Post I:CIP J:SIP K:CO L:SU M:ET N:Yield O:BS P:Op Q:Sh R:Up S:Scrap T:Notes
    const rowData: (string | number | null)[] = [
      center.id,                              // A: ID (full UUID)
      center.operationTag || "",              // B: Tag
      center.label,                           // C: Process Step
      meta?.label || center.pharmaType,       // D: Type
      center.lineType === "in_line" ? "In-Line" : "Off-Line", // E: Line
      center.variables.pre_time || 0,         // F: Pre (min)
      center.variables.process_time || 0,     // G: PT (min)
      center.variables.post_time || 0,        // H: Post (min)
      center.variables.cip_time || 0,         // I: CIP (min)
      center.variables.sip_time || 0,         // J: SIP (min)
      center.variables.changeover_time || 0,  // K: CO (min)
      center.variables.setup_time || 0,       // L: SU (min)
      null,                                   // M: ET (formula)
      center.variables.yield_rate || 100,     // N: Yield (%)
      center.variables.batch_size || 1,       // O: Batch Size
      center.operators || 1,                  // P: Operators
      center.shifts || 1,                     // Q: Shifts
      center.variables.uptime || 100,         // R: Uptime (%)
      center.variables.scrap_rate || 0,       // S: Scrap (%)
      center.notes || "",                     // T: Notes
    ];

    for (let colIdx = 0; colIdx < rowData.length; colIdx++) {
      const col = VSM_COLUMNS[colIdx];
      const colLetter = this.columnLetter(colIdx + 1);
      const cellAddr = `${colLetter}${excelRow}`;

      if (col.type === "formula" && col.formulaTemplate) {
        // Insert Equipment Time formula
        const formula = col.formulaTemplate.replace(/\{row\}/g, excelRow.toString());
        sheet.getRange(cellAddr).formulas = [[formula]];
      } else if (rowData[colIdx] !== null && rowData[colIdx] !== "") {
        sheet.getRange(cellAddr).values = [[rowData[colIdx]!]];
      }
    }
  }

  // ==========================================================================
  // DATA VALIDATION
  // ==========================================================================

  /**
   * Apply dropdown data validation for Type and Line columns.
   */
  private static async applyDataValidation(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    dataRowCount: number,
  ): Promise<void> {
    const firstRow = VSM_FIRST_DATA_ROW;
    const lastRow = firstRow + dataRowCount - 1;

    for (let colIdx = 0; colIdx < VSM_COLUMNS.length; colIdx++) {
      const col = VSM_COLUMNS[colIdx];
      if (col.type === "dropdown" && col.dropdownValues) {
        const colLetter = this.columnLetter(colIdx + 1);
        const range = sheet.getRange(
          `${colLetter}${firstRow}:${colLetter}${lastRow}`,
        );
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

  // ==========================================================================
  // CONDITIONAL FORMATTING
  // ==========================================================================

  /**
   * Apply conditional formatting: ET color gradient, yield/uptime thresholds.
   */
  private static async applyConditionalFormatting(
    sheet: Excel.Worksheet,
    context: Excel.RequestContext,
    dataRowCount: number,
  ): Promise<void> {
    const firstRow = VSM_FIRST_DATA_ROW;
    const lastRow = firstRow + dataRowCount - 1;

    // --- Equipment Time column (K) — color scale from green to red ---
    const etColIdx = VSM_COLUMNS.findIndex((c) => c.key === "equipment_time");
    if (etColIdx >= 0) {
      const etColLetter = this.columnLetter(etColIdx + 1);
      const etRange = sheet.getRange(
        `${etColLetter}${firstRow}:${etColLetter}${lastRow}`,
      );
      const etFormat = etRange.conditionalFormats.add(
        Excel.ConditionalFormatType.colorScale,
      );
      etFormat.colorScale.criteria = [
        {
          color: "#48BB78",
          type: Excel.ConditionalFormatColorCriterionType.lowestValue,
        },
        {
          color: "#ECC94B",
          type: Excel.ConditionalFormatColorCriterionType.percentile,
          value: "50",
        },
        {
          color: "#E53E3E",
          type: Excel.ConditionalFormatColorCriterionType.highestValue,
        },
      ];
    }

    // --- Yield column — red if below 90% ---
    const yieldColIdx = VSM_COLUMNS.findIndex((c) => c.key === "yield_rate");
    if (yieldColIdx >= 0) {
      const yieldColLetter = this.columnLetter(yieldColIdx + 1);
      const yieldRange = sheet.getRange(
        `${yieldColLetter}${firstRow}:${yieldColLetter}${lastRow}`,
      );
      const yieldLow = yieldRange.conditionalFormats.add(
        Excel.ConditionalFormatType.cellValue,
      );
      yieldLow.cellValue.format.fill.color = "#FED7D7";
      yieldLow.cellValue.format.font.color = "#C53030";
      yieldLow.cellValue.rule = {
        formula1: "90",
        operator: Excel.ConditionalCellValueOperator.lessThan,
      };
    }

    // --- Uptime column — red if below 80% ---
    const uptimeColIdx = VSM_COLUMNS.findIndex((c) => c.key === "uptime");
    if (uptimeColIdx >= 0) {
      const uptimeColLetter = this.columnLetter(uptimeColIdx + 1);
      const uptimeRange = sheet.getRange(
        `${uptimeColLetter}${firstRow}:${uptimeColLetter}${lastRow}`,
      );
      const uptimeLow = uptimeRange.conditionalFormats.add(
        Excel.ConditionalFormatType.cellValue,
      );
      uptimeLow.cellValue.format.fill.color = "#FED7D7";
      uptimeLow.cellValue.format.font.color = "#C53030";
      uptimeLow.cellValue.rule = {
        formula1: "80",
        operator: Excel.ConditionalCellValueOperator.lessThan,
      };
    }

    await context.sync();
  }

  // ==========================================================================
  // SYNC: CENTER → EXCEL (push a single center's changes to its row)
  // ==========================================================================

  /**
   * Update a single activity center's row in the Excel worksheet.
   * Finds the row by matching the center ID prefix.
   */
  static async syncCenterToExcel(
    sheetName: string,
    center: ActivityCenter,
    rowIndex?: number,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);

      let excelRow: number;
      if (rowIndex !== undefined) {
        excelRow = VSM_FIRST_DATA_ROW + rowIndex;
      } else {
        // Find the row by ID prefix
        const usedRange = sheet.getUsedRange();
        usedRange.load("values, rowCount");
        await context.sync();

        excelRow = -1;
        for (let i = VSM_TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
          if (String(usedRange.values[i][0]) === center.id) {
            excelRow = i + 1; // convert 0-indexed to 1-indexed
            break;
          }
        }

        if (excelRow < 0) {
          console.warn(`Center ${center.id} not found in worksheet`);
          return;
        }
      }

      this.writeCenterRow(sheet, excelRow, center);
      await context.sync();
    });
  }

  // ==========================================================================
  // SYNC: EXCEL → CENTERS (read all activity centers from the worksheet)
  // ==========================================================================

  /**
   * Read all activity center rows from the VSM worksheet.
   * Returns partial ActivityCenter objects with variable values populated.
   */
  static async readCentersFromExcel(
    sheetName: string,
  ): Promise<Partial<ActivityCenter>[]> {
    const centers: Partial<ActivityCenter>[] = [];

    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const usedRange = sheet.getUsedRange();
      usedRange.load("values, rowCount");
      await context.sync();

      // Start from first data row (skip header block + table header)
      for (let i = VSM_TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
        const row = usedRange.values[i];
        if (!row[0] && !row[2]) continue; // skip empty rows (no ID and no label)

        // Find the pharma type by label
        const typeLabel = String(row[3] || "");
        const pharmaType = PHARMA_ACTIVITY_TYPES.find(
          (a) => a.label.toLowerCase() === typeLabel.toLowerCase(),
        );
        const lineStr = String(row[4] || "In-Line");
        const lineType = lineStr.toLowerCase().includes("off") ? "off_line" as const : "in_line" as const;

        // Column indices: A:0 B:1 C:2 D:3 E:4 F:5 G:6 H:7 I:8 J:9 K:10 L:11 M:12(ET) N:13 O:14 P:15 Q:16 R:17 S:18 T:19
        centers.push({
          type: "activity",
          label: String(row[2] || ""),
          operationTag: String(row[1] || "") || undefined,
          pharmaType: pharmaType?.type || "upstream",
          lineType,
          variables: {
            pre_time: parseNum(row[5], 0),
            process_time: parseNum(row[6], 0),
            post_time: parseNum(row[7], 0),
            cip_time: parseNum(row[8], 0),
            sip_time: parseNum(row[9], 0),
            changeover_time: parseNum(row[10], 0),
            setup_time: parseNum(row[11], 0),
            // ET is calculated formula at col 12, skip
            yield_rate: parseNum(row[13], 100),
            batch_size: parseNum(row[14], 1),
            uptime: parseNum(row[17], 100),
            scrap_rate: parseNum(row[18], 0),
          },
          operators: parseNum(row[15], 1),
          shifts: parseNum(row[16], 1),
          notes: String(row[19] || ""),
        });
      }
    });

    return centers;
  }

  // ==========================================================================
  // ADD / DELETE ROWS
  // ==========================================================================

  /**
   * Add a new empty row at the end of the VSM table for a new activity center.
   */
  static async addCenterRow(
    sheetName: string,
    center: ActivityCenter,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const usedRange = sheet.getUsedRange();
      usedRange.load("rowCount");
      await context.sync();

      const newRow = usedRange.rowCount + 1;
      this.writeCenterRow(sheet, newRow, center);
      await context.sync();
    });
  }

  /**
   * Delete a center's row from the worksheet by ID prefix.
   */
  static async deleteCenterRow(
    sheetName: string,
    centerId: string,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const usedRange = sheet.getUsedRange();
      usedRange.load("values, rowCount");
      await context.sync();

      for (let i = VSM_TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
        if (String(usedRange.values[i][0]) === centerId) {
          const rowRange = sheet.getRange(`${i + 1}:${i + 1}`);
          rowRange.delete(Excel.DeleteShiftDirection.up);
          break;
        }
      }

      await context.sync();
    });
  }

  // ==========================================================================
  // METRICS SUMMARY (write calculated metrics to header block)
  // ==========================================================================

  /**
   * Write calculated VSM metrics to the header block (rows 3-5, columns D-F).
   */
  static async writeMetricsSummary(
    sheetName: string,
    metrics: VsmMetrics,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);

      // Write metrics to the right side of the header block
      sheet.getRange("D1").values = [["Lead Time:"]];
      sheet.getRange("E1").values = [[`${metrics.leadTime.toFixed(1)} min`]];
      sheet.getRange("D1").format.font.bold = true;

      sheet.getRange("D2").values = [["Processing Time:"]];
      sheet.getRange("E2").values = [[`${metrics.processingTime.toFixed(1)} min`]];
      sheet.getRange("D2").format.font.bold = true;

      sheet.getRange("D3").values = [["PCE:"]];
      sheet.getRange("E3").values = [[`${(metrics.pce * 100).toFixed(1)}%`]];
      sheet.getRange("D3").format.font.bold = true;
      sheet.getRange("E3").format.font.color =
        metrics.pce > 0.25 ? "#48BB78" : "#E53E3E";

      sheet.getRange("D4").values = [["Takt Time:"]];
      sheet.getRange("E4").values = [[`${metrics.taktTime.toFixed(1)} min`]];
      sheet.getRange("D4").format.font.bold = true;

      sheet.getRange("D5").values = [["Cum. Yield:"]];
      sheet.getRange("E5").values = [[`${(metrics.cumulativeYield * 100).toFixed(1)}%`]];
      sheet.getRange("D5").format.font.bold = true;
      sheet.getRange("E5").format.font.color =
        metrics.cumulativeYield >= 0.8 ? "#48BB78" : "#E53E3E";

      await context.sync();
    });
  }

  // ==========================================================================
  // VALIDATE WORKSHEET STRUCTURE
  // ==========================================================================

  /**
   * Validate that the worksheet exists and has the expected column headers.
   * Builds a dynamic column-index map from header names so user-inserted
   * columns don't cause data corruption.
   */
  static async validateWorksheetStructure(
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

      // Read the table header row
      const headerRange = sheet.getRange(
        `A${VSM_TABLE_HEADER_ROW}:Z${VSM_TABLE_HEADER_ROW}`,
      );
      headerRange.load("values");
      await context.sync();

      const headers = headerRange.values[0].map((h) =>
        String(h || "").trim(),
      );

      // Build column map by matching expected header names
      for (const col of VSM_COLUMNS) {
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

    return {
      valid: errors.length === 0,
      columnMap,
      errors,
    };
  }

  // ==========================================================================
  // PUSH TO EXCEL (task pane → Excel)
  // ==========================================================================

  /**
   * Push the full VsmProject to its companion Excel worksheet.
   * Uses a single Excel.run with batch 2D-array writes for performance.
   *
   * Returns a result object with success status, warnings, and row count.
   */
  static async pushToExcel(
    project: VsmProject,
  ): Promise<{
    success: boolean;
    rowsWritten: number;
    warnings: string[];
  }> {
    const warnings: string[] = [];
    let rowsWritten = 0;

    await Excel.run(async (context) => {
      // Suspend calculation during bulk write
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

      const existingRowCount = Math.max(
        0,
        usedRange.rowCount - VSM_TABLE_HEADER_ROW,
      );
      if (existingRowCount > 0) {
        // Check if Excel has data that might differ from task pane
        const excelIds = new Set<string>();
        for (let i = VSM_TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
          const id = String(usedRange.values[i][0] || "").trim();
          if (id) excelIds.add(id);
        }
        const taskPaneIds = new Set(
          project.centers
            .filter((c) => c.type === "activity")
            .map((c) => c.id),
        );
        // Warn about Excel-only rows that will be lost
        const excelOnlyIds = [...excelIds].filter((id) => !taskPaneIds.has(id));
        if (excelOnlyIds.length > 0) {
          warnings.push(
            `${excelOnlyIds.length} row(s) in Excel not in task pane will be overwritten.`,
          );
        }
      }

      // Build 2D values array from all activity centers
      const activities = project.centers.filter(
        (c) => c.type === "activity",
      ) as ActivityCenter[];

      const values: (string | number)[][] = activities.map((center) => {
        const meta = PHARMA_ACTIVITY_TYPES.find(
          (a) => a.type === center.pharmaType,
        );
        return [
          center.id,
          center.operationTag || "",
          center.label,
          meta?.label || center.pharmaType,
          center.lineType === "in_line" ? "In-Line" : "Off-Line",
          center.variables.pre_time || 0,
          center.variables.process_time || 0,
          center.variables.post_time || 0,
          center.variables.cip_time || 0,
          center.variables.sip_time || 0,
          center.variables.changeover_time || 0,
          center.variables.setup_time || 0,
          0, // ET placeholder — will be overwritten by formula
          center.variables.yield_rate ?? 100,
          center.variables.batch_size ?? 1,
          center.operators || 1,
          center.shifts || 1,
          center.variables.uptime ?? 100,
          center.variables.scrap_rate || 0,
          center.notes || "",
        ];
      });

      if (values.length === 0) {
        warnings.push("No activity centers to push.");
        return;
      }

      // Clear existing data rows
      const lastCol = this.columnLetter(VSM_COLUMNS.length);
      const clearRange = sheet.getRange(
        `A${VSM_FIRST_DATA_ROW}:${lastCol}${VSM_FIRST_DATA_ROW + Math.max(existingRowCount, values.length) + 5}`,
      );
      clearRange.clear(Excel.ClearApplyTo.contents);

      // Write all data in a single batch operation
      const dataRange = sheet.getRange(
        `A${VSM_FIRST_DATA_ROW}:${lastCol}${VSM_FIRST_DATA_ROW + values.length - 1}`,
      );
      dataRange.values = values;

      // Insert ET formulas for the formula column
      const etColIdx = VSM_COLUMNS.findIndex(
        (c) => c.key === "equipment_time",
      );
      if (etColIdx >= 0) {
        const etCol = VSM_COLUMNS[etColIdx];
        if (etCol.formulaTemplate) {
          const etColLetter = this.columnLetter(etColIdx + 1);
          for (let i = 0; i < values.length; i++) {
            const row = VSM_FIRST_DATA_ROW + i;
            const formula = etCol.formulaTemplate.replace(
              /\{row\}/g,
              row.toString(),
            );
            sheet.getRange(`${etColLetter}${row}`).formulas = [[formula]];
          }
        }
      }

      // Write metrics summary if available
      if (project.metrics) {
        sheet.getRange("D1").values = [["Lead Time:"]];
        sheet.getRange("E1").values = [
          [`${project.metrics.leadTime.toFixed(1)} min`],
        ];
        sheet.getRange("D1").format.font.bold = true;

        sheet.getRange("D2").values = [["Processing Time:"]];
        sheet.getRange("E2").values = [
          [`${project.metrics.processingTime.toFixed(1)} min`],
        ];
        sheet.getRange("D2").format.font.bold = true;

        sheet.getRange("D3").values = [["PCE:"]];
        sheet.getRange("E3").values = [
          [`${(project.metrics.pce * 100).toFixed(1)}%`],
        ];
        sheet.getRange("D3").format.font.bold = true;
      }

      rowsWritten = values.length;
      await context.sync();
    });

    return { success: true, rowsWritten, warnings };
  }

  // ==========================================================================
  // PULL FROM EXCEL (Excel → task pane)
  // ==========================================================================

  /** Result of a Pull operation */
  static async pullFromExcel(
    project: VsmProject,
  ): Promise<{
    centers: VsmCenter[];
    newIds: string[];
    updatedIds: string[];
    deletedIds: string[];
    invalidRows: Array<{ row: number; errors: string[] }>;
  }> {
    const newIds: string[] = [];
    const updatedIds: string[] = [];
    const invalidRows: Array<{ row: number; errors: string[] }> = [];
    const pulledCenters: VsmCenter[] = [];

    // Build a map of existing centers by ID for matching
    const existingMap = new Map(project.centers.map((c) => [c.id, c]));

    // Default variable values
    const defaultVars: Record<string, number> = {};
    VARIABLE_REGISTRY.forEach((v) => {
      defaultVars[v.id] = v.defaultValue;
    });

    await Excel.run(async (context) => {
      // Force recalculation so formula results are current
      context.application.calculate(Excel.CalculationType.full);

      const sheet = context.workbook.worksheets.getItemOrNullObject(
        project.worksheetName,
      );
      await context.sync();

      if (sheet.isNullObject) {
        throw new Error(
          `Worksheet "${project.worksheetName}" not found.`,
        );
      }

      const usedRange = sheet.getUsedRange();
      usedRange.load("values, rowCount");
      await context.sync();

      // Read each data row
      for (let i = VSM_TABLE_HEADER_ROW; i < usedRange.rowCount; i++) {
        const row = usedRange.values[i];
        const rowErrors: string[] = [];

        // Skip completely empty rows
        if (!row[0] && !row[2]) continue;

        // Parse ID — assign new UUID if missing or invalid
        let centerId = sanitizeString(row[0], 36);
        const isNewRow =
          !centerId ||
          centerId.length < 8 ||
          /^\d+$/.test(centerId);
        if (isNewRow) {
          centerId = uuidv4();
        }

        // Parse label
        const label = sanitizeString(row[2], 200);
        if (!label) {
          rowErrors.push("Missing process step label");
        }

        // Parse type
        const typeLabel = sanitizeString(row[3], 100);
        const pharmaType = PHARMA_ACTIVITY_TYPES.find(
          (a) => a.label.toLowerCase() === typeLabel.toLowerCase(),
        );

        // Parse line type
        const lineStr = sanitizeString(row[4], 20);
        const lineType = lineStr.toLowerCase().includes("off")
          ? ("off_line" as const)
          : ("in_line" as const);

        // Parse numeric variables with validation
        const variables: Record<string, number> = {
          pre_time: validateNumeric(row[5], 0, 100000, 0),
          process_time: validateNumeric(row[6], 0, 100000, 0),
          post_time: validateNumeric(row[7], 0, 100000, 0),
          cip_time: validateNumeric(row[8], 0, 100000, 0),
          sip_time: validateNumeric(row[9], 0, 100000, 0),
          changeover_time: validateNumeric(row[10], 0, 100000, 0),
          setup_time: validateNumeric(row[11], 0, 100000, 0),
          // ET at col 12 is a formula, skip
          yield_rate: validateNumeric(row[13], 0, 100, 100),
          batch_size: validateNumeric(row[14], 1, 1000000, 1),
          uptime: validateNumeric(row[17], 0, 100, 100),
          scrap_rate: validateNumeric(row[18], 0, 100, 0),
        };

        const operators = validateNumeric(row[15], 1, 1000, 1);
        const shifts = validateNumeric(row[16], 1, 10, 1);
        const notes = sanitizeString(row[19], 1000);

        if (rowErrors.length > 0) {
          invalidRows.push({ row: i + 1, errors: rowErrors });
          continue;
        }

        // Check if this center already exists in the project
        const existing = existingMap.get(centerId);
        if (existing && existing.type === "activity") {
          // Update existing activity center
          const updated: ActivityCenter = {
            ...(existing as ActivityCenter),
            label: label || existing.label,
            pharmaType: pharmaType?.type || (existing as ActivityCenter).pharmaType,
            lineType,
            variables: { ...existing.variables, ...variables },
            operators,
            shifts,
            notes,
          };
          pulledCenters.push(updated);
          updatedIds.push(centerId);
          existingMap.delete(centerId);
        } else if (isNewRow || !existing) {
          // New center from Excel
          const lastCenter = project.centers[project.centers.length - 1];
          const newCenter: ActivityCenter = {
            id: centerId,
            type: "activity",
            label: label || "New Step",
            position: {
              x: lastCenter
                ? lastCenter.position.x + 180
                : 100 + pulledCenters.length * 180,
              y: lastCenter ? lastCenter.position.y : 160,
            },
            size: { ...DEFAULT_ACTIVITY_SIZE },
            variables: { ...defaultVars, ...variables },
            lineType,
            pharmaType: pharmaType?.type || "upstream",
            operators,
            equipmentCount: 1,
            shifts,
            reliability: 1,
            qualityRate: 1,
            notes,
          };
          pulledCenters.push(newCenter);
          newIds.push(centerId);
        } else {
          // Non-activity center exists with this ID — keep as-is
          pulledCenters.push(existing);
          existingMap.delete(centerId);
        }
      }
    });

    // Non-activity centers that weren't in Excel stay in the project
    const deletedIds = [...existingMap.keys()].filter((id) => {
      const c = existingMap.get(id)!;
      return c.type === "activity"; // Only activity centers are expected in Excel
    });

    // Add back non-activity centers (inventory, customer/supplier, kaizen, etc.)
    for (const [, center] of existingMap) {
      if (center.type !== "activity") {
        pulledCenters.push(center);
      }
    }

    return { centers: pulledCenters, newIds, updatedIds, deletedIds, invalidRows };
  }

  // ==========================================================================
  // GMP AUDIT LOG
  // ==========================================================================

  /**
   * Append an entry to the _AuditLog hidden sheet.
   * Creates the sheet if it doesn't exist.
   */
  static async writeAuditEntry(
    direction: "push" | "pull",
    centersAffected: number,
    summary: string,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheetName = "_AuditLog";
      let sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
      await context.sync();

      if (sheet.isNullObject) {
        // Create the audit log sheet
        sheet = context.workbook.worksheets.add(sheetName);
        sheet.visibility = Excel.SheetVisibility.veryHidden;
        sheet.getRange("A1:D1").values = [
          ["Timestamp", "Direction", "Centers", "Summary"],
        ];
        sheet.getRange("A1:D1").format.font.bold = true;
        await context.sync();
      }

      // Find next empty row
      const usedRange = sheet.getUsedRange();
      usedRange.load("rowCount");
      await context.sync();

      const nextRow = usedRange.rowCount + 1;
      sheet.getRange(`A${nextRow}:D${nextRow}`).values = [
        [
          new Date().toISOString(),
          direction.toUpperCase(),
          centersAffected,
          summary,
        ],
      ];

      await context.sync();
    });
  }

  // ==========================================================================
  // CHANGE HANDLER (for bidirectional sync)
  // ==========================================================================

  /**
   * Register a worksheet change handler that fires when the user edits
   * cells in the VSM data table. Calls `onCellChanged` with the parsed
   * column key and new value so the in-memory project can be updated.
   */
  static async registerChangeHandler(
    sheetName: string,
    onCellChanged: (rowIndex: number, columnKey: string, value: string | number) => void,
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);

      sheet.onChanged.add(async (event) => {
        // Only handle value changes in the data area
        if (event.changeType !== "RangeEdited") return;

        await Excel.run(async (ctx) => {
          const changedRange = ctx.workbook.worksheets
            .getItem(sheetName)
            .getRange(event.address);
          changedRange.load("rowIndex, columnIndex, values");
          await ctx.sync();

          const rowIdx = changedRange.rowIndex;
          const colIdx = changedRange.columnIndex;

          // Ignore header block and table header changes
          if (rowIdx < VSM_FIRST_DATA_ROW - 1) return;

          // Map column index to column key
          if (colIdx >= 0 && colIdx < VSM_COLUMNS.length) {
            const columnKey = VSM_COLUMNS[colIdx].key;
            const value = changedRange.values[0][0];
            const dataRowIndex = rowIdx - (VSM_FIRST_DATA_ROW - 1);
            onCellChanged(dataRowIndex, columnKey, value);
          }
        });
      });

      await context.sync();
    });
  }

  // ==========================================================================
  // UTILITIES
  // ==========================================================================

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
