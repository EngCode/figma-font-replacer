import { describe, expect, it } from 'vitest';
import type { FontRef, TextStyleInfo } from '../src/shared/contracts';
import { planStyleUpdates } from '../src/shared/stylePlanner';
import { INTER_BOLD, INTER_REGULAR, MISSING_SANS, POPPINS_BOLD } from './helpers';

function style(overrides: Partial<TextStyleInfo> = {}): TextStyleInfo {
  return {
    id: 'S:body',
    name: 'Body',
    font: INTER_REGULAR,
    remote: false,
    isLibrary: false,
    ...overrides,
  };
}

const mappings = [{ fromKey: 'inter::regular', to: POPPINS_BOLD }];
const available: FontRef[] = [INTER_REGULAR, POPPINS_BOLD, INTER_BOLD];

describe('planStyleUpdates', () => {
  it('plans local styles and skips remote, library and missing fonts', () => {
    const plan = planStyleUpdates({
      styles: [
        style({ id: 'S:z', name: 'Zeta' }),
        style({ id: 'S:remote', name: 'Remote', remote: true }),
        style({ id: 'S:library', name: 'Library', isLibrary: true }),
        style({ id: 'S:noFont', name: 'No Font', font: null }),
        style({ id: 'S:heading', name: 'Heading', font: INTER_BOLD }),
      ],
      mappings,
      availableFonts: available,
    });

    expect(plan.entries).toEqual([
      { styleId: 'S:z', styleName: 'Zeta', from: INTER_REGULAR, to: POPPINS_BOLD },
    ]);
    expect(plan.skipped).toEqual([
      { styleId: 'S:heading', styleName: 'Heading', reason: 'no-mapping' },
      { styleId: 'S:library', styleName: 'Library', reason: 'remote' },
      { styleId: 'S:noFont', styleName: 'No Font', reason: 'missing-font' },
      { styleId: 'S:remote', styleName: 'Remote', reason: 'remote' },
    ]);
    expect(plan.totals).toEqual({ total: 5, update: 1, skip: 4 });
  });

  it('skips already-target, unavailable targets and ignored keys', () => {
    const plan = planStyleUpdates({
      styles: [
        style({ id: 'S:same', name: 'Same', font: POPPINS_BOLD }),
        style({ id: 'S:missing', name: 'Missing Target', font: INTER_BOLD }),
        style({ id: 'S:ignoredSource', name: 'Ignored Source', font: MISSING_SANS }),
      ],
      mappings: [
        { fromKey: 'inter::bold', to: MISSING_SANS },
        { fromKey: 'poppins::bold', to: POPPINS_BOLD },
      ],
      availableFonts: available,
      ignoredFontKeys: ['missing sans::regular'],
    });

    expect(plan.entries).toEqual([]);
    expect(plan.skipped).toEqual([
      { styleId: 'S:ignoredSource', styleName: 'Ignored Source', reason: 'ignored' },
      { styleId: 'S:missing', styleName: 'Missing Target', reason: 'missing-target-font' },
      { styleId: 'S:same', styleName: 'Same', reason: 'already-target' },
    ]);
  });

  it('is deterministic regardless of style order', () => {
    const styles = [
      style({ id: 'S:b', name: 'Body' }),
      style({ id: 'S:a', name: 'Caption' }),
      style({ id: 'S:c', name: 'Display' }),
    ];
    const first = planStyleUpdates({ styles, mappings, availableFonts: available });
    const second = planStyleUpdates({ styles: [...styles].reverse(), mappings, availableFonts: available });
    expect(second).toEqual(first);
  });
});
