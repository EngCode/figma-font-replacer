# Release checklist

Use this before tagging a release. The QA evidence lives in [QA.md](QA.md); a tag is
allowed only after the Figma desktop table is complete. The Community listing copy and
assets live in [PUBLISH.md](PUBLISH.md).

## Current readiness

| Gate                        | State                                                              |
| --------------------------- | ------------------------------------------------------------------ |
| Automated suite             | ✅ 290/290 pass                                                     |
| Typecheck / lint / build    | ✅ pass                                                            |
| Browser harness pass        | ✅ Fonts flow, variables, styles, report, 360 px                   |
| Visual QA pass              | ✅ browser matrix regenerated 2026-12-11 for `1.0.14`               |
| 1k/5k benchmark             | ✅ budgets met; see [PERF.md](PERF.md)                             |
| Figma desktop pass          | ✅ owner smoke 2026-12-10 (font + variable apply); itemized table open |
| Supplied design + theme     | ✅ Map/Review screens, icon, Auto/Light/Dark switch                |
| Community listing kit       | ✅ [PUBLISH.md](PUBLISH.md) (thumbnail still to design)             |
| QA sign-off in `docs/QA.md` | ✅ owner smoke recorded; formal itemized sign-off still open        |

Current `package.json` version: **1.0.14**, released on 2026-12-11. The Figma Community
submission is the remaining listing step.

## 1. Preflight

- [ ] `main` is clean and matches `origin/main`.
- [ ] CI is green on the commit to tag.
- [ ] `docs/QA.md` has a completed Figma desktop table with version, date and tester,
      or an explicit owner approval is recorded there.
- [ ] `docs/UI-QA.md` screenshots are regenerated from the release commit.
- [ ] No open `in_progress` Axiom task for this release scope.

## 2. Version check

The patch series is documented in [VERSIONS.md](VERSIONS.md); `1.0.0` is the stable
baseline and `1.0.14` is the current release candidate.

- [ ] Confirm `version` in `package.json` matches the tag you intend to push.
- [ ] Update the README status line and roadmap if the feature set changed.
- [ ] Update the matching changelog entry with the QA date.
- [ ] Commit with a `chore: release vX.Y.Z` message and push.

## 3. Verification

Run from a clean checkout of the pushed commit:

```bash
pnpm install --frozen-lockfile
pnpm verify          # typecheck + test + build
pnpm lint
pnpm bench           # optional: compare timings to docs/PERF.md
```

The release workflow repeats typecheck/test/build. The current suite has 290 tests.

## 4. Manual Figma pass

- [ ] Import the clean-clone `manifest.json` in Figma desktop.
- [ ] Run every row of the desktop table in [QA.md](QA.md).
- [ ] Walk [UI-QA.md](UI-QA.md) at 720×560 and at 360 px in both themes.
- [ ] Verify undo reverts the whole apply run in one step.
- [ ] Verify the CSV opens correctly in a spreadsheet.
- [ ] Record the Figma version, date and result in `docs/QA.md`.

## 5. Publish to the Figma Community

Follow [PUBLISH.md](PUBLISH.md). In short:

- [ ] Icon (128×128), thumbnail (1920×1080) and optional carousel are ready.
- [ ] Name, tagline, description, category and tags are pasted from the kit.
- [ ] Data-security answers match `manifest.json` (`networkAccess: none`).
- [ ] Support contact and license are set.
- [ ] Submission is made from the desktop app with 2FA enabled.

## 6. Tag and publish the GitHub release

The tag must equal `v<package.json version>` exactly.

```bash
git tag v1.0.14
git push origin v1.0.14
```

`release.yml` then:

- verifies the tag against `package.json`;
- runs typecheck, tests and the production build;
- packages `manifest.json` and `dist/` into `font-swap-vX.Y.Z.zip`;
- publishes a GitHub Release with the zip attached.

## 7. Post-release

- [ ] Release workflow is green.
- [ ] Download the release zip and confirm it contains `manifest.json` and `dist/`.
- [ ] Import the extracted `manifest.json` in a clean Figma file and run a scan.
- [ ] Mark the release task done in Axiom with the tag and commit.


## Rollback

If the release is broken:

1. Delete the GitHub Release and the tag.
2. Fix on `main`, re-run this checklist, and tag a new patch version.
3. Never move a published tag; publish a new one instead.
