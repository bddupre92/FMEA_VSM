/**
 * StatisticalUtils — Pure functions for summarizing raw batch data.
 *
 * Used by the Import Wizard to convert historical batch data columns
 * into single VSM variable values (mean, median, percentile, etc.).
 *
 * GMP safety: filterNonNumeric reports excluded count prominently.
 */

/** Result of filtering non-numeric values from a data set */
export interface FilterResult {
  numbers: number[];
  excludedCount: number;
  totalCount: number;
}

/**
 * Filter out non-numeric values from raw cell data.
 * Returns the cleaned numbers array plus exclusion metadata.
 */
export function filterNonNumeric(values: unknown[]): FilterResult {
  const numbers: number[] = [];
  let excludedCount = 0;
  for (const v of values) {
    if (v === null || v === undefined || v === "") {
      excludedCount++;
      continue;
    }
    const n = Number(v);
    if (Number.isNaN(n) || !Number.isFinite(n)) {
      excludedCount++;
    } else {
      numbers.push(n);
    }
  }
  return { numbers, excludedCount, totalCount: values.length };
}

/** Arithmetic mean */
export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Median (middle value) */
export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

/** Percentile (0-100). Uses linear interpolation between closest ranks. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const upper = Math.ceil(idx);
  if (lower === upper) return sorted[lower];
  const frac = idx - lower;
  return sorted[lower] * (1 - frac) + sorted[upper] * frac;
}

/** Minimum value */
export function min(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.min(...values);
}

/** Maximum value */
export function max(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.max(...values);
}

/** Population standard deviation */
export function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const avg = mean(values);
  const sumSqDiffs = values.reduce((sum, v) => sum + (v - avg) ** 2, 0);
  return Math.sqrt(sumSqDiffs / values.length);
}

/** Count of values */
export function count(values: number[]): number {
  return values.length;
}

/** All summary methods, for use in a dropdown */
export type SummaryMethod =
  | "mean"
  | "median"
  | "min"
  | "max"
  | "p5"
  | "p25"
  | "p75"
  | "p95"
  | "stdDev"
  | "count";

/** Apply a named summary method to a set of numbers */
export function summarize(values: number[], method: SummaryMethod): number {
  switch (method) {
    case "mean":
      return mean(values);
    case "median":
      return median(values);
    case "min":
      return min(values);
    case "max":
      return max(values);
    case "p5":
      return percentile(values, 5);
    case "p25":
      return percentile(values, 25);
    case "p75":
      return percentile(values, 75);
    case "p95":
      return percentile(values, 95);
    case "stdDev":
      return stdDev(values);
    case "count":
      return count(values);
  }
}

/** Human-readable labels for summary methods */
export const SUMMARY_METHOD_LABELS: Record<SummaryMethod, string> = {
  mean: "Mean (Average)",
  median: "Median",
  min: "Minimum",
  max: "Maximum",
  p5: "5th Percentile",
  p25: "25th Percentile (Q1)",
  p75: "75th Percentile (Q3)",
  p95: "95th Percentile",
  stdDev: "Std Deviation",
  count: "Count",
};

/**
 * Data quality warnings for GMP compliance.
 * Returns warnings if too many values were excluded or too few remain.
 */
export function dataQualityWarnings(filter: FilterResult): string[] {
  const warnings: string[] = [];
  if (filter.numbers.length < 3) {
    warnings.push(
      `Only ${filter.numbers.length} numeric values found. Statistical summary may be unreliable.`,
    );
  }
  if (filter.totalCount > 0 && filter.excludedCount / filter.totalCount > 0.5) {
    warnings.push(
      `${filter.excludedCount} of ${filter.totalCount} values (${Math.round((filter.excludedCount / filter.totalCount) * 100)}%) were excluded. Review data quality.`,
    );
  }
  return warnings;
}
