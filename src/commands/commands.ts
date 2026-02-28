/**
 * Ribbon button command handlers for PharmFMEA-VSM.
 *
 * These functions are called when the user clicks buttons in the
 * custom FMEA/VSM ribbon tab. They open the task pane and can
 * pass a query parameter to tell the React app which tab to show.
 */

/* global Office */

Office.onReady(() => {
  // Office.js is ready
});

/**
 * Default action handler for ribbon buttons.
 * Shows the task pane.
 */
function action(event: Office.AddinCommands.Event) {
  // The task pane will be shown automatically via the ShowTaskpane action
  // defined in manifest.xml. This handler is for ExecuteFunction commands.
  event.completed();
}

// Register the function with Office
Office.actions.associate("action", action);
