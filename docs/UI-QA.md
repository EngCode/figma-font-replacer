# Visual QA checklist

Visual pass for the Font Swap plugin UI. Use it together with the behavioural matrix in
[QA.md](QA.md) and the release gate in [RELEASE.md](RELEASE.md).

**Status:** browser pass recorded 2026-12-11 for `1.0.14`; `1.0.15` aligns the All modes
switch column (divider + gutter) and otherwise leaves the captures unchanged. The
supplied design refresh (dark header, pill tabs, Map fonts, Review changes) is
implemented; the matrix captures both themes at the 720 px plugin width. The Figma
desktop pass is still pending. Screenshots are lightweight JPEG captures of the browser
harness, not pixel baselines. The source frames are in [`design/`](design/).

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

Append `&theme=dark` for the dark theme. The harness mirrors that value into the
persisted appearance setting, so the Settings switch shows the active mode. Unknown
fixtures fall back to `default`.

The plugin-width harness embeds the UI in a 720 px iframe (640 px tall):

```text
http://127.0.0.1:5175/frame?width=720&fixture=default&theme=light
```

The minimum width is 360 px:

```text
http://127.0.0.1:5175/frame?width=360&fixture=long-names&theme=light
```

`?mock=1` is set automatically by the frame so the in-memory router is used even
though the page runs inside an iframe.

## 2. Screenshot matrix

Captured 2026-12-11 from `?fixture=default` at 720 px, after the automatic page scan and
an `Inter → Typography / font/family` variable mapping. The Fonts capture shows the
variable chips; the Review capture is the next screen.

| Screen          | Light                                             | Dark                                            |
| --------------- | ------------------------------------------------- | ----------------------------------------------- |
| Fonts / Map     | ![Fonts light](screenshots/fonts-light.jpg)       | ![Fonts dark](screenshots/fonts-dark.jpg)       |
| Review changes  | ![Review light](screenshots/review-light.jpg)     | ![Review dark](screenshots/review-dark.jpg)     |
| Styles          | ![Styles light](screenshots/styles-light.jpg)     | ![Styles dark](screenshots/styles-dark.jpg)     |
| Report          | ![Report light](screenshots/report-light.jpg)     | ![Report dark](screenshots/report-dark.jpg)     |
| Settings        | ![Settings light](screenshots/settings-light.jpg) | ![Settings dark](screenshots/settings-dark.jpg) |

> The Settings capture includes the new **Appearance** switch (Auto / Light / Dark). The
> Review screen shows the stat cards, the mapping card with “Resolves to …”, the
> automatic-weight-matching callout and the families kept as is.

Fixture evidence:

| State                    | Screenshot                                                    |
| ------------------------ | ------------------------------------------------------------- |
| Empty file               | ![Empty file](screenshots/fixture-empty.jpg)                  |
| Long names               | ![Long names](screenshots/fixture-long-names.jpg)             |
| Many families            | ![Many fonts](screenshots/fixture-many.jpg)                   |
| Mixed segments           | ![Mixed runs](screenshots/fixture-mixed.jpg)                  |
| 360 px narrow layout     | ![360 px](screenshots/fixture-360-long-names.jpg)             |

Regenerate the set after any UI change and replace the files in `docs/screenshots/`.

## 3. Walkthrough

### Cross-cutting

- [ ] The header is the ink bar with the icon, “Font Swap”, “Replace fonts across your
      design”, the Local scan dot and the close button.
- [ ] The close button closes the plugin (and is a no-op in the browser harness).
- [ ] Tabs are pills; the active pill is ink in light mode and accent blue in dark mode.
- [ ] Settings → Appearance switches Auto / Light / Dark immediately and the choice
      persists across tabs and reloads.
- [ ] Auto follows Figma’s theme (or the OS in the browser) and updates on change.
- [ ] The bottom-right grip resizes the window by dragging; arrow keys resize by 16 px
      (64 px with Shift) when it is focused. The final size is remembered.
- [ ] At 360 px no control is clipped and no horizontal scrollbar appears; the grip does
      not cover the footer buttons.
- [ ] Long names wrap instead of truncating at 720 px.
- [ ] Busy states show the header “Scanning…” status and the progress line in the footer.
- [ ] Every tab has an intentional empty state.
- [ ] Focus rings are visible on tabs, buttons, links, pickers and the theme switch.

### Fonts / Map fonts

- [ ] The panel scans the active scope when it opens; switching Selection/Page/File
      rescans immediately and updates the summary.
- [ ] The title reads “Map fonts” with the family/layer count underneath; Rescan sits
      on the right.
- [ ] Columns are `Current font`, `Layers`, `Replacement`; one row per family with the
      styles used and the instance count.
- [ ] Signals (`missing`, `mixed`, `style`) stay compact under the family name.
- [ ] The replacement control looks like a select with a chevron and supports search.
      `Keep as is` clears the target.
- [ ] Choosing a target family highlights the row and shows the arrow; a fallback such
      as `Semi Bold → Regular` appears when the target family lacks a weight.
- [ ] `Use variables…` opens the family/style/weight selects. After choosing, `Done`
      collapses them into the three chips (`Variable · value`, `Style …`, `Weight …`);
      `Edit variables` reopens them and `Use family` returns to the family picker.
- [ ] Missing families keep `Try` suggestions and `Skip missing`; neither disables Apply.
- [ ] `mixed ×N` expands runs with Show runs / Locate.
- [ ] The filter narrows the family list; clearing it restores every row.
- [ ] The footer reads “N layers ready to update” + “Weights are matched automatically.”
      with `Review plan` and `Apply N changes`.
- [ ] `Review plan` opens Review changes; `Apply` still works without reviewing.
- [ ] Switching tabs keeps family targets and the active plan.
- [ ] Empty scope shows the “No text nodes in scope” state with Rescan.

### Review changes

- [ ] Title “Review changes”, subtitle, scope chip, and three stat cards (text layers,
      font families, instance layers).
- [ ] The mapping card shows the current family/styles, an arrow, the target family or
      `collection / variable`, and “Resolves to …” for variables.
- [ ] “Automatic weight matching” callout is present.
- [ ] Families kept as is are listed on the right.
- [ ] Skip count is shown when layers will be skipped.
- [ ] Mixed segments are reviewable; exclusions and per-range targets update the plan.
- [ ] `Back to fonts` returns to the map without losing targets.
- [ ] The footer shows “N changes in this plan” + `Scope: …` and applies with the same
      confirmation rules (file scope, 25+ changes).
- [ ] A whole-file plan warns that confirmation is required.

### Variables in this file (Fonts → Advanced)

- [ ] Loading state is visible while the snapshot is fetched.
- [ ] Unsupported variables are collapsed behind a summary.
- [ ] The per-mode inputs and the labelled **All modes** switch stay usable and aligned
      at 360 px; the switch shows a clear on/off state in both themes.
- [ ] Apply values applies edits independently from the font replacement run.

### Styles

- [ ] The style list loads without a manual scan; linked-node counts come from the
      automatic scan.
- [ ] Search filters by style or font; linked-node counts are visible.
- [ ] Long style names wrap; the target picker stays aligned.

### Report

- [ ] No plan: “No report yet” empty state.
- [ ] With a plan: document, page, scope and totals are readable.
- [ ] Preview scrolls inside its panel; Copy text and Download CSV remain reachable.
- [ ] Report text wraps at 360 px without pushing the actions off screen.

### Settings

- [ ] Appearance is the first section and shows Auto / Light / Dark with the saved mode
      pressed.
- [ ] Scanning, Replacement rules and File at a glance are separate sections.
- [ ] Scope and policy selects are labelled and keep their values across tabs.
- [ ] Ignored-font count matches the ignore list after Ignore/Unignore.

## 4. Release gate

A release is not ready until:

- [ ] the screenshot matrix above is regenerated from the release commit;
- [ ] this checklist is walked in Figma desktop at 720×560 and at 360 px;
- [ ] the Figma desktop table in [QA.md](QA.md) is complete or owner-approved;
- [ ] any new finding is either fixed or recorded as a follow-up Axiom task.
