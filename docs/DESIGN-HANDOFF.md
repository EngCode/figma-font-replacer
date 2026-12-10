# Connect Figma to this project

The plugin design lives in Figma. This project is already configured with the **Figma
MCP server**, so the agent can read frames, colors, typography and variables directly
instead of guessing from screenshots.

## 1. Recommended: Figma remote MCP

`opencode.json` in this repo already declares:

```jsonc
{
  "mcp": {
    "servers": {
      "figma": {
        "type": "remote",
        "url": "https://mcp.figma.com/mcp"
      }
    }
  }
}
```

To finish connecting:

1. Open OpenCode and run `/mcps`.
2. Select **figma** and complete the browser sign-in with the Figma account that owns
   the design.
3. Paste a Figma frame link into chat, for example
   “Use the Figma MCP server to read this frame: <link>”.
4. For best results, share the **Map fonts** and **Review changes** frames separately
   rather than the whole page.

The remote server exposes design context and can also write to the canvas on paid
plans. Starter plans include a limited number of calls per month; check the Figma MCP
catalog for the current allowance.

## 2. Fallback: Figma desktop Dev Mode MCP

If the remote server is not available on your account:

1. In Figma desktop, open **Preferences → Enable Dev Mode MCP server**.
2. The server listens on `http://127.0.0.1:3845/mcp`.
3. In `opencode.json`, remove `"disabled": true` from the `figma-desktop` entry (or add
   it to the `figma` entry).
4. Run `/mcps` and connect **figma-desktop**.

The desktop server is local-only and is not needed when the remote server connects.

## 3. Exact image export (icon, thumbnail, carousel)

MCP is best for layout context. For pixel-exact PNGs, use the Figma REST API with a
personal access token:

1. Figma → **Settings → Security → Personal access tokens** → create a read-only token.
2. Put it in a local, git-ignored file (never in chat):

   ```powershell
   "FIGMA_TOKEN=figd_..." | Set-Content .env.local
   ```

3. Copy the file key from a Figma URL:
   `https://www.figma.com/design/<FILE_KEY>/...`
4. Ask the agent to export a frame or node; it can call
   `https://api.figma.com/v1/images/<FILE_KEY>?ids=<NODE_ID>&format=png&scale=2`
   with the token from the environment.

`.env.local` is not committed; add `FIGMA_TOKEN` to your shell environment if you prefer.

## What is already in the repo

| Asset | Path |
| --- | --- |
| Plugin / Community icon (128×128) | `assets/icon.png` |
| Map fonts frame reference | `docs/design/map-fonts.png` |
| Review changes frame reference | `docs/design/review-changes.png` |

The current implementation in `src/ui` follows these frames: dark header, pill tabs,
Map fonts table with `Current font / Layers / Replacement`, variable chips, and the
Review changes screen with stat cards and a mapping card.

## What still needs the Figma file

- Exact color/spacing tokens if they differ from the screenshot samples.
- The 1920×1080 Community thumbnail and optional carousel images.
- Any states not in the two shared frames (empty, error, dark theme).
