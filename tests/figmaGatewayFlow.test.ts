import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FontRef } from '../src/shared/contracts';
import { makeFontKey } from '../src/shared/fontKey';
import { FigmaGateway } from '../src/plugin/gateway/figmaGateway';
import { PluginRouter } from '../src/plugin/router';
import type { PluginResponse } from '../src/shared/messages';

interface FakeTextNode {
  id: string;
  name: string;
  type: 'TEXT';
  characters: string;
  fontName: FontRef;
  getRangeAllFontNames(): FontRef[];
  setRangeFontName(start: number, end: number, font: FontRef): void;
  textStyleId: string | symbol;
  visible: boolean;
  locked: boolean;
  parent: { type: 'PAGE'; id: string; name: string };
}

interface FakeDocument {
  font: FontRef;
}

const INTER: FontRef = { family: 'Inter', style: 'Regular' };
const POPPINS: FontRef = { family: 'Poppins', style: 'Bold' };

/**
 * Installs a minimal `figma` global whose text node mirrors the real API shape:
 * `textStyleId` is an empty string when no style is applied.
 */
function installDocument(textStyleId: string | symbol): FakeDocument {
  const doc: FakeDocument = { font: { ...INTER } };
  const page = {
    id: '0:1',
    name: 'Page 1',
    type: 'PAGE',
    selection: [] as unknown[],
    findAll: (predicate: (node: unknown) => boolean) =>
      [node].filter((candidate) => predicate(candidate)),
  };

  const node: FakeTextNode = {
    id: '1:2',
    name: 'Body',
    type: 'TEXT',
    characters: 'Hello world',
    get fontName(): FontRef {
      return doc.font;
    },
    set fontName(value: FontRef) {
      doc.font = { ...value };
    },
    getRangeAllFontNames: () => [{ ...doc.font }],
    setRangeFontName: (_start, _end, value) => {
      doc.font = { ...value };
    },
    textStyleId,
    visible: true,
    locked: false,
    parent: { type: 'PAGE', id: '0:1', name: 'Page 1' },
  };

  vi.stubGlobal('figma', {
    mixed: Symbol('mixed'),
    currentPage: page,
    root: { name: 'Test file', children: [page] },
    clientStorage: {
      getAsync: async () => null,
      setAsync: async () => undefined,
    },
    getNodeByIdAsync: async () => node,
    listAvailableFontsAsync: async () => [
      { fontName: { ...INTER } },
      { fontName: { ...POPPINS } },
    ],
    loadFontAsync: async () => undefined,
    notify: () => undefined,
    commitUndo: () => undefined,
    ui: { resize: () => undefined },
  });

  return doc;
}

async function planAndApply(textStyleId: string | symbol) {
  const doc = installDocument(textStyleId);
  const responses: PluginResponse[] = [];
  const router = new PluginRouter(new FigmaGateway(), (response) => responses.push(response));

  const planned = await router.handle({
    type: 'plan',
    mode: 'pairwise',
    scope: 'page',
    mappings: [{ fromKey: makeFontKey(INTER), to: POPPINS }],
  });
  if (planned.type !== 'planResult') throw new Error(`expected planResult, got ${planned.type}`);

  const applied = await router.handle({ type: 'apply', plan: planned.plan, confirm: true });
  if (applied.type !== 'applyResult') throw new Error(`expected applyResult, got ${applied.type}`);

  return { plan: planned.plan, summary: applied.summary, font: doc.font };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('plain text apply flow', () => {
  it('replaces an unstyled node whose textStyleId is an empty string', async () => {
    const result = await planAndApply('');
    expect(result.plan.totals.replace).toBe(1);
    expect(result.summary.changed).toBe(1);
    expect(result.font).toEqual(POPPINS);
  });

  it('still skips genuinely style-linked text under the default policy', async () => {
    const result = await planAndApply('S:body');
    expect(result.plan.totals.replace).toBe(0);
    expect(result.plan.entries.at(0)?.reason).toBe('style-linked');
    expect(result.summary.changed).toBe(0);
    expect(result.font).toEqual(INTER);
  });
});
