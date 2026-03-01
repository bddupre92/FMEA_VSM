/**
 * LucidService — OAuth2 authentication and REST API client for Lucid.
 *
 * Handles:
 *   - OAuth2 authorization code flow (popup-based for Office task pane)
 *   - Token refresh and storage
 *   - Document CRUD operations
 *   - Shape/line data reading via REST API
 *   - Data collection management for bidirectional sync
 *
 * Architecture notes:
 *   - All API calls go through the `apiRequest` method with auto-refresh
 *   - Tokens are stored in localStorage (keyed by "lucid_tokens")
 *   - OAuth uses a popup window since the task pane runs in an iframe
 */

import {
  LucidTokens,
  LucidUser,
  LucidDocument,
  LucidShape,
  LucidLine,
  LucidSyncState,
  INITIAL_SYNC_STATE,
  LucidSettings,
  DEFAULT_LUCID_SETTINGS,
} from "./LucidTypes";

const LUCID_API_BASE = "https://api.lucid.co/v1";
const LUCID_AUTH_URL = "https://lucid.app/oauth2/authorize";
const LUCID_TOKEN_URL = "https://api.lucid.co/oauth2/token";
const STORAGE_KEY_SETTINGS = "pharmfmea_lucid_settings";
const STORAGE_KEY_SYNC = "pharmfmea_lucid_sync";

// =============================================================================
// SETTINGS PERSISTENCE
// =============================================================================

export function loadLucidSettings(): LucidSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
    if (!raw) return { ...DEFAULT_LUCID_SETTINGS };
    return { ...DEFAULT_LUCID_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_LUCID_SETTINGS };
  }
}

export function saveLucidSettings(settings: LucidSettings): void {
  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
}

export function loadSyncState(): LucidSyncState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SYNC);
    if (!raw) return { ...INITIAL_SYNC_STATE };
    return { ...INITIAL_SYNC_STATE, ...JSON.parse(raw) };
  } catch {
    return { ...INITIAL_SYNC_STATE };
  }
}

export function saveSyncState(state: LucidSyncState): void {
  localStorage.setItem(STORAGE_KEY_SYNC, JSON.stringify(state));
}

// =============================================================================
// OAUTH2 FLOW
// =============================================================================

/**
 * Initiates OAuth2 authorization in a popup window.
 * Returns a promise that resolves with the authorization code.
 *
 * The popup approach is needed because Office task panes run in iframes
 * and can't do full-page redirects for OAuth flows.
 */
export function startOAuthFlow(clientId: string, redirectUri: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const state = crypto.randomUUID();
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "lucidchart.document.content lucidchart.document.app.picker offline_access",
      state,
    });

    const authUrl = `${LUCID_AUTH_URL}?${params.toString()}`;
    const popup = window.open(authUrl, "lucid_oauth", "width=600,height=700,scrollbars=yes");

    if (!popup) {
      reject(new Error("Failed to open OAuth popup. Please allow popups for this site."));
      return;
    }

    // Poll for the redirect with auth code
    const pollInterval = setInterval(() => {
      try {
        if (popup.closed) {
          clearInterval(pollInterval);
          reject(new Error("OAuth popup was closed before completing authorization."));
          return;
        }
        const url = popup.location.href;
        if (url.startsWith(redirectUri)) {
          clearInterval(pollInterval);
          const urlParams = new URLSearchParams(new URL(url).search);
          const code = urlParams.get("code");
          const returnedState = urlParams.get("state");
          popup.close();

          if (returnedState !== state) {
            reject(new Error("OAuth state mismatch. Please try again."));
            return;
          }
          if (!code) {
            reject(new Error("No authorization code received from Lucid."));
            return;
          }
          resolve(code);
        }
      } catch {
        // Cross-origin error — popup hasn't redirected yet, keep polling
      }
    }, 500);

    // Timeout after 5 minutes
    setTimeout(() => {
      clearInterval(pollInterval);
      if (!popup.closed) popup.close();
      reject(new Error("OAuth flow timed out after 5 minutes."));
    }, 300000);
  });
}

/**
 * Exchanges an authorization code for access and refresh tokens.
 */
export async function exchangeCodeForTokens(
  code: string,
  clientId: string,
  redirectUri: string
): Promise<LucidTokens> {
  const response = await fetch(LUCID_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: redirectUri,
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Token exchange failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

/**
 * Refreshes an expired access token using the refresh token.
 */
export async function refreshAccessToken(
  refreshToken: string,
  clientId: string
): Promise<LucidTokens> {
  const response = await fetch(LUCID_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
    }),
  });

  if (!response.ok) {
    throw new Error(`Token refresh failed (${response.status})`);
  }

  const data = await response.json();
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

// =============================================================================
// API CLIENT
// =============================================================================

/**
 * Makes an authenticated API request to Lucid, with auto-refresh if token expired.
 */
async function apiRequest(
  endpoint: string,
  options: RequestInit = {},
  settings: LucidSettings
): Promise<Response> {
  if (!settings.tokens) {
    throw new Error("Not authenticated with Lucid. Please connect first.");
  }

  let tokens = settings.tokens;

  // Refresh token if expired (with 60s buffer)
  if (tokens.expiresAt < Date.now() + 60000) {
    tokens = await refreshAccessToken(tokens.refreshToken, settings.clientId);
    settings.tokens = tokens;
    saveLucidSettings(settings);
  }

  const response = await fetch(`${LUCID_API_BASE}${endpoint}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${tokens.accessToken}`,
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  // If 401, try one more refresh
  if (response.status === 401 && tokens.refreshToken) {
    tokens = await refreshAccessToken(tokens.refreshToken, settings.clientId);
    settings.tokens = tokens;
    saveLucidSettings(settings);

    return fetch(`${LUCID_API_BASE}${endpoint}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  }

  return response;
}

// =============================================================================
// USER & DOCUMENT OPERATIONS
// =============================================================================

/**
 * Fetches the authenticated Lucid user's profile.
 */
export async function getUser(settings: LucidSettings): Promise<LucidUser> {
  const res = await apiRequest("/users/me", {}, settings);
  if (!res.ok) throw new Error(`Failed to get user (${res.status})`);
  const data = await res.json();
  return { id: data.id, name: data.name, email: data.email };
}

/**
 * Lists the user's recent Lucidchart documents.
 */
export async function listDocuments(settings: LucidSettings): Promise<LucidDocument[]> {
  const res = await apiRequest("/documents?product=lucidchart&limit=20", {}, settings);
  if (!res.ok) throw new Error(`Failed to list documents (${res.status})`);
  const data = await res.json();
  return (data.documents || []).map((d: Record<string, unknown>) => ({
    documentId: d.documentId,
    title: d.title,
    editUrl: d.editUrl,
    viewUrl: d.viewUrl,
    createdDate: d.createdDate,
    lastModifiedDate: d.lastModifiedDate,
    pageCount: d.pageCount || 1,
  }));
}

/**
 * Creates a new Lucidchart document for the VSM project.
 */
export async function createDocument(
  title: string,
  settings: LucidSettings
): Promise<LucidDocument> {
  const res = await apiRequest(
    "/documents",
    {
      method: "POST",
      body: JSON.stringify({
        title,
        product: "lucidchart",
      }),
    },
    settings
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to create document (${res.status}): ${text}`);
  }
  const data = await res.json();
  return {
    documentId: data.documentId,
    title: data.title,
    editUrl: data.editUrl || `https://lucid.app/lucidchart/${data.documentId}/edit`,
    viewUrl: data.viewUrl || `https://lucid.app/lucidchart/${data.documentId}/view`,
    createdDate: data.createdDate || new Date().toISOString(),
    lastModifiedDate: data.lastModifiedDate || new Date().toISOString(),
    pageCount: 1,
  };
}

/**
 * Reads all shapes from a Lucid document's first page.
 */
export async function getDocumentShapes(
  documentId: string,
  settings: LucidSettings
): Promise<LucidShape[]> {
  const res = await apiRequest(`/documents/${documentId}/contents`, {}, settings);
  if (!res.ok) throw new Error(`Failed to read document shapes (${res.status})`);
  const data = await res.json();

  const shapes: LucidShape[] = [];
  const pages = data.pages || [];
  if (pages.length === 0) return shapes;

  const page = pages[0];
  for (const item of page.items || []) {
    if (item.type === "shape" || item.type === "block") {
      shapes.push({
        id: item.id,
        className: item.className || item.type,
        boundingBox: item.boundingBox || { x: 0, y: 0, width: 100, height: 60 },
        text: item.text || "",
        data: item.customData || item.data || {},
        style: item.style,
      });
    }
  }

  return shapes;
}

/**
 * Reads all lines (connections) from a Lucid document's first page.
 */
export async function getDocumentLines(
  documentId: string,
  settings: LucidSettings
): Promise<LucidLine[]> {
  const res = await apiRequest(`/documents/${documentId}/contents`, {}, settings);
  if (!res.ok) throw new Error(`Failed to read document lines (${res.status})`);
  const data = await res.json();

  const lines: LucidLine[] = [];
  const pages = data.pages || [];
  if (pages.length === 0) return lines;

  const page = pages[0];
  for (const item of page.items || []) {
    if (item.type === "line") {
      lines.push({
        id: item.id,
        endpoint1: { shapeId: item.endpoint1?.shapeId || "" },
        endpoint2: { shapeId: item.endpoint2?.shapeId || "" },
        text: item.text,
        style: item.style,
      });
    }
  }

  return lines;
}

// =============================================================================
// DISCONNECT
// =============================================================================

/**
 * Disconnects from Lucid by clearing tokens and sync state.
 */
export function disconnect(): void {
  const settings = loadLucidSettings();
  settings.tokens = null;
  settings.user = null;
  saveLucidSettings(settings);
  saveSyncState({ ...INITIAL_SYNC_STATE });
}
