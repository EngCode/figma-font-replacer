# Patch release map

Version labels are assigned by task group. `0.1.0` is the original MVP baseline;
each related group is a patch release. `1.0.0` is reserved for the final release after
the Figma desktop QA pass and is not tagged yet.

| Version  | Axiom tasks         | Scope                                                                 | Commit(s)                       | State              |
| -------- | ------------------- | --------------------------------------------------------------------- | ------------------------------- | ------------------ |
| `0.1.0`  | baseline            | Original MVP core                                                     | `790b960` and earlier           | shipped            |
| `0.1.1`  | `FSW-252`           | Safety: stale-plan guard, locked/style policies, confirmation, rescan | `9e75e02`                       | pushed; QA pending |
| `0.1.2`  | `FSW-253`           | UI safety tests, jsdom tooling, coverage baseline                     | `6219585`                       | pushed; QA pending |
| `0.1.3`  | `FSW-235`           | Audit report model, clipboard, RFC 4180 CSV                           | `dd50548`                       | pushed; QA pending |
| `0.1.4`  | `FSW-236`           | QA matrix, release checklist, docs sync                               | `293efa0`                       | pushed; QA pending |
| `0.1.5`  | `FSW-237`–`FSW-239` | Segment resolver, range apply, segment review UI                      | `219b0f5`, `fe0f162`, `a1710f1` | local; QA pending  |
| `0.1.6`  | `FSW-240`–`FSW-242` | Substitute scorer, missing-font wizard, ignore list                   | `75aac07`, `56ebe98`, `e37c468` | local; QA pending  |
| `0.1.7`  | `FSW-243`–`FSW-244` | Local style planner/apply and Styles tab                              | `bf3ea2e`, `a64f040`            | local; QA pending  |
| `0.1.8`  | `FSW-245`–`FSW-246` | Binding-driven variables and Variables tab                            | `f6b2835`, `0902e6a`            | local; QA pending  |
| `0.1.9`  | `FSW-247`–`FSW-248` | Instance policies, scope selector, grouped results                    | `4ef5c2c`, `16ec121`            | local; QA pending  |
| `0.1.10` | `FSW-249`           | 1k/5k benchmark and performance budgets                               | `455572a`                       | local; QA pending  |
| `1.0.0`  | `FSW-250`           | v1.0 docs, changelog, release build, desktop QA, tag                  | pending                         | not tagged         |

## Release rules

1. `package.json` currently reports the latest patch, `0.1.10`.
2. Each tag must equal `v<package.json version>`; do not tag a patch with a mismatched
   package version.
3. After the Figma desktop pass in `docs/QA.md`, bump `package.json` to `1.0.0`, update
   `CHANGELOG.md`, and run the release checklist.
4. Tags are created only after QA sign-off; the local commits in this map are not
   pushed yet.
