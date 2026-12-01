// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FontUsageGroup, ReplacementPlan } from '../../src/shared/contracts';
import { MissingFontWizard } from '../../src/ui/components/MissingFontWizard';
import { ReplacePanel } from '../../src/ui/components/ReplacePanel';
import { INTER, INTER_BOLD, POPPINS_BOLD, SCAN } from './helpers';

afterEach(cleanup);

const missingSans = { family: 'Missing Sans', style: 'Regular' };
const missingGroup: FontUsageGroup = {
  key: 'missing sans::regular',
  font: missingSans,
  count: 2,
  nodeIds: ['n1', 'n2'],
  mixedNodeIds: [],
  styleLinkedNodeIds: [],
  instanceNodeIds: [],
  missing: true,
};

describe('MissingFontWizard', () => {
  it('shows suggestions and feeds the chosen substitute back', async () => {
    const onChoose = vi.fn();
    const user = userEvent.setup();
    render(
      <MissingFontWizard
        groups={[missingGroup]}
        fonts={[INTER, INTER_BOLD, POPPINS_BOLD]}
        targets={{}}
        busy={false}
        onChoose={onChoose}
      />,
    );

    expect(screen.getByLabelText('Missing font resolution')).toHaveTextContent('unresolved');
    expect(screen.getByText(/still needs a substitute/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Inter Regular/ }));
    expect(onChoose).toHaveBeenCalledWith('missing sans::regular', INTER);
  });

  it('marks a mapped missing font as resolved', () => {
    render(
      <MissingFontWizard
        groups={[missingGroup]}
        fonts={[INTER, POPPINS_BOLD]}
        targets={{ 'missing sans::regular': 'inter::regular' }}
        busy={false}
        onChoose={() => undefined}
      />,
    );

    expect(screen.getByText('resolved')).toBeInTheDocument();
    expect(screen.getByText(/Every missing font has a substitute/)).toBeInTheDocument();
  });
});

describe('ReplacePanel missing-font gate', () => {
  it('disables apply when the plan has an unresolved missing source', () => {
    const plan: ReplacementPlan = {
      mode: 'pairwise',
      scope: 'page',
      entries: [
        {
          nodeId: 'n1',
          nodeName: 'Body',
          from: [INTER],
          to: POPPINS_BOLD,
          action: 'replace',
          wholeNode: true,
          ranges: [{ start: 0, end: 5 }],
        },
        {
          nodeId: 'n2',
          nodeName: 'Missing',
          from: [missingSans],
          to: null,
          action: 'skip',
          reason: 'missing-source-font',
          wholeNode: false,
          ranges: [],
        },
      ],
      totals: { total: 2, replace: 1, skip: 1 },
      mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
      generatedAt: 0,
    };

    render(
      <ReplacePanel
        fonts={[INTER, POPPINS_BOLD]}
        scan={SCAN}
        plan={plan}
        result={null}
        busy={false}
        onScan={() => undefined}
        onPlan={() => undefined}
        onApply={() => undefined}
        onReset={() => undefined}
      />,
    );

    expect(screen.getByRole('button', { name: /apply 1 change/i })).toBeDisabled();
    expect(screen.getByText(/Resolve 1 missing source font/)).toBeInTheDocument();
  });
});
