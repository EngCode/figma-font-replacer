# Visual QA checklist

Visual pass for the Font Swap plugin UI. Use it together with the behavioural matrix in
[QA.md](QA.md) and the release gate in [RELEASE.md](RELEASE.md).

**Status:** browser pass recorded 2026-12-03 for `1.0.12`; the P13 redesign removed the
Variables tab, so the matrix below lists the five remaining tabs. Replace screenshots are
regenerated for the simplified flow. The Figma desktop pass is still pending. Screenshots
are intentionally lightweight JPEG captures of the browser harness, not pixel baselines.

## 1. Run the harness

```bash
pnpm build
pnpm dev:ui        # http://127.0.0.1:5175
```

The harness uses the same router and contracts as the plugin, backed by an in-memory
`FakeGateway`. Query parameters select the fixture and theme:

| Fixture      | URL                    | What it covers                                                     |
| ------------ | ---------------------- | ------------------------------------------------------------------ |
| `default`    | `/?fixture=default`    | Mixed fonts, a missing font, styles, variables, instance overrides |
| `empty`      | `/?fixture=empty`      | Empty states on every tab                                          |
| `long-names` | `/?fixture=long-names` | Long font, node, file and style names; wrapping and density        |
| `many`       | `/?fixture=many`       | 24 distinct fonts; long inventory and mapping tables               |
| `mixed`      | `/?fixture=mixed`      | Multi-font runs and per-range review                               |

Append `&theme=dark` for the dark theme. Unknown fixtures fall back to `default`.

The narrow harness embeds the UI in a 360 px iframe (the Figma minimum plugin width):

```text
http://127.0.0.1:5175/frame?width=360&fixture=long-names&theme=light
```

`?mock=1` is set automatically by the frame so the in-memory router is used even
though the page runs inside an iframe.

## 2. Screenshot matrix

Captured 2026-12-03 from `?fixture=default`, after a page scan and a single
`Inter Regular → Poppins Bold` mapping + plan preview. Every tab is recorded in both
themes.

| Tab       | Light                                               | Dark                                              |
| --------- | --------------------------------------------------- | ------------------------------------------------- |
| Inventory | ![Inventory light](screenshots/inventory-light.jpg) | ![Inventory dark](screenshots/inventory-dark.jpg) |
| Replace   | ![Replace light](screenshots/replace-light.jpg)     | ![Replace dark](screenshots/replace-dark.jpg)     |
| Styles    | ![Styles light](screenshots/styles-light.jpg)       | ![Styles dark](screenshots/styles-dark.jpg)       |
| Report    | ![Report light](screenshots/report-light.jpg)       | ![Report dark](screenshots/report-dark.jpg)       |
| Settings  | ![Settings light](screenshots/settings-light.jpg)   | ![Settings dark](screenshots/settings-dark.jpg)   |

> Replace now also shows the font-or-variables picker and the collapsible "Variables in
> this file" editor; its light/dark captures were regenerated 2026-12-07 as part of
> `FSW-319`.

Fixture evidence:

| State                    | Screenshot                                                    |
| ------------------------ | ------------------------------------------------------------- |
| Empty file               | ![Empty inventory](screenshots/fixture-empty.jpg)             |
| Long names (pre-scan)    | ![Long names empty](screenshots/fixture-long-names-empty.jpg) |
| Long names (scanned)     | ![Long names](screenshots/fixture-long-names.jpg)             |
| Many fonts (pre-scan)    | ![Many fonts empty](screenshots/fixture-many-empty.jpg)       |
| Many fonts (scanned)     | ![Many fonts](screenshots/fixture-many.jpg)                   |
| Mixed segments (scanned) | ![Mixed runs](screenshots/fixture-mixed.jpg)                  |
| 360 px narrow layout     | ![360 px](screenshots/fixture-360-long-names.jpg)             |

Regenerate the set after any UI change and replace the files in `docs/screenshots/`.

## 3. Walkthrough

### Cross-cutting

- [ ] Light and dark theme both use the Figma tokens when inside Figma and the
      fallback tokens in the browser.
- [ ] At 360 px no control is clipped and no horizontal scrollbar appears; tables
      become labelled cards.
- [ ] At the default 720 px width long font names wrap instead of truncating.
- [ ] Busy states show the spinner bar and set `aria-busy` on the tab panel.
- [ ] Every tab has an intentional empty state before its first load or scan.
- [ ] Focus rings are visible on tabs, buttons, links, pickers and table actions.

### Inventory

- [ ] Pre-scan: "No inventory yet" with a working Scan now action.
- [ ] Summary chips show nodes, fonts, mixed and missing counts.
- [ ] Missing rows are tinted and marked; mixed chips expand to node runs.
- [ ] Long names wrap at 720 px and collapse to labelled cards at 360 px.

### Replace

- [ ] Scan summary is visible above the mapping table.
- [ ] Steps read "1 Choose targets", "2 Preview and apply", "3 Variables in this file".
- [ ] Each source row picks a font or a variable (family/style/weight); variable rows
      show the current family value and collection.
- [ ] Missing fonts expose Skip/Unskip and never block Apply; unmapped ones are skipped.
- [ ] Preview shows plan totals, skip reasons and mixed-segment review.
- [ ] Switching tabs keeps mappings and the active plan; returning to Replace
      does not silently clear targets.
- [ ] Apply asks for confirmation above 25 changes or for a file-wide scope.
- [ ] The sticky action bar keeps Apply primary and Preview plan secondary.

### Styles

- [ ] Pre-scan empty state explains that a scan is required.
- [ ] Search filters by style or font; linked-node counts are visible.
- [ ] Long style names wrap; the target picker stays aligned.

### Variables in this file (inside Replace)

- [ ] Loading state is visible while the snapshot is fetched.
- [ ] Unsupported variables are collapsed behind a summary.
- [ ] Per-mode and All modes inputs stay usable at 360 px.
- [ ] Apply values applies edits independently from the font/variable replacement run.

### Report

- [ ] No plan: "No report yet" empty state.
- [ ] With a plan: document, page, scope and totals are readable.
- [ ] Preview scrolls inside its panel; Copy text and Download CSV remain reachable.
- [ ] Report text wraps at 360 px without pushing the actions off screen.

### Settings

- [ ] Scanning, Replacement rules and File at a glance are separate sections.
- [ ] Scope and policy selects are labelled and keep their values across tabs.
- [ ] Ignored-font count matches the ignore list after Ignore/Unignore.

## 4. Release gate

A release is not ready until:

- [ ] the screenshot matrix above is regenerated from the release commit;
- [ ] this checklist is walked in Figma desktop at 720×560 and at 360 px;
- [ ] the Figma desktop table in [QA.md](QA.md) is complete or owner-approved;
- [ ] any new finding is either fixed or recorded as a follow-up Axiom task.
