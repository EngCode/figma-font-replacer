# Visual QA checklist

Visual pass for the Font Swap plugin UI. Use it together with the behavioural matrix in
[QA.md](QA.md) and the release gate in [RELEASE.md](RELEASE.md).

**Status:** browser pass recorded 2026-12-10 for `1.0.14`. The P14 one-screen redesign
merged Inventory and Replace into a single Fonts tab, so the matrix below lists the four
remaining tabs. All captures were regenerated from the `1.0.14` build. The Figma desktop
pass is still pending. Screenshots are intentionally lightweight JPEG captures of the
browser harness, not pixel baselines.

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
| `many`       | `/?fixture=many`       | 24 distinct families; long family lists                            |
| `mixed`      | `/?fixture=mixed`      | Multi-font runs and per-range review                               |

Append `&theme=dark` for the dark theme. Unknown fixtures fall back to `default`.

The narrow harness embeds the UI in a 360 px iframe (the Figma minimum plugin width):

```text
http://127.0.0.1:5175/frame?width=360&fixture=long-names&theme=light
```

`?mock=1` is set automatically by the frame so the in-memory router is used even
though the page runs inside an iframe.

## 2. Screenshot matrix

Captured 2026-12-10 from `?fixture=default`, after the automatic page scan and a single
`Inter → Poppins` family mapping with the plan preview open. Every tab is recorded in
both themes.

| Tab      | Light                                           | Dark                                          |
| -------- | ----------------------------------------------- | --------------------------------------------- |
| Fonts    | ![Fonts light](screenshots/fonts-light.jpg)     | ![Fonts dark](screenshots/fonts-dark.jpg)     |
| Styles   | ![Styles light](screenshots/styles-light.jpg)   | ![Styles dark](screenshots/styles-dark.jpg)   |
| Report   | ![Report light](screenshots/report-light.jpg)   | ![Report dark](screenshots/report-dark.jpg)   |
| Settings | ![Settings light](screenshots/settings-light.jpg) | ![Settings dark](screenshots/settings-dark.jpg) |

> The Fonts capture shows the family table, the weight-preserving
> `Inter → Poppins` mapping (`Medium → Regular` fallback included), the plan preview and
> the mixed-segment review. The `inventory-*` and `replace-*` captures are retired with
> the old two-tab flow.

Fixture evidence:

| State                    | Screenshot                                                    |
| ------------------------ | ------------------------------------------------------------- |
| Empty file               | ![Empty file](screenshots/fixture-empty.jpg)                  |
| Long names (scanned)     | ![Long names](screenshots/fixture-long-names.jpg)             |
| Many families            | ![Many fonts](screenshots/fixture-many.jpg)                   |
| Mixed segments (scanned) | ![Mixed runs](screenshots/fixture-mixed.jpg)                  |
| 360 px narrow layout     | ![360 px](screenshots/fixture-360-long-names.jpg)             |

The pre-scan fixture captures are retired: the Fonts panel now scans the active scope
automatically, so that transient state is not stable enough to screenshot.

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

### Fonts

- [ ] The panel scans the active scope when it opens; switching Selection/Page/File
      rescans immediately and updates the summary.
- [ ] One row per family: family name, signals (`missing`, `mixed`, `style`, `instance`),
      the styles used, and the node count. There is no separate inventory screen.
- [ ] Each row offers a searchable target family; weights and italics resolve to the
      closest target style, and a fallback such as `Semi Bold → Regular` is visible when
      the target family lacks that weight.
- [ ] Missing families keep the row usable: `Try` chips suggest families and `Skip`
      removes the missing styles without disabling Apply.
- [ ] `Vars` switches that row to family/style/weight variable binding and back.
- [ ] `mixed ×N` expands the node runs with Show runs / Locate.
- [ ] The filter narrows the family list; clearing it restores every row.
- [ ] Preview shows plan totals, skip reasons and the mixed-segment review.
- [ ] Apply is one undoable step; confirmation appears only for file scope or 25+
      changes.
- [ ] Switching tabs keeps family targets and the active plan.
- [ ] Empty scope shows an intentional state with a Rescan action.

### Variables in this file (Fonts → Advanced)

- [ ] Loading state is visible while the snapshot is fetched.
- [ ] Unsupported variables are collapsed behind a summary.
- [ ] Per-mode and All modes inputs stay usable at 360 px.
- [ ] Apply values applies edits independently from the font replacement run.

### Styles

- [ ] The style list loads without a manual scan; linked-node counts come from the
      automatic scan.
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
