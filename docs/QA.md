# QA matrix and MVP sign-off (P5-T4)

**Status:** automated suite and browser harness complete; the Figma desktop pass is
pending.

| Item          | Value                                              |
| ------------- | -------------------------------------------------- |
| QA date       | 2026-12-02 (P5 baseline 2026-12-01)                |
| Commit tested | `dd50548` (P5); current HEAD adds local P6 commits |
| OS            | Windows 10 Pro                                     |
| Node          | 24.19.0                                            |
| pnpm          | 12.15.0                                            |
| Figma desktop | 126.11.11 (installed; manual pass pending)         |
| Harness       | OpenCode in-app Chromium, `127.0.0.1:5175`         |

## Automated baseline

- `pnpm typecheck` â€” pass
- `pnpm test` â€” 151/151 pass in 13 files
- `pnpm build` â€” pass
- `pnpm lint` â€” pass
- `pnpm coverage` â€” 83.78% statements / 82.72% branches / 84.14% functions
- Clean clone â€” `dd50548` passed on 2026-12-01; rerun after the P6 push

## Smoke matrix

`âœ…` = passed, `â€”` = not applicable, `â³` = pending on Figma desktop.

| Check                | Expected                                                   | Automated evidence                                           | Browser harness                                             | Figma desktop |
| -------------------- | ---------------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------- | ------------- |
| Selection scan       | Only selected subtree; counts match                        | `inventory.test`, `fakeGateway.test`                         | âœ… 1 selected Â· 7 nodes Â· 4 fonts Â· 1 mixed             | â³            |
| Page scan            | Every text node on the page                                | `inventory.test`, `router.test`                              | âœ… 7 fonts Â· 1 mixed Â· 1 missing                         | â³            |
| File scan            | All pages; no cross-page writes                            | `fakeGateway.test`, `inventory.test`                         | âœ… same fixture as page (single-page file)                 | â³            |
| Single-font replace  | Whole-node rewrite, one undo step                          | `planner`, `apply`, `router`, `ui/replacePanel`              | âœ… applied 1 node, inventory rescanned                     | â³            |
| Mixed-font node      | Per-range review, targets and exclusions; one undo step    | `planner`, `segments`, `apply`, `router`, `ui/segmentReview` | âœ… Hero body reviewed and resolved; exclusion round-trip   | â³            |
| Missing font         | Detected, reported, never a target                         | `aggregate.test`, `planner.test`, `inventory.test`           | âœ… `1 missing` chip; report lists `missing sans::regular`  | â³            |
| Locked node          | Skipped by the planner; no gateway failure                 | `planner.test`, `apply.test`                                 | âœ… report shows `locked` for CTA label                     | â³            |
| Instance text        | Skipped by default; `all` includes it                      | `planner.test`, `router.test`, `ui/policy`                   | Fixture shows `instance-main`; policy path covered by tests | â³            |
| Style-linked text    | Skipped by default; `replace` is explicit                  | `planner.test`, `router.test`, `ui/policy`                   | Fixture shows `style-linked`; policy path covered by tests  | â³            |
| Empty text           | Skipped, no empty font list                                | `planner.test`                                               | â€”                                                         | â³            |
| Stale plan           | `node-changed` / `node-deleted`, zero writes               | `apply.test`                                                 | â€”                                                         | â³            |
| Apply confirmation   | File scope and >25 changes never auto-apply                | `ui/replacePanel`                                            | â€”                                                         | â³            |
| Report text          | Deterministic, no `generatedAt`                            | `report.test`, `router.test`                                 | âœ… copied to clipboard                                     | â³            |
| Report CSV           | RFC 4180, quoted commas/quotes/newlines, unicode           | `report.test` snapshot                                       | âœ… downloaded 548-byte CSV and inspected quoting           | â³            |
| Report after apply   | Audit survives the post-apply rescan                       | `ui/replacePanel`                                            | âœ… report still rendered after apply                       | â³            |
| Settings persistence | Validated merge, clamps, corrupt payloads ignored          | `router.test`, `fakeGateway.test`                            | In-memory only; reload resets the harness                   | â³            |
| Undo grouping        | All writes before one `commitUndo`                         | `apply.test`                                                 | Harness `FakeGateway` records labels but cannot undo        | â³            |
| Large file           | Chunked scan, progress, cancel; 1k/5k budgets in P11       | `inventory.test`                                             | â€”                                                         | â³            |
| Clean clone          | `pnpm install && pnpm verify` green from the pushed commit | recorded below                                               | â€”                                                         | â€”           |

## P6 addendum (2026-12-02, local commits)

| Check                          | Result                                                                  |
| ------------------------------ | ----------------------------------------------------------------------- |
| Mixed plan (same target)       | âœ… Hero body replaced as ranges; 2 changes, 0 failures, one undo       |
| Per-range targets              | âœ… Hero body previewed as 2 targets in the browser harness             |
| Exclude a segment              | âœ… 0â€“14 excluded â†’ 13/27 chars replace; replan updated totals      |
| Re-include and apply           | âœ… 27/27 restored; applied 2 changes; report shows `replace Hero body` |
| Keyboard / accessible controls | âœ… native checkbox + combobox; labels unique per range                 |

## Figma desktop pass (required before tagging)

Run from a clean clone and record the Figma version, date and result for each row.

| Check                | Steps                                                                                     | Result |
| -------------------- | ----------------------------------------------------------------------------------------- | ------ |
| Import plugin        | Import the clean-clone `manifest.json`; run **Font Swap**                                 | â³     |
| Scan scopes          | Scan selection, page and file; confirm counts and progress                                | â³     |
| Single replacement   | Preview, apply one node; confirm the text uses the target font                            | â³     |
| Undo                 | Press Ctrl/Cmd+Z once; confirm the whole run reverts                                      | â³     |
| Locked node          | Confirm it is skipped by the plan and untouched after apply                               | â³     |
| Style-linked node    | Default skip; enable **Replace** and confirm a local override appears                     | â³     |
| Instance text        | Default skip; set **Include all instance text** and confirm the override changes          | â³     |
| Missing font         | Confirm it is reported and cannot be chosen as a target                                   | â³     |
| Mixed node           | Confirm it is listed with its runs and skipped by the plan                                | â³     |
| Report copy          | Copy the text report and paste into a text editor                                         | â³     |
| Report CSV           | Download the CSV and open it in a spreadsheet; check quoted fields                        | â³     |
| Settings persistence | Reload the plugin and confirm scope, mappings and policies persist                        | â³     |
| Large file           | Scan a 1k+ node file; confirm responsiveness and cancel works                             | â³     |
| Error surfaces       | Disconnect/rename a node between preview and apply; confirm `node-changed`/`node-deleted` | â³     |

Fill in before the release tag:

| Field                 | Value |
| --------------------- | ----- |
| Figma desktop version |       |
| QA date               |       |
| Tester                |       |
| Result                |       |
| Notes                 |       |

## Known issues recorded during QA

- **Scope chip shows document-wide text count.** In selection scope the harness showed
  `7 text nodes` (the document total) while the scan listed 4 fonts from the selection.
  The scan results are correct; the chip uses `DocumentInfo.textNodeCount`. Tracked as
  `FSW-254`.
- **File scope uses the current page name** in scan metadata until the per-page audit
  work lands.
- **`overrides-only` instance policy** is disabled in the UI until P10.
- The browser harness cannot verify native Figma undo; that requires the desktop pass.

## Sign-off

The MVP may be tagged only after the Figma desktop table is complete and the
[release checklist](RELEASE.md) has been reviewed.
