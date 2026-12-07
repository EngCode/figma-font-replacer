import { describe, expect, it } from 'vitest';
import type { VariableUpdatePlan } from '../src/shared/contracts';
import { FakeGateway, type FakeGatewayOptions, type FakeNodeSpec } from '../src/plugin/gateway/fakeGateway';
import { applyVariablePlan } from '../src/plugin/services/variableApply';
import { scanFonts } from '../src/plugin/services/inventory';
import { AVAILABLE_FONTS, INTER_REGULAR } from './helpers';

const tree: FakeNodeSpec = {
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
        boundVariables: {
          fontFamily: ['V:family'],
          fontStyle: ['V:style'],
          fontWeight: ['V:weight'],
        },
      },
    },
    { id: 'plain', name: 'Plain', type: 'TEXT', text: { characters: 'Plain', fonts: [INTER_REGULAR] } },
    {
      id: 'bad',
      name: 'Bad binding',
      type: 'TEXT',
      text: { characters: 'Bad', fonts: [INTER_REGULAR], boundVariables: { fontWeight: ['V:bad'] } },
    },
  ],
};

function options(): FakeGatewayOptions {
  return {
    tree,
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
          {
            id: 'V:style',
            name: 'font/style',
            collectionId: 'C:type',
            resolvedType: 'STRING',
            valuesByMode: { 'M:light': 'Regular', 'M:dark': 'Regular' },
          },
          {
            id: 'V:weight',
            name: 'font/weight',
            collectionId: 'C:type',
            resolvedType: 'FLOAT',
            valuesByMode: { 'M:light': 400, 'M:dark': 400 },
          },
          {
            id: 'V:color',
            name: 'surface',
            collectionId: 'C:type',
            resolvedType: 'COLOR',
            valuesByMode: { 'M:light': '#fff', 'M:dark': '#000' },
          },
          {
            id: 'V:bad',
            name: 'bad/weight',
            collectionId: 'C:type',
            resolvedType: 'STRING',
            valuesByMode: { 'M:light': '400', 'M:dark': '400' },
          },
        ],
      },
    ],
  };
}

describe('font variables', () => {
  it('enumerates bound family, style and weight variables per mode', async () => {
    const gateway = new FakeGateway(options());
    const snapshot = await gateway.listFontVariables();

    expect(snapshot.collections).toHaveLength(1);
    const collection = snapshot.collections[0]!;
    expect(collection.name).toBe('Typography');
    expect(collection.modes).toEqual([
      { modeId: 'M:light', name: 'Light' },
      { modeId: 'M:dark', name: 'Dark' },
    ]);
    expect(collection.variables.map((variable) => variable.id)).toEqual(['V:family', 'V:style', 'V:weight']);

    const family = collection.variables.find((variable) => variable.id === 'V:family');
    expect(family).toMatchObject({
      fields: ['fontFamily'],
      resolvedType: 'STRING',
      valuesByMode: [
        { modeId: 'M:light', modeName: 'Light', value: 'Inter' },
        { modeId: 'M:dark', modeName: 'Dark', value: 'Inter' },
      ],
    });
    expect(snapshot.unsupported).toEqual([
      { id: 'V:color', name: 'surface', resolvedType: 'COLOR', reason: 'unsupported-type' },
      { id: 'V:bad', name: 'bad/weight', resolvedType: 'STRING', reason: 'unsupported-type' },
    ]);

    // The invalid weight binding points at V:bad, so V:weight is still font-bound.
    expect(collection.variables.find((variable) => variable.id === 'V:weight')?.fields).toEqual([
      'fontWeight',
    ]);
  });

  it('writes per-mode values independently and preserves bindings', async () => {
    const gateway = new FakeGateway(options());
    const plan: VariableUpdatePlan = {
      entries: [
        {
          variableId: 'V:family',
          variableName: 'font/family',
          modeId: 'M:light',
          modeName: 'Light',
          value: 'Poppins',
        },
        {
          variableId: 'V:family',
          variableName: 'font/family',
          modeId: 'M:dark',
          modeName: 'Dark',
          value: 'Roboto Mono',
        },
      ],
      totals: { total: 2, update: 2 },
    };

    const summary = await applyVariablePlan(gateway, plan);

    expect(summary).toMatchObject({ total: 2, updated: 2, failed: 0 });
    expect(gateway.variableWrites).toEqual([
      { variableId: 'V:family', modeId: 'M:light', value: 'Poppins' },
      { variableId: 'V:family', modeId: 'M:dark', value: 'Roboto Mono' },
    ]);
    expect(gateway.undoLabels).toHaveLength(1);

    const snapshot = await gateway.listFontVariables();
    const family = snapshot.collections[0]?.variables.find((variable) => variable.id === 'V:family');
    expect(family?.valuesByMode).toEqual([
      { modeId: 'M:light', modeName: 'Light', value: 'Poppins' },
      { modeId: 'M:dark', modeName: 'Dark', value: 'Roboto Mono' },
    ]);
    expect(family?.fields).toEqual(['fontFamily']);
  });

  it('reports unsupported types and invalid modes without aborting other updates', async () => {
    const gateway = new FakeGateway(options());
    const plan: VariableUpdatePlan = {
      entries: [
        {
          variableId: 'V:family',
          variableName: 'font/family',
          modeId: 'M:light',
          modeName: 'Light',
          value: 'Inter',
        },
        {
          variableId: 'V:color',
          variableName: 'surface',
          modeId: 'M:light',
          modeName: 'Light',
          value: 'red',
        },
        {
          variableId: 'V:family',
          variableName: 'font/family',
          modeId: 'M:nope',
          modeName: 'Nope',
          value: 'Inter',
        },
      ],
      totals: { total: 3, update: 3 },
    };

    const summary = await applyVariablePlan(gateway, plan);

    expect(summary).toMatchObject({ total: 3, updated: 1, failed: 2 });
    expect(summary.errors.map((error) => error.code)).toEqual([
      'variable-unsupported',
      'variable-mode-not-found',
    ]);
    expect(gateway.undoLabels).toHaveLength(1);
  });

  it('exposes usable STRING and FLOAT variables that are not bound yet', async () => {
    const gateway = new FakeGateway({
      tree,
      availableFonts: AVAILABLE_FONTS,
      variableCollections: [
        {
          id: 'C:extra',
          name: 'Extra',
          modes: [{ modeId: 'M:base', name: 'Base' }],
          variables: [
            {
              id: 'V:freeFamily',
              name: 'swap/family',
              collectionId: 'C:extra',
              resolvedType: 'STRING',
              valuesByMode: { 'M:base': 'Poppins' },
            },
            {
              id: 'V:freeWeight',
              name: 'swap/weight',
              collectionId: 'C:extra',
              resolvedType: 'FLOAT',
              valuesByMode: { 'M:base': 600 },
            },
            {
              id: 'V:freeColor',
              name: 'swap/color',
              collectionId: 'C:extra',
              resolvedType: 'COLOR',
              valuesByMode: { 'M:base': '#fff' },
            },
          ],
        },
      ],
    });

    const snapshot = await gateway.listFontVariables();
    const collection = snapshot.collections[0]!;
    expect(collection.variables.map((variable) => [variable.id, variable.fields])).toEqual([
      ['V:freeFamily', []],
      ['V:freeWeight', []],
    ]);
    expect(snapshot.unsupported).toEqual([
      { id: 'V:freeColor', name: 'swap/color', resolvedType: 'COLOR', reason: 'unsupported-type' },
    ]);
  });

  it('returns an empty snapshot and keeps scanning when a file has no variables', async () => {
    const gateway = new FakeGateway({ tree, availableFonts: AVAILABLE_FONTS });
    expect(await gateway.listFontVariables()).toEqual({ collections: [], unsupported: [] });

    const scan = await scanFonts(gateway, { scope: 'page' });
    expect(scan.nodes).toHaveLength(3);
  });
});
