---
title: MVP AppStore Roadmap
type: brainstorm
date: 2026-02-28
status: approved
target_audience: Public (AppSource)
timeline: 2-4 weeks
---

# MVP AppStore Roadmap Brainstorm

## What We're Building

A public-ready release of PharmFMEA-VSM for the Microsoft AppSource marketplace.
The add-in combines pharmaceutical FMEA (Failure Mode & Effects Analysis) with
Value Stream Mapping in an Excel task pane, targeting pharma manufacturing
engineers, quality teams, and process improvement practitioners.

## Why This Approach

The add-in already has substantial FMEA and VSM functionality built (template
wizards, rating scales, risk matrices, canvas rendering, Push/Pull sync,
ImportWizard, CrossLinkPanel, DashboardPanel). The gap is polish, usability,
and marketplace compliance rather than core feature development.

## Key Decisions

### Target Audience
**Public audience** via Microsoft AppSource. Not limited to a single organization.

### Priority Tiers (Approved)

#### Tier 1: Must-Have (Week 1-2)
These are blocking issues that prevent effective use:

- [ ] **Double-click shape editing** - Click into any process step or shape on
  the VSM canvas to modify its properties (name, cycle time, changeover, etc.)
  directly. Currently requires the side properties panel.

- [ ] **Canvas navigation improvements** - Zoom, scroll, fit-to-view, and
  center-on-selection should work smoothly and gracefully. Current behavior is
  rough and sometimes loses position.

- [ ] **Calculation transparency** - All calculations (RPN, PCE, lead time,
  takt time, etc.) should show how they are being computed so users can validate
  correctness. Formula breakdowns or tooltips showing the math.

- [ ] **Excel welcome/instructions sheet** - When the add-in is sideloaded,
  Excel should display a welcome sheet explaining what the add-in does, how to
  open the task pane, and basic getting-started steps. Currently there is no
  in-Excel guidance.

#### Tier 2: Differentiators (Week 2-3)
Features that set PharmFMEA-VSM apart for pharma users:

- [ ] **Cell & Gene Therapy deep guide** - A dedicated guide/template for
  Biologics Safety Cabinet (BSC) work which is primarily manual (98% manual
  operations with very little automation). Should cover:
  - Manual operation documentation patterns
  - Non-Value Add (NVA) activity identification
  - Business Value Add (BVA) activity tracking
  - Documentation activities and their VSM representation
  - How NVA feeds into Process Cycle Efficiency (PCE)

- [ ] **NVA/BVA activity tagging** - Ability to tag VSM activities as
  Value Add (VA), Business Value Add (BVA), or Non-Value Add (NVA). This
  feeds directly into PCE calculations and waste identification. May already
  be partially implemented but needs to be surfaced and validated.

- [ ] **AppSource compliance** - Meet all Microsoft requirements:
  - Accessibility (WCAG guidelines)
  - Privacy policy page (HTTPS URL)
  - EULA page (HTTPS URL)
  - Support URL (HTTPS, not email or GitHub)
  - Proper icons (16x16, 32x32, 48x48, 64x64, 80x80)
  - Manifest validation passes
  - SSL-hosted production deployment
  - Partner Center account setup

#### Tier 3: Polish (Week 3-4)
Quality-of-life improvements:

- [ ] **Error handling & edge cases** - Graceful handling of disconnected
  Excel, corrupt localStorage, missing worksheets, etc.

- [ ] **Print/Export** - Export VSM canvas as image, FMEA worksheet as PDF
  or formatted Excel report.

- [ ] **Undo/Redo** - State history for canvas operations.

- [ ] **Keyboard shortcuts** - Common operations accessible via keyboard.

- [ ] **Responsive task pane** - Handle various task pane widths gracefully.

- [ ] **Data validation on Pull** - Validate data integrity when pulling
  from Excel back into the task pane.

## Resolved Questions

1. **Hosting**: **Vercel** (free tier). Already used for other projects. Easy
   to maintain, zero cost, HTTPS by default, automatic deployments.

2. **Partner Center account**: **Needs to be created.** Will register at
   partner.microsoft.com as part of AppSource compliance work.

3. **Privacy policy & EULA**: **Need to be drafted.** Will create simple
   hosted pages on Vercel alongside the add-in.

4. **Cell & Gene Therapy content**: **Pharma research needed.** No existing
   reference document — will research CGT manufacturing processes (BSC work,
   manual operations, documentation patterns) and build the guide.

5. **Lucidchart integration**: **Yes, as an alternative rendering engine.**
   Users pick between native canvas (built-in) or Lucidchart for the mapping
   portion. If Lucidchart is selected, bidirectional sync between Excel and
   Lucidchart should work with the same Push/Pull functionality as native.
   This is additional functionality, not a replacement — both options coexist.

## AppSource Submission Process

### Prerequisites
1. **Partner Center account** - Register at partner.microsoft.com
2. **SSL hosting** - Production deployment must be HTTPS
3. **Required URLs** (all HTTPS, publicly accessible):
   - Support page URL
   - Privacy policy URL
   - EULA URL

### Submission Steps
1. Validate manifest with `npx office-addin-manifest validate manifest.xml`
2. Deploy to production hosting (set `PRODUCTION_URL` env var)
3. Create Partner Center listing (name, description, icons, screenshots)
4. Upload manifest and provide test instructions
5. Submit for review (3-5 business days, up to 4 weeks for first submission)

### Common Rejection Reasons
- Missing support/privacy/EULA URLs
- Manifest validation errors
- Add-in doesn't work without errors
- Accessibility issues
- Description doesn't match functionality
