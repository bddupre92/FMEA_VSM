/**
 * Ribbon button command handlers for PharmFMEA-VSM.
 *
 * These functions are called when the user clicks buttons in the
 * custom FMEA/VSM ribbon tab. They communicate with the task pane
 * via BroadcastChannel (or localStorage fallback) so the React app
 * can switch to the correct view.
 *
 * Message protocol:
 *   { type: "ribbon-command", command: "new-fmea" | "new-vsm" | "dashboard" | "refresh" }
 *
 * The manifest defines each button with Action xsi:type="ShowTaskpane",
 * which ensures the task pane opens automatically. For buttons that also
 * need to trigger in-app behaviour we post a message right after.
 */

/* global Office */

// ---------------------------------------------------------------------------
// Broadcast helper — send a message the task pane can listen for.
// Uses BroadcastChannel where available, with a localStorage fallback
// for older WebView runtimes inside Excel on Windows.
// ---------------------------------------------------------------------------

type RibbonCommand = "new-fmea" | "new-vsm" | "dashboard" | "refresh" | "help";

function sendToTaskpane(command: RibbonCommand): void {
  const message = JSON.stringify({ type: "ribbon-command", command });

  try {
    const channel = new BroadcastChannel("pharmfmea_ribbon");
    channel.postMessage(message);
    channel.close();
  } catch {
    // BroadcastChannel not available — fall back to localStorage event
    localStorage.setItem("pharmfmea_ribbon_msg", message);
  }
}

// ---------------------------------------------------------------------------
// Office.onReady
// ---------------------------------------------------------------------------

Office.onReady(() => {
  // Office.js initialised — ribbon handlers are ready
});

// ---------------------------------------------------------------------------
// Command handlers
// ---------------------------------------------------------------------------

/**
 * "New FMEA" ribbon button.
 * Opens the task pane (via manifest ShowTaskpane) and tells the React app
 * to switch to the FMEA tab and open the wizard.
 */
function newFmea(event: Office.AddinCommands.Event) {
  sendToTaskpane("new-fmea");
  event.completed();
}

/**
 * "New VSM" ribbon button.
 * Opens the task pane and tells the React app to switch to the VSM tab
 * and open the template wizard.
 */
function newVsm(event: Office.AddinCommands.Event) {
  sendToTaskpane("new-vsm");
  event.completed();
}

/**
 * "Dashboard" ribbon button.
 * Opens the task pane and switches to the Dashboard tab.
 */
function dashboard(event: Office.AddinCommands.Event) {
  sendToTaskpane("dashboard");
  event.completed();
}

/**
 * "Refresh" ribbon button.
 * Tells the task pane to refresh data from Excel.
 */
function refreshData(event: Office.AddinCommands.Event) {
  sendToTaskpane("refresh");
  event.completed();
}

/**
 * "Help" ribbon button.
 * Opens the task pane and switches to Settings with the instructions panel open.
 */
function help(event: Office.AddinCommands.Event) {
  sendToTaskpane("help");
  event.completed();
}

/**
 * Default / fallback action handler (used by any button that simply
 * needs to open the task pane without additional side-effects).
 */
function action(event: Office.AddinCommands.Event) {
  event.completed();
}

// ---------------------------------------------------------------------------
// Register all handlers with Office
// ---------------------------------------------------------------------------

Office.actions.associate("action", action);
Office.actions.associate("newFmea", newFmea);
Office.actions.associate("newVsm", newVsm);
Office.actions.associate("dashboard", dashboard);
Office.actions.associate("refreshData", refreshData);
Office.actions.associate("help", help);
