import { describe, expect, it } from 'vitest';
import type { FontRef } from '../src/shared/contracts';
import {
  DEFAULT_FAMILY_ALIASES,
  normalizeFamily,
  rankSubstitutes,
  scoreSubstitute,
} from '../src/shared/substitute';

function font(family: string, style: string): FontRef {
  return { family, style };
}

const INTER_LIGHT = font('Inter', 'Light');
const INTER_REGULAR = font('Inter', 'Regular');
const INTER_BOLD = font('Inter', 'Bold');
const INTER_ITALIC = font('Inter', 'Italic');
const INTER_OBLIQUE = font('Inter', 'Oblique');

describe('rankSubstitutes', () => {
  const cases: Array<{ name: string; missing: FontRef; candidates: FontRef[]; expected: FontRef }> = [
    {
      name: 'exact weight',
      missing: INTER_LIGHT,
      candidates: [INTER_BOLD, INTER_REGULAR, INTER_LIGHT],
      expected: INTER_LIGHT,
    },
    {
      name: 'exact italic',
      missing: INTER_ITALIC,
      candidates: [INTER_REGULAR, INTER_OBLIQUE, INTER_ITALIC],
      expected: INTER_ITALIC,
    },
    {
      name: 'italic over upright',
      missing: INTER_ITALIC,
      candidates: [INTER_REGULAR, INTER_OBLIQUE],
      expected: INTER_OBLIQUE,
    },
    {
      name: 'exact width',
      missing: font('Inter', 'Condensed Regular'),
      candidates: [
        font('Inter', 'Regular'),
        font('Inter', 'Expanded Regular'),
        font('Inter', 'Condensed Regular'),
      ],
      expected: font('Inter', 'Condensed Regular'),
    },
    {
      name: 'matching style token',
      missing: font('Roboto', 'Mono Regular'),
      candidates: [font('Roboto', 'Text Regular'), font('Roboto', 'Display Mono')],
      expected: font('Roboto', 'Display Mono'),
    },
    {
      name: 'alias before unrelated family',
      missing: font('Helvetica Neue', 'Regular'),
      candidates: [font('Poppins', 'Bold'), font('Roboto', 'Regular'), font('Inter', 'Regular')],
      expected: font('Inter', 'Regular'),
    },
  ];

  it.each(cases)('ranks $name first', ({ missing, candidates, expected }) => {
    expect(rankSubstitutes(missing, candidates)[0]?.font).toEqual(expected);
  });

  it('uses explicit aliases', () => {
    const aliases = { 'Missing Sans': ['Poppins'] };
    const ranked = rankSubstitutes(
      font('Missing Sans', 'Regular'),
      [INTER_REGULAR, font('Poppins', 'Bold')],
      {
        aliases,
      },
    );
    expect(ranked[0]?.font).toEqual(font('Poppins', 'Bold'));
  });

  it('is deterministic regardless of candidate order', () => {
    const missing = font('Helvetica Neue', 'Regular');
    const candidates = [
      font('Poppins', 'Bold'),
      font('Roboto', 'Regular'),
      font('Inter', 'Regular'),
      font('Inter', 'Medium'),
    ];
    const first = rankSubstitutes(missing, candidates);
    const second = rankSubstitutes(missing, [...candidates].reverse());
    expect(second).toEqual(first);
    expect(rankSubstitutes(missing, candidates)).toEqual(first);
  });

  it('deduplicates repeated candidates and respects the limit', () => {
    const missing = font('Helvetica Neue', 'Regular');
    const ranked = rankSubstitutes(missing, [INTER_REGULAR, INTER_REGULAR, font('Roboto', 'Regular')], {
      limit: 1,
    });
    expect(ranked).toHaveLength(1);
    expect(ranked[0]?.font).toEqual(INTER_REGULAR);
  });

  it('never throws on malformed style strings', () => {
    const missing = font('Inter', '');
    const candidates = [
      font('', ''),
      font('Inter', '??? 9999'),
      font('Inter', '   '),
      font('Inter', 'Ultra Super Bold Italic Condensed 1234'),
    ];

    expect(() => scoreSubstitute(missing, candidates[3]!)).not.toThrow();
    const ranked = rankSubstitutes(missing, candidates);
    expect(ranked).toHaveLength(4);
    for (const candidate of ranked) {
      expect(Number.isFinite(candidate.total)).toBe(true);
      expect(candidate.total).toBeGreaterThanOrEqual(0);
      expect(candidate.total).toBeLessThanOrEqual(100);
      const { family, weight, slant, width, style } = candidate.breakdown;
      expect(family + weight + slant + width + style).toBe(candidate.total);
    }
  });

  it('scores an exact match at 100', () => {
    const candidate = scoreSubstitute(INTER_REGULAR, INTER_REGULAR);
    expect(candidate.total).toBe(100);
    expect(candidate.breakdown).toEqual({ family: 50, weight: 30, slant: 10, width: 5, style: 5 });
  });

  it('ships normalised default aliases', () => {
    expect(normalizeFamily('Helvetica Neue')).toBe('helveticaneue');
    expect(DEFAULT_FAMILY_ALIASES.helvetica).toContain('Inter');
  });
});
