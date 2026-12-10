import type { ThemeMode } from '../shared/contracts';

export type ResolvedTheme = 'light' | 'dark';

/** Relative luminance (0–1) of a hex or rgb() colour, or null when unknown. */
export function parseLuminance(value: string): number | null {
  const text = value.trim();
  const hex = text.match(/^#([0-9a-f]{6})$/i);
  if (hex?.[1]) {
    const number = parseInt(hex[1], 16);
    const red = (number >> 16) & 255;
    const green = (number >> 8) & 255;
    const blue = number & 255;
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  }
  const rgb = text.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb?.[1] && rgb[2] && rgb[3]) {
    const red = Number(rgb[1]);
    const green = Number(rgb[2]);
    const blue = Number(rgb[3]);
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  }
  return null;
}

/**
 * Resolves a theme mode. `auto` prefers Figma's injected background colour (the
 * plugin passes `themeColors: true`) and falls back to the OS preference in the
 * browser harness.
 */
export function resolveTheme(
  mode: ThemeMode,
  figmaBackground: string,
  prefersDark: boolean,
): ResolvedTheme {
  if (mode === 'light' || mode === 'dark') return mode;
  const luminance = parseLuminance(figmaBackground);
  if (luminance !== null) return luminance < 0.45 ? 'dark' : 'light';
  return prefersDark ? 'dark' : 'light';
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const root = document.documentElement;
  const figmaBackground = getComputedStyle(root).getPropertyValue('--figma-color-bg');
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const resolved = resolveTheme(mode, figmaBackground, prefersDark);
  root.dataset.theme = resolved;
  return resolved;
}
