# Brainstorm: Excel Bidirectional Sync (eVSM-Style)

**Date:** 2026-02-28
**Status:** Complete
**Next step:** `/workflows:plan` to generate implementation plan

---

## What We're Building

A bidirectional sync system between the PharmFMEA-VSM task pane and Excel worksheets, modeled after how eVSM connects Visio and Excel. The goal is to go **beyond eVSM** by adding features eVSM lacks (FMEA-VSM cross-linking, pharma-specific templates, web-based accessible canvas).

### The eVSM Model (our reference)
- **Visio** = visual map (shapes, connections, layout)
- **Excel** = data backbone (one row per process step, all variables)
- **eVSM SolveEngine** = calculations in Excel, results pushed back to Visio
- Users edit in either place; changes sync both ways

### Our Equivalent
- **Task pane canvas (Konva)** = our Visio (visual map with shapes)
- **Excel worksheets** = data backbone (one row per process step)
- **Our SolveEngine** = JavaScript calculations, results written to Excel too
- **Sync**: On-demand via "Push to Excel" / "Pull from Excel" buttons

---

## Why This Approach

**Chosen approach: Layered Build-Up**

Build incrementally in 4 layers, each independently testable:

| Layer | What | Depends On |
|-------|------|------------|
| 1. Core Round-Trip | Task pane <-> Excel on-demand sync for VSM data | Existing worksheet services |
| 2. Raw Data Import | Paste batch data, statistical summarization wizard | Layer 1 |
| 3. FMEA Excel Sync | FMEA worksheet columns also sync bidirectionally | Layer 1 |
| 4. Beyond eVSM | Cross-linking, pharma templates, dashboard from Excel | Layers 1-3 |

**Why not Excel-First Rewrite:** Would break browser-only preview mode and require a massive rewrite. The layered approach preserves what works today.

**Why not Dual-Source Sync Engine:** Conflict resolution between two sources of truth adds complexity that isn't needed when sync is on-demand (user explicitly chooses when to push/pull).

---

## Key Decisions

### 1. Sync is On-Demand (not real-time)
User clicks "Push to Excel" or "Pull from Excel" to trigger sync. No automatic syncing. This is safer, more predictable, and avoids accidental overwrites.

### 2. Excel Worksheet Structure (one row per process step)
Each VSM activity center = one row in Excel. Columns correspond to VSM variables from the VARIABLE_REGISTRY (batch size, cycle time, yield, OEE, changeover time, etc.). Calculated fields (Equipment Time, Utilization, RPN) can use Excel formulas.

### 3. Data Import Supports Multiple Methods
- **Manual entry**: User types values directly into Excel cells
- **Copy-paste**: User pastes data from MES/LIMS/ERP systems
- **Import wizard**: Guided column mapping from external data sources
- **Raw batch data**: Time-series data (yield per batch over time) gets summarized via statistical methods (average, median, min, max, percentile) into a single VSM input value

### 4. Raw Data Statistical Summarization
When users import historical batch data (e.g., 50 batches of yield data), the add-in provides a wizard to:
- Select which column contains the variable data
- Choose a statistical method (mean, median, P5/P95, etc.)
- Preview the summarized value
- Push it into the corresponding VSM variable cell

### 5. FMEA Data Also Lives in Excel
FMEA worksheet columns (process step, failure mode, S, O, D, RPN, action priority, recommended actions, status) are synced bidirectionally, just like VSM data.

### 6. Beyond-eVSM Features
Things eVSM doesn't have that we do:
- **FMEA-VSM cross-linking**: Link FMEA failure modes to specific VSM process steps
- **Pharma-specific templates**: Pre-built Drug Product, Drug Substance, Cell & Gene Therapy templates with sample data
- **Web-based canvas**: No Visio dependency, runs in any browser/Excel version
- **Integrated dashboard**: Combined FMEA + VSM metrics in one view
- **57 VSM shape library**: Comprehensive shapes from eVSM, Visio, Lucidchart standards

---

## Data Flow Diagram

```
                    ON-DEMAND SYNC

  Task Pane (Konva Canvas)          Excel Worksheets
  ========================          =================

  [Visual Map]                      [VSM_ProjectName sheet]
    - Shapes (activity centers)  <-->  - One row per process step
    - Connections (arrows)       <-->  - Variable columns (CT, Yield, OEE...)
    - Layout (positions)               - Calculated columns (ET, Util, RPN)
    - Data boxes on shapes       <-->  - Cell values

  [SolveEngine]                     [Excel Formulas]
    - Path analysis                    - ET = SUM(pre + process + post + ...)
    - Lead time, PCE                   - RPN = S * O * D
    - Cumulative yield                 - Utilization = demand / capacity
    - Bottleneck detection

  [FMEA Panel]                      [FMEA_ProjectName sheet]
    - Risk matrix visual         <-->  - S, O, D, RPN columns
    - Action tracker             <-->  - Action items, status, owner
    - Rating scales reference          - Failure mode descriptions

  [Dashboard]                       [Summary sheet (optional)]
    - Combined metrics                 - Key metrics for reporting
    - Top-10 RPN                       - Charts/pivots
    - Utilization bars

  [Raw Data Import]                 [RawData_Variable sheet]
    - Import wizard                    - Historical batch data
    - Statistical summary              - Summarized values
    - Column mapping
```

---

## Open Questions

1. **Conflict resolution**: When both sides have been edited since last sync, who wins? Options: last-write-wins, prompt user to choose, show diff. *Recommendation: prompt user with a simple "Excel has newer data. Overwrite task pane? [Yes/No/Merge]"*

2. **Excel formula vs JS calculation**: Should calculated fields (ET, Utilization, RPN) use Excel formulas or be computed by our SolveEngine and written as values? *Recommendation: Use Excel formulas for simple ones (RPN = S*O*D) so they update when users edit in Excel. Use SolveEngine for complex ones (path analysis, cumulative yield) and write results as values.*

3. **Multiple VSM projects in one workbook**: Should each project get its own worksheet tab, or one master sheet? *Recommendation: One worksheet per project (FMEA_ProjectName, VSM_ProjectName) — matches eVSM pattern.*

4. **Raw data retention**: After statistical summarization, keep the raw data in a separate sheet or discard? *Recommendation: Keep in a hidden/separate sheet for audit trail — important for pharma GMP compliance.*

5. **Offline/browser-only mode**: When not in Excel, should localStorage act as a cache so the app still works? *Current behavior: Yes, localStorage is primary when Excel isn't available. This should be preserved.*

---

## Existing Infrastructure to Build On

The project already has significant scaffolding for this:

| Component | Status | What It Does |
|-----------|--------|-------------|
| `VsmWorksheetService.ts` | Exists | Creates VSM Excel worksheets with proper columns, headers, formatting |
| `FmeaWorksheetService.ts` | Exists | Creates FMEA Excel worksheets with S/O/D/RPN columns |
| `SolveEngine.ts` | Exists | Full calculation engine (9 eVSM-parity calculations) |
| `manifest.xml` | Exists | Ribbon tab with 4 buttons, ReadWriteDocument permissions |
| `commands.ts` | Exists | Ribbon-to-taskpane communication via BroadcastChannel |
| `VsmStorageService.ts` | Exists | localStorage persistence for VSM projects |
| `VARIABLE_REGISTRY` | Exists | 25+ pharma VSM variables defined with units, equations, defaults |
| `VSM_COLUMNS` | Exists | Excel column definitions mapped to variables |
| Change handler code | Exists (unused) | `registerChangeHandler()` in VsmWorksheetService — wired but never called |

**Key gap**: The "Pull from Excel" direction (reading Excel data back into task pane state) is partially built (`readVsmItems()`, `readFmeaItems()` exist) but not fully wired into the UI. The "Push to Excel" direction (writing task pane changes to Excel) needs to be built for individual cell updates (currently only bulk worksheet creation exists).
