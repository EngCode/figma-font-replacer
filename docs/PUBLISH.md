# Publish Font Swap to the Figma Community

This is the publishing kit for **Font Swap `1.0.15`** (released 2026-12-11). The code,
build, desktop smoke pass and GitHub release are complete; the Figma Community listing
fields and assets below are the remaining step.

> Figma Community submissions can only be made from the **Figma desktop app**, with
> two-factor authentication enabled on the publishing account.

---

## 1. Listing copy

### Name

```text
Font Swap
```

### Tagline (short, one line)

```text
Find every font in your file and swap families while keeping each weight intact.
```

Alternatives if the modal needs a shorter line:

```text
Swap font families without losing weight, italic or mixed runs.
```

### Description

```text
Font Swap finds every font used in your selection, page or whole file and replaces whole families in one undoable step.

Pick a target family once per source family. Font Swap maps each weight and italic to the closest style the target family offers — Regular stays Regular, Semi Bold stays Semi Bold — and shows any fallback before you apply. Nothing is forced into a single font.

• Scan a selection, page or whole file
• One row per font family, with usage counts and mixed, style-linked and instance signals
• Swap to another family, or bind family/style/weight variables
• Inline substitute suggestions for missing fonts, with Skip
• Mixed-font nodes reviewed run by run
• Update local text styles without breaking links
• Copy or export an audit report (CSV)
• One native undo step for the whole run
• No network access, no telemetry, no font downloads

Before writing, Font Swap re-reads each node and never overwrites text that changed after the scan. Every change is local to the open file.
```

### Category

```text
Design tools
```

### Tags (up to 12 in the classic publish dialog)

```text
fonts, typography, font swap, font replacement, text styles, design system,
variables, missing fonts, font audit, bulk replace
```

---

## 2. Icon (128 × 128)

The Community icon is at [`publish/icon-128x128.png`](publish/icon-128x128.png) — a copy
of [`assets/icon.png`](../assets/icon.png), the dark rounded square with a white `A`, blue
`a` and a blue swap arrow. It is also the in-plugin header mark.

Upload the 128 × 128 PNG as-is. Check it at 24 px before submitting: the two letterforms
and the arrow should still read. Keep the 12 px safe margin (inside 104 × 104).

---

## 3. Thumbnail and carousel (1920 × 1080)

The generated assets are in [`publish/`](publish/). All are **1920 × 1080 PNG** with
96 px safe margins, captured from the `1.0.15` build.

| Asset                  | File                                                              | Use                    |
| ---------------------- | ----------------------------------------------------------------- | ---------------------- |
| Thumbnail / cover      | [`publish/thumbnail-1920x1080.png`](publish/thumbnail-1920x1080.png) | Main Community image   |
| 1. Map fonts           | [`publish/01-map-fonts-1920x1080.png`](publish/01-map-fonts-1920x1080.png) | Carousel         |
| 2. Review changes      | [`publish/02-review-changes-1920x1080.png`](publish/02-review-changes-1920x1080.png) | Carousel |
| 3. Variables           | [`publish/03-variables-1920x1080.png`](publish/03-variables-1920x1080.png) | Carousel       |
| 4. Text styles         | [`publish/04-text-styles-1920x1080.png`](publish/04-text-styles-1920x1080.png) | Carousel     |
| 5. Report              | [`publish/05-report-1920x1080.png`](publish/05-report-1920x1080.png) | Carousel           |
| 6. Settings            | [`publish/06-settings-1920x1080.png`](publish/06-settings-1920x1080.png) | Carousel         |
| 7. Dark mode           | [`publish/07-dark-1920x1080.png`](publish/07-dark-1920x1080.png) | Carousel             |

The cover uses the ink stage with the headline **“Swap fonts by family. Keep every
weight.”** and the Map fonts panel. The carousel pairs a short headline with the live
screen for that feature. Do not include mockups of features that are not in the build.

### Regenerate

The generator is `scripts/publish.html`; the dev server exposes it at `/publish`:

```bash
pnpm build
pnpm dev:ui
# open http://127.0.0.1:5175/publish?shot=cover
```

`shot` is one of `cover`, `map`, `review`, `variables`, `styles`, `report`, `settings`,
`dark`. The page waits for the live UI and sets `data-ready`; capture at 1920 × 1080. The
design frames used for the implementation are in [`design/`](design/), and
[`DESIGN-HANDOFF.md`](DESIGN-HANDOFF.md) explains how to connect Figma for exact exports.

---

## 4. Data-security answers

The manifest requests **no network access** (`"allowedDomains": ["none"]`) and the plugin
ships no analytics.

| Question (wording varies)            | Answer                                                        |
| ------------------------------------ | ------------------------------------------------------------- |
| Network access                       | None                                                          |
| Collects or transmits user data      | No                                                            |
| Third-party services / accounts      | None                                                          |
| Reads file content                   | Locally in the plugin sandbox to scan text nodes and fonts     |
| Stores data                          | Plugin settings only, in `figma.clientStorage` on the user’s machine (scope, policies, ignored fonts, window size) |
| Sends file content anywhere          | No                                                            |
| Font downloads                       | None — only fonts already available to Figma are used          |

Support contact: **replace with a monitored email or help URL before submitting.**

---

## 5. Publish steps

1. Enable two-factor authentication on the Figma account.
2. Run `pnpm build` on the release commit (the UI shows `v1.0.14`).
3. Open the Figma desktop app and a file where the development plugin is available.
4. **Plugins → Manage plugins → Font Swap → Publish**.
5. **Describe your resource**: paste the name, tagline, description and category above.
6. **Choose some images**: upload the icon and thumbnail; add carousel images if wanted.
7. **Data security**: answer as in section 4.
8. **Final details**: choose the publishing profile, support contact, license and
   contributors. MIT is the simplest license for a free plugin; add a `LICENSE` file to
   the repo if you choose it.
9. Submit. The listing shows **In review** until Figma approves it.

Keep the `1.0.14` build frozen while the submission is under review. Publish changes as
a new version after approval.

---

## 6. Pre-submission checklist

- [ ] `pnpm typecheck && pnpm lint && pnpm test && pnpm build` pass (281 tests).
- [ ] `dist/` was built from the commit being submitted; the UI footer shows `v1.0.14`.
- [ ] Desktop smoke pass on a real file: family replacement and variable-family binding
      both apply with no errors.
- [ ] Icon at 128 × 128 (`assets/icon.png`) checked at 24 px.
- [ ] Thumbnail exported at 1920 × 1080 with 96 px margins.
- [ ] Name, tagline, description, category and tags match this document.
- [ ] Data-security answers match the manifest (`networkAccess: none`).
- [ ] Support contact is monitored.
- [ ] License chosen and, if MIT, `LICENSE` committed.
- [ ] No `in_progress` Axiom task for this scope.

---

## 7. After approval

- [ ] Update the Community listing with the final screenshots if the review requests it.
- [ ] Record the listing URL in `README.md` and `docs/QA.md`.
- [ ] Tag `v1.0.14` and let `release.yml` publish the GitHub release zip.
- [ ] Move `TASK-366`–`TASK-368` to done and close the `1.0.14` entry in
      [`VERSIONS.md`](VERSIONS.md).
