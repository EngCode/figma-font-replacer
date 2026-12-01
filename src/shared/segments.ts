import type { FontKey, FontRef, Mapping, RangePlan, TextRun } from './contracts';
import { makeFontKey } from './fontKey';

/**
 * Pure per-range resolution for mixed-font nodes (P6-T1).
 *
 * The service turns Figma text segments (or any contiguous runs) into one
 * resolution per character range. Output segments always cover `0..characterCount`
 * exactly once, in order, with no gaps or overlaps.
 */

export type SegmentSkipReason = 'excluded' | 'no-mapping' | 'already-target' | 'missing-target-font';

export interface ResolvedSegment {
  start: number;
  end: number;
  /** Source font for the range, after overlap normalisation. */
  font: FontRef;
  /** Intended target when the segment resolves to a replacement or a skipped target. */
  target: FontRef | null;
  action: 'replace' | 'skip';
  reason?: SegmentSkipReason;
}

export interface SegmentTargetRanges {
  target: FontRef;
  /** Adjacent ranges with this target, sorted and coalesced. */
  ranges: RangePlan[];
}

export interface SegmentResolution {
  characterCount: number;
  segments: ResolvedSegment[];
  /** Ranges grouped by target so a per-range apply can batch same-target writes. */
  replacements: SegmentTargetRanges[];
  replaceCharacters: number;
  skipCharacters: number;
}

export interface ResolveSegmentsInput {
  runs: TextRun[];
  mappings: Mapping[];
  /** Full text length. Defaults to the furthest run end. */
  characterCount?: number;
  /** Character ranges the user excluded; overlaps are merged before use. */
  excludedRanges?: RangePlan[];
  /** When present, targets outside this list are skipped as missing. */
  availableFonts?: FontRef[];
}

interface FontRun {
  start: number;
  end: number;
  font: FontRef;
}

function finiteInt(value: number): boolean {
  return Number.isFinite(value);
}

function sortRuns(runs: TextRun[]): TextRun[] {
  return [...runs].sort((a, b) => (a.start === b.start ? a.end - b.end : a.start - b.start));
}

/**
 * Clamps, sorts and merges overlapping runs into a gap-free source map.
 * The earlier run wins an overlap; a gap is attributed to the preceding run
 * (or the following run when the gap is before the first run).
 */
function normalizeRuns(runs: TextRun[], limit: number): FontRun[] {
  const out: FontRun[] = [];
  let cursor = 0;

  for (const run of sortRuns(runs)) {
    if (!finiteInt(run.start) || !finiteInt(run.end)) continue;
    const rawStart = Math.max(0, Math.floor(run.start));
    const rawEnd = Math.min(limit, Math.ceil(run.end));
    if (rawEnd <= 0 || rawStart >= limit) continue;

    const start = Math.max(cursor, rawStart);
    const end = Math.min(limit, rawEnd);
    if (end <= start) continue;

    if (start > cursor) {
      if (out.length > 0) {
        out[out.length - 1]!.end = start;
      } else {
        out.push({ start: 0, end: start, font: run.font });
      }
    }

    const last = out.at(-1);
    if (last && last.end === start && makeFontKey(last.font) === makeFontKey(run.font)) {
      last.end = end;
    } else {
      out.push({ start, end, font: run.font });
    }
    cursor = end;
  }

  if (out.length > 0 && cursor < limit) out[out.length - 1]!.end = limit;
  return out;
}

function normalizeExclusions(ranges: RangePlan[], limit: number): RangePlan[] {
  const clipped = ranges
    .filter((range) => finiteInt(range.start) && finiteInt(range.end))
    .map((range) => ({
      start: Math.max(0, Math.min(limit, Math.floor(range.start))),
      end: Math.max(0, Math.min(limit, Math.ceil(range.end))),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => (a.start === b.start ? a.end - b.end : a.start - b.start));

  const merged: RangePlan[] = [];
  for (const range of clipped) {
    const last = merged.at(-1);
    if (last && range.start <= last.end) {
      last.end = Math.max(last.end, range.end);
    } else {
      merged.push({ ...range });
    }
  }
  return merged;
}

/** Splits one run around exclusions; excluded pieces stay in the output as skips. */
function splitByExclusions(run: FontRun, exclusions: RangePlan[]): Array<FontRun & { excluded: boolean }> {
  const out: Array<FontRun & { excluded: boolean }> = [];
  let cursor = run.start;

  for (const exclusion of exclusions) {
    if (exclusion.end <= cursor) continue;
    if (exclusion.start >= run.end) break;

    if (exclusion.start > cursor) {
      out.push({ start: cursor, end: exclusion.start, font: run.font, excluded: false });
    }
    const skipStart = Math.max(cursor, exclusion.start);
    const skipEnd = Math.min(run.end, exclusion.end);
    if (skipEnd > skipStart) {
      out.push({ start: skipStart, end: skipEnd, font: run.font, excluded: true });
    }
    cursor = Math.max(cursor, skipEnd);
    if (cursor >= run.end) break;
  }

  if (cursor < run.end) out.push({ start: cursor, end: run.end, font: run.font, excluded: false });
  return out;
}

function targetMap(mappings: Mapping[]): Map<FontKey, FontRef> {
  const targets = new Map<FontKey, FontRef>();
  for (const mapping of mappings) {
    if (!targets.has(mapping.fromKey)) targets.set(mapping.fromKey, mapping.to);
  }
  return targets;
}

export function resolveSegments(input: ResolveSegmentsInput): SegmentResolution {
  const furthest = input.runs.reduce(
    (max, run) => (finiteInt(run.end) ? Math.max(max, Math.ceil(run.end)) : max),
    0,
  );
  const requested =
    input.characterCount !== undefined && Number.isFinite(input.characterCount)
      ? Math.floor(input.characterCount)
      : furthest;
  const characterCount = Math.max(0, requested);

  if (characterCount === 0) {
    return { characterCount: 0, segments: [], replacements: [], replaceCharacters: 0, skipCharacters: 0 };
  }

  const runs = normalizeRuns(input.runs, characterCount);
  if (runs.length === 0) {
    return { characterCount, segments: [], replacements: [], replaceCharacters: 0, skipCharacters: 0 };
  }

  const exclusions = normalizeExclusions(input.excludedRanges ?? [], characterCount);
  const targets = targetMap(input.mappings);
  const available = input.availableFonts ? new Set(input.availableFonts.map(makeFontKey)) : null;

  const segments: ResolvedSegment[] = [];
  const replacements = new Map<FontKey, SegmentTargetRanges>();
  let replaceCharacters = 0;
  let skipCharacters = 0;

  for (const run of runs) {
    for (const piece of splitByExclusions(run, exclusions)) {
      const length = piece.end - piece.start;
      if (piece.excluded) {
        segments.push({
          start: piece.start,
          end: piece.end,
          font: piece.font,
          target: null,
          action: 'skip',
          reason: 'excluded',
        });
        skipCharacters += length;
        continue;
      }

      const sourceKey = makeFontKey(piece.font);
      const target = targets.get(sourceKey);
      if (!target) {
        segments.push({
          start: piece.start,
          end: piece.end,
          font: piece.font,
          target: null,
          action: 'skip',
          reason: 'no-mapping',
        });
        skipCharacters += length;
        continue;
      }

      const targetKey = makeFontKey(target);
      if (targetKey === sourceKey) {
        segments.push({
          start: piece.start,
          end: piece.end,
          font: piece.font,
          target,
          action: 'skip',
          reason: 'already-target',
        });
        skipCharacters += length;
        continue;
      }

      if (available && !available.has(targetKey)) {
        segments.push({
          start: piece.start,
          end: piece.end,
          font: piece.font,
          target,
          action: 'skip',
          reason: 'missing-target-font',
        });
        skipCharacters += length;
        continue;
      }

      segments.push({ start: piece.start, end: piece.end, font: piece.font, target, action: 'replace' });
      replaceCharacters += length;

      let group = replacements.get(targetKey);
      if (!group) {
        group = { target, ranges: [] };
        replacements.set(targetKey, group);
      }
      const lastRange = group.ranges.at(-1);
      if (lastRange && lastRange.end === piece.start) lastRange.end = piece.end;
      else group.ranges.push({ start: piece.start, end: piece.end });
    }
  }

  return {
    characterCount,
    segments,
    replacements: [...replacements.values()],
    replaceCharacters,
    skipCharacters,
  };
}
