/**
 * LucidTypes — Type definitions for Lucid API integration.
 *
 * Covers:
 *   - OAuth2 token management
 *   - Lucid REST API response shapes (documents, pages, shapes)
 *   - Data mapping between PharmFMEA-VSM centers and Lucid shapes
 *   - Sync state tracking
 */

// =============================================================================
// AUTH
// =============================================================================

export interface LucidOAuthConfig {
  clientId: string;
  redirectUri: string;
  /** Lucid OAuth scopes — minimum: lucidchart.document.content */
  scopes: string[];
}

export interface LucidTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // Unix timestamp (ms)
}

// =============================================================================
// LUCID API RESPONSES
// =============================================================================

export interface LucidUser {
  id: number;
  name: string;
  email: string;
}

export interface LucidDocument {
  documentId: string;
  title: string;
  editUrl: string;
  viewUrl: string;
  createdDate: string;
  lastModifiedDate: string;
  pageCount: number;
}

export interface LucidPage {
  id: string;
  index: number;
  title: string;
}

export interface LucidShapeData {
  /** Key-value data stored on a Lucid shape (set via Data Linking or shape properties) */
  [key: string]: string | number | boolean | undefined;
}

export interface LucidShape {
  id: string;
  /** Lucid class name (e.g., "ProcessBlock", "ValueStreamProcess") */
  className: string;
  /** Bounding box */
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  /** Text content on the shape */
  text: string;
  /** Custom data properties on the shape */
  data: LucidShapeData;
  /** Shape style properties */
  style?: {
    fillColor?: string;
    strokeColor?: string;
    textColor?: string;
  };
}

export interface LucidLine {
  id: string;
  /** Source shape ID */
  endpoint1: { shapeId: string; position?: string };
  /** Target shape ID */
  endpoint2: { shapeId: string; position?: string };
  /** Text label on the line */
  text?: string;
  /** Line style */
  style?: {
    strokeColor?: string;
    strokeWidth?: number;
    lineType?: "straight" | "elbow" | "curved";
  };
}

// =============================================================================
// DATA LINKING — External data collections mapped to shapes
// =============================================================================

export interface LucidDataCollection {
  id: string;
  name: string;
  /** Schema definition for the collection fields */
  fields: LucidDataField[];
}

export interface LucidDataField {
  name: string;
  type: "string" | "number" | "boolean" | "date";
}

export interface LucidDataRecord {
  /** Primary key linking this record to a shape */
  primaryKey: string;
  /** Field values matching the collection schema */
  values: Record<string, string | number | boolean>;
}

// =============================================================================
// VSM SHAPE MAPPING — Mapping our center types to Lucid VSM shapes
// =============================================================================

/**
 * Maps PharmFMEA-VSM CenterType to Lucid's built-in VSM shape class names.
 * These are the shapes available under "More Shapes" → "Value Stream" in Lucidchart.
 */
export const LUCID_VSM_SHAPE_MAP: Record<string, string> = {
  activity: "ValueStreamProcessBlock",
  inventory: "ValueStreamInventory",
  customer_supplier: "ValueStreamCustomerSupplier",
  kaizen_burst: "ValueStreamKaizenBurst",
  data_box: "ValueStreamDataBox",
  swim_lane: "ValueStreamSwimlane",
};

/**
 * Maps Lucid VSM shape class names back to our CenterType.
 * Includes alternate class names Lucid might use.
 */
export const LUCID_TO_CENTER_TYPE_MAP: Record<string, string> = {
  ValueStreamProcessBlock: "activity",
  ValueStreamProcess: "activity",
  ProcessBlock: "activity",
  ValueStreamInventory: "inventory",
  InventoryTriangle: "inventory",
  ValueStreamCustomerSupplier: "customer_supplier",
  CustomerSupplier: "customer_supplier",
  ValueStreamKaizenBurst: "kaizen_burst",
  KaizenBurst: "kaizen_burst",
  ValueStreamDataBox: "data_box",
  DataBox: "data_box",
  ValueStreamSwimlane: "swim_lane",
  Swimlane: "swim_lane",
};

// =============================================================================
// SYNC STATE
// =============================================================================

export type LucidSyncStatus = "disconnected" | "connecting" | "connected" | "syncing" | "error";

export interface LucidSyncState {
  status: LucidSyncStatus;
  /** Linked Lucid document ID */
  documentId: string | null;
  /** Lucid document edit URL (opens in browser) */
  editUrl: string | null;
  /** Mapping of our center IDs to Lucid shape IDs */
  centerToShapeMap: Record<string, string>;
  /** Mapping of our connection IDs to Lucid line IDs */
  connectionToLineMap: Record<string, string>;
  /** Timestamp of last successful sync */
  lastSyncAt: string | null;
  /** Error message if status === "error" */
  errorMessage: string | null;
}

export const INITIAL_SYNC_STATE: LucidSyncState = {
  status: "disconnected",
  documentId: null,
  editUrl: null,
  centerToShapeMap: {},
  connectionToLineMap: {},
  lastSyncAt: null,
  errorMessage: null,
};

// =============================================================================
// LUCID INTEGRATION SETTINGS (stored in localStorage)
// =============================================================================

export interface LucidSettings {
  /** Whether Lucid integration is enabled */
  enabled: boolean;
  /** OAuth client ID (user must register their own Lucid app) */
  clientId: string;
  /** Stored tokens (encrypted in production, plain for MVP) */
  tokens: LucidTokens | null;
  /** User info from Lucid */
  user: LucidUser | null;
}

export const DEFAULT_LUCID_SETTINGS: LucidSettings = {
  enabled: false,
  clientId: "",
  tokens: null,
  user: null,
};
