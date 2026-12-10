import type { FontKey, FontRef, FontUsageGroup, Mapping, VariableTarget } from './contracts';
import { makeFontKey } from './fontKey';
import { normalizeFamily, compareStyles, rankSubstitutes } from './substitute';

/**
 * Family-level replacement model for the one-screen Fonts flow.
 *
 * Users pick a target *family* per source family; each source style then maps to
 * the closest style the target family offers (Regular → Regular, Semi Bold →
 * SemiBold, Italic → Italic). This keeps weights instead of collapsing every
 * font into one exact style.
 */

/** A target family chosen in the UI, or a set of variable bindings. */
export type FamilyTarget = { kind: 'family'; family: string } | VariableTarget;

export interface FamilyGroup {
  /** Normalised family key; stable across casing and whitespace. */
  key: string;
  /** Display family name, taken from the first style group. */
  family: string;
  /** Per-style usage, sorted lightest to heaviest. */
  styles: FontUsageGroup[];
  /** Union of node ids touched by any style in the family. */
  nodeIds: string[];
  /** Sum of per-style node counts. */
  count: number;
  /** True when at least one style is unavailable to the plugin. */
  missing: boolean;
  /** Number of styles that are unavailable. */
  missingStyleCount: number;
  mixedNodeIds: string[];
  styleLinkedCount: number;
  instanceCount: number;
}

export function familyKey(family: string): string {
  return normalizeFamily(family);
}

export interface FamilyOption {
  family: string;
  styleCount: number;
}

/** Unique families with their available style counts, sorted by name. */
export function familyOptions(fonts: FontRef[]): FamilyOption[] {
  const byFamily = new Map<string, FamilyOption>();
  for (const font of fonts) {
    const key = familyKey(font.family);
    if (!key) continue;
    const current = byFamily.get(key);
    if (current) current.styleCount += 1;
    else byFamily.set(key, { family: font.family, styleCount: 1 });
  }
  return [...byFamily.values()].sort((a, b) => a.family.localeCompare(b.family));
}

export function isFamilyTarget(target: FamilyTarget): target is { kind: 'family'; family: string } {
  return typeof target === 'object' && target !== null && target.kind === 'family';
}

/** Groups per-style usage into one row per font family. */
export function groupFamilies(groups: FontUsageGroup[]): FamilyGroup[] {
  const byFamily = new Map<string, FamilyGroup>();

  for (const group of groups) {
    if (group.count <= 0) continue;
    const key = familyKey(group.font.family);
    if (!key) continue;
    let family = byFamily.get(key);
    if (!family) {
      family = {
        key,
        family: group.font.family,
        styles: [],
        nodeIds: [],
        count: 0,
        missing: false,
        missingStyleCount: 0,
        mixedNodeIds: [],
        styleLinkedCount: 0,
        instanceCount: 0,
      };
      byFamily.set(key, family);
    }
    family.styles.push(group);
    family.count += group.count;
    family.nodeIds.push(...group.nodeIds);
    family.mixedNodeIds.push(...group.mixedNodeIds);
    family.styleLinkedCount += group.styleLinkedNodeIds.length;
    family.instanceCount += group.instanceNodeIds.length;
    if (group.missing) {
      family.missing = true;
      family.missingStyleCount += 1;
    }
  }

  const result = [...byFamily.values()];
  for (const family of result) {
    family.styles.sort((a, b) => compareStyles(a.font.style, b.font.style));
    family.nodeIds = [...new Set(family.nodeIds)];
    family.mixedNodeIds = [...new Set(family.mixedNodeIds)];
  }
  return result.sort((a, b) => b.count - a.count || a.family.localeCompare(b.family));
}

/** Every available style in a family, or an empty list when the family is absent. */
export function targetFamilyStyles(targetFamily: string, availableFonts: FontRef[]): FontRef[] {
  const key = familyKey(targetFamily);
  if (!key) return [];
  return availableFonts.filter((font) => familyKey(font.family) === key);
}

/**
 * The style in `candidates` that best matches `source`: same slant and nearest
 * weight and width, with deterministic tie-breaking. Returns null for no
 * candidates.
 */
export function equivalentStyle(source: FontRef, candidates: FontRef[]): FontRef | null {
  if (candidates.length === 0) return null;
  const ranked = rankSubstitutes(source, candidates, { limit: 1 });
  return ranked[0]?.font ?? null;
}

/**
 * Mappings for one family. Literal targets resolve per style; variable targets
 * bind the same fields on every style in the family.
 */
export function familyMappings(
  family: FamilyGroup,
  target: FamilyTarget,
  availableFonts: FontRef[],
  ignoredFontKeys: readonly FontKey[] = [],
): Mapping[] {
  const ignored = new Set(ignoredFontKeys);
  const out: Mapping[] = [];

  if (isFamilyTarget(target)) {
    const candidates = targetFamilyStyles(target.family, availableFonts);
    if (candidates.length === 0) return out;
    for (const style of family.styles) {
      if (ignored.has(style.key)) continue;
      const to = equivalentStyle(style.font, candidates);
      if (!to) continue;
      // Choosing the source family is a no-op; do not pretend it is a change.
      if (makeFontKey(to) === style.key) continue;
      out.push({ fromKey: style.key, to });
    }
    return out;
  }

  for (const style of family.styles) {
    if (ignored.has(style.key)) continue;
    out.push({ fromKey: style.key, to: target });
  }
  return out;
}

/** Flattens every family target into planner mappings. */
export function collectMappings(
  families: FamilyGroup[],
  targets: Readonly<Record<string, FamilyTarget>>,
  availableFonts: FontRef[],
  ignoredFontKeys: readonly FontKey[] = [],
): Mapping[] {
  const out: Mapping[] = [];
  for (const family of families) {
    const target = targets[family.key];
    if (!target) continue;
    out.push(...familyMappings(family, target, availableFonts, ignoredFontKeys));
  }
  return out;
}

/** Node count the current choices would rewrite, used before a plan exists. */
export function mappedNodeCount(
  families: FamilyGroup[],
  targets: Readonly<Record<string, FamilyTarget>>,
  availableFonts: FontRef[],
  ignoredFontKeys: readonly FontKey[] = [],
): number {
  const mapped = new Set(
    collectMappings(families, targets, availableFonts, ignoredFontKeys).map((mapping) => mapping.fromKey),
  );
  let total = 0;
  for (const family of families) {
    for (const style of family.styles) {
      if (mapped.has(style.key)) total += style.count;
    }
  }
  return total;
}

/** Style-level preview of what a family target resolves to. */
export interface StyleEquivalence {
  from: FontRef;
  to: FontRef | null;
}

export function styleEquivalences(
  family: FamilyGroup,
  targetFamily: string,
  availableFonts: FontRef[],
  ignoredFontKeys: readonly FontKey[] = [],
): StyleEquivalence[] {
  const ignored = new Set(ignoredFontKeys);
  const candidates = targetFamilyStyles(targetFamily, availableFonts);
  return family.styles
    .filter((style) => !ignored.has(style.key))
    .map((style) => ({ from: style.font, to: equivalentStyle(style.font, candidates) }));
}

/**
 * Best substitute families for a missing source family, one style per family,
 * ranked by the existing substitute scorer. Used for the inline suggestions.
 */
export function familySuggestions(
  source: FontRef,
  availableFonts: FontRef[],
  ignoredFontKeys: readonly FontKey[] = [],
  limit = 3,
): FontRef[] {
  const ignored = new Set(ignoredFontKeys);
  const usable = availableFonts.filter((font) => !ignored.has(makeFontKey(font)));
  const seen = new Set<string>();
  const out: FontRef[] = [];
  for (const candidate of rankSubstitutes(source, usable)) {
    const key = familyKey(candidate.font.family);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(candidate.font);
    if (out.length >= limit) break;
  }
  return out;
}
