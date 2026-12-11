# Font Swap

[![CI](https://github.com/EngCode/figma-font-replacer/actions/workflows/ci.yml/badge.svg)](https://github.com/EngCode/figma-font-replacer/actions/workflows/ci.yml)
[![Release](https://github.com/EngCode/figma-font-replacer/actions/workflows/release.yml/badge.svg)](https://github.com/EngCode/figma-font-replacer/actions/workflows/release.yml)

A Figma plugin to **audit and replace fonts** across text nodes — safely, with a
dry-run preview, a per-node plan, and one native undo step. No network access, no
font downloads, no telemetry.

<img src="docs/publish/thumbnail-1920x1080.png" alt="Font Swap — swap fonts by family, keep every weight" width="100%">

- **One screen**: the Fonts tab scans the current scope automatically and lists every
  font family with its styles, usage counts and risk signals (missing, mixed,
  style-linked, inside instances).
- **Match by family, keep weights**: pick a target family per source family. Every
  source weight and italic resolves to the closest style in the target family, so
  Semi Bold stays Semi Bold instead of collapsing into one font.
- **Inspect** mixed-font nodes run by run before the per-range rewrite.
- **Apply** from the same screen; every target font is loaded before the first write
  so Figma records a single undoable change.
- **Theme**: follow Figma/your OS or lock the plugin to Light/Dark from Settings.
- **Resizable window**: drag the bottom-right grip (or focus it and use the arrow keys);
  the size is remembered for the next run.

---

## Table of contents

- [Status](#status)
- [Screenshots](#screenshots)
- [Requirements](#requirements)
- [Setup](#setup)
- [Scripts](#scripts)
- [Load the plugin in Figma](#load-the-plugin-in-figma)
- [Browser UI harness](#browser-ui-harness)
- [How it works](#how-it-works)
- [Safety model](#safety-model)
- [Architecture](#architecture)
- [Contracts and protocol](#contracts-and-protocol)
- [Settings](#settings)
- [Release pipeline](#release-pipeline)
- [Testing](#testing)
- [Roadmap](#roadmap)
- [MVP limits](#mvp-limits)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [Project documents](#project-documents)

---

## Status

`v1.0.15` was released on 2026-12-11; the Figma Community listing is the remaining
publishing step. `v1.0.11` is the previous published release and `v1.0.0` is the stable
baseline. Work is tracked in Axiom Core as project **FSW / Font Swap**.

The patch-by-patch mapping is in [`docs/VERSIONS.md`](docs/VERSIONS.md); future work
continues through `v1.9.15` before any `2.0.0` decision.

| Phase | Scope                                                                | State                                     |
| ----- | -------------------------------------------------------------------- | ----------------------------------------- |
| P0    | Scaffold, contracts, gateway seam, UI shell                          | ✅ in stable `1.0.0`                      |
| P1    | Plugin bootstrap, real Figma gateway, connected shell                | ✅ in stable `1.0.0`                      |
| P2    | Font inventory: scan, progress, cancel, search, locate               | ✅ in stable `1.0.0`                      |
| P3    | Replacement on single-font nodes: planner, apply, errors, mapping UI | ✅ in stable `1.0.0`                      |
| P4    | Missing-font detection and mixed-node run inspector                  | ✅ in stable `1.0.0`                      |
| P5    | Preview, audit report, settings, MVP release                         | ✅ report/CSV `1.0.3` · QA docs `1.0.4`   |
| P6    | Mixed-font segment resolution and per-range apply                    | ✅ resolver/apply/review — `1.0.5`        |
| P7    | Missing-font substitution workflow                                   | ✅ scorer/wizard/ignore list — `1.0.6`    |
| P8    | Text Style definition updates                                        | ✅ planner + Styles tab — `1.0.7`         |
| P9    | Font variables (per mode)                                            | ✅ variables + Variables tab — `1.0.8`    |
| P10   | Component-instance policy engine                                     | ✅ policies + selector — `1.0.9`          |
| P11   | Performance hardening and v1.0                                       | ✅ benchmark `1.0.10` · released `1.0.11` |
| P12   | UI improvements                                                      | ✅ searchable font select `1.0.12`        |
| P13   | Unified Replace flow: one-click apply, variable targets, no tab      | ✅ shipped — `1.0.13`                     |
| P14   | One-screen Fonts flow: family targets with weight matching          | ✅ released — `1.0.14`                     |
| P15   | Supplied Map/Review design refresh and Appearance theme switch      | ✅ released — `1.0.15`                     |

`docs/PLAN.md` is the canonical phased plan with contracts, deliverables and
acceptance checklists.

---

## Screenshots

Captured from the `1.0.15` build; every image is a 1920×1080 PNG. The full listing set
(icon, cover and seven carousel screens) is in [`docs/publish/`](docs/publish/).

<img src="docs/publish/01-map-fonts-1920x1080.png" alt="Map fonts — one row per family" width="100%">

**Map fonts.** One row per family with its styles and instance count. Pick a target
family, or bind family/style/weight variables. Weights and italics match automatically.

| Review changes | Variables |
| -------------- | --------- |
| <img src="docs/publish/02-review-changes-1920x1080.png" alt="Review changes screen" width="100%"> | <img src="docs/publish/03-variables-1920x1080.png" alt="Variables and the All modes switch" width="100%"> |

**Review changes** shows the exact source → target mapping before applying.
**Variables** keeps family, style and weight values editable, with a labelled
**All modes** switch.

<img src="docs/publish/07-dark-1920x1080.png" alt="Font Swap in dark mode" width="100%">

**Dark mode** is a first-class theme. Auto follows Figma or the OS, and Settings can lock
Light/Dark. The plugin window is resizable from the bottom-right grip.

More screens:
[text styles](docs/publish/04-text-styles-1920x1080.png) ·
[report](docs/publish/05-report-1920x1080.png) ·
[settings](docs/publish/06-settings-1920x1080.png) ·
[cover](docs/publish/thumbnail-1920x1080.png).

The supplied design frames are in [`docs/design/`](docs/design/);
[`docs/DESIGN-HANDOFF.md`](docs/DESIGN-HANDOFF.md) explains how to connect Figma for
exact design context and asset export.

---

## Requirements

- **Node.js 20+** (developed on Node 24).
- **pnpm 12+** — the lockfile is `lockfileVersion 9.0`; the repo was developed on
  pnpm 12.15. `pnpm-workspace.yaml` allows the `esbuild` build script.
- **Figma desktop app** for manual testing. `1.0.15` is released; the Community listing
  is in progress, so load the plugin from `manifest.json` until it is listed.

---

## Setup

```bash
pnpm install
pnpm typecheck   # tsc --noEmit
pnpm test        # vitest run
pnpm build       # esbuild -> dist/{plugin.js,ui.js,ui.css,ui.html}
```

`dist/` is generated and git-ignored. `manifest.json` points at `dist/plugin.js`
and `dist/ui.html`; the UI script and CSS are inlined into one HTML file because
Figma's plugin iframe cannot fetch sibling assets from the sandbox.

## Scripts

| Script            | What it does                                     |
| ----------------- | ------------------------------------------------ |
| `pnpm install`    | Install dependencies from `pnpm-lock.yaml`.      |
| `pnpm typecheck`  | Strict TypeScript check (`tsc --noEmit`).        |
| `pnpm verify`     | Typecheck, test and build in one command.        |
| `pnpm test`       | Run the Vitest suite once.                       |
| `pnpm test:watch` | Watch mode for tests.                            |
| `pnpm coverage`   | Run the suite and print the coverage baseline.   |
| `pnpm bench`      | Run the 1k/5k performance benchmark.             |
| `pnpm build`      | Clean `dist/` and bundle plugin + UI.            |
| `pnpm watch`      | Rebuild on change while developing in Figma.     |
| `pnpm dev:ui`     | Serve `dist/ui.html` on `http://127.0.0.1:5175`. |
| `pnpm lint`       | ESLint (non-blocking for releases).              |
| `pnpm format`     | Prettier write.                                  |
| `pnpm clean`      | Remove `dist/`.                                  |

---

## Load the plugin in Figma

1. `pnpm build` (or leave `pnpm watch` running).
2. Figma desktop → **Menu → Plugins → Development → Import plugin from
   manifest…**
3. Pick `manifest.json` from this repository.
4. Run **Font Swap** from **Plugins → Development**.

The manifest requests `documentAccess: "dynamic-page"` and denies all network
domains. The plugin only reads the current document and writes after you press
**Apply**.

---

## Browser UI harness

The React UI runs outside Figma against an in-memory `FakeGateway` behind the same
router and the same validated protocol:

```bash
pnpm build
pnpm dev:ui        # http://127.0.0.1:5175
```

The harness fixture covers a marketing page with single-font nodes, a mixed node, a
locked node, an instance override, a hidden node, a missing font and a style-linked
node. Use it for layout, empty/loading/error states, keyboard navigation and quick
behaviour checks without touching a real file.

Switch states with `?fixture=default|empty|long-names|many|mixed`, force a theme with
`&theme=light|dark`, or open `/frame?width=360&fixture=long-names` for the minimum plugin
width. The screenshot matrix and walkthrough live in
[`docs/UI-QA.md`](docs/UI-QA.md).

---

## How it works

### 1. Scan

The UI sends `scan { scope }` where scope is `selection`, `page` or `file`. The
inventory service lists text nodes through `FontGateway`, reads each node in chunks
of 200, and yields to the event loop between chunks so the Figma sandbox stays
responsive. Progress is pushed as `scanProgress` and can be cancelled; a cancelled
scan returns partial results instead of throwing.

Each node becomes a `TextNodeSnapshot` with its distinct fonts, character count,
style link, instance flag, hidden/locked state and a short text sample. Snapshots
are aggregated into `FontUsageGroup`s sorted by usage.

### 2. Plan

`buildPlan` is a pure function over snapshots and mappings. It produces a
deterministic `ReplacementPlan` where every node is either `replace` or `skip` with
a typed reason:

`excluded`, `empty-text`, `mixed-fonts`, `instance-main`, `locked`, `style-linked`,
`not-text`, `no-mapping`, `already-target`, `missing-target-font`.

Mixed-font nodes resolve per range through `resolveSegments`. Mappings can point
different runs at different targets; the Fonts tab adds a segment review where each
range can be excluded or given its own target. Unmapped or missing-target ranges stay
in the review but are not written. Missing fonts are detected, ranked by
`substitute.ts`, and suggested inline on their family row: pick a suggested family or
map one manually. Missing fonts can also be ignored; ignored keys are excluded from
missing counts and never proposed as targets. A missing font with no mapping, and not
ignored, is reported as `missing-source-font` and skipped by the plan — it never
blocks mapped replacements from applying.
Locked nodes and style-linked text are skipped by default so the preview never
promises a write that apply would refuse or silently turn into a local override.
Style-linked replacement can be enabled in Settings; locked nodes stay skipped until
a lock setting exists.

Instance text uses a four-way policy: `skip` leaves instances alone, `overrides-only`
edits only direct `fontName` overrides and protects main-component text,
`push-to-main` edits main-component text and skips instances, and `all` includes
inherited instance text too. Plain text is always eligible.

The Fonts tab’s scope selector narrows the plan to a page, component tree or single
instance before apply; results are grouped by that scope. Snapshots carry the nearest
instance, owning main component and per-node page so file-scope selection is accurate.

Local text style definitions have a separate planner (`stylePlanner.ts`) and apply
service. The Styles tab lists every style with its font and linked-node count, lets you
map a style font to a new font, and applies local updates in one step. Remote and
library styles are read-only and skipped; local updates keep every linked node's
`textStyleId`.

Font variables are discovered from actual bindings, not names: `fontFamily` and
`fontStyle` STRING variables plus `fontWeight` FLOAT variables. Any local STRING or
FLOAT variable can be chosen for its field, bound or not. The Fonts tab’s “Variables
in this file” editor shows a modes × values matrix, edits one mode at a time, and
offers “All modes” when the same value should be written everywhere. Updates only
change the requested mode values, so node bindings stay intact. Other variables are
surfaced as unsupported.

The plan is a dry run: no document writes happen while scanning or planning.

### 3. Apply

`applyPlan` first loads **every** distinct literal target font. Variable targets resolve
the face their family/style variables point to in the node's variable mode and load it
before binding, because Figma rejects `setBoundVariable` on an unloaded font. Only after
all loads resolve does it write nodes; the awaited writes are then committed with a single
`commitUndo`, so the whole run is one Figma undo step. Before writing an entry it
re-reads the node: a deleted node becomes `node-deleted`, and a node whose font no
longer matches the plan's `from` becomes `node-changed` instead of being overwritten.
Whole-node entries call `setNodeFont` or `setNodeBoundVariable`; mixed nodes call
`setNodeRangeFont` or `setNodeRangeBoundVariable` for each range target. Every literal
target is preloaded and the whole run is still one undo step. Failures do not abort the
run, and the summary reconciles `changed + skipped + failed = total`.

File-wide runs and plans above 25 changes require an explicit confirmation. After any
run that changes or fails nodes, the UI clears the stale plan and rescans, so a second
Apply cannot rewrite nodes that already changed. A main-component write also updates the
font its instances inherit; instance entries that already reached the target count as
changed instead of failing. Failed revalidations name the expected and current font and
offer **Rescan and try again**. A selection may contain a frame and one of its text
children; scans, plans and apply dedupe by node id so the same text node is never written
twice.

### 4. Report

`buildAuditReport` combines the reviewed scan with the previewed plan.
`renderAuditText` and `renderAuditCsv` are pure: mappings, entries and missing-font
keys are sorted and `generatedAt` is never rendered, so identical input produces
identical output. The CSV follows RFC 4180 with CRLF rows and quotes fields that
contain commas, quotes or line breaks. The UI sends `exportAudit`; the router returns
an `exportResult` filename and content without touching the document. Copy uses the
local text renderer, while the CSV downloads from the returned content.

---

## Safety model

- **No network access.** `manifest.json` allows `"none"`.
- **Read-only until Apply.** Scans, plans and previews never mutate the document.
- **Load-before-write.** A missing target font fails the affected entry before any
  node changes.
- **One undo step.** All mutations for a run are committed together.
- **Typed failures, never exceptions.** Every UI request gets exactly one response;
  malformed payloads become `invalid-payload`, not a thrown error across
  `postMessage`.
- **Instances are skipped by default.** The broader policy engine is P10.
- **Stale plans are refused.** Apply re-reads each whole-node entry and reports
  `node-changed` / `node-deleted` rather than trusting a preview made earlier.
- **Locked and style-linked text are excluded by default.** Locked nodes are
  skipped; style-linked replacement must be enabled in Settings and is clearly
  labelled as creating overrides (P8 will update style definitions).
- **Corrupt settings never brick the plugin.** Invalid stored values are ignored and
  merged over defaults.

---

## Architecture

```text
src/
  shared/                 pure TypeScript: no figma.*, no DOM
    contracts.ts          domain types, Result envelope, defaults
    fontKey.ts            "family::style" normalisation and comparison
    messages.ts           UI <-> plugin protocol + runtime validators
    aggregate.ts          usage aggregation + missing-font detection
    planner.ts            pure pairwise/consolidate replacement planner
    segments.ts           per-range resolution for mixed-font nodes
    substitute.ts         deterministic missing-font candidate ranking
    stylePlanner.ts       local text-style update planner (remote = skip)
    report.ts             deterministic audit text + RFC 4180 CSV
  plugin/
    code.ts               entry: showUI + inbound message dispatch
    router.ts             request -> response, never throws
    gateway/
      types.ts            FontGateway interface (the only seam)
      figmaGateway.ts     the only file that touches figma.* document data
      fakeGateway.ts      in-memory tree for tests and the browser harness
    services/
      settings.ts         validated settings merge + clamps
      inventory.ts        chunked scan -> snapshots + groups
      apply.ts            preload-then-write, whole-node/ranged, one undo step
      styleApply.ts       preload-then-set style definitions, one undo step
      variableApply.ts    per-mode variable values, one undo step
  ui/
    main.tsx, App.tsx     React shell, tabs, scan/apply orchestration
    transport.ts          typed parent.postMessage transport
    clipboard.ts          clipboard copy + in-memory file download
    components/           Tabs, Panel, FontPicker, ReportPanel, tables
    components/FontsPanel.tsx  one-screen scan → family targets → apply
    components/ReviewChanges.tsx  stat cards, mapping card and segment review
    components/ApplyResult.tsx    result banner, errors and retry scan
    theme.ts              Auto/Light/Dark resolution and root theme application
    components/FamilyPicker.tsx  searchable family target combobox
    components/FamilyTargetPicker.tsx  family or variable bindings per row
    components/VariableFields.tsx  family/style/weight variable selects
    components/SegmentReview.tsx  per-range target and exclusion editor
    components/StylesPanel.tsx  style list, targets and style plan
    components/ScopeSelector.tsx  page/component/instance scope filter
    components/VariablesPanel.tsx  collection × mode value matrix (embedded in Fonts)
    dev/mockTransport.ts  browser harness (same router, FakeGateway)
tests/                    Vitest specs, no Figma runtime
```

**The rule that keeps the codebase testable:** `figma.*` is referenced only inside
`src/plugin/gateway/figmaGateway.ts` (plus the UI bootstrap in
`src/plugin/code.ts`). Services, the planner and every UI component depend on
`FontGateway` or plain types, so they run in plain Node.

### Why `dist/ui.js` and `dist/ui.css` exist

Figma loads `dist/ui.html` into a sandboxed iframe. The build inlines both the UI
script and the stylesheet into the HTML so there are no sibling requests; the
intermediate files are kept for debugging.

---

## Contracts and protocol

All shared types live in `src/shared/contracts.ts` and must stay structured-clone
friendly: no `Error` instances, functions or class instances cross the boundary.

| Type               | Purpose                                                           |
| ------------------ | ----------------------------------------------------------------- |
| `FontRef`          | `{ family, style }` as Figma identifies a font.                   |
| `FontKey`          | Normalised `"family::style"` lookup key.                          |
| `TextNodeSnapshot` | Per-node read model used by the planner.                          |
| `FontUsageGroup`   | Aggregated font usage, with missing/mixed/style/instance signals. |
| `Mapping`          | One source font key -> target `FontRef`.                          |
| `ReplacementPlan`  | Deterministic entries, totals, normalised mappings.               |
| `ApplySummary`     | Changed/skipped/failed counts plus per-node errors.               |
| `AuditReport`      | Report payload for text and RFC 4180 CSV export.                  |
| `PluginError`      | Typed error envelope with a finite code union.                    |

Protocol (`src/shared/messages.ts`):

| Direction    | Variants                                                                                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI -> plugin | `ready`, `close`, `scan`, `cancel`, `plan`, `preview`, `apply`, `locate`, `inspectNode`, `exportAudit`, `listStyles`, `getSettings`, `setSettings`, `resize`                    |
| plugin -> UI | `ready`, `scanProgress`, `scanResult`, `planResult`, `previewResult`, `applyResult`, `exportResult`, `stylesResult`, `runsResult`, `settingsResult`, `notify`, `error` |

`parseUiRequest` and `parsePluginResponse` validate every inbound payload.
`exportAudit` returns a deterministic `exportResult` (filename + content) and
performs no document writes; the Report tab copies the text and downloads the CSV.

---

## Settings

Settings are stored per user in `figma.clientStorage` under
`fontSwap.settings.v2`; the v1 key is read once for migration. Every field is
validated on load and merge:

| Setting             | Default     | Notes                                                                                                 |
| ------------------- | ----------- | ----------------------------------------------------------------------------------------------------- |
| `scope`             | `selection` | `selection`, `page` or `file`.                                                                        |
| `mappings`          | `[]`        | Persisted mappings; restoring them into the Fonts tab is still pending.                               |
| `uiWidth`           | `720`       | Clamped to 360–1400.                                                                                  |
| `uiHeight`          | `560`       | Clamped to 320–1000.                                                                                  |
| `showMixed`         | `true`      | Show mixed-font signals and the run drilldown.                                                       |
| `instancePolicy`    | `skip`      | `skip`, `overrides-only`, `push-to-main` or `all`; see the policy semantics above.                    |
| `styleLinkedPolicy` | `skip`      | `skip` or `replace`; `replace` writes a local override on style-linked text (P8 updates definitions). |
| `theme`             | `auto`      | `auto` follows Figma/OS; `light`/`dark` lock the plugin UI.                                            |
| `ignoredFontKeys`   | `[]`        | Missing fonts the user ignored; deduped, sorted and capped at 500.                                    |

Invalid values in a stored payload are ignored and replaced with defaults. A corrupt
object never throws.

---

## Release pipeline

Two GitHub Actions workflows live in `.github/workflows/`:

| Workflow      | Trigger                             | What it does                                                                                                                   |
| ------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `ci.yml`      | Push to `main`, every pull request  | Installs with a frozen lockfile, runs typecheck, tests and the production build.                                               |
| `release.yml` | Push a `v*` tag, or manual dispatch | Repeats verification, checks the tag against `package.json`, packages the importable Figma zip and publishes a GitHub Release. |

### Cut a release

Follow [docs/RELEASE.md](docs/RELEASE.md) and complete the Figma desktop pass in
[docs/QA.md](docs/QA.md) before tagging. Patch versions and their task groups are in
[docs/VERSIONS.md](docs/VERSIONS.md). The short version:

1. Confirm `version` in `package.json` is `1.0.11` (the manifest has no version field).
2. Update `CHANGELOG.md` and `docs/VERSIONS.md`, commit, and push.
3. Tag and push:

   ```bash
   git tag v1.0.11
   git push origin v1.0.11
   ```

4. `release.yml` verifies `v<package.json version>` equals the tag, builds the
   plugin, and attaches `font-swap-v1.0.11.zip` to the release.

The zip contains `manifest.json` and `dist/` at its root. To install a release:
extract it, then import the extracted `manifest.json` in Figma.

Manual runs (`workflow_dispatch`) require an existing tag and take a `tag` input;
they are useful for re-publishing a release whose artifacts were lost.

> The workflow reads the pnpm version from `packageManager` in `package.json`, which
> is also what `pnpm-workspace.yaml` (`allowBuilds`) and the lockfile expect. Bump
> both together if you change the package manager major.

---

## Testing

`pnpm test` runs 220 Vitest specs. Pure logic runs in a plain Node environment;
the seven UI specs opt into jsdom with Testing Library — no Figma runtime anywhere:

| Spec                   | Covers                                                          |
| ---------------------- | --------------------------------------------------------------- |
| `fontKey.test.ts`      | Key normalisation, comparison, uniqueness.                      |
| `messages.test.ts`     | Request/response validators, malformed payloads.                |
| `aggregate.test.ts`    | Usage aggregation, missing fonts, mixed counts.                 |
| `inventory.test.ts`    | Snapshot mapping, chunked scan, progress, cancel.               |
| `planner.test.ts`      | Skip reasons, instance policy matrix, totals, determinism.      |
| `segments.test.ts`     | Gap-free runs, overlap normalisation, exclusions, coalescing.   |
| `substitute.test.ts`   | Weight/slant/width/alias ranking, malformed style safety.       |
| `stylePlanner.test.ts` | Local/remote style rules, target eligibility, determinism.      |
| `styleApply.test.ts`   | Style updates, one undo step, remote/load failures, links.      |
| `variables.test.ts`    | Binding discovery, per-mode writes, unsupported types, no vars. |
| `report.test.ts`       | RFC 4180 escaping snapshots, deterministic text/CSV output.     |
| `apply.test.ts`        | Preload, stale-node guard, range writes, partial failures.      |
| `fakeGateway.test.ts`  | Tree traversal, scopes, mutations, styled runs, metadata.       |
| `figmaGateway.test.ts` | Settings v1→v2 migration, ignored list persistence, corruption. |
| `router.test.ts`       | Every request, settings, export, mixed plan/apply, errors.      |
| `ui/replacePanel`      | Plan invalidation, confirmation, rescan, report copy/download.  |
| `ui/policy`            | Style-linked and instance settings reach the next plan.         |
| `ui/segmentReview`     | Per-range target edits, exclusions, coverage summary.           |
| `ui/missingFontWizard` | Suggestions, resolved state and the missing-source apply gate.  |
| `ui/stylesPanel`       | Read-only library rows, style targets, apply and filtering.     |
| `ui/variablesPanel`    | Mode matrix, per-mode edits, all-modes copy, unsupported list.  |
| `ui/scopeSelector`     | Page/component/instance filtering, filtered apply, grouping.    |

Key invariants asserted by the suite:

- Plan generation performs **zero** writes.
- Apply performs **zero** writes when a target font fails to load or a node
  changed since the preview.
- Audit export performs **zero** document writes and ignores `generatedAt`.
- Every request resolves to exactly one typed response, even when the gateway throws.
- `changed + skipped + failed` always equals the plan total.
- Editing a mapping or a planning setting discards the current plan.
- File-wide and 25+ change runs never send `apply` before confirmation.

Coverage baseline (`pnpm coverage`, v8): **90.33% statements / 85.13% branches /
88.69% functions**. The safety-critical modules are above 90% statements -
`report.ts` 100%, `family.ts` 100%, `stylePlanner.ts` 100%, `segments.ts` 98.5%,
`substitute.ts` 98.5%, `styleApply.ts` 97.3%, `variableApply.ts` 96.3%,
`apply.ts` 95.5%, `router.ts` 93.5%, `planner.ts` 92.4%, `StylesPanel.tsx` 90.5%.
Coverage is reported, not gated.

### Performance

`pnpm bench` runs synthetic 1k/5k-node fixtures with budgets in
[`docs/PERF.md`](docs/PERF.md). Reference run: 5k scan 979 ms, 5k plan 7 ms, 5k apply
1,116 ms, one undo step. The benchmark is a separate script, not part of `pnpm test`.

---

## Roadmap

Remaining work, mirrored in Axiom project **FSW**:

| Task   | Axiom     | Scope                                                               |
| ------ | --------- | ------------------------------------------------------------------- |
| P5-T4  | `FSW-236` | QA matrix (`docs/QA.md`), release checklist, docs sync.             |
| P6-T1  | `FSW-237` | Segment resolution service: contiguous ranges over the full string. |
| P6-T2  | `FSW-238` | Per-range apply for mixed nodes, still one undo step.               |
| P6-T3  | `FSW-239` | Editable segment review with include/exclude.                       |
| P7-T1  | `FSW-240` | Missing-font substitute scorer (weight, italic, alias).             |
| P7-T2  | `FSW-241` | Missing-font resolution wizard reusing planner/apply.               |
| P7-T3  | `FSW-242` | Persistent ignore list for missing fonts.                           |
| P8-T1  | `FSW-243` | Update local text style definitions, keep `textStyleId` links.      |
| P8-T2  | `FSW-244` | Styles tab with read-only library styles.                           |
| P9-T1  | `FSW-245` | Font variable enumeration and per-mode update.                      |
| P9-T2  | `FSW-246` | Variables tab (modes x values matrix).                              |
| P10-T1 | `FSW-247` | Instance policy engine (`skip`/`overrides-only`/push/all).          |
| P10-T2 | `FSW-248` | Instance-aware apply and selector.                                  |
| P11-T1 | `FSW-249` | 1k/5k node benchmarks, budgets in `docs/PERF.md`.                   |
| P11-T2 | `FSW-250` | v1.0 docs, changelog, release verification.                         |
| P13-T1 | `FSW-316` | One-click plan → apply; missing fonts never gate the whole plan.    |
| P13-T2 | `FSW-317` | Variable replacement targets (family/style/weight bindings).        |
| P13-T3 | `FSW-318` | Unified font-or-variables picker; Variables tab removed.            |
| P13-T4 | `FSW-319` | Regression fixtures, docs and `1.0.13` QA.                          |
| P14-T1 | `TASK-366` | Merge scan and replacement into one auto-scanned Fonts screen.     |
| P14-T2 | `TASK-367` | Family targets with automatic weight-equivalent style matching.    |
| P14-T3 | `TASK-368` | Compact layout, fixtures, docs and `1.0.14`.                       |

Each task has a deliverable and an acceptance checklist in `docs/PLAN.md`; a task is
done only after `pnpm typecheck && pnpm test && pnpm build` pass.

---

## MVP limits

These are intentional, not bugs:

- Mixed-font nodes are reviewed per range; unmapped or missing-target ranges stay in
  the review but are not written until a target is chosen.
- Missing fonts are **detected, ranked, resolved or ignored**; ignored keys are
  persisted and never appear as targets.
- Font variables are **enumerated and updated per mode** in the Fonts tab’s
  “Variables in this file” editor, with an optional all-modes copy. Non-binding
  variables stay read-only.
- Locked nodes are **skipped** by the planner; Figma itself would allow the write, but
  the preview and apply stay consistent until a lock setting exists.
- Component-instance text is **policy-driven**; `overrides-only` handles direct font
  overrides, `push-to-main` edits masters and skips instances, and `all` includes
  inherited text. The Fonts tab can narrow applies to a page, component or instance.
- No multi-file batch runs, no font fetching, no pairing recommendations.

---

## Troubleshooting

| Symptom                                          | Fix                                                                                                                                               |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dist/ui.html is missing`                        | Run `pnpm build` before `pnpm dev:ui` or importing in Figma.                                                                                      |
| Plugin shows "not implemented yet"               | That phase has not landed; check `docs/PLAN.md` and the Axiom roadmap.                                                                            |
| Settings look stale                              | Settings are per user; use the Settings tab to reset defaults, or clear `fontSwap.settings.v2` (and the legacy v1 key) in Figma's plugin storage. |
| Fonts list looks short                           | Figma returns fonts available to the current editor; missing fonts are reported separately in the inventory.                                      |
| Scan is slow on a huge file                      | Use `selection` scope first. The scan is chunked and cancellable; P11 hardens 1k+ node files.                                                     |
| `pnpm install` warns about ignored build scripts | `pnpm-workspace.yaml` already allows `esbuild`; run `pnpm rebuild esbuild` if a build fails.                                                      |
| Release workflow rejects the tag                 | The tag must equal `v<package.json version>`, e.g. `v1.0.11`.                                                                                     |

---

## Contributing

1. Read the relevant task in Axiom (`FSW-*`) and `docs/PLAN.md`; move it to
   `in_progress` before starting.
2. Write the tests that encode the acceptance checklist first when the work is pure
   logic.
3. Keep `figma.*` inside the gateway. If a service needs new data, extend
   `FontGateway` and `FakeGateway`.
4. Keep protocol changes backwards-compatible and validated on both sides.
5. Mark the task done only after `pnpm typecheck && pnpm test && pnpm build` pass,
   with a note listing files touched and anything deferred.
6. Never silently widen scope: new work becomes a new Axiom task.

## Project documents

- [`docs/PLAN.md`](docs/PLAN.md) — phases, contracts, deliverables, acceptance.
- [`docs/VERSIONS.md`](docs/VERSIONS.md) — patch release map by task group.
- [`CHANGELOG.md`](CHANGELOG.md) — release notes per patch.
- [`docs/QA.md`](docs/QA.md) — smoke matrix, harness results and desktop sign-off.
- [`docs/UI-QA.md`](docs/UI-QA.md) — visual harness fixtures, screenshots and checklist.
- [`docs/RELEASE.md`](docs/RELEASE.md) — release gates, checklist and rollback.
- [`docs/PUBLISH.md`](docs/PUBLISH.md) — Community listing copy, icon/thumbnail brief and submission checklist.
- [`docs/publish/`](docs/publish/) — ready-to-upload 1920×1080 cover/carousel images, the 128×128 icon and the upload order.
- [`docs/DESIGN-HANDOFF.md`](docs/DESIGN-HANDOFF.md) — connect Figma to the project for design context and asset export.
- [`docs/PERF.md`](docs/PERF.md) — 1k/5k benchmarks and budgets.
