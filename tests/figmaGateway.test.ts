import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, LEGACY_SETTINGS_KEY, SETTINGS_KEY } from '../src/shared/contracts';
import { FigmaGateway } from '../src/plugin/gateway/figmaGateway';

afterEach(() => {
  vi.unstubAllGlobals();
});

function installStorage(initial: Record<string, unknown> = {}): Map<string, unknown> {
  const storage = new Map<string, unknown>(Object.entries(initial));
  vi.stubGlobal('figma', {
    clientStorage: {
      getAsync: async (key: string) => storage.get(key) ?? null,
      setAsync: async (key: string, value: unknown) => {
        storage.set(key, value);
      },
    },
  });
  return storage;
}

describe('FigmaGateway readNode style normalization', () => {
  function installTextNode(textStyleId: string | symbol): void {
    const node = {
      id: '1:2',
      name: 'Headline',
      type: 'TEXT',
      characters: 'Hello',
      fontName: { family: 'Inter', style: 'Regular' },
      getRangeAllFontNames: () => [{ family: 'Inter', style: 'Regular' }],
      textStyleId,
      visible: true,
      locked: false,
      parent: { type: 'PAGE', id: '0:1', name: 'Page 1' },
    };
    vi.stubGlobal('figma', {
      mixed: Symbol('mixed'),
      currentPage: { id: '0:1', name: 'Page 1' },
      getNodeByIdAsync: async () => node,
    });
  }

  it('maps an empty style id (unstyled text) to null', async () => {
    installTextNode('');
    expect((await new FigmaGateway().readNode('1:2'))?.textStyleId).toBeNull();
  });

  it('keeps a real linked text style id', async () => {
    installTextNode('S:body');
    expect((await new FigmaGateway().readNode('1:2'))?.textStyleId).toBe('S:body');
  });

  it('maps mixed styles to null', async () => {
    installTextNode(Symbol('mixed'));
    expect((await new FigmaGateway().readNode('1:2'))?.textStyleId).toBeNull();
  });
});

describe('FigmaGateway variable targets', () => {
  function installVariableDocument() {
    const loadFontAsync = vi.fn().mockResolvedValue(undefined);
    const node = {
      id: '1:2',
      name: 'Body',
      type: 'TEXT',
      characters: 'Hello',
      fontName: { family: 'Somar Sans', style: 'Regular' },
      getRangeAllFontNames: () => [{ family: 'Somar Sans', style: 'Regular' }],
      getRangeFontName: () => ({ family: 'Somar Sans', style: 'Regular' }),
      resolvedVariableModes: { 'C:type': 'M:dark' },
      boundVariables: {},
      textStyleId: '',
      visible: true,
      locked: false,
      parent: { type: 'PAGE', id: '0:1', name: 'Page 1' },
    };
    vi.stubGlobal('figma', {
      mixed: Symbol('mixed'),
      currentPage: { id: '0:1', name: 'Page 1' },
      getNodeByIdAsync: async () => node,
      loadFontAsync,
      variables: {
        getVariableByIdAsync: async (id: string) =>
          id === 'V:family'
            ? {
                id,
                name: 'font/family',
                resolvedType: 'STRING',
                variableCollectionId: 'C:type',
                valuesByMode: { 'M:light': 'Somar Rounded', 'M:dark': 'Somar Display' },
              }
            : null,
        getVariableCollectionByIdAsync: async () => ({
          id: 'C:type',
          defaultModeId: 'M:light',
          modes: [
            { modeId: 'M:light', name: 'Light' },
            { modeId: 'M:dark', name: 'Dark' },
          ],
        }),
      },
    });
    return loadFontAsync;
  }

  it('loads the font a family variable resolves to in the node mode', async () => {
    const loadFontAsync = installVariableDocument();
    await new FigmaGateway().prepareVariableTarget('1:2', {
      kind: 'variables',
      family: {
        id: 'V:family',
        name: 'font/family',
        collectionId: 'C:type',
        collectionName: 'Typography',
        resolvedType: 'STRING',
      },
    });

    expect(loadFontAsync).toHaveBeenCalledWith({ family: 'Somar Display', style: 'Regular' });
  });

  it('keeps the current style when only the family is bound', async () => {
    const loadFontAsync = installVariableDocument();
    await new FigmaGateway().prepareVariableTarget('1:2', {
      kind: 'variables',
      family: {
        id: 'V:family',
        name: 'font/family',
        collectionId: 'C:type',
        collectionName: 'Typography',
        resolvedType: 'STRING',
      },
    });
    expect(loadFontAsync).toHaveBeenCalledTimes(1);
    expect(loadFontAsync.mock.calls[0]?.[0]).toMatchObject({ style: 'Regular' });
  });
});

describe('FigmaGateway settings', () => {
  it('migrates legacy v1 settings and writes v2', async () => {
    const storage = installStorage({
      [LEGACY_SETTINGS_KEY]: {
        scope: 'page',
        mappings: [],
        uiWidth: 800,
        uiHeight: 600,
        showMixed: true,
        instancePolicy: 'skip',
        styleLinkedPolicy: 'skip',
      },
    });
    const gateway = new FigmaGateway();

    const loaded = await gateway.getSettings();
    expect(loaded).toMatchObject({ scope: 'page', uiWidth: 800 });
    expect(storage.has(SETTINGS_KEY)).toBe(false);

    await gateway.saveSettings({
      ...DEFAULT_SETTINGS,
      ignoredFontKeys: ['missing sans::regular'],
    });

    expect(storage.get(SETTINGS_KEY)).toMatchObject({
      ignoredFontKeys: ['missing sans::regular'],
    });
    const reloaded = await new FigmaGateway().getSettings();
    expect(reloaded).toMatchObject({ ignoredFontKeys: ['missing sans::regular'] });
  });

  it('returns null for corrupt storage', async () => {
    installStorage({ [SETTINGS_KEY]: 'not an object' });
    expect(await new FigmaGateway().getSettings()).toBeNull();
  });
});
