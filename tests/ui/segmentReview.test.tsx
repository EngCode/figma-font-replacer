// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mapping, ReplacementPlan, SegmentOverride } from '../../src/shared/contracts';
import { FontsPanel } from '../../src/ui/components/FontsPanel';
import { INTER_BOLD, INTER, POPPINS_BOLD, READY, SCAN } from './helpers';

afterEach(cleanup);

const plan: ReplacementPlan = {
  mode: 'pairwise',
  scope: 'page',
  entries: [
    {
      nodeId: 'mixed',
      nodeName: 'Hero body',
      from: [INTER, INTER_BOLD],
      to: null,
      action: 'replace',
      wholeNode: false,
      ranges: [
        { start: 0, end: 3 },
        { start: 3, end: 6 },
      ],
      rangeTargets: [
        { start: 0, end: 3, to: POPPINS_BOLD },
        { start: 3, end: 6, to: INTER },
      ],
      segments: [
        {
          start: 0,
          end: 3,
          font: INTER,
          text: 'abc',
          to: POPPINS_BOLD,
          action: 'replace',
          excluded: false,
        },
        {
          start: 3,
          end: 6,
          font: INTER_BOLD,
          text: 'def',
          to: INTER,
          action: 'replace',
          excluded: false,
        },
      ],
    },
  ],
  totals: { total: 1, replace: 1, skip: 0 },
  mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
  generatedAt: 0,
};

const fonts = [INTER, INTER_BOLD, POPPINS_BOLD];

async function renderPanel(
  onPlan: (mappings: Mapping[], overrides?: Record<string, SegmentOverride[]>) => void,
): Promise<void> {
  render(
    <FontsPanel
      info={READY.info}
      fonts={fonts}
      scope="page"
      scan={SCAN}
      plan={plan}
      result={null}
      busy={false}
      progress={null}
      showMixed
      ignoredFontKeys={[]}
      variables={null}
      variablesLoading={false}
      variableResult={null}
      runsByNode={{}}
      onScopeChange={() => undefined}
      onScan={() => undefined}
      onSetIgnored={() => undefined}
      onApplyVariables={() => undefined}
      onPlan={onPlan}
      onApply={() => undefined}
      pendingApply={false}
      onPendingApplyConsumed={() => undefined}
      onReset={() => undefined}
      onLocate={() => undefined}
      onInspect={() => undefined}
    />,
  );
  await userEvent.setup().click(screen.getByRole('button', { name: 'Review plan' }));
}

describe('SegmentReview', () => {
  it('sends an exclusion override when a segment is unchecked', async () => {
    const onPlan = vi.fn();
    const user = userEvent.setup();
    await renderPanel(onPlan);

    await user.click(screen.getByRole('checkbox', { name: 'Include Hero body 0-3' }));

    expect(onPlan).toHaveBeenCalledTimes(1);
    expect(onPlan.mock.calls[0]?.[1]).toEqual({
      mixed: [{ start: 0, end: 3, to: null }],
    });
  });

  it('sends a per-range target override from the font picker', async () => {
    const onPlan = vi.fn();
    const user = userEvent.setup();
    await renderPanel(onPlan);

    const picker = screen.getByRole('combobox', { name: 'Target font for Hero body 3-6' });
    await user.click(picker);
    await user.type(picker, 'Poppins');
    const listbox = screen.getByRole('listbox');
    await user.click(within(listbox).getByRole('option', { name: /Poppins/ }));

    expect(onPlan).toHaveBeenCalledTimes(1);
    expect(onPlan.mock.calls[0]?.[1]).toEqual({
      mixed: [{ start: 3, end: 6, to: POPPINS_BOLD }],
    });
  });

  it('shows coverage totals for the mixed node', async () => {
    await renderPanel(vi.fn());

    expect(screen.getByLabelText('Mixed-font segment review')).toHaveTextContent('6/6 chars replace');
    expect(screen.getByText('“abc”')).toBeInTheDocument();
  });
});
