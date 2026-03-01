---
title: "feat: MVP AppStore Roadmap"
type: feat
date: 2026-02-28
brainstorm: docs/brainstorms/2026-02-28-mvp-appstore-roadmap-brainstorm.md
---

# feat: MVP AppStore Roadmap

## Overview

Ship PharmFMEA-VSM to Microsoft AppSource as a public Excel add-in for
pharmaceutical manufacturing engineers. The add-in already has substantial
FMEA and VSM functionality. This plan focuses on usability polish, pharma
differentiators, and marketplace compliance across a 3-tier, 2-4 week roadmap.

**Target:** Public AppSource listing (free add-in)
**Hosting:** Vercel (free Hobby tier)
**User:** Solo developer, zero web experience, Claude Code writes all code
**Budget:** $0 (free tiers only)

## Problem Statement

The add-in is functional but has usability gaps that prevent effective public
use: no inline shape editing, rough canvas navigation, opaque calculations,
no in-Excel guidance on first load, binary-only VA/NVA classification, and
no marketplace compliance (hosting, legal pages, icons, Partner Center).

## Proposed Solution

Three implementation phases matching the approved priority tiers, with a
critical migration concern (isValueAdd boolean → 3-way enum) addressed in
Phase 1 to avoid data compatibility issues later.

---

## Technical Approach

### Architecture Overview

```
Excel Workbook
├── Welcome Sheet (auto-created on first sideload)
├── FMEA Worksheets (existing)
├── VSM Companion Worksheets (existing)
├── _AuditLog (existing, hidden)
└── CustomProperties: { PharmFMEA_Initialized: "true" }

Task Pane (React 19 + Konva.js)
├── App.tsx (tab shell)
├── FmeaPanel (existing)
├── VsmPanel → VsmCanvas (Konva Stage)
│   ├── Double-click → inline edit overlay (NEW)
│   ├── Cursor-focused zoom (IMPROVED)
│   ├── Fit-to-content (IMPROVED)
│   └── Center-on-selection (NEW)
├── DashboardPanel (existing)
├── SettingsPanel → InstructionsPanel (existing)
└── CgtGuidePanel (NEW)

Vercel (production hosting)
├── taskpane.html + bundle
├── commands.html + bundle
├── manifest.xml (production URLs)
├── privacy.html (NEW)
├── eula.html (NEW)
└── assets/ (icons)
```

### Key Technical Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Inline editing | HTML textarea overlay via react-konva-utils `<Html>` | Official Konva pattern, works with zoom/pan |
| Zoom | Pointer-relative (Stage.getPointerPosition) | Standard Konva pattern, smooth UX |
| Fit-to-content | Layer.getClientRect() bounding box | Accurate, handles all shapes |
| VA/BVA/NVA | `ValueCategory` enum replacing `isValueAdd` boolean | 3-way classification needed for CGT |
| First-run detection | `workbook.properties.custom` (CustomProperty API) | Survives across sessions, per-workbook |
| Calculation display | Expandable formula breakdown in MetricsPanel | Shows equation + substituted values |
| Undo/redo | JSON history stack with useRef | Simple, official Konva recommendation |
| Hosting | Vercel free tier | HTTPS by default, auto-deploy, $0 |
| Lucidchart | **Deferred** — requires paid Team plan ($27/mo) | User has $0 budget |

### Data Migration: isValueAdd → ValueCategory

**This is the highest-risk change and must happen first.**

Current state (`types.ts`):
```typescript
interface TimelineSegment {
  isValueAdd: boolean; // true = VA, false = NVA
}
```

New state:
```typescript
type ValueCategory = "va" | "bva" | "nva";

interface TimelineSegment {
  valueCategory: ValueCategory; // replaces isValueAdd
}
```

**Migration strategy (backwards-compatible):**
1. Add `valueCategory` field to `TimelineSegment`
2. In SolveEngine, when building segments: set `valueCategory` based on
   activity type (process_time → "va", turnaround → "nva", etc.)
3. Keep `isValueAdd` as a computed getter: `get isValueAdd() { return this.valueCategory === "va" }`
4. Update TimelineShape to render 3 colors (green/amber/red)
5. Add `valueCategory` field to `ActivityCenter` for user-override tagging
6. Update VsmStorageService deserialization: if old data has `isValueAdd`
   but no `valueCategory`, convert: `true → "va"`, `false → "nva"`
7. Update VsmWorksheetService push/pull to include valueCategory column

**Files affected:**
- `src/taskpane/vsm/types.ts` — add ValueCategory type, update TimelineSegment
- `src/taskpane/vsm/SolveEngine.ts` — 3-way segment classification
- `src/taskpane/vsm/shapes/TimelineShape.tsx` — 3 colors + legend
- `src/taskpane/vsm/CenterPropertiesPanel.tsx` — VA/BVA/NVA dropdown
- `src/taskpane/vsm/VsmStorageService.ts` — migration on deserialize
- `src/taskpane/vsm/VsmWorksheetService.ts` — new column in push/pull
- `src/taskpane/vsm/constants.ts` — BVA_COLOR constant

---

## Implementation Phases

### Phase 1: Canvas UX & Core Fixes (Week 1)

Must-have usability improvements that unblock effective use.

#### 1.1 Double-Click Shape Editing
**Files:** `shapeProps.ts`, all shape components, `VsmCanvas.tsx`, `VsmPanel.tsx`

- [ ] Add `onDoubleClick` callback to `ShapeProps<T>` interface
  - `src/taskpane/vsm/shapes/shapeProps.ts:11-19`
- [ ] Add `onDblClick` + `onDblTap` handlers to all shape components:
  - `ActivityCenterShape.tsx:46-47`
  - `InventoryCenterShape.tsx`
  - `CustomerSupplierShape.tsx`
  - `KaizenBurstShape.tsx`
  - `DataBoxShape.tsx`
  - `SwimLaneShape.tsx`
- [ ] Wire `handleCenterDoubleClick` in `VsmCanvas.tsx` that calls up to VsmPanel
- [ ] In `VsmPanel.tsx`, on double-click:
  - Auto-switch to Properties sub-tab
  - Auto-focus the first editable field in CenterPropertiesPanel
  - If shape is an ActivityCenter, open an inline overlay (see 1.1b)
- [ ] **(Stretch) Inline label editing**: On double-click of the label text area,
  show an HTML `<textarea>` overlay positioned over the shape using
  `react-konva-utils` `<Html>` component. Enter commits, Escape cancels.
  - Install: `npm install react-konva-utils`
  - Position using shape's `absolutePosition()` adjusted for stage scale/offset

**Edge cases:**
- Double-click while in connection mode → ignore (don't open editor)
- Double-click on locked/read-only shape → show properties as read-only
- Double-click while another inline editor is open → commit previous, open new

#### 1.2 Canvas Navigation Improvements
**Files:** `VsmCanvas.tsx`, `VsmPanel.tsx`, `VsmToolbar.tsx`, `constants.ts`

- [ ] **Cursor-focused zoom** — Replace global zoom in `handleWheel` (`VsmCanvas.tsx:121-132`)
  with pointer-relative zoom using `stage.getPointerPosition()`:
  ```typescript
  // VsmCanvas.tsx handleWheel replacement
  const pointer = stageRef.current.getPointerPosition();
  const mousePointTo = {
    x: (pointer.x - stagePos.x) / scale,
    y: (pointer.y - stagePos.y) / scale,
  };
  const newScale = /* clamp between min/max */;
  const newPos = {
    x: pointer.x - mousePointTo.x * newScale,
    y: pointer.y - mousePointTo.y * newScale,
  };
  ```
- [ ] **Fit-to-content** — Replace `handleZoomFit` (`VsmPanel.tsx:530-533`) with
  bounding-box calculation using `layer.getClientRect()`:
  ```typescript
  // Calculate bounding box of all shapes
  const centersLayer = stageRef.current.findOne('.centersLayer');
  const box = centersLayer.getClientRect({ relativeTo: stageRef.current });
  const padding = 50;
  const scaleX = stageWidth / (box.width + padding * 2);
  const scaleY = stageHeight / (box.height + padding * 2);
  const fitScale = Math.min(scaleX, scaleY, 1);
  ```
- [ ] **Center-on-selection** — When a shape is selected, optionally animate
  the viewport to center on it. Add to `handleCenterClick` with smooth
  transition using Konva's `stage.to()` animation.
- [ ] **Zoom controls in toolbar** — Add zoom percentage display and
  +/- buttons to `VsmToolbar.tsx`. Add "Fit" button with icon.
- [ ] **Smooth scroll** — Ensure `stage.draggable` works smoothly. Add
  momentum/inertia if needed via `onDragEnd` velocity calculation.

**Edge cases:**
- Fit-to-content with zero shapes → reset to default view
- Zoom at min/max → visual feedback (button disabled state)
- Pinch-to-zoom on touch devices → use Konva's built-in multi-touch

#### 1.3 Calculation Transparency
**Files:** `SolveEngine.ts`, `MetricsPanel.tsx`, new `CalculationBreakdown.tsx`

- [ ] Modify `SolveEngine.solve()` to return calculation traces alongside results.
  For each metric, include:
  - Formula name (e.g., "Process Cycle Efficiency")
  - Equation string (e.g., "Processing Time / Lead Time")
  - Substituted values (e.g., "720 min / 33,120 min")
  - Result (e.g., "2.2%")
  - `src/taskpane/vsm/SolveEngine.ts:45-119`
- [ ] Create `CalculationBreakdown` component (collapsible section) showing:
  - Equation in symbolic form
  - Variable values substituted in
  - Step-by-step intermediate results
  - Source of each variable (which center/path)
- [ ] Add expandable breakdowns to `MetricsPanel.tsx` for:
  - Equipment Time (Pre + Process + Post + CIP + SIP + CO + SU)
  - OEE (Availability x Performance x Quality)
  - PCE (Processing Time / Lead Time)
  - Takt Time (Available Time / Demand Rate)
  - Lead Time (sum of all path segments)
  - Cumulative Yield (product of step yields)
  - Utilization and Bottleneck identification
- [ ] For FMEA: Add tooltip on RPN cells showing "Severity(X) x Occurrence(Y) x Detection(Z) = RPN"
  - `src/taskpane/fmea/constants.ts:112` (formula definition)
  - Show in FmeaPanel row when hovering/clicking RPN value

**Edge cases:**
- Division by zero in PCE (no lead time) → show "N/A - no path defined"
- Missing variables in equation → show which variables need values
- Very long equations → use collapsible detail with summary

#### 1.4 Excel Welcome Sheet
**Files:** `index.tsx`, new `WelcomeSheetService.ts`

- [ ] Create `src/taskpane/services/WelcomeSheetService.ts` with:
  - `isFirstRun()`: Check `workbook.properties.custom.getItemOrNullObject("PharmFMEA_Initialized")`
  - `createWelcomeSheet()`: Create formatted "Welcome" worksheet with:
    - Merged title row: "PharmFMEA-VSM" (blue background, white text, 18pt)
    - Section: "Getting Started" with bullet points
    - Section: "How to Use" — open task pane, navigate tabs
    - Section: "FMEA Quick Start" — create worksheet, edit ratings
    - Section: "VSM Quick Start" — add shapes, connect, solve
    - Section: "Push/Pull Sync" — explanation of data flow
    - Sheet protection (prevent accidental edits)
    - Tab color: blue (#4472C4)
  - `markInitialized()`: Set custom property
- [ ] In `index.tsx`, after `Office.onReady()`:
  ```typescript
  if (await WelcomeSheetService.isFirstRun()) {
    await WelcomeSheetService.createWelcomeSheet();
    await WelcomeSheetService.markInitialized();
  }
  ```
- [ ] Guard with try/catch — if not in Excel (browser preview), skip silently

**Edge cases:**
- Welcome sheet already exists (user re-sideloaded) → activate existing, don't duplicate
- User deletes welcome sheet → don't recreate (check custom property, not sheet existence)
- Workbook is read-only → skip welcome sheet creation silently
- Multiple task pane instances → race condition on custom property check
  (use SyncCoordinator mutex)

---

### Phase 2: Pharma Differentiators (Week 2-3)

Features that make PharmFMEA-VSM uniquely valuable for pharma.

#### 2.1 NVA/BVA Activity Tagging
**Files:** `types.ts`, `SolveEngine.ts`, `TimelineShape.tsx`, `CenterPropertiesPanel.tsx`,
`VsmStorageService.ts`, `VsmWorksheetService.ts`, `constants.ts`

- [ ] Add `ValueCategory` type to `types.ts`:
  ```typescript
  export type ValueCategory = "va" | "bva" | "nva";
  ```
- [ ] Add `valueCategory?: ValueCategory` field to `ActivityCenter` in `types.ts`
  (optional — defaults to auto-classification by SolveEngine)
- [ ] Update `TimelineSegment` to use `valueCategory: ValueCategory` instead
  of `isValueAdd: boolean`. Keep `isValueAdd` as computed property for
  backwards compatibility.
- [ ] Add `BVA_COLOR = "#ECC94B"` (amber) to `TimelineShape.tsx` alongside
  existing `VA_COLOR` (green) and `NVA_COLOR` (red)
- [ ] Update `TimelineShape.tsx` rendering to show 3 colors + legend bar
- [ ] Update `SolveEngine.calculatePathMetrics()` (`SolveEngine.ts:254-318`):
  - Process time segments → `"va"` (or user override)
  - Turnaround/wait segments → `"nva"` (or user override)
  - If activity has user-set `valueCategory`, use that instead of auto
- [ ] Add VA/BVA/NVA dropdown to `CenterPropertiesPanel.tsx` for ActivityCenter
  shapes. Label: "Value Classification". Options: "Auto (default)", "Value Add",
  "Business Value Add", "Non-Value Add".
- [ ] Update `VsmStorageService` deserialize: migrate old `isValueAdd` data
- [ ] Update `VsmWorksheetService` push/pull: add "Value Category" column
- [ ] Update `MetricsPanel` to show VA/BVA/NVA time breakdown

**Data migration:**
- Old localStorage data with `isValueAdd: true` → `valueCategory: "va"`
- Old localStorage data with `isValueAdd: false` → `valueCategory: "nva"`
- Old Excel worksheets without Value Category column → pull treats as auto

#### 2.2 Cell & Gene Therapy Deep Guide
**Files:** new `CgtGuidePanel.tsx`, `constants.ts`, `App.tsx`

- [ ] Create `src/taskpane/vsm/CgtGuidePanel.tsx` — collapsible-section panel
  (same pattern as InstructionsPanel) with these sections:

  **Section 1: CGT Manufacturing Overview**
  - What is CGT and why it's different (98% manual, variable starting material)
  - BSC as the workhorse — what happens inside a Biologics Safety Cabinet
  - Cleanroom grades (A/B/C/D) and their impact on process flow

  **Section 2: Autologous CAR-T Process Map**
  - 10-step reference process (Leukapheresis → Shipping/Infusion)
  - Typical time ranges per step (from research data)
  - Expected yields per step (30-60% transduction, 75-85% harvest, etc.)
  - Total vein-to-vein time: 21-37 days

  **Section 3: VA/BVA/NVA Classification for CGT**
  - VA: Cell isolation, activation, transduction, expansion feeds, harvest, formulation
  - BVA: In-process testing, env monitoring, batch record entries, QC release, COI checks
  - NVA: Gowning (15-25 min/entry), BSC prep/cleanup, hold times, walking between rooms
  - Why CGT PCE is typically 1-5%

  **Section 4: Documentation Burden**
  - 30-60 min batch record time per process step
  - 40-60% of operator time is documentation
  - The 8 wastes (DOWNTIME) adapted for CGT

  **Section 5: Using the CGT Template**
  - How to select the CAR-T template in the VSM Template Wizard
  - Which variables to customize for your process
  - How to add off-line QC testing as a parallel path
  - Interpreting the timeline bar for CGT

  **Section 6: Regulatory Context**
  - 21 CFR Part 1271 (HCT/Ps)
  - EU GMP Annex 1 (aseptic processing)
  - ISPE ATMP validation guide
  - 21 CFR Part 11 compliance disclaimer

- [ ] Enhance existing CAR-T template in `constants.ts` (line 378, "cart_auto"):
  - Add more granular time values separating BSC hands-on from incubation
  - Add yield_rate values reflecting real-world ranges
  - Add off-line activities: gowning, documentation, env monitoring, COI checks
  - Add CGT-specific pharma activity types to `PHARMA_ACTIVITY_TYPES`
- [ ] Add CGT-specific variables to `VARIABLE_REGISTRY`:
  - `bsc_setup_time`, `gowning_time`, `gowning_entries`,
    `documentation_time`, `incubation_time`, `transduction_efficiency`,
    `cell_viability`, `target_dose`, `fold_expansion`
- [ ] Add "CGT Guide" as a new tab or sub-panel accessible from VsmPanel
  (button in VsmToolbar or a 5th nav tab)

#### 2.3 AppSource Compliance & Vercel Deployment
**Files:** `manifest.xml`, `webpack.config.js`, new `vercel.json`, new legal pages,
new icon assets

- [ ] **Partner Center account** — User registers at partner.microsoft.com
  (manual step, cannot be automated)

- [ ] **Privacy policy page** — Create `public/privacy.html`:
  - App name: PharmFMEA-VSM
  - Data handling: localStorage only, no server-side data collection
  - No personal data transmitted to external servers
  - No cookies, no analytics, no tracking
  - Contact information placeholder
  - Must be HTTPS (Vercel provides automatically)

- [ ] **EULA page** — Create `public/eula.html`:
  - Can use Microsoft's standard EULA as base
  - Add PharmFMEA-VSM specific terms
  - 21 CFR Part 11 disclaimer (tool assists but does not guarantee compliance)

- [ ] **Support page** — Create `public/support.html`:
  - How to report issues
  - FAQ section
  - Contact information
  - Must NOT be an email address — must be a web page

- [ ] **Icons** — Create/update all required sizes in `assets/`:
  - 16x16, 20x20, 24x24, 32x32, 40x40, 48x48, 64x64, 80x80 (PNG)
  - 300x300 for AppSource store listing
  - Transparent background, simple design recognizable at small sizes

- [ ] **vercel.json** — Create at project root:
  ```json
  {
    "buildCommand": "npm run build",
    "outputDirectory": "dist",
    "cleanUrls": false,
    "headers": [
      {
        "source": "/(.*)",
        "headers": [
          { "key": "Access-Control-Allow-Origin", "value": "*" },
          { "key": "X-Content-Type-Options", "value": "nosniff" }
        ]
      }
    ]
  }
  ```

- [ ] **Manifest production URLs** — Update `webpack.config.js` copy transform
  to replace `localhost:3005` with `PRODUCTION_URL` env var (already partially done)

- [ ] **Manifest validation** — Run `npx office-addin-manifest validate manifest.xml`
  and fix any errors

- [ ] **Accessibility audit** — Review against WCAG 2.1 AA:
  - All interactive elements have visible focus indicators
  - Color is not the only means of conveying information
  - All form inputs have labels
  - Keyboard navigation works for all features
  - Screen reader compatibility (aria-labels on canvas elements)
  - The Konva canvas is NOT accessible by default — add an aria-label
    on the Stage container div describing the diagram content

- [ ] **Vercel deployment**:
  ```bash
  npm install -g vercel
  vercel link
  vercel env add PRODUCTION_URL  # set to https://pharmfmea-vsm.vercel.app
  vercel --prod
  ```

- [ ] **Store listing preparation**:
  - Short description (≤100 chars)
  - Long description (HTML formatted)
  - At least 1 screenshot (recommended 3-5)
  - Categories: "Productivity", "Project Management"

#### 2.4 Lucidchart Integration — DEFERRED

> **Decision: Deferred due to budget constraint.**
>
> Lucidchart API access requires a Team plan minimum ($27/month for 3 users).
> The user has explicitly stated $0 budget. Additionally, the REST API only
> supports creating new documents (Standard Import), NOT updating existing
> ones. True bidirectional sync would require building a Lucid Editor Extension
> using `lucid-extension-sdk`, which is a substantial engineering effort.
>
> **Future path when budget allows:**
> 1. Export VSM data → Lucidchart document via Standard Import API
> 2. Embed Lucidchart diagram via iframe in a preview panel
> 3. Build Lucid Editor Extension for real-time bidirectional sync
>
> **Alternative (free):** Consider Mermaid.js or draw.io (diagrams.net)
> export as a lightweight diagramming alternative. Both are free and
> open-source. draw.io has an Excel add-in and embed capabilities.

---

### Phase 3: Polish (Week 3-4)

Quality-of-life improvements for a professional product.

#### 3.1 Undo/Redo
**Files:** new `UndoRedoService.ts`, `VsmPanel.tsx`, `VsmCanvas.tsx`

- [ ] Create `src/taskpane/services/UndoRedoService.ts`:
  - JSON history stack using `useRef` (not state — avoids re-renders)
  - `push(state)` — serialize current centers/connections/paths to JSON
  - `undo()` / `redo()` — navigate history stack
  - Max history depth: 50 entries (memory management)
  - Debounce: batch rapid changes (e.g., dragging) into single entry
- [ ] Wire into `VsmPanel.tsx`:
  - Save to history after: add/delete/update center, add/delete connection,
    drag end, property change, pull from Excel
  - Expose undo/redo to toolbar buttons
- [ ] Add keyboard shortcuts: Ctrl+Z (undo), Ctrl+Shift+Z / Ctrl+Y (redo)

#### 3.2 Keyboard Shortcuts
**Files:** `VsmCanvas.tsx`, `VsmPanel.tsx`

- [ ] Add `keydown` event listener to the canvas container:
  - `Delete` / `Backspace` — delete selected shape(s)
  - `Ctrl+A` — select all shapes
  - `Escape` — deselect all / cancel connection mode
  - `Ctrl+Z` — undo (see 3.1)
  - `Ctrl+Shift+Z` / `Ctrl+Y` — redo
  - `+` / `-` — zoom in/out
  - `Ctrl+0` — fit to content
  - Arrow keys — nudge selected shape(s) by grid size
  - `Ctrl+S` — push to Excel (with confirmation)

#### 3.3 Error Handling & Edge Cases
**Files:** new `ErrorBoundary.tsx`, `VsmPanel.tsx`, `FmeaPanel.tsx`

- [ ] Create React Error Boundary component wrapping the App
- [ ] Add graceful degradation for disconnected Excel:
  - Detect `Office` undefined → show "Browser Preview Mode" banner
  - Push/Pull buttons disabled with tooltip explaining why
- [ ] Handle corrupt localStorage:
  - Try/catch on parse, reset to empty state with warning
  - Offer "Reset Local Data" button in Settings
- [ ] Handle missing worksheets on Pull:
  - Check sheet exists before reading
  - Offer to re-create companion worksheet
- [ ] Add loading spinners for async operations (push, pull, solve)

#### 3.4 Print/Export
**Files:** new `ExportService.ts`, `VsmPanel.tsx`, `FmeaPanel.tsx`

- [ ] **Canvas as PNG/SVG**: Use Konva's `stage.toDataURL()` or `stage.toBlob()`
  to export the VSM canvas as an image
- [ ] **FMEA as formatted Excel report**: Already exists as the companion
  worksheet — add a "Download as Excel" option using the existing push logic
- [ ] **PDF export**: Use browser's `window.print()` with a print-specific
  CSS stylesheet, or use a library like `html2canvas` + `jspdf`

#### 3.5 Responsive Task Pane
**Files:** `global.css`, `VsmCanvas.tsx`, `VsmPanel.tsx`

- [ ] Add `ResizeObserver` on the task pane container to track width changes
- [ ] Adjust canvas Stage width dynamically
- [ ] Use CSS media queries for narrow task pane widths (< 350px):
  - Stack toolbar buttons vertically
  - Collapse MetricsPanel into tabs
  - Reduce font sizes in property panels

#### 3.6 Data Validation on Pull
**Files:** `VsmWorksheetService.ts`, `ValidationUtils.ts`

- [ ] Validate all pulled values against expected types and ranges
- [ ] Flag invalid cells with warnings (don't reject entire pull)
- [ ] Check for orphaned connections (pointing to deleted centers)
- [ ] Validate yield_rate is 0-100, time values are non-negative
- [ ] Report validation summary after pull completes

---

## Acceptance Criteria

### Functional Requirements

- [ ] Double-clicking any VSM shape opens property editing
- [ ] Mouse wheel zooms toward cursor position (not globally)
- [ ] "Fit" button calculates bounding box and fits all shapes in view
- [ ] Selecting a shape optionally centers the viewport on it
- [ ] MetricsPanel shows expandable formula breakdowns for all calculations
- [ ] RPN cells in FMEA show tooltip with S x O x D formula
- [ ] First sideload creates a formatted "Welcome" sheet in Excel
- [ ] Subsequent sideloads skip welcome sheet creation
- [ ] Activities can be tagged as VA, BVA, or NVA
- [ ] Timeline bar shows 3 colors: green (VA), amber (BVA), red (NVA)
- [ ] CGT Guide panel displays all 6 sections with accurate content
- [ ] Enhanced CAR-T template includes CGT-specific variables
- [ ] Privacy policy, EULA, and support pages are publicly accessible HTTPS URLs
- [ ] `npx office-addin-manifest validate manifest.xml` passes with zero errors
- [ ] Add-in deploys to Vercel and loads correctly in Excel
- [ ] Ctrl+Z / Ctrl+Y undo/redo works for canvas operations
- [ ] Delete key removes selected shapes
- [ ] Canvas exports as PNG image
- [ ] Error boundary catches and displays React rendering errors gracefully

### Non-Functional Requirements

- [ ] Canvas renders 60+ shapes without noticeable lag
- [ ] Zoom/pan feels smooth (no visible jank)
- [ ] Task pane works at widths from 300px to 600px
- [ ] All interactive elements are keyboard-accessible
- [ ] No console errors during normal operation
- [ ] Old localStorage data (with `isValueAdd` boolean) loads correctly after migration

### Quality Gates

- [ ] Production build (`npm run build`) completes with zero errors
- [ ] Manifest validation passes
- [ ] Vercel deployment serves all pages over HTTPS
- [ ] Welcome sheet renders correctly in Excel Desktop and Web
- [ ] Push/Pull sync works with new ValueCategory column

---

## Success Metrics

| Metric | Target |
|--------|--------|
| AppSource submission | Manifest validates, all required URLs work |
| Build health | Zero errors, only acceptable warnings |
| Canvas UX | Zoom-to-cursor, fit-to-content, double-click edit all work |
| Data integrity | Old projects load correctly after migration |
| CGT guide | All 6 sections render with accurate pharma content |

---

## Dependencies & Prerequisites

| Dependency | Status | Blocker? |
|-----------|--------|----------|
| Partner Center account | User must create manually | Yes — for AppSource submission |
| Vercel account | User has existing account | No |
| `react-konva-utils` npm package | Not yet installed | No — `npm install` |
| Privacy policy content | Needs drafting | Yes — for AppSource |
| EULA content | Needs drafting | Yes — for AppSource |
| Icon assets (all sizes) | Need creation | Yes — for AppSource |
| CGT domain content | Researched, needs authoring | No |

---

## Risk Analysis & Mitigation

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| AppSource rejection on first submission | High | Medium | Follow checklist exactly, validate manifest, provide detailed test notes |
| isValueAdd migration breaks existing data | Medium | High | Backwards-compatible migration with fallback; test with existing localStorage |
| Konva inline editing breaks with zoom/pan | Medium | Medium | Use `absolutePosition()` + stage transform calculations for overlay positioning |
| Vercel Hobby plan is non-commercial | Low | High | If PharmFMEA-VSM generates revenue, upgrade to Pro ($20/mo) |
| Welcome sheet creation fails (read-only workbook) | Low | Low | Try/catch, skip silently, log warning |
| Canvas performance with 60+ shapes | Low | Medium | Use `listening: false` on static layers, `perfectDrawEnabled: false` |
| Lucidchart integration expected but deferred | Medium | Medium | Clearly communicate deferral; suggest free alternatives (draw.io) |

---

## Future Considerations

- **Lucidchart integration** — When budget allows ($27/month Team plan),
  implement export-to-Lucidchart via Standard Import API, then embed viewer
- **draw.io / diagrams.net** — Free alternative to Lucidchart for export/embed
- **Real-time collaboration** — Multi-user editing via shared Excel workbook
- **Cloud storage** — Replace localStorage with OneDrive/SharePoint persistence
- **Automated testing** — Add Jest + React Testing Library tests
- **CI/CD** — GitHub Actions for build + manifest validation on push

---

## References & Research

### Internal References
- Brainstorm: `docs/brainstorms/2026-02-28-mvp-appstore-roadmap-brainstorm.md`
- Canvas rendering: `src/taskpane/vsm/VsmCanvas.tsx:429-507`
- Shape click handler: `src/taskpane/vsm/VsmCanvas.tsx:145-158`
- Shape props interface: `src/taskpane/vsm/shapes/shapeProps.ts:11-19`
- SolveEngine: `src/taskpane/vsm/SolveEngine.ts:45-119`
- Variable Registry: `src/taskpane/vsm/constants.ts:21-55`
- Timeline VA/NVA: `src/taskpane/vsm/shapes/TimelineShape.tsx:32-59`
- Push to Excel: `src/taskpane/vsm/VsmWorksheetService.ts:672-823`
- Pull from Excel: `src/taskpane/vsm/VsmWorksheetService.ts:830-998`
- SyncCoordinator: `src/taskpane/services/SyncCoordinator.ts:12-57`
- Zoom handler: `src/taskpane/vsm/VsmCanvas.tsx:121-132`
- Fit handler: `src/taskpane/vsm/VsmPanel.tsx:530-533`

### External References
- [Konva Editable Text](https://konvajs.org/docs/sandbox/Editable_Text.html)
- [Konva Zoom to Pointer](https://konvajs.org/docs/sandbox/Zooming_Relative_To_Pointer.html)
- [Konva Undo/Redo](https://konvajs.org/docs/react/Undo-Redo.html)
- [Konva Performance Tips](https://konvajs.org/docs/performance/All_Performance_Tips.html)
- [react-konva-utils Html](https://github.com/konvajs/react-konva-utils)
- [Office.js CustomProperty API](https://learn.microsoft.com/en-us/javascript/api/excel/excel.customproperty)
- [Office.js Range Formatting](https://learn.microsoft.com/en-us/office/dev/add-ins/excel/excel-add-ins-ranges-set-format)
- [AppSource Publishing Guide](https://learn.microsoft.com/en-us/office/dev/add-ins/publish/publish-office-add-ins-to-appsource)
- [AppSource Checklist](https://learn.microsoft.com/en-us/partner-center/marketplace-offers/checklist)
- [AppSource Certification Policies](https://learn.microsoft.com/en-us/legal/marketplace/certification-policies)
- [Vercel vercel.json Config](https://vercel.com/docs/project-configuration/vercel-json)
- [Lucidchart API (deferred)](https://developer.lucid.co/docs/welcome)
- [21 CFR Part 1271](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-L/part-1271)
- [EU GMP Annex 1](https://health.ec.europa.eu/system/files/2022-08/20220825_gmp-an1_en_0.pdf)
