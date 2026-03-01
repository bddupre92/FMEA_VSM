/**
 * ValidationUtils — Input sanitization for data pulled from Excel.
 *
 * Prevents formula injection, validates numeric ranges, and handles
 * the empty/null/0 distinction correctly (no more `Number(val) || 0`).
 */

/** Characters that trigger formula evaluation in Excel */
const FORMULA_PREFIXES = ["=", "+", "-", "@"];

/**
 * Sanitize a string value from Excel. Strips leading formula characters,
 * trims whitespace, and truncates to maxLength.
 */
export function sanitizeString(value: unknown, maxLength = 500): string {
  if (value === null || value === undefined) return "";
  let str = String(value).trim();
  // Strip formula-triggering prefix characters
  while (str.length > 0 && FORMULA_PREFIXES.includes(str[0])) {
    str = str.substring(1).trim();
  }
  return str.substring(0, maxLength);
}

/**
 * Parse a numeric value from Excel with range validation.
 * Returns `fallback` only when the cell is empty/blank/NaN.
 * Returns clamped value when outside [min, max].
 */
export function validateNumeric(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  if (Number.isNaN(n) || !Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Parse a cell value to a number, returning `fallback` only when the cell
 * is truly empty/blank/NaN. Correctly preserves intentional zeros.
 */
export function parseExcelNumber(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === "") return fallback;
  const n = Number(value);
  return Number.isNaN(n) ? fallback : n;
}
