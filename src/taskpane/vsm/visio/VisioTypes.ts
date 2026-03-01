/**
 * VisioTypes — Type definitions for VSDX file generation and parsing.
 *
 * VSDX files are ZIP archives containing XML (Open Packaging Conventions).
 * We generate/parse the XML directly using JSZip + DOMParser.
 *
 * Architecture:
 *   - Export: VsmProject → VSDX XML → ZIP → downloadable .vsdx blob
 *   - Import: uploaded .vsdx → unzip → parse XML → Partial<VsmProject>
 */

import { CenterType } from "../types";

// =============================================================================
// VSDX XML STRUCTURE
// =============================================================================

/** Shape geometry in Visio coordinate system (inches, origin bottom-left) */
export interface VisioShapeGeometry {
  /** Center X position in inches */
  pinX: number;
  /** Center Y position in inches */
  pinY: number;
  /** Width in inches */
  width: number;
  /** Height in inches */
  height: number;
}

/** A data item (row in the Shape Data section of Visio ShapeSheet) */
export interface VisioShapeDataItem {
  label: string;
  value: string;
  type: "string" | "number" | "boolean";
  /** Format string (e.g., "0.00" for numbers) */
  format?: string;
}

/** Represents a shape in the VSDX page XML */
export interface VisioShape {
  id: number;
  /** Master shape ID reference (links to masters.xml) */
  masterId?: number;
  /** Shape name (e.g., "Process.42") */
  name: string;
  /** Display text */
  text: string;
  /** Geometry */
  geometry: VisioShapeGeometry;
  /** Shape data items (custom properties) */
  dataItems: VisioShapeDataItem[];
  /** Fill color hex (e.g., "#4472C4") */
  fillColor?: string;
  /** Line/stroke color hex */
  lineColor?: string;
}

/** Represents a connector line between two shapes */
export interface VisioConnector {
  id: number;
  name: string;
  /** Source shape ID */
  fromShapeId: number;
  /** Target shape ID */
  toShapeId: number;
  /** Label text on the connector */
  text?: string;
}

// =============================================================================
// MAPPING BETWEEN VSM CENTERS AND VISIO MASTER SHAPES
// =============================================================================

/**
 * Maps our CenterType to Visio VSM master shape names.
 * These match the built-in "Value Stream Map Shapes" stencil in Visio Professional.
 * When generating VSDX, we create simple rectangle shapes with these labels
 * since we can't reference stencil masters without a template file.
 */
export const VISIO_SHAPE_NAMES: Record<CenterType, string> = {
  activity: "Process",
  inventory: "Inventory",
  customer_supplier: "Customer/Supplier",
  kaizen_burst: "Kaizen Burst",
  data_box: "Data Box",
  swim_lane: "Swim Lane",
};

/** Default fill colors per center type in Visio export */
export const VISIO_FILL_COLORS: Record<CenterType, string> = {
  activity: "#4472C4",       // Blue
  inventory: "#FFC000",      // Amber/Yellow (triangle)
  customer_supplier: "#70AD47", // Green
  kaizen_burst: "#FF0000",   // Red (starburst)
  data_box: "#FFFFFF",       // White
  swim_lane: "#F2F2F2",      // Light gray
};

// =============================================================================
// VSDX COORDINATE CONVERSION
// =============================================================================

/** Pixels-per-inch for conversion between our canvas (px) and Visio (inches) */
export const PX_PER_INCH = 96;

/** Canvas height in pixels (used to flip Y axis — Visio origin is bottom-left) */
export const CANVAS_HEIGHT_PX = 2000;

/**
 * Convert our canvas position (px, origin top-left) to Visio position (inches, origin bottom-left).
 */
export function canvasToVisio(
  x: number,
  y: number,
  width: number,
  height: number
): VisioShapeGeometry {
  return {
    pinX: (x + width / 2) / PX_PER_INCH,
    pinY: (CANVAS_HEIGHT_PX - (y + height / 2)) / PX_PER_INCH,
    width: width / PX_PER_INCH,
    height: height / PX_PER_INCH,
  };
}

/**
 * Convert Visio position (inches, origin bottom-left) back to canvas position (px, origin top-left).
 */
export function visioToCanvas(
  pinX: number,
  pinY: number,
  width: number,
  height: number
): { x: number; y: number; w: number; h: number } {
  const w = width * PX_PER_INCH;
  const h = height * PX_PER_INCH;
  return {
    x: pinX * PX_PER_INCH - w / 2,
    y: CANVAS_HEIGHT_PX - pinY * PX_PER_INCH - h / 2,
    w,
    h,
  };
}

// =============================================================================
// EXPORT/IMPORT STATE
// =============================================================================

export type VisioExportStatus = "idle" | "exporting" | "success" | "error";
export type VisioImportStatus = "idle" | "importing" | "success" | "error";
