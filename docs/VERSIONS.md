# Patch release map

`v1.0.0` is the stable baseline and stays as-is. Post-baseline work is numbered from
`v1.0.1` upward; `v1.0.15` was released on 2026-12-11. Future work continues within the
`1.x` line up to `v1.9.15`.

| Version  | Axiom tasks         | Scope                                                                 | Commit(s)                                  | State               |
| -------- | ------------------- | --------------------------------------------------------------------- | ------------------------------------------ | ------------------- |
| `1.0.0`  | baseline            | Stable MVP core                                                       | `790b960`                                  | stable baseline     |
| `1.0.1`  | `FSW-252`           | Safety: stale-plan guard, locked/style policies, confirmation, rescan | `9e75e02`                                  | released in 1.0.11  |
| `1.0.2`  | `FSW-253`           | UI safety tests, jsdom tooling, coverage baseline                     | `6219585`                                  | released in 1.0.11  |
| `1.0.3`  | `FSW-235`           | Audit report model, clipboard, RFC 4180 CSV                           | `dd50548`                                  | released in 1.0.11  |
| `1.0.4`  | `FSW-236`           | QA matrix, release checklist, docs sync                               | `293efa0`                                  | released in 1.0.11  |
| `1.0.5`  | `FSW-237`–`FSW-239` | Segment resolver, range apply, segment review UI                      | `219b0f5`, `fe0f162`, `a1710f1`            | released in 1.0.11  |
| `1.0.6`  | `FSW-240`–`FSW-242` | Substitute scorer, missing-font wizard, ignore list                   | `75aac07`, `56ebe98`, `e37c468`            | released in 1.0.11  |
| `1.0.7`  | `FSW-243`–`FSW-244` | Local style planner/apply and Styles tab                              | `bf3ea2e`, `a64f040`                       | released in 1.0.11  |
| `1.0.8`  | `FSW-245`–`FSW-246` | Binding-driven variables and Variables tab                            | `f6b2835`, `0902e6a`                       | released in 1.0.11  |
| `1.0.9`  | `FSW-247`–`FSW-248` | Instance policies, scope selector, grouped results                    | `4ef5c2c`, `16ec121`                       | released in 1.0.11  |
| `1.0.10` | `FSW-249`           | 1k/5k benchmark and performance budgets                               | `455572a`                                  | released in 1.0.11  |
| `1.0.11` | `FSW-250`           | v1.0 docs, changelog, release build, desktop QA                       | `441a7b9`                                  | released 2026-12-02 |
| `1.0.12` | `FSW-259`-`FSW-262` | Searchable font-family select and UI improvements                     | `e1dbfa3`, `b7d6608`, `0081e1b`, `44e5749` | QA pending          |
| `1.0.13` | `FSW-316`-`FSW-319` | One-click apply, variable targets, unified Replace flow               | `2e34b76`, `64a0cf3`, `5d1c150`, `2162b3c`, `785cdcb`, `77a200f`, `64bf3f9`, `9c6c9b2` | shipped locally     |
| `1.0.14` | `TASK-366`-`TASK-368`, `TASK-373`-`TASK-374`, `FSW-376` | One-screen Fonts flow, supplied design refresh, theme switch, resizable window | `e9feb1c`, `ba67d55`, `11a9bab`, `f271227`, `281e313`, `d4b52da`, `7de8a91`, `6273b1b`, `6e185b4`, `b909caa`, `feef614`, `262e752` | released 2026-12-11   |
| `1.0.15` | `FSW-377` | Align the All modes switch column and clarify its off state | `b26e38c`, `befbc33` | released 2026-12-11   |

## Future numbering

- Bug fixes and small hardening: `1.0.12`, `1.0.13`, … .
- A new feature batch may bump the minor: `1.1.0`, `1.2.0`, … .
- The planned ceiling for this line is `v1.9.15`; `v2.0.0` requires an explicit decision.
- Tags must equal `v<package.json version>`; do not tag a version with a mismatched
  package version.

## Release rule

`1.0.0` remains the stable baseline. `1.0.15` was released on 2026-12-11. The Figma
Community submission is the remaining listing step; use
[`PUBLISH.md`](PUBLISH.md) and the checklist in [`RELEASE.md`](RELEASE.md).
