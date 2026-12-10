import { describe, expect, it } from 'vitest';
import type { FontRef, ReplacementPlan } from '../src/shared/contracts';
import { makeFontKey } from '../src/shared/fontKey';
import { FakeGateway, type FakeNodeSpec } from '../src/plugin/gateway/fakeGateway';
import { applyPlan } from '../src/plugin/services/apply';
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
  planEntry,
  testPlan,
} from './helpers';

const tree: FakeNodeSpec = {
  id: 'page',
  name: 'Page',
  type: 'PAGE',
  children: [
    { id: 'a', name: 'A', type: 'TEXT', text: { characters: 'Hello', fonts: [INTER_REGULAR] } },
    { id: 'b', name: 'B', type: 'TEXT', text: { characters: 'World', fonts: [INTER_REGULAR] } },
    {
      id: 'locked',
      name: 'Locked',
      type: 'TEXT',
      text: { characters: 'Lock', fonts: [INTER_REGULAR], locked: true },
    },
  ],
};

function gateway(): FakeGateway {
  return new FakeGateway({ tree, availableFonts: AVAILABLE_FONTS });
}

function variableGateway(): FakeGateway {
  return new FakeGateway({
    tree,
    availableFonts: AVAILABLE_FONTS,
    variableCollections: [
      {
        id: 'C:type',
        name: 'Typography',
        modes: [{ modeId: 'M:base', name: 'Base' }],
        variables: [
          {
            id: FAMILY_VARIABLE.id,
            name: FAMILY_VARIABLE.name,
            collectionId: FAMILY_VARIABLE.collectionId,
            resolvedType: 'STRING',
            valuesByMode: { 'M:base': 'Inter' },
          },
          {
            id: STYLE_VARIABLE.id,
            name: STYLE_VARIABLE.name,
            collectionId: STYLE_VARIABLE.collectionId,
            resolvedType: 'STRING',
            valuesByMode: { 'M:base': 'Regular' },
          },
          {
            id: WEIGHT_VARIABLE.id,
            name: WEIGHT_VARIABLE.name,
            collectionId: WEIGHT_VARIABLE.collectionId,
            resolvedType: 'FLOAT',
            valuesByMode: { 'M:base': 400 },
          },
        ],
      },
    ],
  });
}

const noop = (): void => undefined;

describe('applyPlan', () => {
  it('loads every target font before the first write', async () => {
    const events: string[] = [];
    const base = gateway();
    const spy = new Proxy(base, {
      get(target, property, receiver) {
        if (property === 'loadFont') {
          return async (font: FontRef) => {
            events.push(`load:${makeFontKey(font)}`);
            return base.loadFont(font);
          };
        }
        if (property === 'setNodeFont') {
          return async (nodeId: string, font: FontRef) => {
            events.push(`write:${nodeId}`);
            return base.setNodeFont(nodeId, font);
          };
        }
        return Reflect.get(target, property, receiver) as unknown;
      },
    }) as FakeGateway;

    const plan = testPlan([
      planEntry({ nodeId: 'a', ranges: [{ start: 0, end: 5 }] }),
      planEntry({ nodeId: 'b' }),
    ]);
    await applyPlan(spy, plan);

    const firstWrite = events.findIndex((event) => event.startsWith('write:'));
    expect(firstWrite).toBeGreaterThan(-1);
    expect(events.slice(0, firstWrite).every((event) => event.startsWith('load:'))).toBe(true);
    expect(events.filter((event) => event.startsWith('load:'))).toHaveLength(1);
  });

  it('applies a whole-node plan and records one undo step', async () => {
    const gw = gateway();
    const summary = await applyPlan(gw, testPlan([planEntry({ nodeId: 'a' })]));
    expect(summary).toMatchObject({ total: 1, changed: 1, skipped: 0, failed: 0 });
    expect((await gw.readNode('a'))?.fonts).toEqual([POPPINS_BOLD]);
    expect(gw.undoLabels).toEqual(['Font Swap: 1 node']);
    expect(gw.notifications.at(-1)?.message).toContain('1 node updated');
  });

  it('binds only the selected fields for a partial variable target', async () => {
    const gw = variableGateway();
    const summary = await applyPlan(gw, testPlan([planEntry({ nodeId: 'a', to: FAMILY_ONLY_TARGET })]));

    expect(summary).toMatchObject({ total: 1, changed: 1, skipped: 0, failed: 0 });
    expect(gw.loadedFonts).toEqual([]);
    expect(gw.writes).toEqual([]);
    expect(gw.variableBindings).toEqual([
      { nodeId: 'a', field: 'fontFamily', variableId: FAMILY_VARIABLE.id },
    ]);
    expect(gw.preparedVariableTargets).toEqual([{ nodeId: 'a', target: FAMILY_ONLY_TARGET }]);
    expect(gw.undoLabels).toEqual(['Font Swap: 1 node']);
  });

  it('binds family, style and weight together for a full variable target', async () => {
    const gw = variableGateway();
    const summary = await applyPlan(gw, testPlan([planEntry({ nodeId: 'a', to: FULL_VARIABLE_TARGET })]));

    expect(summary).toMatchObject({ changed: 1, failed: 0 });
    expect(gw.variableBindings).toEqual([
      { nodeId: 'a', field: 'fontFamily', variableId: FAMILY_VARIABLE.id },
      { nodeId: 'a', field: 'fontStyle', variableId: STYLE_VARIABLE.id },
      { nodeId: 'a', field: 'fontWeight', variableId: WEIGHT_VARIABLE.id },
    ]);
    expect(gw.undoLabels).toHaveLength(1);
  });

  it('binds variable targets per range on a mixed node', async () => {
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          {
            id: 'mixed',
            name: 'Mixed',
            type: 'TEXT',
            text: {
              characters: 'abcdef',
              fonts: [INTER_REGULAR, INTER_BOLD],
              runs: [
                { start: 0, end: 3, font: INTER_REGULAR },
                { start: 3, end: 6, font: INTER_BOLD },
              ],
            },
          },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
      variableCollections: [
        {
          id: 'C:type',
          name: 'Typography',
          modes: [{ modeId: 'M:base', name: 'Base' }],
          variables: [
            {
              id: FAMILY_VARIABLE.id,
              name: FAMILY_VARIABLE.name,
              collectionId: FAMILY_VARIABLE.collectionId,
              resolvedType: 'STRING',
              valuesByMode: { 'M:base': 'Inter' },
            },
          ],
        },
      ],
    });
    const entry = planEntry({
      nodeId: 'mixed',
      from: [INTER_REGULAR, INTER_BOLD],
      to: null,
      wholeNode: false,
      ranges: [
        { start: 0, end: 3 },
        { start: 3, end: 6 },
      ],
      rangeTargets: [
        { start: 0, end: 3, to: FAMILY_ONLY_TARGET },
        { start: 3, end: 6, to: POPPINS_BOLD },
      ],
    });

    const summary = await applyPlan(gw, testPlan([entry]));

    expect(summary).toMatchObject({ changed: 1, failed: 0 });
    expect(gw.variableBindings).toEqual([
      { nodeId: 'mixed', field: 'fontFamily', variableId: FAMILY_VARIABLE.id, start: 0, end: 3 },
    ]);
    expect(gw.writes).toEqual([{ kind: 'range', nodeId: 'mixed', font: POPPINS_BOLD, start: 3, end: 6 }]);
    expect(gw.undoLabels).toHaveLength(1);
  });

  it('fails only entries with missing or wrongly typed variables', async () => {
    const gw = variableGateway();
    const plan = testPlan([
      planEntry({
        nodeId: 'a',
        to: { kind: 'variables', family: { ...FAMILY_VARIABLE, id: 'V:gone' } },
      }),
      planEntry({
        nodeId: 'b',
        to: { kind: 'variables', weight: FAMILY_VARIABLE },
      }),
    ]);

    const summary = await applyPlan(gw, plan);

    expect(summary).toMatchObject({ changed: 0, failed: 2 });
    expect(summary.errors.map((error) => error.code)).toEqual([
      'variable-not-found',
      'variable-unsupported',
    ]);
    expect(gw.variableBindings).toHaveLength(0);
    expect(gw.undoLabels).toHaveLength(0);
  });

  it('uses range writes for non-whole-node entries', async () => {
    const gw = gateway();
    const entry = planEntry({ nodeId: 'a', wholeNode: false, ranges: [{ start: 0, end: 2 }] });
    await applyPlan(gw, testPlan([entry]));
    expect(gw.writes).toEqual([{ kind: 'range', nodeId: 'a', font: POPPINS_BOLD, start: 0, end: 2 }]);
  });

  it('turns a 3-font range plan into one font with one undo step', async () => {
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          {
            id: 'mixed',
            name: 'Mixed',
            type: 'TEXT',
            text: {
              characters: 'abcdefghi',
              fonts: [INTER_REGULAR, INTER_BOLD, POPPINS_BOLD],
              runs: [
                { start: 0, end: 3, font: INTER_REGULAR },
                { start: 3, end: 6, font: INTER_BOLD },
                { start: 6, end: 9, font: POPPINS_BOLD },
              ],
            },
          },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
    });
    const entry = planEntry({
      nodeId: 'mixed',
      from: [INTER_REGULAR, INTER_BOLD, POPPINS_BOLD],
      wholeNode: false,
      ranges: [{ start: 0, end: 6 }],
    });

    const summary = await applyPlan(gw, testPlan([entry]));

    expect(summary).toMatchObject({ changed: 1, failed: 0, skipped: 0 });
    expect((await gw.readNode('mixed'))?.fonts).toEqual([POPPINS_BOLD]);
    expect(gw.writes).toEqual([{ kind: 'range', nodeId: 'mixed', font: POPPINS_BOLD, start: 0, end: 6 }]);
    expect(gw.undoLabels).toEqual(['Font Swap: 1 node']);
  });

  it('writes per-range targets from rangeTargets', async () => {
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          {
            id: 'mixed',
            name: 'Mixed',
            type: 'TEXT',
            text: {
              characters: 'abcdef',
              fonts: [INTER_REGULAR, INTER_BOLD],
              runs: [
                { start: 0, end: 3, font: INTER_REGULAR },
                { start: 3, end: 6, font: INTER_BOLD },
              ],
            },
          },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
    });
    const entry = planEntry({
      nodeId: 'mixed',
      from: [INTER_REGULAR, INTER_BOLD],
      to: null,
      wholeNode: false,
      ranges: [
        { start: 0, end: 3 },
        { start: 3, end: 6 },
      ],
      rangeTargets: [
        { start: 0, end: 3, to: POPPINS_BOLD },
        { start: 3, end: 6, to: INTER_REGULAR },
      ],
    });

    const summary = await applyPlan(gw, testPlan([entry]));

    expect(summary).toMatchObject({ changed: 1, failed: 0, skipped: 0 });
    expect(gw.loadedFonts).toEqual([POPPINS_BOLD, INTER_REGULAR]);
    expect(gw.writes).toEqual([
      { kind: 'range', nodeId: 'mixed', font: POPPINS_BOLD, start: 0, end: 3 },
      { kind: 'range', nodeId: 'mixed', font: INTER_REGULAR, start: 3, end: 6 },
    ]);
    expect((await gw.readNode('mixed'))?.fonts).toEqual([POPPINS_BOLD, INTER_REGULAR]);
    expect(gw.undoLabels).toHaveLength(1);
  });

  it('refuses a stale range plan before writing', async () => {
    const gw = gateway();
    const entry = planEntry({
      nodeId: 'a',
      from: [INTER_REGULAR, INTER_BOLD],
      wholeNode: false,
      ranges: [{ start: 0, end: 2 }],
    });
    const summary = await applyPlan(gw, testPlan([entry]));

    expect(summary).toMatchObject({ changed: 0, failed: 1, skipped: 0 });
    expect(summary.errors.at(0)).toMatchObject({ nodeId: 'a', code: 'node-changed' });
    expect(gw.writes).toHaveLength(0);
  });

  it('reports locked nodes without aborting the run', async () => {
    const gw = gateway();
    const plan: ReplacementPlan = testPlan([
      planEntry({ nodeId: 'a' }),
      planEntry({ nodeId: 'locked' }),
      planEntry({ nodeId: 'b' }),
    ]);
    const summary = await applyPlan(gw, plan);
    expect(summary).toMatchObject({ changed: 2, failed: 1, skipped: 0 });
    expect(summary.errors.at(0)).toMatchObject({ nodeId: 'locked', code: 'node-locked' });
    expect((await gw.readNode('b'))?.fonts).toEqual([POPPINS_BOLD]);
    expect(gw.notifications.at(-1)?.error).toBe(true);
  });

  it('refuses to overwrite a node whose font changed to an unrelated font', async () => {
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          { id: 'a', name: 'A', type: 'TEXT', text: { characters: 'Hello', fonts: [INTER_BOLD] } },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
    });
    const summary = await applyPlan(gw, testPlan([planEntry({ nodeId: 'a' })]));
    expect(summary).toMatchObject({ changed: 0, failed: 1, skipped: 0 });
    expect(summary.errors.at(0)).toMatchObject({ nodeId: 'a', code: 'node-changed' });
    expect(summary.errors.at(0)?.message).toContain('expected Inter Regular');
    expect(summary.errors.at(0)?.message).toContain('rescan and apply again');
    expect(gw.writes).toHaveLength(0);
  });

  it('counts a node already at the target as changed without rewriting it', async () => {
    // Main-component writes make instance text inherit the target before its own
    // entry is processed; that must not surface as a stale-plan failure.
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          { id: 'a', name: 'A', type: 'TEXT', text: { characters: 'Hello', fonts: [POPPINS_BOLD] } },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
    });
    const summary = await applyPlan(gw, testPlan([planEntry({ nodeId: 'a' })]));

    expect(summary).toMatchObject({ changed: 1, failed: 0, skipped: 0 });
    expect(summary.errors).toEqual([]);
    expect(gw.writes).toHaveLength(0);
  });

  it('counts a variable target already bound on an inherited instance as changed', async () => {
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          {
            id: 'a',
            name: 'A',
            type: 'TEXT',
            text: {
              characters: 'Hello',
              fonts: [POPPINS_BOLD],
              boundVariables: { fontFamily: [FAMILY_VARIABLE.id] },
            },
          },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
    });
    const summary = await applyPlan(
      gw,
      testPlan([planEntry({ nodeId: 'a', to: FAMILY_ONLY_TARGET })]),
    );

    expect(summary).toMatchObject({ changed: 1, failed: 0, skipped: 0 });
    expect(gw.variableBindings).toHaveLength(0);
  });

  it('counts inherited instance text that already resolves to the variable font', async () => {
    const gw = new FakeGateway({
      tree: {
        id: 'page',
        name: 'Page',
        type: 'PAGE',
        children: [
          {
            id: 'card',
            name: 'Card',
            type: 'INSTANCE',
            mainComponentId: 'C:card',
            children: [
              {
                id: 'a',
                name: 'Card text',
                type: 'TEXT',
                text: { characters: 'Hello', fonts: [POPPINS_BOLD] },
              },
            ],
          },
        ],
      },
      availableFonts: AVAILABLE_FONTS,
      variableCollections: [
        {
          id: 'C:type',
          name: 'Typography',
          modes: [{ modeId: 'M:light', name: 'Light' }],
          variables: [
            {
              id: FAMILY_VARIABLE.id,
              name: FAMILY_VARIABLE.name,
              collectionId: 'C:type',
              resolvedType: 'STRING',
              valuesByMode: { 'M:light': 'Poppins' },
            },
          ],
        },
      ],
    });
    const summary = await applyPlan(
      gw,
      testPlan([planEntry({ nodeId: 'a', to: FAMILY_ONLY_TARGET })]),
    );

    expect(summary).toMatchObject({ changed: 1, failed: 0, skipped: 0 });
    expect(gw.variableBindings).toHaveLength(0);
  });

  it('writes each node once when a plan repeats an entry', async () => {
    const gw = gateway();
    const summary = await applyPlan(
      gw,
      testPlan([planEntry({ nodeId: 'a' }), planEntry({ nodeId: 'a' })]),
    );

    expect(summary).toMatchObject({ total: 2, changed: 1, skipped: 1, failed: 0 });
    expect(summary.errors).toEqual([]);
    expect(gw.writes).toHaveLength(1);
  });

  it('reports a deleted node before attempting a write', async () => {
    const gw = gateway();
    const summary = await applyPlan(gw, testPlan([planEntry({ nodeId: 'gone' })]));
    expect(summary).toMatchObject({ changed: 0, failed: 1, skipped: 0 });
    expect(summary.errors.at(0)).toMatchObject({ nodeId: 'gone', code: 'node-deleted' });
    expect(gw.writes).toHaveLength(0);
  });

  it('fails only the nodes whose target font cannot load', async () => {
    const gw = gateway();
    const plan: ReplacementPlan = testPlan([
      planEntry({ nodeId: 'a', to: MISSING_SANS }),
      planEntry({ nodeId: 'b', to: POPPINS_BOLD }),
    ]);
    const summary = await applyPlan(gw, plan);
    expect(summary).toMatchObject({ changed: 1, failed: 1 });
    expect(summary.errors.at(0)).toMatchObject({ code: 'font-load-failed' });
    expect((await gw.readNode('a'))?.fonts).toEqual([INTER_REGULAR]);
  });

  it('counts skipped entries without writing', async () => {
    const gw = gateway();
    const plan = testPlan([planEntry({ nodeId: 'a', action: 'skip', reason: 'mixed-fonts', to: null })]);
    const summary = await applyPlan(gw, plan);
    expect(summary).toMatchObject({ total: 1, changed: 0, skipped: 1, failed: 0 });
    expect(gw.writes).toHaveLength(0);
    expect(gw.undoLabels).toHaveLength(0);
  });

  it('reconciles changed + skipped + failed with total', async () => {
    const gw = gateway();
    const plan = testPlan([
      planEntry({ nodeId: 'a' }),
      planEntry({ nodeId: 'locked' }),
      planEntry({ nodeId: 'b', action: 'skip', reason: 'no-mapping', to: null }),
    ]);
    const summary = await applyPlan(gw, plan);
    expect(summary.changed + summary.skipped + summary.failed).toBe(summary.total);
  });

  it('reports progress for every entry', async () => {
    const gw = gateway();
    const ticks: Array<[number, number]> = [];
    await applyPlan(gw, testPlan([planEntry({ nodeId: 'a' }), planEntry({ nodeId: 'b' })]), {
      onProgress: (done, total) => ticks.push([done, total]),
    });
    expect(ticks).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('uses an injected clock for duration', async () => {
    let clock = 0;
    const summary = await applyPlan(gateway(), testPlan([planEntry({ nodeId: 'a' })]), {
      now: () => (clock += 30),
    });
    expect(summary.durationMs).toBe(30);
  });

  it('does not commit undo but reports no-changes when nothing changed', async () => {
    const gw = gateway();
    await applyPlan(gw, testPlan([planEntry({ nodeId: 'a', action: 'skip', reason: 'excluded' })]));
    expect(gw.notifications).toEqual([{ message: 'Font Swap: no changes — 1 node skipped', error: true }]);
    expect(gw.undoLabels).toHaveLength(0);
  });

  it('records an internal error for unexpected gateway failures', async () => {
    const gw = gateway();
    const failing = new Proxy(gw, {
      get(target, property, receiver) {
        if (property === 'setNodeFont') return async () => Promise.reject(new Error('boom'));
        return Reflect.get(target, property, receiver) as unknown;
      },
    }) as FakeGateway;
    const summary = await applyPlan(failing, testPlan([planEntry({ nodeId: 'a' })]));
    expect(summary.failed).toBe(1);
    expect(summary.errors.at(0)?.code).toBe('apply-failed');
  });
});

void noop;
