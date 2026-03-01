---
title: "feat: Excel Bidirectional Sync (eVSM-Style)"
type: feat
date: 2026-02-28
deepened: 2026-02-28
brainstorm: docs/brainstorms/2026-02-28-excel-bidirectional-sync-brainstorm.md
---

# Excel Bidirectional Sync (eVSM-Style)

## Enhancement Summary

**Deepened on:** 2026-02-28
**Research agents used:** TypeScript Reviewer, Simplicity Reviewer, Architecture Strategist, Performance Oracle, Pattern Recognition, Security Sentinel, Race Condition Reviewer, Data Integrity Guardian, Office.js Best Practices Researcher

### Key Improvements from Research

1. **SyncCoordinator replaces SyncStateManager** — A ~40-line service that combines mutex, version counting, and state machine to prevent 12 identified race conditions
2. **Single Excel.run with batch range writes** — 10-20x faster than cell-by-cell; required to hit 5-second target for 30 centers
3. **Remove fire-and-forget Excel writes** — 3 existing code paths in VsmPanel.tsx cause concurrent corruption; must be removed in Phase 1
4. **Pre-Push diff check** — Read Excel before overwriting to warn about unsynced edits (critical for GMP data safety)
5. **Use existing FmeaProject type** — types.ts already has FmeaProject; plan's version was a regression
6. **Validate by header name, not column position** — Prevents data corruption if users insert columns
7. **GMP audit trail** — Push/Pull must log timestamp, direction, and change summary to hidden `_AuditLog` sheet
8. **macOS/WKWebView limitations** — Partitioned localStorage, no reliable BroadcastChannel; use Workbook.settings for sync metadata

### Simplification Recommendations Applied

- SyncStateManager reduced to 2 fields on VsmProject + SyncCoordinator (~40 lines total vs ~80 lines)
- FmeaProjectList inlined into FmeaPanel (no separate component)
- FmeaProject type reused from existing types.ts (not redefined)
- Phases 3 & 4 marked as optional stretch goals (focus MVP on Phases 1-2)

---

## Overview

Build a bidirectional, on-demand sync system between the PharmFMEA-VSM task pane and Excel worksheets, modeled after eVSM's Visio-Excel integration. Users can edit data in either the task pane canvas or directly in Excel cells, then explicitly Push or Pull to synchronize. The goal is to go beyond eVSM by adding FMEA-VSM cross-linking, pharma-specific templates, and a web-based accessible canvas.

## Problem Statement

Currently the task pane is the primary data entry point. Excel worksheets are created during project setup but serve as a one-way export. Users who prefer Excel for data entry (process engineers working with MES/LIMS data, quality engineers editing S/O/D scores) cannot use the tool effectively. The app must support the pharma industry's Excel-centric workflow where spreadsheets are the universal data exchange format.

## Proposed Solution

Implement 4 layers of functionality, each independently testable:

| Layer | What | Key Deliverable |
|-------|------|-----------------|
| **1. Core Round-Trip** | VSM Push/Pull between task pane and Excel | "Push to Excel" / "Pull from Excel" buttons with confirmation dialogs |
| **2. FMEA Persistence + Sync** | FMEA Push/Pull with formula-based RPN | Same Push/Pull pattern for FMEA worksheets |
| **3. Raw Data Import** *(stretch)* | Statistical summarization wizard for batch data | Import wizard that converts historical data to VSM variable values |
| **4. Beyond eVSM** *(stretch)* | Cross-links, templates, dashboard integration | FMEA-VSM traceability, combined template creation |

## Technical Approach

### Architecture

```
Task Pane (Source of Truth)              Excel (Data Backbone)
===========================              =====================
VsmProject (React state)   --Push-->     VSM_ProjectName worksheet
  + VsmStorageService       <--Pull--      (one row per center, variable columns)
  (localStorage backup)

FmeaProject (React state)  --Push-->     FMEA_ProjectName worksheet
  + FmeaStorageService      <--Pull--      (S/O/D/RPN columns, formula-based)
  (localStorage backup)

SyncCoordinator                          _SyncMeta hidden sheet
  (mutex, version counter,                 (dual-write sync timestamps)
   state machine: idle/pushing/pulling)

                                         _AuditLog hidden sheet
                                           (GMP audit trail for all sync ops)
```

**Key architectural decisions:**
- **Task pane state is the source of truth.** Push overwrites Excel. Pull overwrites task pane. User is warned before either.
- **UUID-based row matching.** Each Excel row has a first-column UUID that matches the center's `id`. No fragile label matching.
- **Sync is on-demand.** User clicks Push or Pull explicitly. No real-time auto-sync.
- **Worksheet structure validation by header name, not position.** Build dynamic column-index map from headers to handle user-inserted columns.
- **Browser-only mode preserved.** Push/Pull buttons disabled when Excel not connected. localStorage always works.

### Research Insights: Architecture

**Office.js Performance (Critical):**
- All Push/Pull operations MUST use a single `Excel.run()` with batch range writes (2D array). Cell-by-cell writing is 10-20x slower per Microsoft benchmarks.
- Use `context.application.suspendApiCalculationUntilNextSync()` during bulk writes to prevent Excel from recalculating after every cell change.
- Use `table.getDataBodyRange()` instead of `sheet.getUsedRange()` to read only table data rows.
- Maximum 2 `context.sync()` calls per `Excel.run()` for optimal performance.

**Race Condition Prevention (12 races identified):**
- Fire-and-forget Excel writes at VsmPanel.tsx lines 351, 379, 412 MUST be removed before implementing Push/Pull. They cause concurrent corruption.
- Push/Pull are mutually exclusive operations. A SyncCoordinator with state machine prevents overlapping `Excel.run()` calls.
- React async callbacks must use `useRef(project)` to read latest state after `await`, not the closure-captured version.
- Auto-save debounce timer must be flushed before Push to prevent localStorage/Excel divergence.

**Data Safety (GMP Environment):**
- Before Push, read current Excel data and diff against task pane state. Warn if Excel has unsynced edits that would be lost.
- Before Push, create a hidden backup sheet `_Backup_VSM_{timestamp}` for recovery.
- `Number(val) || 0` masks intentional zeros. Replace with explicit null checking: `val !== "" && val !== null ? Number(val) : default`.
- Dual-write sync metadata to both localStorage and a hidden `_SyncMeta` sheet. On startup, reconcile if localStorage was cleared.

**macOS Limitations:**
- Excel for Mac uses WKWebView (Safari engine). localStorage is partitioned by `Office.context.partitionKey`.
- BroadcastChannel may not work reliably — localStorage fallback already exists.
- Use `Excel.Workbook.settings` (persists with document) for sync metadata instead of relying solely on localStorage.

---

### Implementation Phases

---

#### Phase 0: Prerequisites (Before Phase 1)

**Goal:** Fix existing code issues that would cause data corruption once sync is implemented.

**Tasks:**

- [x] **Remove fire-and-forget Excel writes from VsmPanel.tsx**
  - Delete lines ~351-357 (`VsmWorksheetService.addCenterRow(...).catch(...)`)
  - Delete lines ~374-385 (`VsmWorksheetService.syncCenterToExcel(...).catch(...)`)
  - Delete lines ~411-417 (`VsmWorksheetService.deleteCenterRow(...).catch(...)`)
  - These will be replaced by explicit Push in Phase 1

- [x] **Fix truncated UUID in VsmWorksheetService.ts**
  - Line 231: Change `center.id.substring(0, 8)` to `center.id` (full 36-char UUID)
  - Line 408: Change `startsWith(idPrefix)` to exact equality match
  - Line 527: Same fix for deleteCenterRow
  - Widen column A to 200px to fit full UUID

- [x] **Fix `Number(val) || 0` coercion in both worksheet services**
  - Replace with: `val !== "" && val !== null && val !== undefined ? Number(val) : defaultValue`
  - Affects VsmWorksheetService.ts lines 467-481 and FmeaWorksheetService.ts similar

- [x] **Fix source maps in production** (`webpack.config.js`)
  - Change line 18 from `devtool: "source-map"` to `devtool: dev ? "source-map" : false`

- [x] **Add key prefix allowlist to JSON import** (`SettingsPanel.tsx`)
  - Lines 268-273: Only allow keys starting with `fmea_`, `pharmfmea_`, `vsm_project_`

- [x] **Delete old `handleRefreshFromExcel`** from VsmPanel.tsx
  - The label-based matching at line 542 will be replaced by UUID-based Pull

**Files modified:**
| File | Action | Lines |
|------|--------|-------|
| `src/taskpane/vsm/VsmPanel.tsx` | Edit | -30 (remove fire-and-forget calls + old refresh handler) |
| `src/taskpane/vsm/VsmWorksheetService.ts` | Edit | ~10 (UUID fix, column width) |
| `src/taskpane/fmea/FmeaWorksheetService.ts` | Edit | ~10 (Number coercion fix) |
| `src/taskpane/components/SettingsPanel.tsx` | Edit | +5 (import key allowlist) |
| `webpack.config.js` | Edit | 1 (source maps) |

**Estimated effort:** ~50 lines changed, mostly deletions

---

#### Phase 1: Sync Foundation (Layer 1a)

**Goal:** Push/Pull buttons for VSM data with proper row matching, confirmation dialogs, and race condition protection.

**Tasks:**

- [x] **Create `SyncCoordinator`** (`src/taskpane/services/SyncCoordinator.ts` ~40 lines)
  - State machine: `'idle' | 'pushing' | 'pulling'`
  - `stateVersion: number` — incremented on every task pane edit
  - `isBusy: boolean` getter
  - `runExclusive(newState, fn)` — refuses if not idle; tracks version before/after to detect edits during sync
  - Replaces the planned SyncStateManager (simpler, covers more cases)

- [x] **Add sync fields to VsmProject type** (in `types.ts`, 2 fields)
  - `lastSyncAt?: string` — ISO timestamp of last Push or Pull
  - `lastSyncDirection?: 'push' | 'pull'` — which direction
  - No separate SyncState localStorage key needed — saved with project

- [x] **Create input validation utilities** (`src/taskpane/services/ValidationUtils.ts` ~40 lines)
  - `sanitizeString(value: unknown, maxLength?: number): string` — strips formula prefixes (`=`, `+`, `-`, `@`), trims, truncates
  - `validateNumeric(value: unknown, min: number, max: number, fallback: number): number` — validates range, handles NaN/Infinity
  - `parseExcelNumber(value: unknown, fallback: number): number` — explicit null check, preserves intentional zeros
  - Used by all Pull operations

- [x] **Implement `validateWorksheetStructure()`** in VsmWorksheetService
  - Uses `getItemOrNullObject()` for safe table existence check (no try/catch needed)
  - Reads header row and builds dynamic column-index map by header name
  - Returns `{ valid: boolean, columnMap: Record<string, number>, errors: string[] }`
  - Tolerates extra user columns (only flags missing required columns)

- [x] **Implement `pushToExcel(project: VsmProject)`** in VsmWorksheetService
  - Single `Excel.run()` call with batch operations
  - Step 1: Validate worksheet structure
  - Step 2: Read current Excel data and diff against task pane (warn about unsynced edits)
  - Step 3: Create hidden backup sheet `_Backup_VSM_{timestamp}`
  - Step 4: Use `suspendApiCalculationUntilNextSync()` for performance
  - Step 5: Build 2D values array from all centers, write with single `range.values = [...]`
  - Step 6: Write SolveEngine calculated values
  - Step 7: Write sync metadata to `_SyncMeta` hidden sheet
  - Step 8: Single `context.sync()` call
  - Returns `{ success: boolean, rowsWritten: number, warnings: string[], editedInExcel: boolean }`

- [x] **Implement `pullFromExcel(sheetName: string)`** in VsmWorksheetService
  - Single `Excel.run()` call
  - Step 1: Call `context.application.calculate(Excel.CalculationType.full)` to ensure formulas are current
  - Step 2: Validate worksheet structure, get column map
  - Step 3: Read `table.getDataBodyRange()` (not `getUsedRange()`)
  - Step 4: For each row, use `sanitizeString` and `validateNumeric` from ValidationUtils
  - Step 5: Match by exact UUID. New rows (no UUID match) get default position offset from last center
  - Step 6: Rows with blank/invalid UUID get new UUIDv4 assigned
  - Returns `PullResult { centers: VsmCenter[], newIds: string[], deletedIds: string[], updatedIds: string[], invalidRows: {row: number, errors: string[]}[] }`

- [x] **Add Push/Pull UI to VsmPanel**
  - "Push to Excel" button (disabled when `syncCoordinator.isBusy` or Excel not connected)
  - "Pull from Excel" button (disabled when busy or no worksheet)
  - **Pre-Push diff dialog**: If Excel has unsynced edits, shows: "Excel contains changes in {N} cells that will be lost. Pull first to preserve, or continue to overwrite."
  - **Pre-Pull confirmation**: Shows change summary — "{N} updated, {M} new, {K} removed, {J} invalid rows skipped. Continue?"
  - Loading spinner with state label ("Pushing...", "Pulling...")
  - Success/error toast messages
  - **`useRef(project)` pattern** for async callbacks to read latest state after await

- [x] **Add Sync Status Indicator**
  - Shows: last sync time, direction icon, colored dot (green = synced, yellow = dirty, gray = never synced)
  - `syncCoordinator.stateVersion` comparison determines dirty state
  - BroadcastChannel "refresh" command checks `syncCoordinator.isBusy` before dispatching

- [x] **Write GMP audit log entry** on every Push/Pull
  - Append to `_AuditLog` hidden sheet (use `SheetVisibility.veryHidden`)
  - Columns: Timestamp, Direction (Push/Pull), Centers Affected, Summary
  - Protect sheet after writing

**Files modified:**
| File | Action | Lines |
|------|--------|-------|
| `src/taskpane/services/SyncCoordinator.ts` | **New** | ~40 |
| `src/taskpane/services/ValidationUtils.ts` | **New** | ~40 |
| `src/taskpane/vsm/VsmWorksheetService.ts` | Edit | +150 (pushToExcel, pullFromExcel, validateWorksheetStructure) |
| `src/taskpane/vsm/VsmPanel.tsx` | Edit | +100 (Push/Pull buttons, dialogs, sync status, useRef pattern) |
| `src/taskpane/vsm/types.ts` | Edit | +2 (lastSyncAt, lastSyncDirection on VsmProject) |
| `src/taskpane/vsm/constants.ts` | Edit | +5 (ensure UUID column width, column definitions) |

### Research Insights: Phase 1

**Performance Pattern (Office.js best practice):**
```typescript
// CORRECT: Single Excel.run, batch write, 2 syncs max
await Excel.run(async (context) => {
  context.application.suspendApiCalculationUntilNextSync();
  const table = context.workbook.tables.getItemOrNullObject("VSM_ProjectName");
  await context.sync(); // Sync 1: load table reference

  if (table.isNullObject) { /* create worksheet */ return; }

  const dataRange = table.getDataBodyRange();
  dataRange.load("values");
  await context.sync(); // Sync 2: load current data

  // Build 2D array from all centers
  const newValues = project.centers.map(c => [c.id, c.label, ...variableValues]);
  dataRange.clear(Excel.ClearApplyTo.contents);
  const targetRange = sheet.getRangeByIndexes(headerRow + 1, 0, newValues.length, colCount);
  targetRange.values = newValues; // Single write operation
  // No more syncs needed — Office.js batches everything in the run
});
```

**SyncCoordinator Pattern (prevents 12 race conditions):**
```typescript
class SyncCoordinator {
  state: 'idle' | 'pushing' | 'pulling' = 'idle';
  stateVersion = 0;

  get isBusy() { return this.state !== 'idle'; }
  bumpVersion() { this.stateVersion++; }

  async runExclusive<T>(newState: 'pushing' | 'pulling', fn: () => Promise<T>): Promise<T> {
    if (this.isBusy) throw new Error('Sync already in progress');
    const vBefore = this.stateVersion;
    this.state = newState;
    try {
      const result = await fn();
      return result;
    } finally {
      this.state = 'idle';
      // Caller checks: stateVersion === vBefore → safe to mark synced
    }
  }
}
```

**React Async State Pattern (prevents stale closures):**
```typescript
const projectRef = useRef(project);
projectRef.current = project; // Always latest

const handlePush = useCallback(async () => {
  // Flush debounce timer first
  if (saveTimerRef.current) {
    clearTimeout(saveTimerRef.current);
    VsmStorageService.saveProject(project);
  }
  const vBefore = syncCoordinator.stateVersion;
  await syncCoordinator.runExclusive('pushing', () =>
    VsmWorksheetService.pushToExcel(projectRef.current!) // Latest state
  );
  if (syncCoordinator.stateVersion === vBefore) {
    // No edits during push — safe to mark synced
  }
}, [syncCoordinator]);
```

**Hidden Sheet for Audit (Office.js pattern):**
```typescript
const auditSheet = context.workbook.worksheets.add("_AuditLog");
auditSheet.visibility = Excel.SheetVisibility.veryHidden; // Users can't unhide
auditSheet.getRange("A1:D1").values = [["Timestamp", "Direction", "Centers", "Summary"]];
```

**Acceptance criteria:**
- [ ] Create VSM in task pane -> Push to Excel -> worksheet has one row per center with correct variable values
- [ ] Edit values in Excel -> Pull from Excel -> task pane shapes show updated values, SolveEngine recalculates
- [ ] Add row in Excel -> Pull -> new center appears on canvas at default position
- [ ] Delete row in Excel -> Pull -> confirmation shows which center will be removed -> center removed from canvas
- [ ] Corrupt worksheet structure -> Push -> error message, worksheet not modified
- [ ] Browser-only mode -> Push/Pull buttons disabled with tooltip "Connect to Excel to sync"
- [ ] Click Push then immediately click Pull -> second click refused ("Sync in progress")
- [ ] Edit task pane during Push -> sync indicator shows dirty after Push completes
- [ ] Audit log sheet created after first sync operation (veryHidden)
- [ ] Push when Excel has unsynced edits -> diff warning shown before overwrite
- [ ] Push performance: < 3 seconds for 30 centers (batch write pattern)

**Estimated effort:** ~380 lines new/modified code

---

#### Phase 2: FMEA Persistence + Sync (Layer 1b + Layer 3)

**Goal:** FMEA data persists to localStorage (parity with VSM) and syncs bidirectionally with Excel.

**Tasks:**

- [x] **Create `FmeaStorageService`** (`src/taskpane/fmea/FmeaStorageService.ts` ~70 lines)
  - Mirrors `VsmStorageService` pattern
  - `saveProject(project: FmeaProject): void` — saves to localStorage under `fmea_project_{id}`
  - `loadProject(id: string): FmeaProject | null`
  - `listProjects(): Array<{id, name, updatedAt}>`
  - `deleteProject(id: string): void`
  - **Throws on quota error** (not silent console.warn)

- [x] **Use existing `FmeaProject` type** (already in `src/taskpane/fmea/types.ts` line 74)
  - **Do NOT redefine** — the existing type has proper `FmeaType` and `IndustrySegment` union types
  - Add `lastSyncAt?: string` and `lastSyncDirection?: 'push' | 'pull'` fields (same as VsmProject)

- [x] **Update FmeaPanel to persist state**
  - On wizard complete: save to FmeaStorageService
  - On item changes: auto-save with debounce (same pattern as VsmPanel)
  - On mount: check for saved FMEA projects, show inline project list if any exist (no separate component)

- [x] **Implement FMEA Push to Excel** (`FmeaWorksheetService.pushToExcel(project: FmeaProject)`)
  - Same single-Excel.run pattern as VSM Push
  - RPN column uses Excel formula: `=S_col * O_col * D_col`
  - AP column: consider using nested-IF formula so it auto-updates when S/O/D change in Excel
  - `linkedVsmProcessId` column added for cross-link support
  - Uses SyncCoordinator (same instance) for mutex

- [x] **Implement FMEA Pull from Excel** (`FmeaWorksheetService.pullFromExcel(sheetName: string)`)
  - Force recalculation before reading: `context.application.calculate(Excel.CalculationType.full)`
  - **Always recalculate RPN and AP from S/O/D values** read from Excel (never trust formula cell value)
  - Validate S/O/D in range 1-10 (flag 0 or missing as incomplete, require confirmation)
  - FMEA items with sequential numeric IDs ("1", "2") get assigned UUIDv4 on first Pull
  - Uses ValidationUtils for sanitization

- [x] **Add Push/Pull UI to FmeaPanel**
  - Same button pattern as VsmPanel (uses SyncCoordinator)
  - Confirmation dialogs with change summaries
  - Sync status indicator

### Research Insights: Phase 2

**Existing FmeaProject Type (DO NOT REGRESS):**
The plan originally proposed redefining FmeaProject with `fmeaType: string`, but `types.ts` already has:
```typescript
// src/taskpane/fmea/types.ts line 74
interface FmeaProject {
  id: string;
  projectName: string;
  fmeaType: FmeaType; // "Process" | "Design" | "System" — NOT string
  industrySegment: IndustrySegment; // union type, NOT string
  // ...
}
```
Redefining with `string` types would lose type safety. Add sync fields to the existing type.

**FMEA RPN Consistency (Data Integrity finding):**
- On Pull, always compute `rpn = severity * occurrence * detection` from the read S/O/D values. Never trust the formula cell.
- On Pull, always compute AP from `getActionPriority(s, o, d)`. The Excel AP cell is a static value that doesn't auto-update.
- Consider making AP an Excel formula (nested IF matching getActionPriority logic) so users see live updates.

**FMEA Sequential IDs Migration:**
Existing FmeaWorksheetService line 164 uses `(rowIdx + 1).toString()` as IDs. On first FMEA Push, generate UUIDv4 for all items with non-UUID IDs and write them to column A.

**Files modified:**
| File | Action | Lines |
|------|--------|-------|
| `src/taskpane/fmea/FmeaStorageService.ts` | **New** | ~70 |
| `src/taskpane/fmea/types.ts` | Edit | +2 (sync fields on existing FmeaProject) |
| `src/taskpane/fmea/FmeaPanel.tsx` | Edit | +120 (persistence, Push/Pull UI, inline project list) |
| `src/taskpane/fmea/FmeaWorksheetService.ts` | Edit | +100 (pushToExcel, pullFromExcel) |
| `src/taskpane/fmea/constants.ts` | Edit | +5 (add linkedVsmProcessId to FMEA_COLUMNS) |

**Acceptance criteria:**
- [ ] Create FMEA -> close task pane -> reopen -> FMEA project appears in saved list
- [ ] Push FMEA to Excel -> worksheet has S/O/D columns with RPN as formula `=S*O*D`
- [ ] Edit S/O/D in Excel -> Pull -> risk matrix updates, RPN recalculated from S/O/D values (not from formula cell)
- [ ] Add new failure mode row in Excel -> Pull -> new item appears with generated UUID
- [ ] Browser-only mode: FMEA items persist across task pane close/reopen
- [ ] FMEA items with old sequential IDs ("1", "2") get UUID on first Push

**Estimated effort:** ~300 lines new/modified code

---

#### Phase 3: Raw Data Import Wizard (Layer 2) — *Stretch Goal*

**Goal:** Users can paste historical batch data into Excel and use a wizard to summarize it into VSM variable values.

> **Simplification note:** This phase is a stretch goal. Phases 1-2 deliver the core bidirectional sync that matches eVSM. Phase 3 adds the statistical import convenience feature.

**Tasks:**

- [x] **Create `StatisticalUtils`** (`src/taskpane/services/StatisticalUtils.ts` ~60 lines)
  - `mean`, `median`, `percentile`, `min`, `max`, `stdDev`, `count`
  - `filterNonNumeric(values)` — returns `{ numbers: number[], excludedCount: number }`
  - **Minimum data threshold:** Warn if excludedCount > 50% or if fewer than 3 numeric values remain

- [x] **Create `RawDataService`** (`src/taskpane/services/RawDataService.ts` ~80 lines)
  - `readSelectedRange()` — reads `context.workbook.getSelectedRange()`, captures range address string
  - `createAuditSheet(...)` — creates `veryHidden` sheet, applies worksheet protection, stores metadata + integrity hash
  - Displays range address prominently in wizard UI

- [x] **Create `ImportWizard`** (`src/taskpane/vsm/ImportWizard.tsx` ~250 lines)
  - 4-step wizard with navigation
  - **Step 4 safety:** Re-reads the range before applying. If data changed since Step 1, warns user.
  - Shows excluded row count prominently (GMP: assumed values are as dangerous as wrong values)

- [x] **Wire ImportWizard into VsmPanel**
  - Uses SyncCoordinator (`runExclusive('importing', ...)`)

### Research Insights: Phase 3

**Import Wizard Stale Data Race (Race Condition finding):**
Between "Read Selection" and "Apply", the user may have clicked a different cell in Excel. Capture the range address (e.g., "Sheet1!B2:B50") at Step 1 and display it at every step. Re-read and compare at Step 4 before applying.

**Statistical Summarization GMP Concerns (Data Integrity finding):**
- `filterNonNumeric()` silently discarding values is dangerous in GMP. If 45 of 50 rows are excluded, the mean of 5 values is statistically meaningless.
- Store metadata on audit sheet: variable ID, center ID, method, result, timestamp, row count, excluded count.
- Audit sheets should use `SheetVisibility.veryHidden` and worksheet protection.

**Files modified:**
| File | Action | Lines |
|------|--------|-------|
| `src/taskpane/services/StatisticalUtils.ts` | **New** | ~60 |
| `src/taskpane/services/RawDataService.ts` | **New** | ~80 |
| `src/taskpane/vsm/ImportWizard.tsx` | **New** | ~250 |
| `src/taskpane/vsm/VsmPanel.tsx` | Edit | +20 (Import button, wizard modal) |
| `src/taskpane/vsm/VsmWorksheetService.ts` | Edit | +30 (pushVariableToExcel) |

**Estimated effort:** ~440 lines new code

---

#### Phase 4: Beyond eVSM (Layer 4) — *Stretch Goal*

**Goal:** FMEA-VSM cross-linking, combined template creation, dashboard reads from Excel.

> **Simplification note:** This phase is a stretch goal. Only attempt after Phases 1-2 are stable and tested in Excel.

**Tasks:**

- [x] **FMEA-VSM Cross-Link UI** (`src/taskpane/integration/CrossLinkPanel.tsx` ~150 lines)
- [x] **Persist cross-links in localStorage**
  - Cascading reference cleanup via "Cleanup Orphans" button
  - Links saved bidirectionally: FMEA `linkedVsmProcessId` + VSM `linkedFmeaItemId`
- [ ] **Combined template creation**
- [ ] **Dashboard reads from Excel when connected**
- [ ] **Excel formulas for simple calculations** (ET, OEE, RPN)

### Research Insights: Phase 4

**Cross-Link Orphan Risk (Data Integrity finding):**
When a VSM center is deleted, scan all FmeaItems and null out `linkedVsmProcessId` references. When an FMEA item is deleted, remove its ID from VSM centers' `linkedFmeaItemIds`. Push/Pull one module should warn about stale cross-links in the other.

**Cross-Link Storage Format:**
Use JSON array `["uuid1","uuid2"]` instead of comma-separated IDs. Commas could conflict with Excel CSV handling, and spaces after commas from auto-formatting break `split(",")` parsing.

**Files modified:**
| File | Action | Lines |
|------|--------|-------|
| `src/taskpane/integration/CrossLinkPanel.tsx` | **New** | ~150 |
| `src/taskpane/integration/DashboardPanel.tsx` | Edit | +40 |
| `src/taskpane/vsm/VsmPanel.tsx` | Edit | +20 |
| `src/taskpane/vsm/VsmWorksheetService.ts` | Edit | +30 |
| `src/taskpane/fmea/FmeaWorksheetService.ts` | Edit | +10 |
| `src/taskpane/vsm/constants.ts` | Edit | +5 |

**Estimated effort:** ~255 lines new/modified code

---

## Alternative Approaches Considered

### Excel-First Rewrite
Make Excel the single source of truth. Task pane becomes a pure visualization layer with no independent state. Rejected because it breaks browser-only mode and requires rewriting the entire React state management.

### Real-Time Auto-Sync
Use `table.onChanged` event handlers (which already exist in VsmWorksheetService) to auto-sync on every Excel edit. Rejected because it creates race conditions, surprise data overwrites, and complex conflict resolution. On-demand sync is safer and simpler. The existing `registerChangeHandler()` code (line 592) has event storm issues (no debounce, new Excel.run per keystroke) that would need fixing first.

### Dual-Source with Merge Engine
Maintain both localStorage and Excel as parallel truth sources with 3-way merge on sync. Rejected due to excessive complexity — the on-demand push/pull with "overwrite" semantics is sufficient and much simpler.

### Separate SyncStateManager File
Original plan proposed a separate 80-line SyncStateManager service. Simplified to 2 fields on VsmProject + a 40-line SyncCoordinator. The coordinator handles the hard problems (mutex, version tracking, state machine) while sync timestamps live naturally on the project object.

## Acceptance Criteria

### Functional Requirements

- [ ] VSM data round-trips between task pane and Excel (Push/Pull)
- [ ] FMEA data round-trips between task pane and Excel (Push/Pull)
- [ ] Raw batch data can be imported and statistically summarized *(stretch)*
- [ ] FMEA items can be cross-linked to VSM process steps *(stretch)*
- [ ] All features work on macOS Office for Mac
- [ ] Browser-only mode continues to work (Push/Pull disabled, localStorage active)

### Non-Functional Requirements

- [ ] Push/Pull operations complete within 3 seconds for projects with 30 centers (batch write pattern)
- [ ] Sync status indicator updates immediately after each operation
- [ ] No data loss: confirmation dialogs before any destructive sync operation, pre-Push diff check
- [ ] Worksheet structure validation by header name prevents silent data corruption
- [ ] GMP audit trail records all sync operations to veryHidden sheet

### Quality Gates

- [ ] `npm run build` passes with zero errors after each phase
- [ ] Each phase verified in browser preview (Push/Pull buttons visible, state management works)
- [ ] Excel-connected verification documented (when user tests in Excel)
- [ ] No concurrent Excel.run calls possible (SyncCoordinator enforces)

## Security Considerations

### Findings from Security Audit

| Severity | Finding | Remediation | Phase |
|----------|---------|-------------|-------|
| Critical | JSON import writes to arbitrary localStorage keys | Key prefix allowlist | Phase 0 |
| Critical | No data integrity verification on import | Validate ranges + types on Pull | Phase 1 |
| Critical | No audit trail for data modifications (21 CFR Part 11) | `_AuditLog` veryHidden sheet | Phase 1 |
| High | No input sanitization on Pull from Excel | ValidationUtils.ts | Phase 1 |
| High | Truncated UUID collision risk | Full UUID in column A | Phase 0 |
| Medium | No confirmation before Pull overwrites data | Confirmation dialog with diff | Phase 1 |
| Medium | Source maps in production build | Conditional devtool | Phase 0 |
| Low | BroadcastChannel command validation | Validate against Set of valid commands | Phase 1 |

### 21 CFR Part 11 Note

This tool is intended for data analysis support and does not independently satisfy 21 CFR Part 11 requirements for electronic records and signatures. GMP compliance depends on organizational procedural controls (SOPs, access control, backup procedures) layered around the tool. A disclaimer should be added to the About section in Settings.

## Race Condition Protection Summary

| # | Race | Severity | Fix |
|---|------|----------|-----|
| 1 | Fire-and-forget concurrent Excel writes | HIGH | Remove in Phase 0 |
| 2 | Push captures stale snapshot | HIGH | Version counter in SyncCoordinator |
| 3 | Pull overwrites in-flight user edits | HIGH | useRef for latest state in async callbacks |
| 4 | markDirty/markSynced interleaving | HIGH | Version-aware sync completion check |
| 5 | Multiple rapid Push/Pull clicks | HIGH | SyncCoordinator state machine + button disable |
| 6 | BroadcastChannel refresh during sync | MEDIUM | Check isBusy before dispatching |
| 7 | Auto-save debounce + Push interleave | MEDIUM | Flush debounce before Push |
| 8 | Import Wizard stale selection | MEDIUM | Re-validate range at apply time |
| 9 | Truncated UUID collisions | HIGH | Full UUID (Phase 0) |
| 10 | Pull matching by label not UUID | MEDIUM | Delete old code path (Phase 0) |
| 11 | Change handler event storm | MEDIUM | Future: debounce + cancellation token |
| 12 | Component unmount during async | MEDIUM | Check mounted ref before setState |

## Dependencies & Prerequisites

- Excel Desktop for Mac must be installed for sideloading (`npm run start`)
- Dev server running on port 3005 (HTTPS via dev certs)
- Office.js types (`@types/office-js`) already in devDependencies
- ExcelService, VsmWorksheetService, FmeaWorksheetService already exist
- `ExcelService.protectWorksheet()` already exists (line 378) for audit sheet protection

## Risk Analysis & Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| Office for Mac WebView differences | Features work in browser but fail in Excel | Test on Mac early in Phase 1; use localStorage fallback; dual-write sync metadata to workbook |
| Large project sync performance | UI freezes during Push/Pull | Batch range writes + suspendApiCalculation; target < 3s for 30 centers |
| User corrupts worksheet structure | Push writes to wrong columns | Validate by header name, not position; build dynamic column-index map |
| localStorage quota exceeded | Silent data loss in browser mode | Throw on save failure (not console.warn); warn at 4MB; dual-write to Excel workbook |
| User inserts/reorders columns | Pull reads wrong data | Dynamic column-index map from header row; tolerate extra columns |
| Push overwrites unsynced Excel edits | Data loss for process engineers | Pre-Push diff check; hidden backup sheet; confirmation with specific changes listed |
| Concurrent sync operations | Worksheet corruption | SyncCoordinator with state machine and mutex |
| React async stale closures | Wrong data pushed/pulled | useRef pattern for all async callbacks reading project state |

## Future Considerations

- **Real-time sync (v2):** Once on-demand sync is stable, the existing `registerChangeHandler()` code can be wired up — but needs debounce (150ms minimum) and cancellation token to prevent event storms
- **Excel Online support:** Current architecture works with Excel Online (Office.js is platform-agnostic) but needs testing. 5MB payload limit on web vs 100MB on desktop
- **Power Automate integration:** Excel worksheets created by the add-in can be consumed by Power Automate flows for automated reporting
- **Multi-user collaboration:** Currently single-user. Future: use OneDrive shared workbooks with conflict detection
- **Custom functions:** Office.js custom functions could expose SolveEngine calculations as `=PHARMVSM.ET(range)` Excel functions
- **Workbook.settings migration:** Consider migrating sync metadata from localStorage to `Excel.Workbook.settings` (persists with document, survives browser cache clear)
- **Unified manifest:** Excel unified JSON manifest is still preview (not GA). Stick with XML manifest for now.

## References & Research

### Internal References
- Brainstorm: `docs/brainstorms/2026-02-28-excel-bidirectional-sync-brainstorm.md`
- ExcelService: `src/taskpane/services/ExcelService.ts` (408 lines, full Office.js wrapper)
- VsmWorksheetService: `src/taskpane/vsm/VsmWorksheetService.ts` (650+ lines, worksheet CRUD + change handlers)
- FmeaWorksheetService: `src/taskpane/fmea/FmeaWorksheetService.ts` (worksheet creation + read)
- SolveEngine: `src/taskpane/vsm/SolveEngine.ts` (9 eVSM-parity calculations)
- VARIABLE_REGISTRY: `src/taskpane/vsm/constants.ts` (25+ pharma variables)
- VsmStorageService: `src/taskpane/vsm/VsmStorageService.ts` (localStorage persistence pattern)
- Change handlers: `VsmWorksheetService.registerChangeHandler()` (line 592, exists but unused)
- Manifest: `manifest.xml` (ribbon tab, ReadWriteDocument permissions)
- Existing FmeaProject type: `src/taskpane/fmea/types.ts` (line 74, DO NOT redefine)

### Existing Code Ready to Build On
- `readCentersFromExcel()` — needs UUID matching fix (Phase 0) + ValidationUtils, otherwise functional
- `readFmeaItems()` — functional, needs validation layer
- `syncCenterToExcel()`, `addCenterRow()`, `deleteCenterRow()` — being removed (Phase 0), replaced by `pushToExcel()`
- `ExcelService.protectWorksheet()` — ready for audit sheet protection
- `registerChangeHandler()` — future real-time sync (needs debounce first)

### Office.js Best Practices (from research)
- Use `getItemOrNullObject()` for safe existence checks (no try/catch needed)
- Split loop pattern: load all references in first sync, process in second sync
- `SheetVisibility.veryHidden` for audit sheets (users cannot unhide via UI)
- `context.application.suspendApiCalculationUntilNextSync()` for bulk write performance
- `table.getDataBodyRange()` for reading table data (excludes headers and totals)
- Maximum 2 `context.sync()` calls per `Excel.run()` for optimal performance
- 5MB payload limit on Excel Online, 5M cell read limit
- XML manifest required for Excel add-ins (unified JSON is preview only for Excel)

## Implementation Summary

| Phase | New Files | Modified Files | New Lines | Priority |
|-------|-----------|----------------|-----------|----------|
| 0. Prerequisites | 0 | 5 | ~50 (mostly deletions) | **Blocker** |
| 1. Sync Foundation | 2 | 4 | ~380 | **Core** |
| 2. FMEA Persistence + Sync | 1 | 4 | ~300 | **Core** |
| 3. Raw Data Import | 3 | 2 | ~440 | *Stretch* |
| 4. Beyond eVSM | 1 | 5 | ~255 | *Stretch* |
| **Total (Core)** | **3 new files** | **~13 edits** | **~730 lines** | |
| **Total (All)** | **7 new files** | **~20 edits** | **~1,425 lines** | |

Phase 0 is a prerequisite that removes bugs. Phases 1-2 deliver the core bidirectional sync (eVSM parity). Phases 3-4 are stretch goals that go beyond eVSM. Each phase is independently testable.
