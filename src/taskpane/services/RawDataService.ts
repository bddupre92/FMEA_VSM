/**
 * RawDataService — Reads selected Excel ranges for the Import Wizard.
 *
 * Captures the user's current selection, reads the cell values,
 * and provides audit trail creation for GMP traceability.
 */

/* global Excel */

/** Result of reading a selected range */
export interface SelectedRangeData {
  /** Range address string (e.g., "Sheet1!B2:B50") */
  address: string;
  /** Raw cell values (1D column or 2D if multiple columns) */
  values: unknown[];
  /** Number of rows read */
  rowCount: number;
  /** Number of columns read */
  columnCount: number;
}

export class RawDataService {
  /**
   * Read the currently selected range in Excel.
   * Returns the address string and all cell values.
   */
  static async readSelectedRange(): Promise<SelectedRangeData> {
    let result: SelectedRangeData = {
      address: "",
      values: [],
      rowCount: 0,
      columnCount: 0,
    };

    await Excel.run(async (context) => {
      const selection = context.workbook.getSelectedRange();
      selection.load("address, values, rowCount, columnCount");
      await context.sync();

      // Flatten to 1D array if single column
      const flat: unknown[] = [];
      for (let r = 0; r < selection.rowCount; r++) {
        for (let c = 0; c < selection.columnCount; c++) {
          flat.push(selection.values[r][c]);
        }
      }

      result = {
        address: selection.address,
        values: flat,
        rowCount: selection.rowCount,
        columnCount: selection.columnCount,
      };
    });

    return result;
  }

  /**
   * Re-read a specific range by address. Used in Step 4 to verify
   * data hasn't changed since Step 1.
   */
  static async readRangeByAddress(address: string): Promise<unknown[]> {
    const values: unknown[] = [];

    await Excel.run(async (context) => {
      // Parse sheet name from address (e.g., "Sheet1!B2:B50" → "Sheet1", "B2:B50")
      const parts = address.split("!");
      const sheetName = parts.length > 1 ? parts[0].replace(/'/g, "") : undefined;
      const rangeAddr = parts.length > 1 ? parts[1] : parts[0];

      const sheet = sheetName
        ? context.workbook.worksheets.getItem(sheetName)
        : context.workbook.worksheets.getActiveWorksheet();

      const range = sheet.getRange(rangeAddr);
      range.load("values, rowCount, columnCount");
      await context.sync();

      for (let r = 0; r < range.rowCount; r++) {
        for (let c = 0; c < range.columnCount; c++) {
          values.push(range.values[r][c]);
        }
      }
    });

    return values;
  }

  /**
   * Create a veryHidden audit sheet recording the import operation.
   * Stores metadata for GMP traceability: source range, method, result,
   * timestamp, row count, excluded count.
   */
  static async createImportAuditEntry(metadata: {
    variableId: string;
    variableName: string;
    centerId: string;
    centerLabel: string;
    sourceRange: string;
    method: string;
    result: number;
    totalRows: number;
    excludedRows: number;
  }): Promise<void> {
    await Excel.run(async (context) => {
      const sheetName = "_ImportAudit";
      let sheet = context.workbook.worksheets.getItemOrNullObject(sheetName);
      await context.sync();

      if (sheet.isNullObject) {
        sheet = context.workbook.worksheets.add(sheetName);
        sheet.visibility = Excel.SheetVisibility.veryHidden;
        sheet.getRange("A1:I1").values = [
          [
            "Timestamp",
            "Variable",
            "Center",
            "Source Range",
            "Method",
            "Result",
            "Total Rows",
            "Excluded",
            "Notes",
          ],
        ];
        sheet.getRange("A1:I1").format.font.bold = true;
        await context.sync();
      }

      const usedRange = sheet.getUsedRange();
      usedRange.load("rowCount");
      await context.sync();

      const nextRow = usedRange.rowCount + 1;
      sheet.getRange(`A${nextRow}:I${nextRow}`).values = [
        [
          new Date().toISOString(),
          `${metadata.variableName} (${metadata.variableId})`,
          `${metadata.centerLabel} (${metadata.centerId})`,
          metadata.sourceRange,
          metadata.method,
          metadata.result,
          metadata.totalRows,
          metadata.excludedRows,
          metadata.excludedRows > metadata.totalRows * 0.5
            ? "WARNING: >50% values excluded"
            : "",
        ],
      ];

      await context.sync();
    });
  }
}
