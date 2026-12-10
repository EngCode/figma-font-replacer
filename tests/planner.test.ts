import { describe, expect, it } from 'vitest';
import type { InstancePolicy, TextNodeSnapshot } from '../src/shared/contracts';
import { makeFontKey } from '../src/shared/fontKey';
import {
  buildPlan,
  consolidateMappings,
  describeSkipReason,
  filterPlanByNodeIds,
  planEntriesByAction,
} from '../src/shared/planner';
import {
  AVAILABLE_FONTS,
  FAMILY_ONLY_TARGET,
  FAMILY_VARIABLE,
  FULL_VARIABLE_TARGET,
  INTER_BOLD,
  INTER_REGULAR,
  MISSING_SANS,
  POPPINS_BOLD,
  STYLE_VARIABLE,
  WEIGHT_VARIABLE,
} from './helpers';

function node(overrides: Partial<TextNodeSnapshot> = {}): TextNodeSnapshot {
  return {
    nodeId: 'n1',
    name: 'Node',
    pageId: '1:1',
    pageName: 'Page 1',
    instanceId: null,
    instanceName: null,
    componentId: null,
    componentName: null,
    characterCount: 7,
    fonts: [INTER_REGULAR],
    isMixed: false,
    hasMissingFont: false,
    textStyleId: null,
    isInstanceText: false,
    instanceDepth: 0,
    isMainComponentText: false,
    hasFontOverride: false,
    isHidden: false,
    isLocked: false,
    sample: 'Hello',
    ...overrides,
  };
}

const interKey = makeFontKey(INTER_REGULAR);
const mapping = [{ fromKey: interKey, to: POPPINS_BOLD }];

function plan(nodes: TextNodeSnapshot[], overrides: Partial<Parameters<typeof buildPlan>[0]> = {}) {
  return buildPlan({
    mode: 'pairwise',
    scope: 'selection',
    nodes,
    mappings: mapping,
    availableFonts: AVAILABLE_FONTS,
    ...overrides,
  });
}

describe('buildPlan', () => {
  it('plans a whole-node replacement for a single-font node', () => {
    const result = plan([node()]);
    expect(result.totals).toEqual({ total: 1, replace: 1, skip: 0 });
    expect(result.entries.at(0)).toMatchObject({
      nodeId: 'n1',
      action: 'replace',
      to: POPPINS_BOLD,
      wholeNode: true,
      ranges: [{ start: 0, end: 7 }],
    });
  });

  it('plans a partial variable target without treating it as a missing font', () => {
    const result = plan([node()], {
      mappings: [{ fromKey: interKey, to: FAMILY_ONLY_TARGET }],
      availableFonts: [],
    });

    expect(result.totals).toEqual({ total: 1, replace: 1, skip: 0 });
    expect(result.entries.at(0)).toMatchObject({
      action: 'replace',
      to: FAMILY_ONLY_TARGET,
      wholeNode: true,
    });
  });

  it('plans full family, style and weight variable targets', () => {
    const result = plan([node()], {
      mappings: [{ fromKey: interKey, to: FULL_VARIABLE_TARGET }],
    });

    expect(result.entries.at(0)).toMatchObject({ action: 'replace', to: FULL_VARIABLE_TARGET });
  });

  it('keeps variable targets on mixed-node ranges', () => {
    const mixed = node({
      characterCount: 6,
      fonts: [INTER_REGULAR, INTER_BOLD],
      isMixed: true,
    });
    const runs = [
      { start: 0, end: 3, font: INTER_REGULAR, text: 'abc' },
      { start: 3, end: 6, font: INTER_BOLD, text: 'def' },
    ];
    const result = plan([mixed], {
      mappings: [
        { fromKey: 'inter::regular', to: { kind: 'variables', family: FAMILY_VARIABLE } },
        { fromKey: 'inter::bold', to: { kind: 'variables', style: STYLE_VARIABLE, weight: WEIGHT_VARIABLE } },
      ],
      runsByNode: { n1: runs },
    });

    expect(result.entries.at(0)).toMatchObject({
      action: 'replace',
      wholeNode: false,
      to: null,
      rangeTargets: [
        { start: 0, end: 3, to: { kind: 'variables', family: FAMILY_VARIABLE } },
        { start: 3, end: 6, to: { kind: 'variables', style: STYLE_VARIABLE, weight: WEIGHT_VARIABLE } },
      ],
    });
    expect(result.totals).toEqual({ total: 1, replace: 1, skip: 0 });
  });

  it('skips mixed nodes until P6', () => {
    const result = plan([node({ isMixed: true, fonts: [INTER_REGULAR, POPPINS_BOLD] })]);
    expect(result.entries.at(0)).toMatchObject({ action: 'skip', reason: 'mixed-fonts' });
    expect(result.totals.replace).toBe(0);
  });

  it('plans a mixed node as one target when every mapped run agrees', () => {
    const mixed = node({
      characterCount: 9,
      fonts: [INTER_REGULAR, INTER_BOLD, POPPINS_BOLD],
      isMixed: true,
    });
    const runs = [
      { start: 0, end: 3, font: INTER_REGULAR, text: 'abc' },
      { start: 3, end: 6, font: INTER_BOLD, text: 'def' },
      { start: 6, end: 9, font: POPPINS_BOLD, text: 'ghi' },
    ];
    const result = plan([mixed], {
      mappings: [
        { fromKey: 'inter::regular', to: POPPINS_BOLD },
        { fromKey: 'inter::bold', to: POPPINS_BOLD },
      ],
      runsByNode: { n1: runs },
    });

    expect(result.entries.at(0)).toMatchObject({
      action: 'replace',
      wholeNode: false,
      to: POPPINS_BOLD,
      ranges: [{ start: 0, end: 6 }],
    });
    expect(result.totals).toEqual({ total: 1, replace: 1, skip: 0 });
  });

  it('keeps runs already using the target font untouched', () => {
    const mixed = node({
      characterCount: 6,
      fonts: [POPPINS_BOLD, INTER_REGULAR],
      isMixed: true,
    });
    const runs = [
      { start: 0, end: 3, font: POPPINS_BOLD, text: 'abc' },
      { start: 3, end: 6, font: INTER_REGULAR, text: 'def' },
    ];
    const result = plan([mixed], { runsByNode: { n1: runs } });

    expect(result.entries.at(0)).toMatchObject({
      action: 'replace',
      wholeNode: false,
      to: POPPINS_BOLD,
      ranges: [{ start: 3, end: 6 }],
    });
  });

  it('keeps distinct per-range targets when mappings disagree', () => {
    const mixed = node({ characterCount: 6, isMixed: true, fonts: [INTER_REGULAR, INTER_BOLD] });
    const result = plan([mixed], {
      mappings: [
        { fromKey: 'inter::regular', to: POPPINS_BOLD },
        { fromKey: 'inter::bold', to: INTER_REGULAR },
      ],
      runsByNode: {
        n1: [
          { start: 0, end: 3, font: INTER_REGULAR, text: 'abc' },
          { start: 3, end: 6, font: INTER_BOLD, text: 'def' },
        ],
      },
    });

    expect(result.entries.at(0)).toMatchObject({
      action: 'replace',
      wholeNode: false,
      to: null,
      ranges: [
        { start: 0, end: 3 },
        { start: 3, end: 6 },
      ],
      rangeTargets: [
        { start: 0, end: 3, to: POPPINS_BOLD },
        { start: 3, end: 6, to: INTER_REGULAR },
      ],
    });
  });

  it('replaces mapped runs and leaves an unmapped run in the review', () => {
    const mixed = node({ characterCount: 6, isMixed: true, fonts: [INTER_REGULAR, MISSING_SANS] });
    const result = plan([mixed], {
      runsByNode: {
        n1: [
          { start: 0, end: 3, font: INTER_REGULAR, text: 'abc' },
          { start: 3, end: 6, font: MISSING_SANS, text: 'def' },
        ],
      },
    });

    const entry = result.entries.at(0);
    expect(entry).toMatchObject({
      action: 'replace',
      wholeNode: false,
      ranges: [{ start: 0, end: 3 }],
      rangeTargets: [{ start: 0, end: 3, to: POPPINS_BOLD }],
    });
    expect(entry?.segments).toHaveLength(2);
    expect(entry?.segments?.at(1)).toMatchObject({
      action: 'skip',
      reason: 'missing-source-font',
      excluded: false,
    });
  });

  it('surfaces an unresolved missing source font', () => {
    const missing = node({ fonts: [MISSING_SANS], hasMissingFont: true });
    const result = plan([missing]);
    expect(result.entries.at(0)).toMatchObject({ action: 'skip', reason: 'missing-source-font' });
  });

  it('replaces a missing source font when a target is mapped', () => {
    const missing = node({ fonts: [MISSING_SANS], hasMissingFont: true });
    const result = plan([missing], {
      mappings: [{ fromKey: 'missing sans::regular', to: POPPINS_BOLD }],
    });
    expect(result.entries.at(0)).toMatchObject({
      action: 'replace',
      to: POPPINS_BOLD,
      wholeNode: true,
    });
  });

  it('skips an ignored missing source font', () => {
    const missing = node({ fonts: [MISSING_SANS], hasMissingFont: true });
    const result = plan([missing], { ignoredFontKeys: ['missing sans::regular'] });
    expect(result.entries.at(0)).toMatchObject({ action: 'skip', reason: 'ignored' });
  });

  it('never proposes an ignored font as a target', () => {
    const result = plan([node()], { ignoredFontKeys: ['poppins::bold'] });
    expect(result.entries.at(0)).toMatchObject({ action: 'skip', reason: 'missing-target-font' });
  });

  it('marks ignored runs in a mixed node', () => {
    const mixed = node({ characterCount: 6, isMixed: true, fonts: [INTER_REGULAR, MISSING_SANS] });
    const result = plan([mixed], {
      runsByNode: {
        n1: [
          { start: 0, end: 3, font: INTER_REGULAR, text: 'abc' },
          { start: 3, end: 6, font: MISSING_SANS, text: 'def' },
        ],
      },
      ignoredFontKeys: ['missing sans::regular'],
    });

    const entry = result.entries.at(0);
    expect(entry).toMatchObject({ action: 'replace', ranges: [{ start: 0, end: 3 }] });
    expect(entry?.segments?.at(1)).toMatchObject({ action: 'skip', reason: 'ignored' });
  });

  it('reports a missing target font for a mixed node', () => {
    const mixed = node({ characterCount: 6, isMixed: true, fonts: [INTER_REGULAR, INTER_BOLD] });
    const result = plan([mixed], {
      mappings: [
        { fromKey: 'inter::regular', to: MISSING_SANS },
        { fromKey: 'inter::bold', to: MISSING_SANS },
      ],
      runsByNode: {
        n1: [
          { start: 0, end: 3, font: INTER_REGULAR, text: 'abc' },
          { start: 3, end: 6, font: INTER_BOLD, text: 'def' },
        ],
      },
    });

    expect(result.entries.at(0)).toMatchObject({ action: 'skip', reason: 'missing-target-font' });
  });

  it('skips empty text nodes', () => {
    expect(plan([node({ characterCount: 0 })]).entries.at(0)?.reason).toBe('empty-text');
  });

  it('skips nodes without a mapping', () => {
    const result = plan([node({ fonts: [INTER_BOLD] })]);
    expect(result.entries.at(0)?.reason).toBe('no-mapping');
  });

  it('skips nodes already using the target font', () => {
    const result = plan([node({ fonts: [POPPINS_BOLD] })], {
      mappings: [{ fromKey: makeFontKey(POPPINS_BOLD), to: POPPINS_BOLD }],
    });
    expect(result.entries.at(0)?.reason).toBe('already-target');
  });

  it('skips when the target font is not available', () => {
    const result = plan([node()], { mappings: [{ fromKey: interKey, to: MISSING_SANS }] });
    expect(result.entries.at(0)).toMatchObject({ action: 'skip', reason: 'missing-target-font' });
  });

  it('respects user exclusions', () => {
    const result = plan([node()], { excludedNodeIds: ['n1'] });
    expect(result.entries.at(0)?.reason).toBe('excluded');
  });

  it('applies the instance policy matrix to plain, main and instance text', () => {
    const plain = node({ nodeId: 'plain' });
    const main = node({ nodeId: 'main', isMainComponentText: true });
    const inherited = node({ nodeId: 'inherited', isInstanceText: true, instanceDepth: 1 });
    const override = node({
      nodeId: 'override',
      isInstanceText: true,
      instanceDepth: 1,
      hasFontOverride: true,
    });
    const nested = node({
      nodeId: 'nested',
      isInstanceText: true,
      instanceDepth: 2,
      hasFontOverride: true,
    });
    const nodes = [plain, main, inherited, override, nested];
    const result = (policy: InstancePolicy) =>
      Object.fromEntries(
        plan(nodes, { instancePolicy: policy }).entries.map((entry) => [
          entry.nodeId,
          entry.action === 'replace' ? 'replace' : entry.reason,
        ]),
      );

    expect(result('skip')).toEqual({
      plain: 'replace',
      main: 'replace',
      inherited: 'instance-main',
      override: 'instance-main',
      nested: 'instance-main',
    });
    expect(result('overrides-only')).toEqual({
      plain: 'replace',
      main: 'main-component',
      inherited: 'instance-no-override',
      override: 'replace',
      nested: 'replace',
    });
    expect(result('push-to-main')).toEqual({
      plain: 'replace',
      main: 'replace',
      inherited: 'instance-main',
      override: 'instance-main',
      nested: 'instance-main',
    });
    expect(result('all')).toEqual({
      plain: 'replace',
      main: 'replace',
      inherited: 'replace',
      override: 'replace',
      nested: 'replace',
    });
  });

  it('never edits locked instance or main text', () => {
    expect(
      plan([node({ isInstanceText: true, instanceDepth: 1, hasFontOverride: true, isLocked: true })], {
        instancePolicy: 'all',
      }).entries.at(0)?.reason,
    ).toBe('locked');
    expect(
      plan([node({ isMainComponentText: true, isLocked: true })], { instancePolicy: 'all' }).entries.at(0)
        ?.reason,
    ).toBe('locked');
  });

  it('filters a plan to a scope without changing the remaining entries', () => {
    const full = plan([node({ nodeId: 'a' }), node({ nodeId: 'b' }), node({ nodeId: 'c', isLocked: true })]);
    const filtered = filterPlanByNodeIds(full, new Set(['a', 'c']));
    expect(filtered.entries.map((entry) => entry.nodeId)).toEqual(['a', 'c']);
    expect(filtered.totals).toEqual({ total: 2, replace: 1, skip: 1 });
    expect(filtered.mappings).toEqual(full.mappings);
  });

  it('skips locked nodes so the preview matches apply', () => {
    expect(plan([node({ isLocked: true })]).entries.at(0)?.reason).toBe('locked');
  });

  it('skips style-linked text by default and can replace it explicitly', () => {
    const styled = node({ textStyleId: 'S:body' });
    expect(plan([styled]).entries.at(0)?.reason).toBe('style-linked');
    expect(plan([styled], { styleLinkedPolicy: 'replace' }).entries.at(0)?.action).toBe('replace');
  });

  it('treats an empty style id (unstyled Figma text) as unlinked', () => {
    const plain = node({ textStyleId: '' });
    expect(plan([plain]).entries.at(0)?.action).toBe('replace');
  });

  it('is deterministic regardless of input order', () => {
    const nodes = [node({ nodeId: 'b' }), node({ nodeId: 'a' })];
    const forward = plan(nodes);
    const backward = plan([...nodes].reverse());
    expect(forward.entries.map((entry) => entry.nodeId)).toEqual(['a', 'b']);
    expect(backward.entries.map((entry) => entry.nodeId)).toEqual(['a', 'b']);
  });

  it('plans each node once even if snapshots repeat', () => {
    const result = plan([node({ nodeId: 'a' }), node({ nodeId: 'a' })]);
    expect(result.entries).toHaveLength(1);
    expect(result.totals).toEqual({ total: 1, replace: 1, skip: 0 });
  });

  it('dedupes and sorts mappings', () => {
    const result = plan([node()], {
      mappings: [
        { fromKey: interKey, to: INTER_REGULAR },
        { fromKey: interKey, to: POPPINS_BOLD },
        { fromKey: makeFontKey(MISSING_SANS), to: POPPINS_BOLD },
      ],
    });
    expect(result.mappings).toHaveLength(2);
    expect(result.mappings.at(0)?.to).toEqual(INTER_REGULAR);
    expect(result.mappings.at(0)?.fromKey).toBe(interKey);
  });

  it('reconciles totals with entries', () => {
    const result = plan([
      node({ nodeId: 'a' }),
      node({ nodeId: 'b', isMixed: true }),
      node({ nodeId: 'c', characterCount: 0 }),
    ]);
    expect(result.totals.total).toBe(result.entries.length);
    expect(result.totals.replace + result.totals.skip).toBe(result.totals.total);
    expect(planEntriesByAction(result).skip.map((entry) => entry.nodeId)).toEqual(['b', 'c']);
  });

  it('uses an injected clock for generatedAt', () => {
    expect(plan([node()], { now: () => 42 }).generatedAt).toBe(42);
  });
});

describe('consolidateMappings', () => {
  it('maps every source to one target', () => {
    const mappings = consolidateMappings([interKey, makeFontKey(MISSING_SANS)], POPPINS_BOLD);
    expect(mappings).toHaveLength(2);
    expect(mappings.every((entry) => entry.to === POPPINS_BOLD)).toBe(true);
  });
});

describe('describeSkipReason', () => {
  it('explains every reason', () => {
    expect(describeSkipReason('mixed-fonts')).toContain('single target');
    expect(describeSkipReason(undefined)).toBe('Skipped');
    expect(describeSkipReason('instance-main')).toContain('component');
    expect(describeSkipReason('locked')).toContain('Locked');
    expect(describeSkipReason('style-linked')).toContain('style');
  });
});
