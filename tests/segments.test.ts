import { describe, expect, it } from 'vitest';
import type { FontRef, Mapping, TextRun } from '../src/shared/contracts';
import { resolveSegments, type SegmentResolution } from '../src/shared/segments';
import { INTER_BOLD, INTER_REGULAR, POPPINS_BOLD } from './helpers';

const ROBOTO: FontRef = { family: 'Roboto Mono', style: 'Regular' };

function run(start: number, end: number, font: FontRef): TextRun {
  return { start, end, font, text: 'x'.repeat(end - start) };
}

function expectCoverage(result: SegmentResolution, characterCount: number): void {
  let cursor = 0;
  for (const segment of result.segments) {
    expect(segment.start).toBe(cursor);
    expect(segment.end).toBeGreaterThan(segment.start);
    expect(segment.end).toBeLessThanOrEqual(characterCount);
    cursor = segment.end;
  }
  expect(cursor).toBe(characterCount);
  expect(result.segments.reduce((total, segment) => total + (segment.end - segment.start), 0)).toBe(
    characterCount,
  );
  expect(result.replaceCharacters + result.skipCharacters).toBe(characterCount);
}

describe('resolveSegments', () => {
  it('returns no segments for empty text', () => {
    const result = resolveSegments({ runs: [], mappings: [], characterCount: 0 });

    expect(result).toEqual({
      characterCount: 0,
      segments: [],
      replacements: [],
      replaceCharacters: 0,
      skipCharacters: 0,
    });
    expectCoverage(result, 0);
  });

  it('resolves a single run', () => {
    const result = resolveSegments({
      runs: [run(0, 7, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 7, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
    ]);
    expect(result.segments[0]?.text).toBe('xxxxxxx');
    expect(result.replacements).toEqual([{ target: POPPINS_BOLD, ranges: [{ start: 0, end: 7 }] }]);
    expectCoverage(result, 7);
  });

  it('resolves a 3+ font node and groups ranges by target', () => {
    const mappings: Mapping[] = [
      { fromKey: 'inter::regular', to: POPPINS_BOLD },
      { fromKey: 'inter::bold', to: INTER_REGULAR },
    ];
    const result = resolveSegments({
      runs: [run(0, 4, INTER_REGULAR), run(4, 9, INTER_BOLD), run(9, 12, ROBOTO)],
      mappings,
      characterCount: 12,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 4, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
      { start: 4, end: 9, font: INTER_BOLD, target: INTER_REGULAR, action: 'replace' },
      { start: 9, end: 12, font: ROBOTO, target: null, action: 'skip', reason: 'no-mapping' },
    ]);
    expect(result.replacements).toEqual([
      { target: POPPINS_BOLD, ranges: [{ start: 0, end: 4 }] },
      { target: INTER_REGULAR, ranges: [{ start: 4, end: 9 }] },
    ]);
    expect(result.replaceCharacters).toBe(9);
    expect(result.skipCharacters).toBe(3);
    expectCoverage(result, 12);
  });

  it('coalesces adjacent runs that resolve to the same target', () => {
    const result = resolveSegments({
      runs: [run(0, 3, INTER_REGULAR), run(3, 6, INTER_BOLD)],
      mappings: [
        { fromKey: 'inter::regular', to: POPPINS_BOLD },
        { fromKey: 'inter::bold', to: POPPINS_BOLD },
      ],
      characterCount: 6,
    });

    expect(result.replacements).toEqual([{ target: POPPINS_BOLD, ranges: [{ start: 0, end: 6 }] }]);
    expectCoverage(result, 6);
  });

  it('normalises overlapping runs so the earlier run wins', () => {
    const result = resolveSegments({
      runs: [run(0, 5, INTER_REGULAR), run(3, 8, INTER_BOLD)],
      mappings: [
        { fromKey: 'inter::regular', to: POPPINS_BOLD },
        { fromKey: 'inter::bold', to: INTER_REGULAR },
      ],
      characterCount: 8,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 5, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
      { start: 5, end: 8, font: INTER_BOLD, target: INTER_REGULAR, action: 'replace' },
    ]);
    expectCoverage(result, 8);
  });

  it('fills gaps and clamps runs to the declared character count', () => {
    const result = resolveSegments({
      runs: [run(2, 5, INTER_REGULAR), run(5, 10, INTER_BOLD)],
      mappings: [],
      characterCount: 8,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 5, font: INTER_REGULAR, target: null, action: 'skip', reason: 'no-mapping' },
      { start: 5, end: 8, font: INTER_BOLD, target: null, action: 'skip', reason: 'no-mapping' },
    ]);
    expectCoverage(result, 8);
  });

  it('overlays and merges user exclusions without gaps', () => {
    const result = resolveSegments({
      runs: [run(0, 10, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      excludedRanges: [
        { start: 2, end: 4 },
        { start: 3, end: 6 },
      ],
      characterCount: 10,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 2, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
      { start: 2, end: 6, font: INTER_REGULAR, target: null, action: 'skip', reason: 'excluded' },
      { start: 6, end: 10, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
    ]);
    expect(result.replacements).toEqual([
      {
        target: POPPINS_BOLD,
        ranges: [
          { start: 0, end: 2 },
          { start: 6, end: 10 },
        ],
      },
    ]);
    expect(result.replaceCharacters).toBe(6);
    expect(result.skipCharacters).toBe(4);
    expectCoverage(result, 10);
  });

  it('handles fully excluded text and out-of-bounds ranges', () => {
    const result = resolveSegments({
      runs: [run(0, 5, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      excludedRanges: [
        { start: -3, end: 2 },
        { start: 4, end: 20 },
      ],
      characterCount: 5,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 2, font: INTER_REGULAR, target: null, action: 'skip', reason: 'excluded' },
      { start: 2, end: 4, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
      { start: 4, end: 5, font: INTER_REGULAR, target: null, action: 'skip', reason: 'excluded' },
    ]);
    expectCoverage(result, 5);
  });

  it('skips already-target and missing-target ranges', () => {
    const result = resolveSegments({
      runs: [run(0, 4, INTER_REGULAR), run(4, 8, INTER_BOLD)],
      mappings: [
        { fromKey: 'inter::regular', to: INTER_REGULAR },
        { fromKey: 'inter::bold', to: POPPINS_BOLD },
      ],
      availableFonts: [INTER_REGULAR, INTER_BOLD],
      characterCount: 8,
    });

    expect(result.segments).toMatchObject([
      {
        start: 0,
        end: 4,
        font: INTER_REGULAR,
        target: INTER_REGULAR,
        action: 'skip',
        reason: 'already-target',
      },
      {
        start: 4,
        end: 8,
        font: INTER_BOLD,
        target: POPPINS_BOLD,
        action: 'skip',
        reason: 'missing-target-font',
      },
    ]);
    expect(result.replacements).toEqual([]);
    expectCoverage(result, 8);
  });

  it('extends the final run when characterCount is larger', () => {
    const result = resolveSegments({
      runs: [run(0, 3, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      characterCount: 5,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 5, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
    ]);
    expectCoverage(result, 5);
  });

  it('applies per-range target overrides', () => {
    const result = resolveSegments({
      runs: [run(0, 3, INTER_REGULAR), run(3, 6, INTER_BOLD)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      overrides: [{ start: 3, end: 6, to: INTER_REGULAR }],
      characterCount: 6,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 3, font: INTER_REGULAR, target: POPPINS_BOLD, action: 'replace' },
      { start: 3, end: 6, font: INTER_BOLD, target: INTER_REGULAR, action: 'replace' },
    ]);
    expect(result.replacements).toEqual([
      { target: POPPINS_BOLD, ranges: [{ start: 0, end: 3 }] },
      { target: INTER_REGULAR, ranges: [{ start: 3, end: 6 }] },
    ]);
    expectCoverage(result, 6);
  });

  it('excludes ranges through an override with a null target', () => {
    const result = resolveSegments({
      runs: [run(0, 6, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      overrides: [{ start: 2, end: 4, to: null }],
      characterCount: 6,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 2, action: 'replace' },
      { start: 2, end: 4, action: 'skip', reason: 'excluded' },
      { start: 4, end: 6, action: 'replace' },
    ]);
    expect(result.replacements).toEqual([
      {
        target: POPPINS_BOLD,
        ranges: [
          { start: 0, end: 2 },
          { start: 4, end: 6 },
        ],
      },
    ]);
    expectCoverage(result, 6);
  });

  it('marks an unavailable source without a mapping as missing-source-font', () => {
    const result = resolveSegments({
      runs: [run(0, 4, INTER_REGULAR)],
      mappings: [],
      availableFonts: [POPPINS_BOLD],
      characterCount: 4,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 4, action: 'skip', reason: 'missing-source-font' },
    ]);
    expectCoverage(result, 4);
  });

  it('marks an ignored source without a mapping', () => {
    const result = resolveSegments({
      runs: [run(0, 4, INTER_REGULAR)],
      mappings: [],
      availableFonts: [POPPINS_BOLD],
      ignoredFontKeys: ['inter::regular'],
      characterCount: 4,
    });

    expect(result.segments).toMatchObject([{ start: 0, end: 4, action: 'skip', reason: 'ignored' }]);
    expectCoverage(result, 4);
  });

  it('never uses an ignored target', () => {
    const result = resolveSegments({
      runs: [run(0, 4, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      availableFonts: [POPPINS_BOLD],
      ignoredFontKeys: ['poppins::bold'],
      characterCount: 4,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 4, action: 'skip', reason: 'missing-target-font' },
    ]);
    expect(result.replacements).toEqual([]);
    expectCoverage(result, 4);
  });

  it('lets an explicit exclusion win over a target override', () => {
    const result = resolveSegments({
      runs: [run(0, 6, INTER_REGULAR)],
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      excludedRanges: [{ start: 3, end: 5 }],
      overrides: [{ start: 3, end: 5, to: INTER_BOLD }],
      characterCount: 6,
    });

    expect(result.segments).toMatchObject([
      { start: 0, end: 3, action: 'replace' },
      { start: 3, end: 5, action: 'skip', reason: 'excluded' },
      { start: 5, end: 6, action: 'replace' },
    ]);
    expectCoverage(result, 6);
  });
});
