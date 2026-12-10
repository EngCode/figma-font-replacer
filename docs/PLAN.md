# Font Swap — Agentic Development Plan

> **Status:** `plan.md` in the repo root was truncated after §2 (no phases, no contracts).
> This file reconstructs and completes it. The live tracker is Axiom project
> **FSW / Font Swap**: P0-P11 shipped in stable `1.0.0` plus patches through `1.0.11`;
> P13 (`FSW-316`-`FSW-319`) shipped locally as `1.0.13`, P14 (`TASK-366`-`TASK-368`) is
> the one-screen Fonts flow, and P15 (`TASK-373`-`TASK-374`) is the supplied visual
> refresh and theme switch — all in the `1.0.14` release candidate. The `TASK-###`
> values in the Axiom column below are from an aborted seed run and are kept only as
> historical plan ids - they are not in the workspace. Completed MVP work (P0-P4,
> P5-T1, P5-T2 and P5-T3) was verified in code before the project was created, so it
> is not duplicated as Axiom tasks.

> **How to use this document:** each phase is a self-contained, verifiable increment.
> Each task is sized for one agent session and must pass its acceptance checklist before
> the next task starts. Contracts (§4) are defined before implementation so parallel
> agents share vocabulary. Hard problems (mixed fonts, style links, variables, instances)
> are deliberately deferred to P6+.

---

## 1. Product Scope

### MVP (P0–P5) — shippable, useful, low-risk

- Read-only font inventory across selection / page / file.
- Single-font and multi-font consolidation replacement on **single-font text nodes**.
- Missing-font and mixed-node **detection** (not yet resolution).
- Preview / dry-run, audit report (copy + CSV), native undo.

### Deferred (P6–P11) — the hard parts

- Mixed-font segment replacement.
- Missing-font resolution workflow.
- Text Style definition updates (link preservation).
- Variable (per-mode) updates.
- Component-instance policy.
- Performance hardening on 1000+ node files.

**Explicit non-goals for MVP:** network font fetching, pairing recommendations,
pricing/paywall logic, multi-file batch runs.

---

## 2. Tech Stack

| Layer           | Choice                                         | Rationale                                      |
| --------------- | ---------------------------------------------- | ---------------------------------------------- |
| Language        | TypeScript `strict: true`                      | Agent-friendly; contracts enforce correctness  |
| Plugin bundle   | `esbuild` → single IIFE `dist/plugin.js`       | Figma sandbox requires IIFE; fast rebuilds     |
| UI bundle       | `esbuild` → `dist/ui.js` + `dist/ui.html`      | Keep one bundler; no Vite complexity           |
| UI framework    | React 18 + plain CSS                           | Ubiquitous patterns; agents write it well      |
| Tests           | `vitest` (Node env)                            | No Figma runtime needed thanks to gateway seam |
| Lint/format     | `eslint` + `prettier` (optional, non-blocking) | Consistency only                               |
| Package manager | `pnpm`                                         | Fast, lockfile-stable                          |

**Verification commands** (every task must pass these):

```bash
pnpm typecheck     # tsc --noEmit
pnpm test          # vitest run
pnpm build         # esbuild plugin + ui
```

---

## 3. Architecture & Layout

```
src/
  shared/                 pure TS, no figma.*, no DOM
    contracts.ts          domain types + Result envelope + defaults
    fontKey.ts            font key normalisation/parsing
    messages.ts           UI<->plugin protocol + runtime validators
    aggregate.ts          (P2) usage aggregation
    planner.ts            (P3) pure replacement planner
    report.ts             (P5) audit text/CSV renderers
  plugin/
    code.ts               entry: showUI + message routing
    router.ts             request -> response, never throws
    transport.ts          (P4) typed postMessage wrappers
    gateway/
      types.ts            FontGateway interface (the only seam)
      figmaGateway.ts     the only file allowed to touch figma.* document data
      fakeGateway.ts      in-memory tree for tests + browser harness
    services/
      settings.ts         validated settings merge + clamps
      inventory.ts        (P2) scan -> snapshots + groups
      apply.ts            (P3) preload-then-write, single undo step
  ui/
    main.tsx, App.tsx     React shell, tabs, scan/apply orchestration
    transport.ts          parent.postMessage transport
    components/           Tabs, Panel, FontPicker, ReportPanel, tables…
    components/FontsPanel.tsx  one-screen scan → family targets → apply
    dev/mockTransport.ts  browser harness (same router, FakeGateway)
tests/                    vitest specs, no Figma runtime
```

**Rule that keeps the codebase testable:** `figma.*` may only be referenced inside
`src/plugin/gateway/figmaGateway.ts` (and `src/plugin/code.ts` for UI bootstrap).
Every service, planner and UI component depends on `FontGateway` or plain types.

**Undo guarantee:** all target fonts are loaded _before_ the first mutation; mutations
then run in a single event-loop tick so Figma records one undo step.

---

## 4. Contracts

All of these live in `src/shared/contracts.ts` (source of truth) and must stay
structured-clone friendly (no `Error`, no functions, no class instances).

```ts
type FontRef = { family: string; style: string };
type FontKey = string; // "family::style", normalised
type ScanScope = 'selection' | 'page' | 'file';
type PlanMode = 'pairwise' | 'consolidate';

type Result<T> = { ok: true; data: T } | { ok: false; error: PluginError };

type PluginError = { code: PluginErrorCode; message: string; detail?: string };
type PluginErrorCode =
  | 'unknown-request'
  | 'invalid-payload'
  | 'scan-failed'
  | 'plan-failed'
  | 'apply-failed'
  | 'font-not-found'
  | 'font-load-failed'
  | 'node-locked'
  | 'node-deleted'
  | 'instance-text'
  | 'not-implemented'
  | 'cancelled'
  | 'invalid-settings'
  | 'internal';

type TextNodeSnapshot = {
  nodeId;
  name;
  pageName;
  characterCount;
  fonts: FontRef[]; // >1 => mixed
  isMixed;
  hasMissingFont;
  textStyleId: string | null;
  isInstanceText;
  isHidden;
  isLocked;
  sample;
};

type FontUsageGroup = {
  key: FontKey;
  font: FontRef;
  count;
  nodeIds;
  mixedNodeIds;
  styleLinkedNodeIds;
  instanceNodeIds;
  missing;
};

type Mapping = { fromKey: FontKey; to: FontRef };

type ReplacementPlanEntry = {
  nodeId;
  nodeName;
  from: FontRef[];
  to: FontRef | null;
  action: 'replace' | 'skip';
  reason?: SkipReason;
  ranges: { start: number; end: number }[];
};

type ReplacementPlan = {
  mode;
  scope;
  entries;
  totals: { total; replace; skip };
  mappings;
  generatedAt;
};
```

Protocol (`src/shared/messages.ts`):

| Direction   | Variants                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI → plugin | `ready`, `scan`, `cancel`, `plan`, `preview`, `apply`, `locate`, `exportAudit`, `listStyles`, `getSettings`, `setSettings`, `resize`                     |
| plugin → UI | `ready`, `scanProgress`, `scanResult`, `planResult`, `previewResult`, `applyResult`, `exportResult`, `stylesResult`, `settingsResult`, `notify`, `error` |

`parseUiRequest` / `parsePluginResponse` validate every inbound payload; malformed
input becomes `invalid-payload`, never an exception.

---

## 5. Phases & Tasks

Legend: **Axiom** = tracker id (`node "$HOME/.config/opencode/skills/axiom-tasks/scripts/axiom.mjs" get <id>`).

### P0 — Scaffold & contracts

| Task  | Axiom    | Deliverable                                         | Done when                                |
| ----- | -------- | --------------------------------------------------- | ---------------------------------------- |
| P0-T1 | TASK-101 | pnpm + tsc strict + esbuild + vitest + lint configs | `typecheck`, `test`, `build` green       |
| P0-T2 | TASK-102 | `manifest.json` + UI HTML inlining pipeline         | `dist/{plugin.js,ui.js,ui.html}` emitted |
| P0-T3 | TASK-103 | Domain contracts + font-key utils                   | round-trip/normalisation tests pass      |
| P0-T4 | TASK-104 | Typed protocol + validators                         | valid/invalid payload tests pass         |
| P0-T5 | TASK-105 | `FontGateway` seam + `FakeGateway`                  | tree/instance/mixed/locked tests pass    |
| P0-T6 | TASK-106 | React shell + browser harness                       | harness renders, `typecheck/build` green |

### P1 — Bridge & Figma gateway

| Task  | Axiom    | Deliverable                           | Done when                                   |
| ----- | -------- | ------------------------------------- | ------------------------------------------- |
| P1-T1 | TASK-107 | Bootstrap + router (never throws)     | every request variant routed + tested       |
| P1-T2 | TASK-108 | Real `FigmaGateway`                   | selection/page/file scopes, font-load cache |
| P1-T3 | TASK-109 | Connected shell: status + font picker | counts correct, picker keyboard navigable   |

### P2 — Inventory

| Task  | Axiom    | Deliverable                           | Done when                                     |
| ----- | -------- | ------------------------------------- | --------------------------------------------- |
| P2-T1 | TASK-110 | Scan service + pure aggregation       | nested/instance/hidden/mixed fixtures covered |
| P2-T2 | TASK-111 | Chunked scan, progress, cancel        | progress monotonic; partial cancel result     |
| P2-T3 | TASK-112 | Inventory table, search, node locator | badges render; select+zoom works              |

### P3 — Replacement

| Task  | Axiom    | Deliverable                              | Done when                                 |
| ----- | -------- | ---------------------------------------- | ----------------------------------------- |
| P3-T1 | TASK-113 | Pure planner (pairwise + consolidate)    | all skip reasons tested; totals reconcile |
| P3-T2 | TASK-114 | Apply: preload-then-write, one undo step | zero writes before loads resolve          |
| P3-T3 | TASK-115 | Partial failure + per-node errors        | changed+skipped+failed == planned         |
| P3-T4 | TASK-116 | Mapping editor + result UI               | apply disabled with no mappings           |

### P4 — Detection

| Task  | Axiom    | Deliverable                    | Done when                                |
| ----- | -------- | ------------------------------ | ---------------------------------------- |
| P4-T1 | TASK-117 | Missing-font detection         | partial-overlap fixtures; never a target |
| P4-T2 | TASK-118 | Mixed-node breakdown + popover | contiguous runs, offsets 0..length       |

### P5 — Preview, audit, MVP release

| Task  | Axiom    | Deliverable                          | Done when                              |
| ----- | -------- | ------------------------------------ | -------------------------------------- |
| P5-T1 | TASK-119 | Dry-run preview (no writes)          | write-spy proves zero mutations        |
| P5-T2 | TASK-120 | Report model + clipboard + CSV       | RFC4180 escaping snapshots             |
| P5-T3 | TASK-121 | Settings persistence                 | corrupt payload falls back to defaults |
| P5-T4 | TASK-122 | QA matrix, README, release checklist | smoke matrix recorded in docs/QA.md    |

### P6 — Mixed-font segments

| Task  | Axiom    | Deliverable                | Done when                                |
| ----- | -------- | -------------------------- | ---------------------------------------- |
| P6-T1 | TASK-123 | Segment resolution service | segments cover full string, no gaps      |
| P6-T2 | TASK-124 | Per-range apply            | 3-font node → single font, one undo step |
| P6-T3 | TASK-125 | Segment review UI          | excluded segments untouched              |

### P7 — Missing-font resolution

| Task  | Axiom    | Deliverable            | Done when                                     |
| ----- | -------- | ---------------------- | --------------------------------------------- |
| P7-T1 | TASK-126 | Substitute scorer      | weight/italic/alias cases tested              |
| P7-T2 | TASK-127 | Resolution wizard      | reuses planner/apply; unresolved blocks apply |
| P7-T3 | TASK-128 | Persistent ignore list | ignore/unignore round-trip                    |

### P8 — Text styles

| Task  | Axiom    | Deliverable                          | Done when                            |
| ----- | -------- | ------------------------------------ | ------------------------------------ |
| P8-T1 | TASK-129 | Update style definitions, keep links | `textStyleId` preserved after update |
| P8-T2 | TASK-130 | Styles tab                           | library styles marked read-only      |

### P9 — Variables

| Task  | Axiom    | Deliverable                                 | Done when                       |
| ----- | -------- | ------------------------------------------- | ------------------------------- |
| P9-T1 | TASK-131 | Font variable enumeration + per-mode update | bindings preserved across modes |
| P9-T2 | TASK-132 | Variables tab                               | modes × values matrix           |

### P10 — Component instances

| Task   | Axiom    | Deliverable                             | Done when                         |
| ------ | -------- | --------------------------------------- | --------------------------------- |
| P10-T1 | TASK-133 | Policy engine (skip/overrides/push/all) | policy × node-kind matrix tested  |
| P10-T2 | TASK-134 | Instance-aware apply + selector         | overrides-only leaves master text |

### P11 — Performance & v1.0

| Task   | Axiom    | Deliverable                         | Done when                      |
| ------ | -------- | ----------------------------------- | ------------------------------ |
| P11-T1 | TASK-135 | 1k/5k node benchmark + hardening    | budgets in docs/PERF.md        |
| P11-T2 | TASK-136 | v1.0 docs, changelog, release build | clean-clone verification green |

### P12 — UI improvements

| Task   | Axiom     | Deliverable                                         | Done when                                                  |
| ------ | --------- | --------------------------------------------------- | ---------------------------------------------------------- |
| P12-T1 | `FSW-259` | Searchable font-family select across target pickers | typeahead, family grouping, keyboard and clear covered     |
| P12-T2 | `FSW-260` | Layout, hierarchy and empty states                  | no clipping at 360px; every tab has an empty/busy state    |
| P12-T3 | `FSW-261` | Accessibility and keyboard audit                    | full scan → map → preview → apply flow works keyboard-only |
| P12-T4 | `FSW-262` | Visual QA harness and screenshot checklist          | `docs/UI-QA.md` linked from the release checklist          |

**P12 progress (2026-12-03):** T1 (`FSW-259`) shipped the shared searchable FontPicker;
T2 (`FSW-260`) adds the shared empty/busy state, a global busy bar, the Replace
summary/step hierarchy, grouped Settings and 360px card-style tables. T3 (`FSW-261`)
adds the tablist/tabpanel wiring, unique row-action labels, a single live region for
scan/plan/apply outcomes and a keyboard-only end-to-end test. T4 (`FSW-262`) adds the
five harness fixtures, light/dark screenshots for every tab, the 360px frame and
`docs/UI-QA.md` linked from QA and release docs. Automated suite is 226/226.

### 5.1 Live Axiom mapping (incomplete work only)

Project: **FSW / Font Swap** — `project-api-ae07a1d4a8a1c25fda3db597acb82669`.

| Plan task | Axiom     | Deliverable                          |
| --------- | --------- | ------------------------------------ |
| P5-T4     | `FSW-236` | QA matrix, release checklist, docs   |
| P6-T1     | `FSW-237` | Segment resolution service           |
| P6-T2     | `FSW-238` | Per-range apply                      |
| P6-T3     | `FSW-239` | Segment review UI                    |
| P7-T1     | `FSW-240` | Substitute scorer                    |
| P7-T2     | `FSW-241` | Resolution wizard                    |
| P7-T3     | `FSW-242` | Persistent ignore list               |
| P8-T1     | `FSW-243` | Update style definitions, keep links |
| P8-T2     | `FSW-244` | Styles tab                           |
| P9-T1     | `FSW-245` | Font variables, per-mode update      |
| P9-T2     | `FSW-246` | Variables tab                        |
| P10-T1    | `FSW-247` | Instance policy engine               |
| P10-T2    | `FSW-248` | Instance-aware apply + selector      |
| P11-T1    | `FSW-249` | 1k/5k benchmark + hardening          |
| P11-T2    | `FSW-250` | v1.0 docs, changelog, release build  |
| P12-T1    | `FSW-259` | Searchable font-family select        |
| P12-T2    | `FSW-260` | Layout, hierarchy and empty states   |
| P12-T3    | `FSW-261` | Accessibility and keyboard audit     |
| P12-T4    | `FSW-262` | Visual QA harness and screenshots    |
| P13-T1    | `FSW-316` | One-click plan → apply               |
| P13-T2    | `FSW-317` | Variable replacement targets         |
| P13-T3    | `FSW-318` | Unified picker; remove Variables tab |
| P13-T4    | `FSW-319` | Regression fixtures, docs, `1.0.13`  |
| P14-T1    | `TASK-366` | One-screen Fonts flow               |
| P14-T2    | `TASK-367` | Family targets, weight matching     |
| P14-T3    | `TASK-368` | Compact layout, docs, `1.0.14`      |
| P15-T1    | `TASK-373` | Map/Review design + icon            |
| P15-T2    | `TASK-374` | Appearance theme switch             |
| P15-T3    | `FSW-376`  | Resizable plugin window             |

Already shipped and therefore not in the tracker: P0-T1–T6, P1-T1–T3, P2-T1–T3,
P3-T1–T4, P4-T1–T2, P5-T1 (dry-run preview), P5-T2 (report/CSV, `FSW-235`) and
P5-T3 (settings persistence).

Post-review safety hardening (stale-plan revalidation, locked/style-linked planning
policies, apply confirmation, post-apply rescan) shipped as `FSW-252`. UI-level safety
tests shipped as `FSW-253` (121 specs; coverage baseline in README). The P5-T4 QA pass
is recorded in `docs/QA.md` and `docs/RELEASE.md`; its scope-metadata follow-up is
`FSW-254`.

P6-T1–T3 (`FSW-237`–`FSW-239`) shipped gap-free segment resolution, per-range apply
with one undo step, and the Replace-tab segment review. P7-T1–T3 (`FSW-240`–`FSW-242`)
shipped the substitute scorer, missing-font wizard and persisted ignore list. P8-T1–T2
(`FSW-243`–`FSW-244`) add local-style planning/apply and the searchable Styles tab,
with remote/library styles read-only. P9-T1–T2 (`FSW-245`–`FSW-246`) add binding-driven
font variable enumeration and the modes × values Variables tab. P10-T1–T2
(`FSW-247`–`FSW-248`) add strict instance policies and the page/component/instance
scope selector. P11-T1 (`FSW-249`) adds the 1k/5k benchmark and budgets; P11-T2
(`FSW-250`) prepared and released `v1.0.11` on 2026-12-02. Patch versions by task group
are tracked in `docs/VERSIONS.md`; stable `1.0.0` is the baseline and future work
continues through `1.9.15`.

P12 is the UI-improvement phase. P12-T1 (`FSW-259`) is the searchable font-family
select used by the Replace and Styles target pickers. P12-T2–T4 (`FSW-260`–`FSW-262`)
cover layout/hierarchy polish, an accessibility audit and a visual QA checklist.

### P13 — Redesign: one unified Replace flow

| Task   | Axiom     | Deliverable                                        | Done when                                                              |
| ------ | --------- | -------------------------------------------------- | ---------------------------------------------------------------------- |
| P13-T1 | `FSW-316` | One-click plan → apply without a required preview  | Apply enabled from mappings; missing fonts never gate the whole plan   |
| P13-T2 | `FSW-317` | Variable replacement targets end-to-end            | font / family / style / weight targets plan and apply with one undo    |
| P13-T3 | `FSW-318` | Unified target picker; remove the Variables tab    | Replace maps font or variables; variables editable in-file; no tab     |
| P13-T4 | `FSW-319` | Regression fixtures, docs and `1.0.13` QA          | fixtures + docs describe the flow; suite recorded; commits local       |

**P13 progress (2026-12-07):** T1 (`FSW-316`) fixed the disabled-Apply bug by
building a fresh plan then auto-applying, and stopped treating an unmapped missing
font as a global blocker. T2 (`FSW-317`) added `ReplacementTarget = FontRef |
VariableTarget` to the mapping/plan contracts, bound family/style/weight variables in
the gateway and apply service (one undo step, per-range for mixed nodes), and exposed
unbound STRING/FLOAT variables in discovery. T3 (`FSW-318`) shipped the unified
font-or-variables `TargetPicker`, a collapsible in-file variable editor, an inline
skip choice for missing rows, a sticky Apply/Preview action bar, and removed the
Variables tab. T4 (`FSW-319`) updates the harness fixtures and docs for `1.0.13`.
The first desktop smoke test exposed the unstyled-text bug (`textStyleId === ''`),
fixed in `77a200f`/`64bf3f9` with the end-to-end regression in `9c6c9b2`.

### P14 — One-screen Fonts flow

Hands-on review of `1.0.13` found the flow still too fragmented: scanning and replacing
lived in two tabs, the segmented scope added a second step, and the "consolidate"
control pushed every font onto one exact style. P14 removes that split and makes the
family the unit of replacement.

| Task   | Axiom      | Deliverable                                  | Done when                                                              |
| ------ | ---------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| P14-T1 | `TASK-366` | Merge scan and replacement into one Fonts tab | panel auto-scans; one table; Apply lives in the same view              |
| P14-T2 | `TASK-367` | Family targets with weight-equivalent styles  | one target family per source family; weights/italics matched per style |
| P14-T3 | `TASK-368` | Compact layout, fixtures, docs and `1.0.14`   | aligned rows, refreshed screenshots, docs and version recorded         |

**Design rules**

- The family is the row. Styles inside a family are listed, not repeated as rows.
- A target family is resolved per source style with `equivalentStyle`
  (`family.ts`): same slant, nearest weight and width, deterministic ties. A family
  that lacks a weight shows the fallback inline (for example `Semi Bold → Regular`).
- Missing families keep inline substitute suggestions and an explicit Skip; they never
  block mapped families.
- Variable targets still bind family/style/weight per family and are reached from the
  row's small `Vars` button, not a mode toggle on every row.
- `ScopeSelector` and the in-file variable editor live under Advanced; the main screen
  is scan → family targets → Apply.

**P14 progress (2026-12-10):** T1–T3 shipped as `1.0.14`. Along the way the desktop
smoke pass fixed four apply bugs: unstyled text was misread as style-linked
(`textStyleId === ''`), overlapping selections produced duplicate plan entries,
main-component writes made inherited instance text look stale, and variable targets
skipped the preload of the face their variables resolve to. The release candidate is
`1.0.14`; the Community listing kit is in [`PUBLISH.md`](PUBLISH.md).

### P15 — Supplied visual refresh and theme switch

The design frames in [`design/`](design/) (`map-fonts.png`, `review-changes.png`) and
the supplied icon (`assets/icon.png`) replace the interim one-screen chrome.

| Task   | Axiom      | Deliverable                                  | Done when                                                              |
| ------ | ---------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| P15-T1 | `TASK-373` | Map fonts / Review changes design and icon    | dark header, pill tabs, family table, variable chips, review screen     |
| P15-T2 | `TASK-374` | Appearance theme switch                       | Auto/Light/Dark in Settings; persists; Auto follows Figma/OS            |
| P15-T3 | `FSW-376`  | Resizable plugin window                       | drag grip + arrow keys; size persisted and restored                     |

**P15 progress (2026-12-11):** both design/theme tasks shipped in the `1.0.14`
candidate, plus a resizable window (`FSW-376`): a bottom-right grip and arrow keys call
`figma.ui.resize`, and the final size is saved in settings and restored on the next run.
`1.0.15` (`FSW-377`) aligns the All modes switch column with a divider and gutter and
clarifies its off state. The light and dark screenshot matrix in [`UI-QA.md`](UI-QA.md)
was regenerated against the new chrome. [`DESIGN-HANDOFF.md`](DESIGN-HANDOFF.md)
documents the Figma MCP connection for exact design context and asset export.

---

## 6. Working agreement

1. Read the Axiom task before starting; `start` it.
2. Write the tests that encode the acceptance checklist first when the task is pure logic.
3. Keep `figma.*` inside the gateway. If a service needs new data, extend `FontGateway`.
4. `done` only after `pnpm typecheck && pnpm test && pnpm build` pass, with a note
   listing files touched and anything deferred.
5. Never silently widen scope: new work becomes a new Axiom task.
