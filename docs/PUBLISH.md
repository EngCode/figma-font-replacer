# Publish Font Swap to the Figma Community

This is the publishing kit for **Font Swap `1.0.14`** (release candidate). It holds the
listing copy, the icon and thumbnail brief, the data-security answers and the submission
checklist. The code, build and desktop smoke pass are complete; only the assets and the
listing fields below need to be filled in the Figma publish dialog.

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

The icon is supplied at [`assets/icon.png`](../assets/icon.png) — the dark rounded square
with a white `A`, blue `a` and a blue swap arrow. It is already the in-plugin header
mark. Export a 256 px copy for the repo if you want a retina source; the Community icon
itself must be **128 × 128**.

Before uploading, shrink it to 24 px and check that the two letterforms and the arrow
still read. Keep the safe margin at 12 px (inside 104 × 104). Do not add labels or a
second background colour.

---

## 3. Thumbnail and carousel (1920 × 1080)

Figma recommends a **1920 × 1080 px** thumbnail (PNG or JPG). Keep 96 px safe margins.

### Thumbnail

- Left/top: headline **“Swap fonts by family.”** with the subline
  **“Keep every weight. One undo step.”**
- Right/bottom: the light Map fonts screen from
  [`screenshots/fonts-light.jpg`](screenshots/fonts-light.jpg), cropped to the family
  table and a mapped row.
- Small footer: `Font Swap · Figma plugin` + `No network access`.
- Use the ink header (`#172A38`) and light content palette; one blue accent. Text must
  stay readable at 400 px wide.

### Carousel (optional, up to 9)

Use the existing evidence images as a truthful sequence:

1. `screenshots/fonts-light.jpg` — Map fonts
2. `screenshots/review-light.jpg` — Review changes
3. `screenshots/fonts-dark.jpg` — dark theme
4. `screenshots/styles-light.jpg` — text-style updates
5. `screenshots/report-light.jpg` — audit report
6. `screenshots/fixture-360-long-names.jpg` — 360 px layout

Do not include mockups of features that are not in the build. The design frames used for
the implementation are in [`design/`](design/), and [`DESIGN-HANDOFF.md`](DESIGN-HANDOFF.md)
explains how to connect Figma for exact exports.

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
