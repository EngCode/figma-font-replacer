# QA matrix and MVP sign-off (P5-T4)

**Status:** automated suite, browser harness and owner-approved release complete for
`v1.0.11`; the itemized Figma desktop table is still being recorded. The P13 redesign
(`FSW-316`-`FSW-319`) is recorded below for `1.0.13`; P14 (`TASK-366`-`TASK-368`) is
the `1.0.14` one-screen Fonts flow. Visual evidence for `1.0.12` lives in
[UI-QA.md](UI-QA.md).

| Item          | Value                                                   |
| ------------- | ------------------------------------------------------- |
| QA date       | 2026-12-02 (P5 baseline 2026-12-01); P13 addendum 2026-12-07; P14 addendum 2026-12-10 |
| Commit tested | `441a7b9` (v1.0.11); HEAD adds the `1.0.14` release candidate |
| Version map   | stable `1.0.0`; `1.0.11` released; `1.0.14` in progress |
| OS            | Windows 10 Pro                                          |
| Node          | 24.19.0                                                 |
| pnpm          | 12.15.0                                                 |
| Figma desktop | 126.11.11 (owner smoke 2026-12-10; itemized pass pending) |
| Harness       | OpenCode in-app Chromium, `127.0.0.1:5175`              |

## Automated baseline

- `pnpm typecheck` — pass
- `pnpm test` - 290/290 pass in 28 files
- `pnpm build` — pass
- `pnpm lint` — pass
- `pnpm coverage` - 90.33% statements / 85.13% branches / 88.69% functions
- Clean clone — `dd50548` passed on 2026-12-01; rerun after the P6/P7 push

## Smoke matrix

`✅` = passed, `—` = not applicable, `⏳` = pending on Figma desktop.

| Check                | Expected                                                   | Automated evidence                                           | Browser harness                                            | Figma desktop |
| -------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------- | ------------- |
| Selection scan       | Only selected subtree; counts match                        | `inventory.test`, `fakeGateway.test`                         | ✅ 1 selected · 7 nodes · 4 fonts · 1 mixed                | ⏳            |
| Page scan            | Every text node on the page                                | `inventory.test`, `router.test`                              | ✅ 7 fonts · 1 mixed · 1 missing                           | ⏳            |
| File scan            | All pages; no cross-page writes                            | `fakeGateway.test`, `inventory.test`                         | ✅ same fixture as page (single-page file)                 | ⏳            |
| Single-font replace  | Whole-node rewrite, one undo step                          | `planner`, `apply`, `router`, `ui/fontsPanel`              | ✅ applied 1 node, family list rescanned                     | ⏳            |
| Mixed-font node      | Per-range review, targets and exclusions; one undo step    | `planner`, `segments`, `apply`, `router`, `ui/segmentReview` | ✅ Hero body reviewed and resolved; exclusion round-trip   | ⏳            |
| Missing font         | Detected, reported, never a target                         | `aggregate.test`, `planner.test`, `inventory.test`           | ✅ `1 missing` chip; report lists `missing sans::regular`  | ⏳            |
| Locked node          | Skipped by the planner; no gateway failure                 | `planner.test`, `apply.test`                                 | ✅ report shows `locked` for CTA label                     | ⏳            |
| Instance text        | Four policies: skip, overrides-only, push-to-main, all     | `planner.test`, `router.test`, `ui/policy`                   | Policy matrix covered in tests                             | ⏳            |
| Style-linked text    | Skipped by default; `replace` is explicit                  | `planner.test`, `router.test`, `ui/policy`                   | Fixture shows `style-linked`; policy path covered by tests | ⏳            |
| Empty text           | Skipped, no empty font list                                | `planner.test`                                               | —                                                          | ⏳            |
| Stale plan           | `node-changed` / `node-deleted`, zero writes               | `apply.test`                                                 | —                                                          | ⏳            |
| Apply confirmation   | File scope and >25 changes never auto-apply                | `ui/fontsPanel`                                            | —                                                          | ⏳            |
| Report text          | Deterministic, no `generatedAt`                            | `report.test`, `router.test`                                 | ✅ copied to clipboard                                     | ⏳            |
| Report CSV           | RFC 4180, quoted commas/quotes/newlines, unicode           | `report.test` snapshot                                       | ✅ downloaded 548-byte CSV and inspected quoting           | ⏳            |
| Report after apply   | Audit survives the post-apply rescan                       | `ui/fontsPanel`                                            | ✅ report still rendered after apply                       | ⏳            |
| Settings persistence | Validated merge, clamps, corrupt payloads ignored          | `router.test`, `fakeGateway.test`                            | In-memory only; reload resets the harness                  | ⏳            |
| Undo grouping        | All writes before one `commitUndo`                         | `apply.test`                                                 | Harness `FakeGateway` records labels but cannot undo       | ⏳            |
| Large file           | Chunked scan, progress, cancel; 1k/5k budgets in P11       | `inventory.test`                                             | —                                                          | ⏳            |
| Clean clone          | `pnpm install && pnpm verify` green from the pushed commit | recorded below                                               | —                                                          | —             |

## P6/P7 addendum (2026-12-02, local commits)

| Check                          | Result                                                                    |
| ------------------------------ | ------------------------------------------------------------------------- |
| Mixed plan (same target)       | ✅ Hero body replaced as ranges; 2 changes, 0 failures, one undo          |
| Per-range targets              | ✅ Hero body previewed as 2 targets in the browser harness                |
| Exclude a segment              | ✅ 0–14 excluded → 13/27 chars replace; replan updated totals             |
| Re-include and apply           | ✅ 27/27 restored; applied 2 changes; report shows `replace Hero body`    |
| Keyboard / accessible controls | ✅ native checkbox + combobox; labels unique per range                    |
| Substitute scorer              | ✅ weight, italic/oblique, width, alias and style-token tables            |
| Malformed style safety         | ✅ empty/garbage styles rank without throwing or changing order           |
| Missing-font wizard            | ✅ Missing Sans → Inter Regular; Legal copy planned and applied, 1 undo   |
| Unresolved apply gate          | ✅ a plan with `missing-source-font` disables Apply and router refuses it |
| Ignore / unignore              | ✅ counts switch `missing → ignored`; wizard restores the active row      |
| Ignored persistence            | ✅ v1→v2 settings migration and ignored list save/load covered in tests   |
| Local style update             | ✅ style font changes; linked node keeps `textStyleId`, one undo          |
| Remote/library style           | ✅ planner skips; direct gateway write returns typed `style-remote`       |
| Styles tab                     | ✅ Body/Default → Poppins Bold applied once; table refreshed, no errors   |
| Font variable discovery        | ✅ family/style STRING + weight FLOAT bindings; modes enumerated          |
| Per-mode variable update       | ✅ Light/Dark values written independently; bindings/fields preserved     |
| Variables tab                  | ✅ Light family → Poppins; Dark stayed Inter; All-modes weight 600/600    |
| Unsupported variables          | ✅ unbound/typed errors surfaced; scans still work with no variables      |
| Instance policy matrix         | ✅ plain/main/override/inherited/nested/locked across 4 policies          |
| `overrides-only` master guard  | ✅ main-component text never planned; direct font overrides still replace |
| Scope selector                 | ✅ page 2, component 2, instance 1; apply filtered and grouped            |
| Grouped result                 | ✅ instance apply reported `Instance Card / default · 1 changed`          |
| 1k/5k benchmark                | ✅ scan 979 ms, plan 7 ms, apply 1,116 ms; one undo; budgets in PERF.md   |
| 5k cancellation                | ✅ monotonic progress, partial nodes, `cancelled: true`                   |

## P12 addendum (2026-12-02, `1.0.12`)

| Check                     | Result                                                                      |
| ------------------------- | --------------------------------------------------------------------------- |
| Searchable target pickers | ✅ Replace mapping rows and Styles use the shared combobox                  |
| Family grouping           | ✅ results grouped by family; family and style both filter                  |
| Keyboard selection        | ✅ ArrowUp/Down, Enter and Escape work; options expose `family style` names |
| Clear target              | ✅ compact picker clears back to "Keep as is"                               |
| Empty search              | ✅ "No matching fonts" state                                                |
| Unit coverage             | ✅ 4 new FontPicker specs; 226/226 pass in 24 files; 86%+ statements        |
| Accessibility             | ✅ tablist/tabpanel wiring, labelled row actions and combobox semantics     |
| Keyboard-only flow        | ✅ scan → map → preview → apply covered by `ui/accessibility`               |
| Live announcements        | ✅ one polite status region for scan, plan and apply outcomes               |
| Contrast (fallbacks)      | ✅ text/link/badge pairs are at least 4.5:1 in light and dark themes        |
| Tab state                 | ✅ mappings and the plan survive switching tabs; regression test added      |
| Visual QA harness         | ✅ `?fixture=` states: default, empty, long-names, many, mixed              |
| Screenshot matrix         | ✅ all tabs in light and dark; see [UI-QA.md](UI-QA.md)                    |
| 360 px layout             | ✅ `/frame?width=360`: card tables, no horizontal overflow                  |

## Figma desktop pass (required before tagging)

Run from a clean clone and record the Figma version, date and result for each row.

| Check                | Steps                                                                                     | Result |
| -------------------- | ----------------------------------------------------------------------------------------- | ------ |
| Import plugin        | Import the clean-clone `manifest.json`; run **Font Swap**                                 | ⏳     |
| Scan scopes          | Scan selection, page and file; confirm counts and progress                                | ⏳     |
| Single replacement   | Preview, apply one node; confirm the text uses the target font                            | ⏳     |
| Undo                 | Press Ctrl/Cmd+Z once; confirm the whole run reverts                                      | ⏳     |
| Locked node          | Confirm it is skipped by the plan and untouched after apply                               | ⏳     |
| Style-linked node    | Default skip; enable **Replace** and confirm a local override appears                     | ⏳     |
| Instance text        | Try skip, overrides-only and push-to-main; verify masters and overrides follow the policy | ⏳     |
| Missing font         | Confirm it is reported and cannot be chosen as a target                                   | ⏳     |
| Mixed node           | Confirm it is listed with its runs and skipped by the plan                                | ⏳     |
| Report copy          | Copy the text report and paste into a text editor                                         | ⏳     |
| Report CSV           | Download the CSV and open it in a spreadsheet; check quoted fields                        | ⏳     |
| Settings persistence | Reload the plugin and confirm scope, mappings and policies persist                        | ⏳     |
| Large file           | Scan a 1k+ node file; confirm responsiveness and cancel works                             | ⏳     |
| Error surfaces       | Disconnect/rename a node between preview and apply; confirm `node-changed`/`node-deleted` | ⏳     |

Fill in before the release tag:

| Field                 | Value |
| --------------------- | ----- |
| Figma desktop version |       |
| QA date               |       |
| Tester                |       |
| Result                |       |
| Notes                 |       |

## P12 UI pass (2026-12-03, local)

| Check                                     | Result                                           | Evidence                                                                       |
| ----------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------ |
| Searchable target pickers                 | ✅ implemented in `e1dbfa3`                      | `ui/fontPicker`, `ui/fontsPanel`, `ui/stylesPanel`                           |
| Intentional empty/busy state on every tab | ✅ implemented                                   | shared `EmptyState`; `ui/fontsPanel` asserts the pre-scan and scanning state |
| Fonts hierarchy                         | ✅ scan summary → choose targets → preview/apply | `ui/fontsPanel`                                                              |
| Busy announcement                         | ✅ global busy bar with spinner                  | `ui/fontsPanel` role `status` assertion                                      |
| 360px / no clipped controls               | ✅ CSS card tables and full-width controls       | browser screenshot still owned by `FSW-262`                                    |
| Long font names at 720px                  | ✅ names wrap instead of truncating              | family/style tables                                                 |
| Light and dark themes                     | ✅ Figma tokens plus harness fallbacks           | `prefers-color-scheme` token block                                             |

The browser screenshot matrix and `docs/UI-QA.md` checklist are the remaining P12-T4
deliverable (`FSW-262`).

## P13 redesign addendum (2026-12-07, local commits, `1.0.13`)

| Check                            | Result                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| Apply without a preview          | ✅ mapping → one-click plan then auto-apply (`FSW-316`); no mandatory Preview        |
| Missing font never blocks Apply  | ✅ unmapped `missing-source-font` entries are skipped warnings, not global blockers   |
| Variable target (family)         | ✅ partial `family` binding plans and applies; resolved face is loaded; one undo step |
| Variable target (full)           | ✅ family + style + weight bind together; STRING/STRING/FLOAT typed                  |
| Variable per-range on mixed node | ✅ mixed node binds one range to a variable, the other to a literal font             |
| Variable apply errors            | ✅ missing/`variable-not-found` and wrong type `variable-unsupported` fail per entry |
| Unified picker                   | ✅ Replacement accepts a font or family/style/weight variables in one control        |
| Variables editable from Replace  | ✅ collapsible "Variables in this file" editor with its own Apply values action      |
| Inline missing-row skip          | ✅ missing rows expose Skip/Unskip without disabling Apply                           |
| Sticky action bar                | ✅ Apply N changes primary, Preview plan secondary                                   |
| No Variables tab                 | ✅ tab removed; variables load in the background                                     |
| Harness fixture                  | ✅ default fixture: variable target, unbound `brand/family`, missing font, mixed node |

### Desktop smoke-test fix (2026-12-10)

The first hands-on pass in Figma desktop found that Apply reported success but no
font or variable target was written for plain text. Root cause: Figma returns
`textStyleId === ''` for text with no text style (and `figma.mixed` for mixed
ranges), never `null`. `readNode` passed that through, so the default
`styleLinkedPolicy: 'skip'` classified every unstyled node as style-linked and
skipped the whole plan. Fixed in `77a200f` by normalizing empty/mixed style ids to
`null` at the gateway seam, with gateway tests for all three cases, plus a planner
and inventory guard in `64bf3f9`. Apply also now reports the no-change outcome
explicitly (`785cdcb`) so the skipped path is visible.

## P14 one-screen Fonts addendum (2026-12-10, local commits, `1.0.14`)

| Check                            | Result                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------- |
| One place for scan and replace   | ✅ Inventory and Replace tabs merged into Fonts; one table, one action bar             |
| No separate scan step            | ✅ the panel scans the active scope when the document is ready; scope switches rescan |
| Per-family targets               | ✅ one row per source family; no forced consolidation to a single font                |
| Weight-preserving mapping        | ✅ Regular/Medium/Semi Bold/Italic resolve to the nearest style in the target family  |
| Weight fallback is visible       | ✅ rows show e.g. `Semi Bold → Regular` when the target family lacks the weight       |
| Missing-family suggestions       | ✅ inline `Try` chips plus Skip/Unskip; unmapped missing families never block Apply   |
| Variable targets                 | ✅ per-row `Vars` opens the family/style/weight selects                               |
| Mixed-node drilldown             | ✅ `mixed ×N` expands runs with Show runs / Locate                                    |
| Compact rows                     | ✅ picker and `Vars` aligned on one line; styles column wraps cleanly at 720px        |
| 360px card layout                | ✅ labels use `data-label`; picker and actions stay full width                        |
| Apply from the same screen       | ✅ one-click plan → apply; confirmation only for file scope or >25 changes            |
| Overlapping selection            | ✅ each text node is read once even when a frame and its child are both selected       |
| Stale-plan recovery              | ✅ error names expected/current font; result offers Rescan; failed runs auto-rescan     |
| Instance inheritance             | ✅ main-component writes count for inherited instance text instead of failing stale     |
| Variable target font load        | ✅ family/style variables resolve per node mode and load before binding              |
| Inherited variable binding       | ✅ instance text already showing the resolved face counts as changed                 |
| Harness fixture                  | ✅ Poppins Regular/Semi Bold added so weight matching is visible in the demo          |

### Desktop smoke result (owner, 2026-12-10)
The plugin owner ran `1.0.14` on a real working file with Sassoon/Monadi/DG Aqsa-style
families and confirmed both paths now apply without errors:

- literal family replacement across a component and its instances;
- binding a `Typography / Secondary` family variable to text whose variable resolves to
  a different face (`setBoundVariable` unloaded-font and inherited-instance errors gone).

The itemized desktop table above remains the formal tagging gate; the Community listing
kit is in [PUBLISH.md](PUBLISH.md).

## P15 design refresh addendum (2026-12-11, `1.0.14`)

| Check                            | Result                                                                               |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| Supplied icon                    | ✅ `assets/icon.png` used in the plugin header and the Community kit                  |
| Dark header chrome               | ✅ icon, title, subtitle, Local scan status, version and close button                 |
| Pill tabs                        | ✅ active pill is ink in light mode and accent blue in dark mode                      |
| Map fonts screen                 | ✅ title, family/layer summary, Rescan, scope, filter, `Current font / Layers / Replacement` |
| Variable target chips            | ✅ `Variable · value`, `Style …`, `Weight …`; Done/Edit variables/Use family           |
| Review changes screen            | ✅ stat cards, mapping card, “Resolves to …”, weight callout, kept families, footer    |
| Segment review                   | ✅ mixed runs remain reviewable from the Review screen                                |
| 360 px layout                    | ✅ cards, full-width controls and stacked footer buttons                              |
| Theme switch                     | ✅ Settings → Appearance (Auto / Light / Dark) persists and applies immediately        |
| Auto theme                       | ✅ follows Figma’s injected background; falls back to the OS in the browser            |
| Dark contrast                    | ✅ family chip text and the active tab use the accent in dark mode                     |
| Resizable window                 | ✅ bottom-right grip + arrow keys; size persisted via settings                         |
| All modes control                | ✅ labelled switch aligned under the Apply header; clear in both themes                |
| Figma design handoff             | ✅ `opencode.json` remote MCP entry + `docs/DESIGN-HANDOFF.md`                         |
| Regression suite                 | ✅ 290/290 across 28 files                                                            |

## Known issues recorded during QA

- **Scope chip shows document-wide text count** — resolved in `1.0.14`. The old status
  header mixed `DocumentInfo.textNodeCount` with scan results; the Fonts bar now reports
  only the scanned families, fonts and nodes. (`FSW-254`)
- **File scope uses the current page name** in scan metadata until the per-page audit
  work lands.
- The browser harness cannot verify native Figma undo; that requires the desktop pass.

## Sign-off

`v1.0.11` was released on 2026-12-02 at the project owner's request after the
automated suite, browser harness and benchmark passed. The itemized Figma desktop
table above is still being filled in; any findings will be fixed in `v1.0.12` and
recorded here.

The [release checklist](RELEASE.md) was reviewed before the tag.
