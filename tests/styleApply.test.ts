import { describe, expect, it } from 'vitest';
import type { StyleUpdatePlan, TextStyleInfo } from '../src/shared/contracts';
import { FakeGateway, type FakeNodeSpec } from '../src/plugin/gateway/fakeGateway';
import { applyStylePlan } from '../src/plugin/services/styleApply';
import { AVAILABLE_FONTS, INTER_REGULAR, MISSING_SANS, POPPINS_BOLD } from './helpers';

const styles: TextStyleInfo[] = [
  { id: 'S:body', name: 'Body', font: INTER_REGULAR, remote: false, isLibrary: false },
  { id: 'S:heading', name: 'Heading', font: POPPINS_BOLD, remote: false, isLibrary: false },
  { id: 'S:remote', name: 'Remote', font: INTER_REGULAR, remote: true, isLibrary: true },
];

const tree: FakeNodeSpec = {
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

function gateway(): FakeGateway {
  return new FakeGateway({ tree, availableFonts: AVAILABLE_FONTS, textStyles: styles });
}

const plan: StyleUpdatePlan = {
  entries: [
    { styleId: 'S:body', styleName: 'Body', from: INTER_REGULAR, to: POPPINS_BOLD },
    { styleId: 'S:heading', styleName: 'Heading', from: POPPINS_BOLD, to: INTER_REGULAR },
  ],
  skipped: [{ styleId: 'S:remote', styleName: 'Remote', reason: 'remote' }],
  totals: { total: 3, update: 2, skip: 1 },
};

describe('applyStylePlan', () => {
  it('updates local style definitions in one undo step and keeps links', async () => {
    const gw = gateway();

    const summary = await applyStylePlan(gw, plan);

    expect(summary).toMatchObject({ total: 3, updated: 2, skipped: 1, failed: 0 });
    expect(gw.loadedFonts).toEqual([POPPINS_BOLD, INTER_REGULAR]);
    expect(gw.writes).toEqual([
      { kind: 'style', nodeId: 'S:body', styleId: 'S:body', font: POPPINS_BOLD },
      { kind: 'style', nodeId: 'S:heading', styleId: 'S:heading', font: INTER_REGULAR },
    ]);
    expect(gw.undoLabels).toEqual(['Font Swap: 2 text styles']);
    expect((await gw.readNode('linked'))?.textStyleId).toBe('S:body');

    const updated = await gw.listTextStyles();
    expect(updated.find((style) => style.id === 'S:body')?.font).toEqual(POPPINS_BOLD);
    expect(updated.find((style) => style.id === 'S:heading')?.font).toEqual(INTER_REGULAR);
  });

  it('reports a remote style without aborting a local update', async () => {
    const gw = gateway();
    const mixed: StyleUpdatePlan = {
      entries: [
        ...plan.entries,
        { styleId: 'S:remote', styleName: 'Remote', from: INTER_REGULAR, to: POPPINS_BOLD },
      ],
      skipped: [],
      totals: { total: 3, update: 3, skip: 0 },
    };

    const summary = await applyStylePlan(gw, mixed);

    expect(summary).toMatchObject({ updated: 2, failed: 1, skipped: 0 });
    expect(summary.errors.at(0)).toMatchObject({ nodeId: 'S:remote', code: 'style-remote' });
    expect(gw.writes.filter((write) => write.kind === 'style')).toHaveLength(2);
  });

  it('writes nothing when a target font cannot load', async () => {
    const gw = gateway();
    const blocked: StyleUpdatePlan = {
      entries: [{ styleId: 'S:body', styleName: 'Body', from: INTER_REGULAR, to: MISSING_SANS }],
      skipped: [],
      totals: { total: 1, update: 1, skip: 0 },
    };

    const summary = await applyStylePlan(gw, blocked);

    expect(summary).toMatchObject({ updated: 0, failed: 1 });
    expect(summary.errors.at(0)).toMatchObject({ code: 'font-load-failed' });
    expect(gw.writes).toHaveLength(0);
    expect(gw.undoLabels).toHaveLength(0);
  });

  it('throws typed errors for remote and unknown styles', async () => {
    const gw = gateway();
    await expect(gw.setTextStyleFont('S:remote', POPPINS_BOLD)).rejects.toMatchObject({
      code: 'style-remote',
    });
    await expect(gw.setTextStyleFont('S:none', POPPINS_BOLD)).rejects.toMatchObject({
      code: 'style-not-found',
    });
  });
});
