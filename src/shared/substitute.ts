import type { FontRef } from './contracts';
import { makeFontKey, uniqueFonts } from './fontKey';

/**
 * Deterministic substitute scoring for missing fonts (P7-T1).
 *
 * The scorer is pure and explainable: family affinity, weight, slant, width and
 * leftover style tokens each contribute to a 0–100 score. Ties break on the
 * normalised family and style so the same candidate set always ranks the same.
 */

export type FamilyAliases = Record<string, readonly string[]>;

export interface SubstituteBreakdown {
  family: number;
  weight: number;
  slant: number;
  width: number;
  style: number;
}

export interface SubstituteCandidate {
  font: FontRef;
  total: number;
  breakdown: SubstituteBreakdown;
}

export interface ScoreOptions {
  aliases?: FamilyAliases;
}

export interface RankOptions extends ScoreOptions {
  limit?: number;
}

/** Conservative aliases for common proprietary or platform fonts. */
export const DEFAULT_FAMILY_ALIASES: FamilyAliases = {
  helvetica: ['Inter', 'Roboto', 'Arial'],
  'helvetica neue': ['Inter', 'Roboto', 'Arial'],
  arial: ['Inter', 'Roboto', 'Helvetica'],
  'arial mt': ['Inter', 'Roboto', 'Helvetica'],
  'sf pro': ['Inter'],
  'sf pro text': ['Inter'],
  'sf pro display': ['Inter'],
  'san francisco': ['Inter'],
  'system-ui': ['Inter'],
  'times new roman': ['Source Serif Pro'],
  times: ['Source Serif Pro'],
  georgia: ['Source Serif Pro'],
  courier: ['Roboto Mono'],
  'courier new': ['Roboto Mono'],
  menlo: ['Roboto Mono'],
  monaco: ['Roboto Mono'],
};

interface ParsedStyle {
  weight: number;
  slant: 'upright' | 'italic' | 'oblique';
  width: number;
  tokens: Set<string>;
}

interface WeightRule {
  pattern: RegExp;
  weight: number;
}

// Order matters: extra/semi variants must win before bare "bold"/"light".
const WEIGHT_RULES: WeightRule[] = [
  { pattern: /(extra|ultra)\s*light|extralight|ultralight/, weight: 200 },
  { pattern: /(extra|ultra)\s*bold|extrabold|ultrabold/, weight: 800 },
  { pattern: /(semi|demi)\s*bold|semibold|demibold/, weight: 600 },
  { pattern: /thin|hairline/, weight: 100 },
  { pattern: /light/, weight: 300 },
  { pattern: /medium/, weight: 500 },
  { pattern: /black|heavy/, weight: 900 },
  { pattern: /bold/, weight: 700 },
  { pattern: /book|regular|normal|roman/, weight: 400 },
];

const STYLE_STOP_WORDS = new Set([
  'thin',
  'hairline',
  'extra',
  'ultra',
  'light',
  'book',
  'regular',
  'normal',
  'roman',
  'medium',
  'semi',
  'demi',
  'bold',
  'black',
  'heavy',
  'italic',
  'oblique',
  'slanted',
  'condensed',
  'compressed',
  'narrow',
  'expanded',
  'extended',
  'wide',
]);

function safeString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** Normalises a family for comparisons and alias lookup. */
export function normalizeFamily(value: string): string {
  return safeString(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Numeric weight implied by a style name ("Semi Bold" → 600, "Regular" → 400). */
export function styleWeight(style: string): number {
  return parseStyle(style).weight;
}

/** Sort key for styles inside a family: weight, then upright before italic, then label. */
export function compareStyles(a: string, b: string): number {
  const weight = styleWeight(a) - styleWeight(b);
  if (weight !== 0) return weight;
  const slant = (style: string): number => (/italic|oblique/i.test(style) ? 1 : 0);
  return slant(a) - slant(b) || a.localeCompare(b);
}

function parseStyle(style: unknown): ParsedStyle {
  const text = safeString(style).toLowerCase().replace(/\s+/g, ' ').trim();

  let weight = 400;
  for (const rule of WEIGHT_RULES) {
    if (rule.pattern.test(text)) {
      weight = rule.weight;
      break;
    }
  }
  const numeric = text.match(/\b([1-9]00)\b/) ?? text.match(/w([1-9]00)/);
  if (numeric?.[1]) weight = Number(numeric[1]);

  const slant: ParsedStyle['slant'] = /italic/.test(text)
    ? 'italic'
    : /oblique|slanted/.test(text)
      ? 'oblique'
      : 'upright';

  let width = 0;
  if (/ultra\s*condensed|extra\s*condensed/.test(text)) width = -2;
  else if (/semi\s*condensed|condensed|compressed|narrow/.test(text)) width = -1;
  else if (/ultra\s*expanded|extra\s*expanded/.test(text)) width = 2;
  else if (/semi\s*expanded|expanded|extended|wide/.test(text)) width = 1;

  const tokens = new Set(
    text
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 1 && !STYLE_STOP_WORDS.has(token) && !/^[1-9]00$/.test(token)),
  );

  return { weight, slant, width, tokens };
}

function normalizeAliases(aliases: FamilyAliases): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const [family, targets] of Object.entries(aliases)) {
    const key = normalizeFamily(family);
    if (!key) continue;
    const set = map.get(key) ?? new Set<string>();
    for (const target of targets) {
      const normalized = normalizeFamily(target);
      if (normalized) set.add(normalized);
    }
    map.set(key, set);
  }
  return map;
}

function familyScore(missing: FontRef, candidate: FontRef, aliases: Map<string, Set<string>>): number {
  const missingKey = normalizeFamily(missing.family);
  const candidateKey = normalizeFamily(candidate.family);
  if (!missingKey || !candidateKey) return 0;
  if (missingKey === candidateKey) return 50;
  if (aliases.get(missingKey)?.has(candidateKey)) return 40;
  if (missingKey.includes(candidateKey) || candidateKey.includes(missingKey)) return 30;
  return 0;
}

function weightScore(missing: ParsedStyle, candidate: ParsedStyle): number {
  const delta = Math.abs(missing.weight - candidate.weight);
  if (delta === 0) return 30;
  return Math.max(0, 30 - Math.ceil(delta / 100) * 7);
}

function slantScore(missing: ParsedStyle, candidate: ParsedStyle): number {
  if (missing.slant === candidate.slant) return 10;
  if (missing.slant === 'upright' || candidate.slant === 'upright') return 0;
  return 7; // italic vs oblique: still slanted, but not identical
}

function widthScore(missing: ParsedStyle, candidate: ParsedStyle): number {
  const delta = Math.abs(missing.width - candidate.width);
  if (delta === 0) return 5;
  if (delta === 1) return 3;
  if (delta === 2) return 1;
  return 0;
}

function styleScore(missing: ParsedStyle, candidate: ParsedStyle): number {
  if (missing.tokens.size === 0) return 5;
  let intersection = 0;
  for (const token of missing.tokens) {
    if (candidate.tokens.has(token)) intersection += 1;
  }
  return Math.round((intersection / missing.tokens.size) * 5);
}

function scoreWith(
  missing: FontRef,
  candidate: FontRef,
  aliases: Map<string, Set<string>>,
): SubstituteCandidate {
  const missingStyle = parseStyle(missing.style);
  const candidateStyle = parseStyle(candidate.style);
  const breakdown: SubstituteBreakdown = {
    family: familyScore(missing, candidate, aliases),
    weight: weightScore(missingStyle, candidateStyle),
    slant: slantScore(missingStyle, candidateStyle),
    width: widthScore(missingStyle, candidateStyle),
    style: styleScore(missingStyle, candidateStyle),
  };
  const total = breakdown.family + breakdown.weight + breakdown.slant + breakdown.width + breakdown.style;
  return { font: candidate, total, breakdown };
}

/** Scores one candidate against a missing font. Never throws on odd style text. */
export function scoreSubstitute(
  missing: FontRef,
  candidate: FontRef,
  options: ScoreOptions = {},
): SubstituteCandidate {
  return scoreWith(missing, candidate, normalizeAliases(options.aliases ?? DEFAULT_FAMILY_ALIASES));
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Ranks candidates by score, then normalised family and style for a stable,
 * deterministic order. Duplicate fonts are collapsed to one entry.
 */
export function rankSubstitutes(
  missing: FontRef,
  candidates: FontRef[],
  options: RankOptions = {},
): SubstituteCandidate[] {
  const aliases = normalizeAliases(options.aliases ?? DEFAULT_FAMILY_ALIASES);
  const unique = uniqueFonts(candidates);
  const ranked = unique
    .map((font) => scoreWith(missing, font, aliases))
    .sort(
      (a, b) =>
        b.total - a.total ||
        compareText(normalizeFamily(a.font.family), normalizeFamily(b.font.family)) ||
        compareText(a.font.style.toLowerCase(), b.font.style.toLowerCase()) ||
        compareText(makeFontKey(a.font), makeFontKey(b.font)),
    );

  if (options.limit === undefined || !Number.isFinite(options.limit)) return ranked;
  return ranked.slice(0, Math.max(0, Math.floor(options.limit)));
}
