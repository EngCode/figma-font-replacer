# Changelog

Version labels follow the patch release map in [`docs/VERSIONS.md`](docs/VERSIONS.md).
`1.0.0` is reserved for the final post-QA release.

## Unreleased — 1.0.0

Prepared for tagging after the Figma desktop QA pass in `docs/QA.md`.

- Final release audit: docs, changelog, version bump and release build.
- Desktop verification of scan, apply/undo, styles, variables and instance policies.

## 0.1.10 — 2026-12-02

- 1k/5k synthetic benchmarks for scan, plan and apply (`pnpm bench`).
- Budgets and reference timings in `docs/PERF.md`.
- Monotonic progress, 5k cancellation and one-undo apply assertions.

## 0.1.9 — 2026-12-02

- Strict instance policies: `skip`, `overrides-only`, `push-to-main`, `all`.
- Direct font-override detection, main-component protection and nested-instance rules.
- Page/component/instance scope selector and grouped apply results.
- Per-node page, component and instance metadata.

## 0.1.8 — 2026-12-02

- Binding-driven font variable discovery: family/style STRING and weight FLOAT.
- Variables tab with a collection × mode matrix and unsupported-variable states.
- Per-mode updates and an explicit all-modes copy.

## 0.1.7 — 2026-12-02

- Local text-style planner/apply that preserves `textStyleId` links.
- Typed remote/library style errors.
- Styles tab with fonts, usage counts, targets and read-only badges.

## 0.1.6 — 2026-12-02

- Deterministic substitute scoring by alias, weight, slant, width and style tokens.
- Missing-font wizard with suggestions, override and an apply gate.
- Persisted ignore list with v1→v2 settings migration.

## 0.1.5 — 2026-12-02

- Gap-free segment resolver with overlap normalisation and exclusions.
- Per-range apply with one undo step.
- Replace-tab segment review with per-range targets, exclusions and coverage totals.

## 0.1.4 — 2026-12-02

- QA matrix and Figma desktop checklist in `docs/QA.md`.
- Release checklist in `docs/RELEASE.md`.
- `pnpm verify` and a clean-clone verification pass.

## 0.1.3 — 2026-12-02

- Deterministic audit text and RFC 4180 CSV export.
- Report tab with clipboard copy and CSV download.
- `exportAudit` router path with zero document writes.

## 0.1.2 — 2026-12-02

- jsdom + Testing Library coverage for plan/apply safety flows.
- Coverage script and published baseline.
- Tests for stale plans, confirmation, rescans and policy wiring.

## 0.1.1 — 2026-12-02

- Stale-plan revalidation (`node-changed` / `node-deleted`).
- Locked and style-linked planning policies.
- Confirmation for file-wide and 25+ change runs.
- Post-apply rescan and plan invalidation on mapping/settings edits.

## 0.1.0 — baseline

- Initial MVP: scan, inventory, pairwise planning, apply with one undo, settings,
  browser harness and CI.
