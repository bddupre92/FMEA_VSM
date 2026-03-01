import React from "react";
import { createRoot } from "react-dom/client";
import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { App } from "./App";
import "./styles/global.css";

/* global Office */

const rootElement = document.getElementById("root");
const root = createRoot(rootElement!);

function renderApp() {
  root.render(
    <FluentProvider theme={webLightTheme}>
      <App />
    </FluentProvider>
  );
}

// Office.onReady works inside Excel. For browser-only dev preview, fall back
// to rendering immediately if Office.js doesn't initialize within 3 seconds.
const fallbackTimer = setTimeout(renderApp, 3000);

Office.onReady(() => {
  clearTimeout(fallbackTimer);
  renderApp();
});
