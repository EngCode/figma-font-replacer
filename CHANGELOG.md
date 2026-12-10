# Changelog

`v1.0.0` is the stable baseline. `1.0.1` through `1.0.11` are released; `1.0.15` was
released on 2026-12-11. Future increments follow
[`docs/VERSIONS.md`](docs/VERSIONS.md).

## 1.0.15 — released 2026-12-11

- Aligned the All modes switch column: a left divider and a 16 px gutter separate it
  from the mode value inputs, and the Apply header lines up with the switch.
- Darkened the off-state switch track so on/off reads clearly in both themes.

## 1.0.14 — released 2026-12-11

One-screen Fonts flow; started 2026-12-10.

- Inventory and Replace merged into a single **Fonts** tab; one table and one action bar.
- The panel scans the active scope automatically and rescans when the scope changes.
- One row per font **family** with the styles it uses, instead of one row per style.
- Choose a **target family**; every source weight and italic resolves to the closest
  target style, so Semi Bold stays Semi Bold. Fallbacks (`Semi Bold → Regular`) are shown
  inline.
- Missing families keep inline `Try` suggestions and Skip/Unskip without blocking Apply.
- Per-row `Vars` opens family/style/weight variable bindings; the variable value editor
  moved under Advanced.
- Compact row layout: picker and `Vars` on one line, aligned columns, clearer 360 px cards.
- Fixed: unstyled text was treated as style-linked (`textStyleId === ''`), which skipped
  plain text and made Apply report success with no changes. Normalized at the gateway,
  planner and inventory layers, with an end-to-end regression test.
- Fixed: a selection containing a frame and its text child listed that node twice, so the
  second write surfaced as a false "Font changed since planning" failure. Scans, plans
  and apply now dedupe by node id.
- Fixed: writing a main component changes the font its instance text inherits, which made
  the later instance entries look stale. An entry already at its target now counts as
  changed instead of failing.
- Fixed: binding a family or style variable failed with `setBoundVariable: unloaded font
  …`. Variable targets now resolve their value in the node's variable mode and load that
  face before binding; instance text that already shows the resolved face counts as
  reached.
- Stale-plan errors name the expected and current font; the result offers
  **Rescan and try again** and failed runs refresh the scan automatically.
- New supplied visual design: ink header with the plugin icon, pill tabs, **Map fonts**
  and **Review changes** screens, compact family table and variable chips.
- Settings → **Appearance** adds an Auto / Light / Dark theme switch. Auto follows
  Figma’s theme (or the OS in the browser); the choice persists in plugin settings.
- Dark-theme contrast fixes for the family chip and the active tab.
- The plugin window is resizable from a bottom-right grip (arrow keys work too); the
  final size is saved and restored on the next run.
- The in-file variable editor’s “All modes” checkbox is now a clearly labelled switch,
  aligned under the Apply column, with explicit on/off states in both themes.
- Added `opencode.json` (Figma MCP) and `docs/DESIGN-HANDOFF.md` for design handoff.
- Apply now always reports its outcome, including `no changes — N nodes skipped`.
- Harness fixture adds Poppins Regular/Semi Bold so weight matching is visible.

## 1.0.13 — local

Redesign follow-up; 2026-12-07.

- One-click plan → apply without a required preview.
- Variable replacement targets: family/style/weight bindings plan and apply with one
  undo step.
- Unified font-or-variables picker; the Variables tab removed.
- Editable in-file variable values and inline missing-row skip.
- `1.0.13` docs, fixtures and console reset cleanup.

## 1.0.12 — in progress

UI improvements; started 2026-12-02.

- Searchable font-family combobox for the Replace and Styles target pickers.
- Results grouped by family, with family/style typeahead and a clear action.
- Keyboard selection, accessible option names and compact in-table rendering.
- Shared empty/loading state across all six tabs, plus a global busy bar with spinner.
- Replace is now organized as scan summary → choose targets → preview and apply.
- Settings grouped into scanning, replacement rules and file at a glance.
- Responsive layout at 360px: wrapping tabs, card-style tables and full-width controls.
- Long font names wrap instead of clipping; dark-theme fallbacks added for the browser harness.
- Accessibility pass: tablist/tabpanel wiring, labelled table actions, combobox semantics and one polite live region for scan, plan and apply outcomes.
- Keyboard-only integration test covers scan → map → preview → apply.
- Contrast-safe fallback tokens for text, links, badges and destructive states in light and dark themes.
- Browser harness fixtures for default, empty, long names, many fonts and mixed segments, selectable with `?fixture=` plus `?theme=light|dark`.
- 360 px iframe harness (`/frame?width=360`) for the minimum Figma plugin width.
- Light/dark screenshot matrix for all six tabs in `docs/screenshots/`, with the checklist in `docs/UI-QA.md` linked from QA and release docs.
- Fixed: mappings and the active plan survive switching tabs instead of silently clearing the target pickers.
- UI improvement plan: layout/hierarchy polish, accessibility audit and visual QA.

## 1.0.11 — 2026-12-02

Released 2026-12-02. Release candidate prepared for tagging after the Figma desktop QA
pass.

- Patch release map and per-version changelog.
- Version injected into the UI from `package.json`.
- README, QA matrix, release checklist and plan aligned with `1.0.0` stable plus
  `1.0.1`–`1.0.11`.
- Release build verified locally and published as `v1.0.11`.

## 1.0.10 — 2026-12-02

- 1k/5k synthetic benchmarks for scan, plan and apply (`pnpm bench`).
- Budgets and reference timings in `docs/PERF.md`.
- Monotonic progress, 5k cancellation and one-undo apply assertions.

## 1.0.9 — 2026-12-02

- Strict instance policies: `skip`, `overrides-only`, `push-to-main`, `all`.
- Direct font-override detection, main-component protection and nested-instance rules.
- Page/component/instance scope selector and grouped apply results.
- Per-node page, component and instance metadata.

## 1.0.8 — 2026-12-02

- Binding-driven font variable discovery: family/style STRING and weight FLOAT.
- Variables tab with a collection × mode matrix and unsupported-variable states.
- Per-mode updates and an explicit all-modes copy.

## 1.0.7 — 2026-12-02

- Local text-style planner/apply that preserves `textStyleId` links.
- Typed remote/library style errors.
- Styles tab with fonts, usage counts, targets and read-only badges.

## 1.0.6 — 2026-12-02

- Deterministic substitute scoring by alias, weight, slant, width and style tokens.
- Missing-font wizard with suggestions, override and an apply gate.
- Persisted ignore list with v1→v2 settings migration.

## 1.0.5 — 2026-12-02

- Gap-free segment resolver with overlap normalisation and exclusions.
- Per-range apply with one undo step.
- Replace-tab segment review with per-range targets, exclusions and coverage totals.

## 1.0.4 — 2026-12-02

- QA matrix and Figma desktop checklist in `docs/QA.md`.
- Release checklist in `docs/RELEASE.md`.
- `pnpm verify` and a clean-clone verification pass.

## 1.0.3 — 2026-12-02

- Deterministic audit text and RFC 4180 CSV export.
- Report tab with clipboard copy and CSV download.
- `exportAudit` router path with zero document writes.

## 1.0.2 — 2026-12-02

- jsdom + Testing Library coverage for plan/apply safety flows.
- Coverage script and published baseline.
- Tests for stale plans, confirmation, rescans and policy wiring.

## 1.0.1 — 2026-12-02

- Stale-plan revalidation (`node-changed` / `node-deleted`).
- Locked and style-linked planning policies.
- Confirmation for file-wide and 25+ change runs.
- Post-apply rescan and plan invalidation on mapping/settings edits.

## 1.0.0 — stable baseline

- Initial MVP: scan, inventory, pairwise planning, apply with one undo, settings,
  browser harness and CI.
