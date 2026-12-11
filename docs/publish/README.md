# Figma Community listing assets

Generated from the `1.0.15` build on 2026-12-11. All carousel/thumbnail files are
**1920 × 1080 PNG**; the icon is **128 × 128 PNG**.

## Upload order

1. **Icon:** `icon-128x128.png`
2. **Thumbnail / cover:** `thumbnail-1920x1080.png`
3. **Carousel** (optional, in this order):
   - `01-map-fonts-1920x1080.png`
   - `02-review-changes-1920x1080.png`
   - `03-variables-1920x1080.png`
   - `04-text-styles-1920x1080.png`
   - `05-report-1920x1080.png`
   - `06-settings-1920x1080.png`
   - `07-dark-1920x1080.png`

The listing name, tagline, description, category, tags and data-security answers are in
[`../PUBLISH.md`](../PUBLISH.md).

## Regenerate

```bash
pnpm build
pnpm dev:ui
# http://127.0.0.1:5175/publish?shot=cover
```

Shots: `cover`, `map`, `review`, `variables`, `styles`, `report`, `settings`, `dark`.
The page drives the live UI, waits for the `data-ready` attribute, and is designed for a
1920 × 1080 capture.
