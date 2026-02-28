/**
 * ExcelService — Office.js wrapper for all worksheet/table operations.
 *
 * This is the foundation service that all FMEA and VSM modules depend on.
 * It provides a clean API over Office.js for common Excel operations:
 *   - Creating/deleting worksheets
 *   - Reading/writing cells and ranges
 *   - Creating and managing Excel Tables
 *   - Applying formatting and data validation
 *   - Conditional formatting
 *   - Listening for cell change events
 */

/* global Excel */

export interface FormatOptions {
  bold?: boolean;
  italic?: boolean;
  color?: string;
  fillColor?: string;
  fontSize?: number;
  horizontalAlignment?: "General" | "Left" | "Center" | "Right";
  numberFormat?: string;
}

export interface TableColumn {
  name: string;
  width?: number;
}

export interface ConditionalFormatRule {
  type: "cellValue" | "colorScale";
  range: string;
  // For cellValue type
  operator?: "greaterThan" | "lessThan" | "between" | "equalTo";
  values?: (string | number)[];
  format?: FormatOptions;
  // For colorScale type
  colorScale?: {
    minimum: { color: string };
    midpoint?: { color: string };
    maximum: { color: string };
  };
}

export class ExcelService {
  /**
   * Create a new worksheet. If a worksheet with this name already exists,
   * it will be activated instead.
   */
  static async createWorksheet(name: string): Promise<void> {
    await Excel.run(async (context) => {
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();

      const existing = sheets.items.find(
        (s) => s.name.toLowerCase() === name.toLowerCase()
      );
      if (existing) {
        existing.activate();
      } else {
        const sheet = sheets.add(name);
        sheet.activate();
      }
      await context.sync();
    });
  }

  /**
   * Delete a worksheet by name. Fails silently if the sheet doesn't exist.
   */
  static async deleteWorksheet(name: string): Promise<void> {
    await Excel.run(async (context) => {
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();

      const sheet = sheets.items.find(
        (s) => s.name.toLowerCase() === name.toLowerCase()
      );
      if (sheet) {
        sheet.delete();
        await context.sync();
      }
    });
  }

  /**
   * Get all worksheet names in the workbook.
   */
  static async getWorksheetNames(): Promise<string[]> {
    let names: string[] = [];
    await Excel.run(async (context) => {
      const sheets = context.workbook.worksheets;
      sheets.load("items/name");
      await context.sync();
      names = sheets.items.map((s) => s.name);
    });
    return names;
  }

  /**
   * Write a value to a specific cell.
   */
  static async writeToCell(
    sheetName: string,
    cellAddress: string,
    value: string | number | boolean
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const cell = sheet.getRange(cellAddress);
      cell.values = [[value]];
      await context.sync();
    });
  }

  /**
   * Read a value from a specific cell.
   */
  static async readCell(
    sheetName: string,
    cellAddress: string
  ): Promise<string | number | boolean> {
    let value: string | number | boolean = "";
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const cell = sheet.getRange(cellAddress);
      cell.load("values");
      await context.sync();
      value = cell.values[0][0];
    });
    return value;
  }

  /**
   * Write a 2D array of values to a range starting at a cell address.
   */
  static async writeRange(
    sheetName: string,
    startAddress: string,
    values: (string | number | boolean)[][]
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const rows = values.length;
      const cols = values[0].length;

      // Calculate end cell from start address and dimensions
      const startRange = sheet.getRange(startAddress);
      const targetRange = startRange.getResizedRange(rows - 1, cols - 1);
      targetRange.values = values;
      await context.sync();
    });
  }

  /**
   * Read a 2D array of values from a range.
   */
  static async readRange(
    sheetName: string,
    rangeAddress: string
  ): Promise<(string | number | boolean)[][]> {
    let values: (string | number | boolean)[][] = [];
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const range = sheet.getRange(rangeAddress);
      range.load("values");
      await context.sync();
      values = range.values;
    });
    return values;
  }

  /**
   * Apply formatting to a cell or range.
   */
  static async formatRange(
    sheetName: string,
    rangeAddress: string,
    options: FormatOptions
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const range = sheet.getRange(rangeAddress);

      if (options.bold !== undefined) range.format.font.bold = options.bold;
      if (options.italic !== undefined) range.format.font.italic = options.italic;
      if (options.color) range.format.font.color = options.color;
      if (options.fillColor) range.format.fill.color = options.fillColor;
      if (options.fontSize) range.format.font.size = options.fontSize;
      if (options.horizontalAlignment) {
        range.format.horizontalAlignment = options.horizontalAlignment as Excel.HorizontalAlignment;
      }
      if (options.numberFormat) range.numberFormat = [[options.numberFormat]];

      await context.sync();
    });
  }

  /**
   * Create an Excel Table from a range.
   */
  static async createTable(
    sheetName: string,
    rangeAddress: string,
    tableName: string,
    hasHeaders: boolean = true
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const table = sheet.tables.add(rangeAddress, hasHeaders);
      table.name = tableName;
      table.style = "TableStyleMedium2";
      await context.sync();
    });
  }

  /**
   * Add a row of data to an existing Excel Table.
   */
  static async addTableRow(
    sheetName: string,
    tableName: string,
    values: (string | number | boolean)[]
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const table = sheet.tables.getItem(tableName);
      table.rows.add(undefined, [values]);
      await context.sync();
    });
  }

  /**
   * Apply data validation (dropdown list) to a range.
   */
  static async applyDropdownValidation(
    sheetName: string,
    rangeAddress: string,
    options: string[]
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const range = sheet.getRange(rangeAddress);
      range.dataValidation.rule = {
        list: {
          inCellDropDown: true,
          source: options.join(","),
        },
      };
      await context.sync();
    });
  }

  /**
   * Set a formula in a cell.
   */
  static async setFormula(
    sheetName: string,
    cellAddress: string,
    formula: string
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const cell = sheet.getRange(cellAddress);
      cell.formulas = [[formula]];
      await context.sync();
    });
  }

  /**
   * Freeze the first row (header row) of a worksheet.
   */
  static async freezeFirstRow(sheetName: string): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      sheet.freezePanes.freezeRows(1);
      await context.sync();
    });
  }

  /**
   * Set column widths.
   */
  static async setColumnWidth(
    sheetName: string,
    columnAddress: string,
    width: number
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const column = sheet.getRange(columnAddress);
      column.format.columnWidth = width;
      await context.sync();
    });
  }

  /**
   * Auto-fit columns for a range.
   */
  static async autoFitColumns(
    sheetName: string,
    rangeAddress: string
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const range = sheet.getRange(rangeAddress);
      range.format.autofitColumns();
      await context.sync();
    });
  }

  /**
   * Register a handler for table changes (for bidirectional sync).
   * Returns a function to unregister the handler.
   */
  static async onTableChanged(
    sheetName: string,
    tableName: string,
    callback: (event: Excel.TableChangedEventArgs) => void
  ): Promise<() => void> {
    let handler: OfficeExtension.EventHandlerResult<Excel.TableChangedEventArgs>;
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const table = sheet.tables.getItem(tableName);
      handler = table.onChanged.add(callback);
      await context.sync();
    });
    return () => {
      Excel.run(async (context) => {
        handler.remove();
        await context.sync();
      });
    };
  }

  /**
   * Get the currently selected cell's address.
   */
  static async getSelectedAddress(): Promise<string> {
    let address = "";
    await Excel.run(async (context) => {
      const range = context.workbook.getSelectedRange();
      range.load("address");
      await context.sync();
      address = range.address;
    });
    return address;
  }

  /**
   * Register a handler for worksheet selection changes.
   * Useful for the rating guidance panel (Phase 2) and VSM data editing.
   */
  static async onSelectionChanged(
    sheetName: string,
    callback: (event: Excel.WorksheetSelectionChangedEventArgs) => void
  ): Promise<() => void> {
    let handler: OfficeExtension.EventHandlerResult<Excel.WorksheetSelectionChangedEventArgs>;
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      handler = sheet.onSelectionChanged.add(callback);
      await context.sync();
    });
    return () => {
      Excel.run(async (context) => {
        handler.remove();
        await context.sync();
      });
    };
  }

  /**
   * Protect a worksheet (allow only specific ranges for editing).
   */
  static async protectWorksheet(
    sheetName: string,
    editableRanges?: string[]
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      sheet.protection.protect({
        allowInsertRows: false,
        allowDeleteRows: false,
        allowFormatCells: false,
      });
      await context.sync();
    });
  }

  /**
   * Add a named range to the workbook.
   */
  static async addNamedRange(
    name: string,
    sheetName: string,
    rangeAddress: string
  ): Promise<void> {
    await Excel.run(async (context) => {
      const sheet = context.workbook.worksheets.getItem(sheetName);
      const range = sheet.getRange(rangeAddress);
      context.workbook.names.add(name, range);
      await context.sync();
    });
  }
}
