import type {
  FontKey,
  FontRef,
  Mapping,
  RangePlan,
  ReplacementTarget,
  SegmentOverride,
  TextRun,
} from './contracts';
import { makeFontKey } from './fontKey';
import { isVariableTarget, targetKey } from './target';

/**
 * Pure per-range resolution for mixed-font nodes (P6).
 *
 * The service turns Figma text segments (or any contiguous runs) into one
 * resolution per character range. Output segments always cover `0..characterCount`
 * exactly once, in order, with no gaps or overlaps. User overrides can replace the
 * target of a range or exclude it; exclusions win over overrides.
 */

export type SegmentSkipReason =
  'excluded' | 'no-mapping' | 'missing-source-font' | 'ignored' | 'already-target' | 'missing-target-font';

export interface ResolvedSegment {
  start: number;
  end: number;
  /** Source font for the range, after overlap normalisation. */
  font: FontRef;
  text: string;
  /** Intended target when the segment resolves to a replacement or a skipped target. */
  target: ReplacementTarget | null;
  action: 'replace' | 'skip';
  reason?: SegmentSkipReason;
}

export interface SegmentTargetRanges {
  target: ReplacementTarget;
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
  /** Per-range target overrides; `to: null` excludes the range. */
  overrides?: SegmentOverride[];
  /** When present, targets outside this list are skipped as missing. */
  availableFonts?: FontRef[];
  /** Missing-font keys the user ignored; they are never proposed as targets. */
  ignoredFontKeys?: FontKey[];
}

interface FontRun {
  start: number;
  end: number;
  font: FontRef;
  text: string;
}

interface NormalizedOverride {
  start: number;
  end: number;
  to: ReplacementTarget | null;
}

function finiteInt(value: number): boolean {
  return Number.isFinite(value);
}

function sortRuns(runs: TextRun[]): TextRun[] {
  return [...runs].sort((a, b) => (a.start === b.start ? a.end - b.end : a.start - b.start));
}

function sliceRunText(run: TextRun, start: number, end: number): string {
  const text = run.text ?? '';
  const offset = Math.max(0, start - Math.max(0, run.start));
  return text.slice(offset, offset + Math.max(0, end - start));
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
        out.push({ start: 0, end: start, font: run.font, text: '' });
      }
    }

    const text = sliceRunText(run, start, end);
    const last = out.at(-1);
    if (last && last.end === start && makeFontKey(last.font) === makeFontKey(run.font)) {
      last.end = end;
      last.text += text;
    } else {
      out.push({ start, end, font: run.font, text });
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

function normalizeOverrides(overrides: SegmentOverride[], limit: number): NormalizedOverride[] {
  return overrides
    .filter((override) => finiteInt(override.start) && finiteInt(override.end))
    .map((override) => ({
      start: Math.max(0, Math.min(limit, Math.floor(override.start))),
      end: Math.max(0, Math.min(limit, Math.ceil(override.end))),
      to: override.to,
    }))
    .filter((override) => override.end > override.start)
    .sort((a, b) => (a.start === b.start ? a.end - b.end : a.start - b.start));
}

function targetMap(mappings: Mapping[]): Map<FontKey, ReplacementTarget> {
  const targets = new Map<FontKey, ReplacementTarget>();
  for (const mapping of mappings) {
    if (!targets.has(mapping.fromKey)) targets.set(mapping.fromKey, mapping.to);
  }
  return targets;
}

function boundaryPoints(run: FontRun, exclusions: RangePlan[], overrides: NormalizedOverride[]): number[] {
  const points = new Set<number>([run.start, run.end]);
  for (const exclusion of exclusions) {
    if (exclusion.start >= run.end || exclusion.end <= run.start) continue;
    points.add(Math.max(exclusion.start, run.start));
    points.add(Math.min(exclusion.end, run.end));
  }
  for (const override of overrides) {
    if (override.start >= run.end || override.end <= run.start) continue;
    points.add(Math.max(override.start, run.start));
    points.add(Math.min(override.end, run.end));
  }
  return [...points].sort((a, b) => a - b);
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
  const overrides = normalizeOverrides(input.overrides ?? [], characterCount);
  const targets = targetMap(input.mappings);
  const available = input.availableFonts ? new Set(input.availableFonts.map(makeFontKey)) : null;
  const ignored = new Set(input.ignoredFontKeys ?? []);

  const segments: ResolvedSegment[] = [];
  const replacements = new Map<FontKey, SegmentTargetRanges>();
  let replaceCharacters = 0;
  let skipCharacters = 0;

  const add = (segment: ResolvedSegment): void => {
    segments.push(segment);
    const length = segment.end - segment.start;
    if (segment.action !== 'replace' || !segment.target) {
      skipCharacters += length;
      return;
    }

    replaceCharacters += length;
    const key = targetKey(segment.target);
    let group = replacements.get(key);
    if (!group) {
      group = { target: segment.target, ranges: [] };
      replacements.set(key, group);
    }
    const lastRange = group.ranges.at(-1);
    if (lastRange && lastRange.end === segment.start) lastRange.end = segment.end;
    else group.ranges.push({ start: segment.start, end: segment.end });
  };

  for (const run of runs) {
    const points = boundaryPoints(run, exclusions, overrides);
    for (let index = 0; index < points.length - 1; index += 1) {
      const start = points[index]!;
      const end = points[index + 1]!;
      if (end <= start) continue;
      const text = run.text.slice(start - run.start, end - run.start);

      const excluded = exclusions.some((range) => range.start <= start && range.end >= end);
      if (excluded) {
        add({ start, end, font: run.font, text, target: null, action: 'skip', reason: 'excluded' });
        continue;
      }

      const override = overrides.filter((range) => range.start <= start && range.end >= end).at(-1);
      if (override && override.to === null) {
        add({ start, end, font: run.font, text, target: null, action: 'skip', reason: 'excluded' });
        continue;
      }

      const sourceKey = makeFontKey(run.font);
      const target = override?.to ?? targets.get(sourceKey);
      if (!target) {
        const reason: SegmentSkipReason = ignored.has(sourceKey)
          ? 'ignored'
          : available && !available.has(sourceKey)
            ? 'missing-source-font'
            : 'no-mapping';
        add({ start, end, font: run.font, text, target: null, action: 'skip', reason });
        continue;
      }

      // Variable targets do not name a font, so "already target" and target-font
      // availability only apply to literal font replacements.
      if (!isVariableTarget(target)) {
        const fontKey = makeFontKey(target);
        if (fontKey === sourceKey) {
          add({ start, end, font: run.font, text, target, action: 'skip', reason: 'already-target' });
          continue;
        }

        if (ignored.has(fontKey) || (available && !available.has(fontKey))) {
          add({
            start,
            end,
            font: run.font,
            text,
            target,
            action: 'skip',
            reason: 'missing-target-font',
          });
          continue;
        }
      }

      add({ start, end, font: run.font, text, target, action: 'replace' });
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
