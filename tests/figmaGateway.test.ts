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
