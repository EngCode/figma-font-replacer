import { describe, expect, it } from 'vitest';
import { parseLuminance, resolveTheme } from '../src/ui/theme';

describe('theme resolution', () => {
  it('parses hex and rgb colours', () => {
    expect(parseLuminance('#ffffff')).toBeCloseTo(1, 2);
    expect(parseLuminance('#000000')).toBe(0);
    expect(parseLuminance('rgb(255, 255, 255)')).toBeCloseTo(1, 2);
    expect(parseLuminance('not-a-colour')).toBeNull();
  });

  it('prefers Figma background luminance for auto', () => {
    expect(resolveTheme('auto', '#1e1e1e', false)).toBe('dark');
    expect(resolveTheme('auto', '#ffffff', true)).toBe('light');
  });

  it('falls back to the OS preference without a Figma colour', () => {
    expect(resolveTheme('auto', '', true)).toBe('dark');
    expect(resolveTheme('auto', '', false)).toBe('light');
  });

  it('honours an explicit mode', () => {
    expect(resolveTheme('dark', '#ffffff', false)).toBe('dark');
    expect(resolveTheme('light', '#000000', true)).toBe('light');
  });
});
