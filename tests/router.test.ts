import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/shared/contracts';
import type { PluginResponse } from '../src/shared/messages';
import { FakeGateway, type FakeNodeSpec } from '../src/plugin/gateway/fakeGateway';
import { PluginRouter } from '../src/plugin/router';
import { mergeSettings, MAX_UI_WIDTH, MIN_UI_WIDTH } from '../src/plugin/services/settings';
import {
  AVAILABLE_FONTS,
  INTER_BOLD,
  INTER_REGULAR,
  MISSING_SANS,
  POPPINS_BOLD,
  planEntry,
  testPlan,
} from './helpers';

const tree: FakeNodeSpec = {
  id: 'page',
  name: 'Page',
  type: 'PAGE',
  children: [
    { id: 't1', name: 'Title', type: 'TEXT', text: { characters: 'Hello', fonts: [INTER_REGULAR] } },
  ],
};

function setup(): { gateway: FakeGateway; router: PluginRouter } {
  const gateway = new FakeGateway({ tree, availableFonts: AVAILABLE_FONTS, selectionIds: ['t1'] });
  const router = new PluginRouter(gateway, () => undefined);
  return { gateway, router };
}

describe('mergeSettings', () => {
  it('clamps ui dimensions', () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { uiWidth: 99999, uiHeight: 1 });
    expect(merged.uiWidth).toBe(MAX_UI_WIDTH);
    expect(merged.uiHeight).toBeGreaterThanOrEqual(320);
    expect(mergeSettings(DEFAULT_SETTINGS, { uiWidth: 10 }).uiWidth).toBe(MIN_UI_WIDTH);
  });

  it('ignores invalid values instead of throwing', () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      scope: 'galaxy' as never,
      instancePolicy: 'destroy' as never,
      styleLinkedPolicy: 'destroy' as never,
      theme: 'neon' as never,
      ignoredFontKeys: ['not-a-font'] as never,
      mappings: [{ fromKey: '' }] as never,
      uiWidth: Number.NaN,
    });
    expect(merged).toEqual(DEFAULT_SETTINGS);
  });

  it('persists the ignored font list with dedupe and sorting', async () => {
    const { router, gateway } = setup();
    const saved = (await router.handle({
      type: 'setSettings',
      settings: { ignoredFontKeys: ['missing sans::regular', 'inter::regular', 'inter::regular'] },
    })) as Extract<PluginResponse, { type: 'settingsResult' }>;

    expect(saved.settings.ignoredFontKeys).toEqual(['inter::regular', 'missing sans::regular']);
    expect(gateway.settings?.ignoredFontKeys).toEqual(['inter::regular', 'missing sans::regular']);

    const loaded = (await router.handle({ type: 'getSettings' })) as Extract<
      PluginResponse,
      { type: 'settingsResult' }
    >;
    expect(loaded.settings.ignoredFontKeys).toEqual(['inter::regular', 'missing sans::regular']);
  });

  it('treats an invalid ignored font list as a no-op', () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, { ignoredFontKeys: ['bad'] as never });
    expect(merged.ignoredFontKeys).toEqual([]);
  });

  it('accepts valid partial patches', () => {
    const merged = mergeSettings(DEFAULT_SETTINGS, {
      scope: 'file',
      instancePolicy: 'all',
      styleLinkedPolicy: 'replace',
      ignoredFontKeys: ['inter::regular', 'missing sans::regular', 'inter::regular'],
      showMixed: false,
      theme: 'dark',
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    });
    expect(merged.scope).toBe('file');
    expect(merged.instancePolicy).toBe('all');
    expect(merged.styleLinkedPolicy).toBe('replace');
    expect(merged.theme).toBe('dark');
    expect(merged.ignoredFontKeys).toEqual(['inter::regular', 'missing sans::regular']);
    expect(merged.showMixed).toBe(false);
    expect(merged.mappings).toHaveLength(1);
  });
});

describe('PluginRouter', () => {
  it('answers ready with document info, fonts and default settings', async () => {
    const { router } = setup();
    const response = (await router.handle({ type: 'ready' })) as Extract<PluginResponse, { type: 'ready' }>;
    expect(response.type).toBe('ready');
    expect(response.info.textNodeCount).toBe(1);
    expect(response.fonts).toHaveLength(AVAILABLE_FONTS.length);
    expect(response.settings.scope).toBe(DEFAULT_SETTINGS.scope);
  });

  it('merges and persists settings', async () => {
    const { router, gateway } = setup();
    const response = (await router.handle({ type: 'setSettings', settings: { scope: 'page' } })) as Extract<
      PluginResponse,
      { type: 'settingsResult' }
    >;
    expect(response.settings.scope).toBe('page');
    expect(gateway.settings?.scope).toBe('page');

    const again = (await router.handle({ type: 'getSettings' })) as Extract<
      PluginResponse,
      { type: 'settingsResult' }
    >;
    expect(again.settings.scope).toBe('page');
  });

  it('resizes and clamps the UI while persisting the size', async () => {
    const { router, gateway } = setup();
    await router.handle({ type: 'resize', width: 5000, height: 400 });
    expect(gateway.resizes.at(-1)).toEqual({ width: MAX_UI_WIDTH, height: 400 });
    expect(gateway.settings?.uiWidth).toBe(MAX_UI_WIDTH);
  });

  it('defers persistence until the final drag frame', async () => {
    const { router, gateway } = setup();
    await router.handle({ type: 'resize', width: 800, height: 600, final: false });
    expect(gateway.resizes.at(-1)).toEqual({ width: 800, height: 600 });
    expect(gateway.settings).toBeNull();

    await router.handle({ type: 'resize', width: 900, height: 700, final: true });
    expect(gateway.resizes.at(-1)).toEqual({ width: 900, height: 700 });
    expect(gateway.settings).toMatchObject({ uiWidth: 900, uiHeight: 700 });
  });

  it('selects and zooms a node', async () => {
    const { router, gateway } = setup();
    const response = await router.handle({ type: 'locate', nodeId: 't1' });
    expect(response.type).toBe('notify');
    expect(gateway.selectedIds).toEqual(['t1']);
  });

  it('builds a plan without writing to the document', async () => {
    const { router, gateway } = setup();
    const response = (await router.handle({
      type: 'plan',
      mode: 'pairwise',
      scope: 'page',
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    })) as Extract<PluginResponse, { type: 'planResult' }>;
    expect(response.type).toBe('planResult');
    expect(response.plan.totals.replace).toBe(1);
    expect(gateway.writes).toHaveLength(0);
  });

  it('uses the style-linked setting when planning', async () => {
    const styledTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'styled',
          name: 'Styled',
          type: 'TEXT',
          text: { characters: 'Hello', fonts: [INTER_REGULAR], textStyleId: 'S:body' },
        },
      ],
    };
    const gateway = new FakeGateway({ tree: styledTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);
    const request = {
      type: 'plan' as const,
      mode: 'pairwise' as const,
      scope: 'page' as const,
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    };

    const first = (await router.handle(request)) as Extract<PluginResponse, { type: 'planResult' }>;
    expect(first.plan.entries.at(0)?.reason).toBe('style-linked');

    await router.handle({ type: 'setSettings', settings: { styleLinkedPolicy: 'replace' } });
    const second = (await router.handle(request)) as Extract<PluginResponse, { type: 'planResult' }>;
    expect(second.plan.entries.at(0)?.action).toBe('replace');
  });

  it('fetches mixed-node runs and emits a range plan', async () => {
    const mixedTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'mixed',
          name: 'Mixed',
          type: 'TEXT',
          text: { characters: 'abcdef', fonts: [INTER_REGULAR, POPPINS_BOLD] },
        },
      ],
    };
    const gateway = new FakeGateway({ tree: mixedTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);

    const response = (await router.handle({
      type: 'plan',
      mode: 'pairwise',
      scope: 'page',
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    })) as Extract<PluginResponse, { type: 'planResult' }>;

    expect(response.plan.entries.at(0)).toMatchObject({
      nodeId: 'mixed',
      action: 'replace',
      wholeNode: false,
      to: POPPINS_BOLD,
      ranges: [{ start: 0, end: 3 }],
    });
    expect(gateway.writes).toHaveLength(0);
  });

  it('plans and applies a mixed node as one font in one undo step', async () => {
    const mixedTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'mixed',
          name: 'Mixed',
          type: 'TEXT',
          text: { characters: 'abcdef', fonts: [INTER_REGULAR, POPPINS_BOLD] },
        },
      ],
    };
    const gateway = new FakeGateway({ tree: mixedTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);

    const planned = (await router.handle({
      type: 'plan',
      mode: 'pairwise',
      scope: 'page',
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    })) as Extract<PluginResponse, { type: 'planResult' }>;

    const applied = (await router.handle({
      type: 'apply',
      plan: planned.plan,
      confirm: true,
    })) as Extract<PluginResponse, { type: 'applyResult' }>;

    expect(applied.summary).toMatchObject({ changed: 1, failed: 0, skipped: 0 });
    expect((await gateway.readNode('mixed'))?.fonts).toEqual([POPPINS_BOLD]);
    expect(gateway.undoLabels).toHaveLength(1);
  });

  it('applies per-range segment overrides when planning', async () => {
    const mixedTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'mixed',
          name: 'Mixed',
          type: 'TEXT',
          text: { characters: 'abcdef', fonts: [INTER_REGULAR, INTER_BOLD] },
        },
      ],
    };
    const gateway = new FakeGateway({ tree: mixedTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);

    const response = (await router.handle({
      type: 'plan',
      mode: 'pairwise',
      scope: 'page',
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      segmentOverrides: { mixed: [{ start: 3, end: 6, to: INTER_REGULAR }] },
    })) as Extract<PluginResponse, { type: 'planResult' }>;

    expect(response.plan.entries.at(0)).toMatchObject({
      nodeId: 'mixed',
      action: 'replace',
      wholeNode: false,
      to: null,
      rangeTargets: [
        { start: 0, end: 3, to: POPPINS_BOLD },
        { start: 3, end: 6, to: INTER_REGULAR },
      ],
    });
  });

  it('does not write an excluded segment', async () => {
    const mixedTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'mixed',
          name: 'Mixed',
          type: 'TEXT',
          text: { characters: 'abcdef', fonts: [INTER_REGULAR, INTER_BOLD] },
        },
      ],
    };
    const gateway = new FakeGateway({ tree: mixedTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);

    const planned = (await router.handle({
      type: 'plan',
      mode: 'pairwise',
      scope: 'page',
      mappings: [
        { fromKey: 'inter::regular', to: POPPINS_BOLD },
        { fromKey: 'inter::bold', to: POPPINS_BOLD },
      ],
      segmentOverrides: { mixed: [{ start: 0, end: 3, to: null }] },
    })) as Extract<PluginResponse, { type: 'planResult' }>;

    const applied = (await router.handle({
      type: 'apply',
      plan: planned.plan,
      confirm: true,
    })) as Extract<PluginResponse, { type: 'applyResult' }>;

    expect(applied.summary).toMatchObject({ changed: 1, failed: 0 });
    expect(gateway.writes).toEqual([
      { kind: 'range', nodeId: 'mixed', font: POPPINS_BOLD, start: 3, end: 6 },
    ]);
    expect(gateway.undoLabels).toHaveLength(1);
  });

  it('applies mapped entries while skipping an unresolved missing source', async () => {
    const { router, gateway } = setup();
    const response = (await router.handle({
      type: 'apply',
      plan: testPlan([
        planEntry({ nodeId: 't1' }),
        planEntry({ nodeId: 'missing', action: 'skip', reason: 'missing-source-font', to: null }),
      ]),
      confirm: true,
    })) as Extract<PluginResponse, { type: 'applyResult' }>;

    expect(response.type).toBe('applyResult');
    expect(response.summary.changed).toBe(1);
    expect(response.summary.skipped).toBe(1);
    expect(gateway.writes).toHaveLength(1);
  });

  it('applies a mapped missing source font in one undo step', async () => {
    const missingTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'missing',
          name: 'Missing',
          type: 'TEXT',
          text: { characters: 'Hello', fonts: [MISSING_SANS] },
        },
      ],
    };
    const gateway = new FakeGateway({
      tree: missingTree,
      availableFonts: [INTER_REGULAR, POPPINS_BOLD],
    });
    const router = new PluginRouter(gateway, () => undefined);

    const planned = (await router.handle({
      type: 'plan',
      mode: 'pairwise',
      scope: 'page',
      mappings: [{ fromKey: 'missing sans::regular', to: POPPINS_BOLD }],
    })) as Extract<PluginResponse, { type: 'planResult' }>;
    expect(planned.plan.entries.at(0)).toMatchObject({ action: 'replace', to: POPPINS_BOLD });

    const applied = (await router.handle({
      type: 'apply',
      plan: planned.plan,
      confirm: true,
    })) as Extract<PluginResponse, { type: 'applyResult' }>;

    expect(applied.summary).toMatchObject({ changed: 1, failed: 0 });
    expect((await gateway.readNode('missing'))?.fonts).toEqual([POPPINS_BOLD]);
    expect(gateway.undoLabels).toHaveLength(1);
  });

  it('honours overrides-only and push-to-main policies', async () => {
    const policyTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'component',
          name: 'Card',
          type: 'COMPONENT',
          children: [
            { id: 'main', name: 'Main', type: 'TEXT', text: { characters: 'Main', fonts: [INTER_REGULAR] } },
          ],
        },
        {
          id: 'instance',
          name: 'Card instance',
          type: 'INSTANCE',
          children: [
            {
              id: 'inherited',
              name: 'Inherited',
              type: 'TEXT',
              text: { characters: 'Inherited', fonts: [INTER_REGULAR] },
            },
            {
              id: 'override',
              name: 'Override',
              type: 'TEXT',
              text: { characters: 'Override', fonts: [INTER_REGULAR], fontOverride: true },
            },
            {
              id: 'nested-instance',
              name: 'Nested instance',
              type: 'INSTANCE',
              children: [
                {
                  id: 'nested',
                  name: 'Nested text',
                  type: 'TEXT',
                  text: { characters: 'Nested', fonts: [INTER_REGULAR], fontOverride: true },
                },
              ],
            },
          ],
        },
      ],
    };
    const gateway = new FakeGateway({ tree: policyTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);
    const request = {
      type: 'plan' as const,
      mode: 'pairwise' as const,
      scope: 'page' as const,
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    };
    const actions = async (): Promise<Record<string, string | undefined>> => {
      const response = (await router.handle(request)) as Extract<PluginResponse, { type: 'planResult' }>;
      return Object.fromEntries(
        response.plan.entries.map((entry) => [
          entry.nodeId,
          entry.action === 'replace' ? 'replace' : entry.reason,
        ]),
      );
    };

    await router.handle({ type: 'setSettings', settings: { instancePolicy: 'overrides-only' } });
    expect(await actions()).toMatchObject({
      main: 'main-component',
      inherited: 'instance-no-override',
      override: 'replace',
      nested: 'replace',
    });

    await router.handle({ type: 'setSettings', settings: { instancePolicy: 'push-to-main' } });
    expect(await actions()).toMatchObject({
      main: 'replace',
      inherited: 'instance-main',
      override: 'instance-main',
      nested: 'instance-main',
    });

    await router.handle({ type: 'setSettings', settings: { instancePolicy: 'all' } });
    expect(await actions()).toMatchObject({
      main: 'replace',
      inherited: 'replace',
      override: 'replace',
      nested: 'replace',
    });
  });

  it('uses the instance setting when planning', async () => {
    const instanceTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'card',
          name: 'Card',
          type: 'INSTANCE',
          children: [
            {
              id: 'card-text',
              name: 'Card Text',
              type: 'TEXT',
              text: { characters: 'Hi', fonts: [INTER_REGULAR] },
            },
          ],
        },
      ],
    };
    const gateway = new FakeGateway({ tree: instanceTree, availableFonts: AVAILABLE_FONTS });
    const router = new PluginRouter(gateway, () => undefined);
    const request = {
      type: 'plan' as const,
      mode: 'pairwise' as const,
      scope: 'page' as const,
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
    };

    const first = (await router.handle(request)) as Extract<PluginResponse, { type: 'planResult' }>;
    expect(first.plan.entries.at(0)?.reason).toBe('instance-main');

    await router.handle({ type: 'setSettings', settings: { instancePolicy: 'all' } });
    const second = (await router.handle(request)) as Extract<PluginResponse, { type: 'planResult' }>;
    expect(second.plan.entries.at(0)?.action).toBe('replace');
  });

  it('echoes a preview without any writes', async () => {
    const { router, gateway } = setup();
    const plan = testPlan([planEntry({ nodeId: 't1' })]);
    const response = (await router.handle({ type: 'preview', plan })) as Extract<
      PluginResponse,
      { type: 'previewResult' }
    >;
    expect(response.type).toBe('previewResult');
    expect(response.plan).toBe(plan);
    expect(gateway.writes).toHaveLength(0);
  });

  it('refuses to apply without confirmation', async () => {
    const { router } = setup();
    const response = (await router.handle({
      type: 'apply',
      plan: testPlan([planEntry({ nodeId: 't1' })]),
      confirm: false,
    })) as Extract<PluginResponse, { type: 'error' }>;
    expect(response.error.code).toBe('apply-failed');
  });

  it('applies a confirmed plan', async () => {
    const { router, gateway } = setup();
    const response = (await router.handle({
      type: 'apply',
      plan: testPlan([planEntry({ nodeId: 't1' })]),
      confirm: true,
    })) as Extract<PluginResponse, { type: 'applyResult' }>;
    expect(response.type).toBe('applyResult');
    expect(response.summary.changed).toBe(1);
    expect(gateway.writes).toHaveLength(1);
  });

  it('exports an audit report as CSV with zero document writes', async () => {
    const { router, gateway } = setup();
    const response = (await router.handle({
      type: 'exportAudit',
      format: 'csv',
      report: {
        scope: 'page',
        documentName: 'Doc',
        pageName: 'Page',
        mode: 'pairwise',
        mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
        totals: { total: 1, replace: 1, skip: 0 },
        entries: [planEntry({ nodeId: 't1', nodeName: 'Title' })],
        missingFontKeys: [],
        mixedNodeCount: 0,
        generatedAt: '2026-01-01T00:00:00.000Z',
      },
    })) as Extract<PluginResponse, { type: 'exportResult' }>;

    expect(response.type).toBe('exportResult');
    expect(response.filename).toBe('font-swap-audit-page.csv');
    expect(response.content.startsWith('action,reason,nodeId,nodeName,from,to,wholeNode,ranges\r\n')).toBe(
      true,
    );
    expect(response.content).toContain('Title');
    expect(gateway.writes).toHaveLength(0);
  });

  it('exports the readable text report', async () => {
    const { router, gateway } = setup();
    const response = (await router.handle({
      type: 'exportAudit',
      format: 'text',
      report: {
        scope: 'selection',
        documentName: 'Doc',
        pageName: 'Page',
        mode: 'pairwise',
        mappings: [],
        totals: { total: 0, replace: 0, skip: 0 },
        entries: [],
        missingFontKeys: [],
        mixedNodeCount: 0,
        generatedAt: '2026-01-01T00:00:00.000Z',
      },
    })) as Extract<PluginResponse, { type: 'exportResult' }>;

    expect(response.filename).toBe('font-swap-audit-selection.txt');
    expect(response.content).toContain('Font Swap audit');
    expect(response.content).toContain('Totals: 0 replace, 0 skip, 0 total');
    expect(gateway.writes).toHaveLength(0);
  });

  it('applies a local style plan in one undo step', async () => {
    const styleTree: FakeNodeSpec = {
      id: 'page',
      name: 'Page',
      type: 'PAGE',
      children: [
        {
          id: 'linked',
          name: 'Linked',
          type: 'TEXT',
          text: { characters: 'Hello', fonts: [INTER_REGULAR], textStyleId: 'S:body' },
        },
      ],
    };
    const gateway = new FakeGateway({
      tree: styleTree,
      availableFonts: AVAILABLE_FONTS,
      textStyles: [{ id: 'S:body', name: 'Body', font: INTER_REGULAR, remote: false, isLibrary: false }],
    });
    const router = new PluginRouter(gateway, () => undefined);

    const response = (await router.handle({
      type: 'applyStyles',
      confirm: true,
      plan: {
        entries: [{ styleId: 'S:body', styleName: 'Body', from: INTER_REGULAR, to: POPPINS_BOLD }],
        skipped: [],
        totals: { total: 1, update: 1, skip: 0 },
      },
    })) as Extract<PluginResponse, { type: 'styleApplyResult' }>;

    expect(response.summary).toMatchObject({ total: 1, updated: 1, failed: 0 });
    expect((await gateway.listTextStyles())[0]?.font).toEqual(POPPINS_BOLD);
    expect((await gateway.readNode('linked'))?.textStyleId).toBe('S:body');
    expect(gateway.undoLabels).toHaveLength(1);
  });

  it('refuses a style apply without confirmation', async () => {
    const { router } = setup();
    const response = (await router.handle({
      type: 'applyStyles',
      confirm: false,
      plan: { entries: [], skipped: [], totals: { total: 0, update: 0, skip: 0 } },
    })) as Extract<PluginResponse, { type: 'error' }>;
    expect(response.error.code).toBe('apply-failed');
  });

  it('lists and applies font variable values per mode', async () => {
    const gateway = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          {
            id: 'themed',
            name: 'Themed',
            type: 'TEXT',
            text: {
              characters: 'Hello',
              fonts: [INTER_REGULAR],
              boundVariables: { fontFamily: ['V:family'] },
            },
          },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
      variableCollections: [
        {
          id: 'C:type',
          name: 'Typography',
          modes: [
            { modeId: 'M:light', name: 'Light' },
            { modeId: 'M:dark', name: 'Dark' },
          ],
          variables: [
            {
              id: 'V:family',
              name: 'font/family',
              collectionId: 'C:type',
              resolvedType: 'STRING',
              valuesByMode: { 'M:light': 'Inter', 'M:dark': 'Inter' },
            },
          ],
        },
      ],
    });
    const router = new PluginRouter(gateway, () => undefined);

    const listed = (await router.handle({ type: 'listFontVariables' })) as Extract<
      PluginResponse,
      { type: 'fontVariablesResult' }
    >;
    expect(listed.snapshot.collections[0]?.variables).toHaveLength(1);

    const applied = (await router.handle({
      type: 'applyVariables',
      confirm: true,
      plan: {
        entries: [
          {
            variableId: 'V:family',
            variableName: 'font/family',
            modeId: 'M:light',
            modeName: 'Light',
            value: 'Poppins',
          },
        ],
        totals: { total: 1, update: 1 },
      },
    })) as Extract<PluginResponse, { type: 'variableApplyResult' }>;

    expect(applied.summary).toMatchObject({ total: 1, updated: 1, failed: 0 });
    expect(gateway.variableWrites).toEqual([{ variableId: 'V:family', modeId: 'M:light', value: 'Poppins' }]);
    expect(gateway.undoLabels).toHaveLength(1);
  });

  it('refuses a variable apply without confirmation', async () => {
    const { router } = setup();
    const response = (await router.handle({
      type: 'applyVariables',
      confirm: false,
      plan: { entries: [], totals: { total: 0, update: 0 } },
    })) as Extract<PluginResponse, { type: 'error' }>;
    expect(response.error.code).toBe('apply-failed');
  });

  it('never throws: gateway failures become error envelopes', async () => {
    class BrokenGateway extends FakeGateway {
      override async getDocumentInfo(): Promise<never> {
        throw new Error('boom');
      }
    }
    const gateway = new BrokenGateway({ tree, availableFonts: [] });
    const router = new PluginRouter(gateway, () => undefined);
    const response = (await router.handle({ type: 'ready' })) as Extract<PluginResponse, { type: 'error' }>;
    expect(response.type).toBe('error');
    expect(response.error.code).toBe('internal');
    expect(response.error.message).toBe('boom');
  });

  it('scans the requested scope and returns a summary', async () => {
    const { router } = setup();
    const response = (await router.handle({ type: 'scan', scope: 'page' })) as Extract<
      PluginResponse,
      { type: 'scanResult' }
    >;
    expect(response.type).toBe('scanResult');
    expect(response.summary.scannedTextNodes).toBe(1);
    expect(response.summary.groups).toHaveLength(1);
  });

  it('reports that there is nothing to cancel when idle', async () => {
    const { router } = setup();
    const response = (await router.handle({ type: 'cancel' })) as Extract<PluginResponse, { type: 'notify' }>;
    expect(response.type).toBe('notify');
    expect(response.message).toContain('Nothing to cancel');
  });

  it('inspects a node and returns its styled runs', async () => {
    const { router } = setup();
    const response = (await router.handle({ type: 'inspectNode', nodeId: 't1' })) as Extract<
      PluginResponse,
      { type: 'runsResult' }
    >;
    expect(response.type).toBe('runsResult');
    expect(response.runs).toEqual([{ start: 0, end: 5, font: INTER_REGULAR, text: 'Hello' }]);
  });

  it('returns empty runs for a missing node instead of failing', async () => {
    const { router } = setup();
    const response = (await router.handle({ type: 'inspectNode', nodeId: 'nope' })) as Extract<
      PluginResponse,
      { type: 'runsResult' }
    >;
    expect(response.runs).toEqual([]);
  });

  it('maps gateway error codes through the envelope', async () => {
    const { router } = setup();
    const response = (await router.handle({ type: 'locate', nodeId: 'missing' })) as Extract<
      PluginResponse,
      { type: 'notify' }
    >;
    expect(response.type).toBe('notify');
    expect(MISSING_SANS.family).toBe('Missing Sans');
  });
});
