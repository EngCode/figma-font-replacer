import { describe, expect, it } from 'vitest';
import type { FontRef, FontUsageGroup } from '../src/shared/contracts';
import {
  collectMappings,
  equivalentStyle,
  familySuggestions,
  familyKey,
  groupFamilies,
  mappedNodeCount,
  styleEquivalences,
  targetFamilyStyles,
} from '../src/shared/family';
import { makeFontKey } from '../src/shared/fontKey';
import { INTER_REGULAR, MISSING_SANS, POPPINS_BOLD } from './helpers';

const INTER_MEDIUM: FontRef = { family: 'Inter', style: 'Medium' };
const INTER_SEMI: FontRef = { family: 'Inter', style: 'Semi Bold' };
const INTER_ITALIC: FontRef = { family: 'Inter', style: 'Italic' };

const POPPINS_REGULAR: FontRef = { family: 'Poppins', style: 'Regular' };
const POPPINS_SEMI: FontRef = { family: 'Poppins', style: 'SemiBold' };
const POPPINS_ITALIC: FontRef = { family: 'Poppins', style: 'Italic' };

const AVAILABLE: FontRef[] = [
  INTER_REGULAR,
  INTER_MEDIUM,
  INTER_SEMI,
  INTER_ITALIC,
  POPPINS_REGULAR,
  POPPINS_SEMI,
  POPPINS_ITALIC,
];

function group(font: FontRef, overrides: Partial<FontUsageGroup> = {}): FontUsageGroup {
  return {
    key: makeFontKey(font),
    font,
    count: 1,
    nodeIds: [`node:${makeFontKey(font)}`],
    mixedNodeIds: [],
    styleLinkedNodeIds: [],
    instanceNodeIds: [],
    missing: false,
    ...overrides,
  };
}

describe('groupFamilies', () => {
  it('groups styles into one row per family and sums counts', () => {
    const families = groupFamilies([
      group(INTER_REGULAR, { nodeIds: ['a', 'b'], count: 2 }),
      group(INTER_SEMI, { nodeIds: ['c'], count: 1 }),
      group(POPPINS_BOLD, { nodeIds: ['d'], count: 1 }),
    ]);

    expect(families.map((family) => family.family)).toEqual(['Inter', 'Poppins']);
    expect(families[0]?.count).toBe(3);
    expect(families[0]?.nodeIds).toEqual(['a', 'b', 'c']);
    expect(families[0]?.styles.map((style) => style.font.style)).toEqual(['Regular', 'Semi Bold']);
  });

  it('is case- and whitespace-insensitive', () => {
    const families = groupFamilies([
      group(INTER_REGULAR),
      group({ family: '  inter ', style: 'Bold' }),
    ]);
    expect(families).toHaveLength(1);
    expect(families[0]?.styles).toHaveLength(2);
  });

  it('orders styles by weight', () => {
    const families = groupFamilies([
      group(INTER_SEMI),
      group(INTER_ITALIC),
      group(INTER_REGULAR),
      group(INTER_MEDIUM),
    ]);
    expect(families[0]?.styles.map((style) => style.font.style)).toEqual([
      'Regular',
      'Italic',
      'Medium',
      'Semi Bold',
    ]);
  });

  it('marks a family missing when any style is unavailable', () => {
    const families = groupFamilies([
      group(INTER_REGULAR),
      group(MISSING_SANS, { missing: true }),
    ]);
    const missing = families.find((family) => family.family === 'Missing Sans');
    expect(missing?.missing).toBe(true);
    expect(missing?.missingStyleCount).toBe(1);
  });

  it('skips empty groups', () => {
    expect(groupFamilies([group(INTER_REGULAR, { count: 0 })])).toEqual([]);
  });
});

describe('equivalentStyle', () => {
  it('keeps the weight when the target family has it', () => {
    expect(equivalentStyle(INTER_SEMI, targetFamilyStyles('Poppins', AVAILABLE))).toEqual(
      POPPINS_SEMI,
    );
    expect(equivalentStyle(INTER_REGULAR, targetFamilyStyles('Poppins', AVAILABLE))).toEqual(
      POPPINS_REGULAR,
    );
  });

  it('keeps the slant', () => {
    expect(equivalentStyle(INTER_ITALIC, targetFamilyStyles('Poppins', AVAILABLE))).toEqual(
      POPPINS_ITALIC,
    );
  });

  it('falls back to the nearest available weight', () => {
    const light: FontRef = { family: 'Inter', style: 'Light' };
    expect(equivalentStyle(light, [POPPINS_REGULAR, POPPINS_SEMI])).toEqual(POPPINS_REGULAR);
  });

  it('returns null without candidates', () => {
    expect(equivalentStyle(INTER_REGULAR, [])).toBeNull();
  });
});

describe('collectMappings', () => {
  const families = groupFamilies([
    group(INTER_REGULAR, { nodeIds: ['a', 'b'], count: 2 }),
    group(INTER_SEMI, { nodeIds: ['c'], count: 1 }),
    group(INTER_ITALIC, { nodeIds: ['d'], count: 1 }),
  ]);

  it('maps every style to the weight-equivalent target style', () => {
    const mappings = collectMappings(families, { [familyKey('Inter')]: { kind: 'family', family: 'Poppins' } }, AVAILABLE);
    expect(mappings).toEqual([
      { fromKey: makeFontKey(INTER_REGULAR), to: POPPINS_REGULAR },
      { fromKey: makeFontKey(INTER_ITALIC), to: POPPINS_ITALIC },
      { fromKey: makeFontKey(INTER_SEMI), to: POPPINS_SEMI },
    ]);
  });

  it('emits nothing for families without a target', () => {
    expect(collectMappings(families, {}, AVAILABLE)).toEqual([]);
  });

  it('skips ignored style keys', () => {
    const mappings = collectMappings(
      families,
      { [familyKey('Inter')]: { kind: 'family', family: 'Poppins' } },
      AVAILABLE,
      [makeFontKey(INTER_SEMI)],
    );
    expect(mappings.map((mapping) => mapping.fromKey)).not.toContain(makeFontKey(INTER_SEMI));
  });

  it('repeats a variable target for every style in the family', () => {
    const target = {
      kind: 'variables' as const,
      family: {
        id: 'V:family',
        name: 'font/family',
        collectionId: 'C:type',
        collectionName: 'Typography',
        resolvedType: 'STRING',
      },
    };
    const mappings = collectMappings(families, { [familyKey('Inter')]: target }, AVAILABLE);
    expect(mappings).toHaveLength(3);
    expect(mappings.every((mapping) => mapping.to === target)).toBe(true);
  });

  it('ignores a target family that does not exist', () => {
    const mappings = collectMappings(
      families,
      { [familyKey('Inter')]: { kind: 'family', family: 'Nope Sans' } },
      AVAILABLE,
    );
    expect(mappings).toEqual([]);
  });

  it('emits nothing when the target family is the source family', () => {
    const mappings = collectMappings(
      families,
      { [familyKey('Inter')]: { kind: 'family', family: 'Inter' } },
      AVAILABLE,
    );
    expect(mappings).toEqual([]);
  });
});

describe('mappedNodeCount', () => {
  const families = groupFamilies([
    group(INTER_REGULAR, { count: 2 }),
    group(INTER_SEMI, { count: 1 }),
    group(POPPINS_BOLD, { count: 4 }),
  ]);

  it('counts nodes in targeted families only', () => {
    expect(
      mappedNodeCount(
        families,
        { [familyKey('Inter')]: { kind: 'family', family: 'Poppins' } },
        AVAILABLE,
      ),
    ).toBe(3);
  });

  it('excludes ignored styles', () => {
    expect(
      mappedNodeCount(
        families,
        { [familyKey('Inter')]: { kind: 'family', family: 'Poppins' } },
        AVAILABLE,
        [makeFontKey(INTER_SEMI)],
      ),
    ).toBe(2);
  });

  it('does not count a source family mapped to itself', () => {
    expect(
      mappedNodeCount(
        families,
        { [familyKey('Inter')]: { kind: 'family', family: 'Inter' } },
        AVAILABLE,
      ),
    ).toBe(0);
  });
});

describe('styleEquivalences', () => {
  it('reports each source style and its resolved target', () => {
    const families = groupFamilies([group(INTER_REGULAR), group(INTER_SEMI)]);
    const rows = styleEquivalences(families[0]!, 'Poppins', AVAILABLE);
    expect(rows).toEqual([
      { from: INTER_REGULAR, to: POPPINS_REGULAR },
      { from: INTER_SEMI, to: POPPINS_SEMI },
    ]);
  });

  it('reports null when the target family is unavailable', () => {
    const families = groupFamilies([group(INTER_REGULAR)]);
    expect(styleEquivalences(families[0]!, 'Nope Sans', AVAILABLE)[0]?.to).toBeNull();
  });
});

describe('familySuggestions', () => {
  it('suggests one style per suggested family', () => {
    const suggestions = familySuggestions(MISSING_SANS, AVAILABLE);
    expect(suggestions.length).toBeGreaterThan(0);
    const keys = suggestions.map((font) => familyKey(font.family));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('honours the ignored list', () => {
    const available = [INTER_REGULAR, POPPINS_BOLD];
    const withoutInter = familySuggestions(MISSING_SANS, available, [makeFontKey(INTER_REGULAR)]);
    expect(withoutInter.every((font) => familyKey(font.family) !== 'inter')).toBe(true);
  });

  it('limits the result', () => {
    expect(familySuggestions(MISSING_SANS, AVAILABLE, [], 1)).toHaveLength(1);
  });
});
