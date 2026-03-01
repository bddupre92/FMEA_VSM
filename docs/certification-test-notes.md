# PharmFMEA-VSM — Certification Test Notes

These instructions are for Microsoft AppSource certification reviewers. The add-in requires no login, no external services, and no API keys for core functionality.

---

## Prerequisites

- Microsoft Excel (desktop or Excel on the web)
- The add-in manifest (included in submission)
- No additional accounts or credentials required

## Test Steps

### 1. Load the Add-in

1. Open Microsoft Excel and create a new blank workbook.
2. Sideload the add-in using the submitted manifest.
3. A custom ribbon tab labeled **"FMEA / VSM"** appears with buttons: New FMEA, New VSM, Dashboard, Settings, Help.

### 2. Test FMEA Module

1. Click **"New FMEA"** in the ribbon. The task pane opens on the FMEA tab.
2. The task pane shows an FMEA editor with sections for failure modes.
3. Click **"Add Failure Mode"** to create a new entry.
4. Enter a failure mode name (e.g., "Contamination"), set Severity = 8, Occurrence = 4, Detection = 3.
5. The RPN (Risk Priority Number) calculates automatically: 8 x 4 x 3 = 96.
6. Click **"Push to Excel"** in the task pane. An FMEA worksheet is created in the workbook with all failure mode data.
7. Edit a value in the Excel worksheet, then click **"Pull from Excel"** in the task pane to sync changes back.

### 3. Test VSM Module

1. Click **"New VSM"** in the ribbon. The task pane switches to the VSM tab.
2. The VSM editor shows a canvas area and shape controls.
3. Add shapes using the shape palette: create an Activity, an Inventory, and a Customer/Supplier node.
4. Connect shapes by selecting source and target.
5. Click on an Activity shape to edit its properties: set cycle time, changeover time, yield, etc.
6. Metrics (total lead time, process time, PCE) update in the Properties sub-tab.
7. Click **"Push to Excel"** to create a VSM companion worksheet.

### 4. Test Dashboard

1. Click **"Dashboard"** in the ribbon. The task pane shows combined metrics.
2. The dashboard displays FMEA risk summary and VSM performance metrics.

### 5. Test Visio Export

1. Navigate to the VSM tab, then click the **"Visio"** sub-tab.
2. Click **"Export VSDX"**. A .vsdx file downloads to the browser's default download location.
3. The exported file is a valid VSDX (ZIP archive containing XML).

### 6. Test Help/Settings

1. Click **"Help"** in the ribbon. The task pane shows instructions and documentation.
2. Click **"Settings"** in the ribbon. The task pane shows connectivity status and configuration options.

### 7. Test Excel Connectivity

1. In Settings, verify the connection indicator shows green (connected).
2. The add-in reads and writes to the active workbook only. No external network calls are made for core functionality.

## Important Notes

- **No login required.** The add-in works entirely offline for core FMEA and VSM features.
- **No external API calls** for core functionality. Lucidchart integration is optional and requires the user to explicitly connect their own account.
- **Data storage:** All data is stored in the Excel workbook (worksheets) and browser localStorage. No data is sent to external servers.
- **Permissions:** The add-in requires ReadWriteDocument permission to create and modify worksheets.
- **Minimum requirement:** ExcelApi 1.7
