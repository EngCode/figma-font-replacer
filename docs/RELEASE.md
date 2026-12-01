# Release checklist

Use this before tagging a release. The QA evidence lives in [QA.md](QA.md); a tag is
allowed only after the Figma desktop table is complete.

## Current readiness

| Gate                        | State                                                 |
| --------------------------- | ----------------------------------------------------- |
| Automated suite             | ✅ 216/216 pass                                       |
| Typecheck / lint / build    | ✅ pass                                               |
| Clean clone (`pnpm verify`) | ✅ on `dd50548`; rerun after the P6/P7 push           |
| Browser harness pass        | ✅ scan, plan, mixed segments, apply, report copy/CSV |
| Figma desktop pass          | ⏳ pending (Figma 126.11.11)                          |
| QA sign-off in `docs/QA.md` | ⏳ pending                                            |

Do **not** tag `v0.2.0` until the two pending gates are checked.

## 1. Preflight

- [ ] `main` is clean and matches `origin/main`.
- [ ] CI is green on the commit to tag.
- [ ] `docs/QA.md` has a completed Figma desktop table with version, date and tester.
- [ ] No open `in_progress` Axiom task for this release scope.

## 2. Version bump

- [ ] Update `version` in `package.json` (the manifest has no version field).
- [ ] Update the README status line and roadmap if the feature set changed.
- [ ] Update `CHANGELOG.md` if the file exists.
- [ ] Commit with a `chore: release vX.Y.Z` message and push.

## 3. Verification

Run from a clean checkout of the pushed commit:

```bash
pnpm install --frozen-lockfile
pnpm verify          # typecheck + test + build
pnpm lint
pnpm bench           # optional: compare timings to docs/PERF.md
```

The release workflow repeats typecheck/test/build. A local clean-clone run on
2026-12-01 (`dd50548`) passed install, typecheck, 121 tests and the production build.
The current suite has 216 tests; rerun `pnpm verify` from a clean clone after the
P6/P7/P8 push.

## 4. Manual Figma import

- [ ] Import the clean-clone `manifest.json` in Figma desktop.
- [ ] Run every row of the desktop table in [QA.md](QA.md).
- [ ] Verify undo reverts the whole apply run in one step.
- [ ] Verify the CSV opens correctly in a spreadsheet.
- [ ] Record the Figma version, date and result in `docs/QA.md`.

## 5. Tag and publish

The tag must equal `v<package.json version>` exactly.

```bash
git tag v0.2.0
git push origin v0.2.0
```

`release.yml` then:

- verifies the tag against `package.json`;
- runs typecheck, tests and the production build;
- packages `manifest.json` and `dist/` into `font-swap-vX.Y.Z.zip`;
- publishes a GitHub Release with the zip attached.

## 6. Post-release

- [ ] Release workflow is green.
- [ ] Download the release zip and confirm it contains `manifest.json` and `dist/`.
- [ ] Import the extracted `manifest.json` in a clean Figma file and run a scan.
- [ ] Mark the release task done in Axiom with the tag and commit.

## Rollback

If the release is broken:

1. Delete the GitHub Release and the tag.
2. Fix on `main`, re-run this checklist, and tag a new patch version.
3. Never move a published tag; publish a new one instead.
