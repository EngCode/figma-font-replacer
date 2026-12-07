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
        ignoredFontKeys={[]}
        onChoose={onChoose}
        onToggleIgnored={() => undefined}
      />,
    );

    expect(screen.getByLabelText('Missing font resolution')).toHaveTextContent('unresolved');
    expect(screen.getByText(/still needs a replacement/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Inter Regular/ }));
    expect(onChoose).toHaveBeenCalledWith('missing sans::regular', INTER);
  });

  it('marks a mapped missing font as resolved', () => {
    render(
      <MissingFontWizard
        groups={[missingGroup]}
        fonts={[INTER, POPPINS_BOLD]}
        targets={{ 'missing sans::regular': { family: 'Inter', style: 'Regular' } }}
        busy={false}
        ignoredFontKeys={[]}
        onChoose={() => undefined}
        onToggleIgnored={() => undefined}
      />,
    );

    expect(screen.getByText('resolved')).toBeInTheDocument();
    expect(screen.getByText(/Every missing font has a replacement/)).toBeInTheDocument();
  });
  it('ignores and unignores fonts through the wizard', async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <MissingFontWizard
        groups={[missingGroup]}
        fonts={[INTER, POPPINS_BOLD]}
        targets={{}}
        busy={false}
        ignoredFontKeys={[]}
        onChoose={() => undefined}
        onToggleIgnored={onToggle}
      />,
    );

    await user.click(screen.getByRole('button', { name: /^Ignore / }));
    expect(onToggle).toHaveBeenCalledWith('missing sans::regular', true);

    rerender(
      <MissingFontWizard
        groups={[missingGroup]}
        fonts={[INTER, POPPINS_BOLD]}
        targets={{}}
        busy={false}
        ignoredFontKeys={['missing sans::regular']}
        onChoose={() => undefined}
        onToggleIgnored={onToggle}
      />,
    );

    expect(screen.getByText(/Every missing font is ignored/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Unignore / }));
    expect(onToggle).toHaveBeenLastCalledWith('missing sans::regular', false);
  });
});

describe('ReplacePanel missing-font gate', () => {
  it('keeps apply enabled when the plan skips an unresolved missing source', async () => {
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

    const onApply = vi.fn();
    render(
      <ReplacePanel
        fonts={[INTER, POPPINS_BOLD]}
        scan={SCAN}
        plan={plan}
        result={null}
        busy={false}
        ignoredFontKeys={[]}
        variables={null}
        variablesLoading={false}
        variableResult={null}
        onApplyVariables={() => undefined}
        onToggleIgnored={() => undefined}
        onScan={() => undefined}
        onPlan={() => undefined}
        onApply={onApply}
        pendingApply={false}
        onPendingApplyConsumed={() => undefined}
        onReset={() => undefined}
      />,
    );

    const apply = screen.getByRole('button', { name: /apply 1 change/i });
    expect(apply).toBeEnabled();
    expect(screen.getByText(/1 node will be skipped/i)).toBeInTheDocument();
    await userEvent.setup().click(apply);
    expect(onApply).toHaveBeenCalledTimes(1);
  });
});
