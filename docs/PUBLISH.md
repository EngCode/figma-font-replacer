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

## 2. Icon brief (128 × 128)

Figma recommends a **128 × 128 px** icon. Export at 256 px and downscale so it stays
sharp in the plugin menu and Community grid.

### What it needs to say

- “Type / letters” + “swap”. Two ideas, one mark.
- Readable at 24 px in the Figma plugin menu.
- Belongs next to Figma’s own UI without imitating the Figma logo.

### Recommended direction (pick one)

1. **Two A’s, one arrow.** Two overlapping letterforms — a grey `A` and a blue `a` —
   with a single curved swap arrow between them. Simple, literal, works at 24 px.
2. **Aa monogram.** Rounded square, deep ink `#1E1E1E` or brand blue `#0A74C4`, white
   `Aa`, and a thin diagonal swap arrow cutting through the counter of the `A`.
3. **Family cards.** Two small stacked “cards” labelled by weight (`Regular`, `Bold`)
   with an arrow turning one into the other. Better at 128 px than at 16 px; use only
   if the shapes stay bold.

### Specs

| Item        | Value                                                        |
| ----------- | ------------------------------------------------------------ |
| Canvas      | 128 × 128 px (export 256 → 128)                              |
| Safe area   | keep the mark inside 104 × 104 px, 12 px margin              |
| Corner      | full-bleed square or 24 px rounded square                    |
| Background  | brand blue `#0A74C4` or ink `#1E1E1E`; one background only   |
| Foreground  | white `#FFFFFF` with one accent (`#8CD0FF` or `#FFD66B`)     |
| Stroke      | nothing thinner than 8 px at 128 px                          |
| File        | PNG, no transparency gaps, sRGB                              |

Avoid tiny labels, multiple colors, gradients behind small type, and anything that looks
like the Figma logo, FigJam, or a specific type foundry’s trademark.

---

## 3. Thumbnail and carousel (1920 × 1080)

Figma recommends a **1920 × 1080 px** thumbnail (PNG or JPG). Keep 96 px safe margins.

### Thumbnail

- Left/top: headline **“Swap fonts by family.”** with the subline
  **“Keep every weight. One undo step.”**
- Right/bottom: the light Fonts panel from
  [`screenshots/fonts-light.jpg`](screenshots/fonts-light.jpg), cropped to the family
  table and the `Inter → Poppins` mapping.
- Small footer: `Font Swap · Figma plugin` + `No network access`.
- Use the Figma light UI palette; one blue accent. Text must stay readable at 400 px wide.

### Carousel (optional, up to 9)

Use the existing evidence images as a truthful sequence:

1. `screenshots/fonts-light.jpg` — scan → family targets → apply
2. `screenshots/fonts-dark.jpg` — dark theme
3. `screenshots/styles-light.jpg` — text-style updates
4. `screenshots/report-light.jpg` — audit report
5. `screenshots/fixture-360-long-names.jpg` — 360 px layout

Do not include mockups of features that are not in the build.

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
- [ ] Icon exported at 128 × 128 and checked at 24 px.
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
