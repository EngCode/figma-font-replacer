// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ApplySummary,
  ReplacementPlan,
  ReplacementPlanEntry,
  ScanSummary,
  TextNodeSnapshot,
} from '../../src/shared/contracts';
import { ReplacePanel } from '../../src/ui/components/ReplacePanel';
import { scopeNodeIds } from '../../src/ui/components/ScopeSelector';
import { INTER, POPPINS_BOLD } from './helpers';

afterEach(cleanup);

function node(overrides: Partial<TextNodeSnapshot>): TextNodeSnapshot {
  return {
    nodeId: 'n',
    name: 'Text',
    pageId: 'P:1',
    pageName: 'Page 1',
    instanceId: null,
    instanceName: null,
    componentId: null,
    componentName: null,
    characterCount: 5,
    fonts: [INTER],
    isMixed: false,
    hasMissingFont: false,
    textStyleId: null,
    isInstanceText: false,
    instanceDepth: 0,
    isMainComponentText: false,
    hasFontOverride: false,
    isHidden: false,
    isLocked: false,
    sample: 'Hello',
    ...overrides,
  };
}

const scan: ScanSummary = {
  scope: 'page',
  documentName: 'Doc',
  pageName: 'Page 1',
  selectionCount: 0,
  scannedTextNodes: 3,
  availableFonts: [INTER, POPPINS_BOLD],
  groups: [
    {
      key: 'inter::regular',
      font: INTER,
      count: 3,
      nodeIds: ['plain', 'main', 'instance'],
      mixedNodeIds: [],
      styleLinkedNodeIds: [],
      instanceNodeIds: ['instance'],
      missing: false,
    },
  ],
  nodes: [
    node({ nodeId: 'plain', name: 'Plain' }),
    node({
      nodeId: 'main',
      name: 'Main',
      componentId: 'C:card',
      componentName: 'Card',
      isMainComponentText: true,
    }),
    node({
      nodeId: 'instance',
      name: 'Instance',
      instanceId: 'I:card',
      instanceName: 'Card instance',
      componentId: 'C:card',
      componentName: 'Card',
      isInstanceText: true,
      instanceDepth: 1,
    }),
  ],
  missingFontKeys: [],
  mixedNodeCount: 0,
  cancelled: false,
  durationMs: 1,
};

const plan: ReplacementPlan = {
  mode: 'pairwise',
  scope: 'page',
  entries: scan.nodes.map((entry) => ({
    nodeId: entry.nodeId,
    nodeName: entry.name,
    from: [INTER],
    to: POPPINS_BOLD,
    action: 'replace',
    wholeNode: true,
    ranges: [{ start: 0, end: 5 }],
  })),
  totals: { total: 3, replace: 3, skip: 0 },
  mappings: [{ fromKey: 'inter::regular', to: POPPINS_BOLD }],
  generatedAt: 0,
};

const result: ApplySummary = {
  total: 3,
  changed: 3,
  skipped: 0,
  failed: 0,
  durationMs: 1,
  entries: plan.entries,
  errors: [],
};

function renderPanel(applySummary: ApplySummary | null = null): void {
  render(
    <ReplacePanel
      fonts={[INTER, POPPINS_BOLD]}
      scan={scan}
      plan={plan}
      result={applySummary}
      busy={false}
      ignoredFontKeys={[]}
      variables={null}
      variablesLoading={false}
      variableResult={null}
      onApplyVariables={() => undefined}
      onToggleIgnored={() => undefined}
      onScan={() => undefined}
      onPlan={() => undefined}
      onApply={() => undefined}
      pendingApply={false}
      onPendingApplyConsumed={() => undefined}
      onReset={() => undefined}
    />,
  );
}

describe('scope selector', () => {
  it('maps page, component and instance scopes to node IDs', () => {
    expect([...(scopeNodeIds(scan, 'component:C:card') ?? [])]).toEqual(['main', 'instance']);
    expect([...(scopeNodeIds(scan, 'instance:I:card') ?? [])]).toEqual(['instance']);
    expect([...(scopeNodeIds(scan, 'page:P:1') ?? [])]).toEqual(['plain', 'main', 'instance']);
    expect(scopeNodeIds(scan, 'all')).toBeNull();
  });

  it('filters the plan and apply count to the selected scope', async () => {
    const user = userEvent.setup();
    renderPanel();

    expect(screen.getByRole('button', { name: 'Apply 3 changes' })).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Limit replacements to'), 'component:C:card');
    expect(screen.getByRole('button', { name: 'Apply 2 changes' })).toBeInTheDocument();
    expect(screen.getByLabelText('Plan preview')).toHaveTextContent('2 to replace');

    await user.selectOptions(screen.getByLabelText('Limit replacements to'), 'instance:I:card');
    expect(screen.getByRole('button', { name: 'Apply 1 change' })).toBeInTheDocument();
  });

  it('groups applied results by component or instance', () => {
    renderPanel(result);

    const groups = screen.getByLabelText('Results by scope');
    expect(groups).toHaveTextContent('Component Card');
    expect(groups).toHaveTextContent('Instance Card instance');
    expect(groups).toHaveTextContent('Page 1');
  });

  it('passes the filtered plan to apply', async () => {
    const onApply = vi.fn();
    const user = userEvent.setup();
    render(
      <ReplacePanel
        fonts={[INTER, POPPINS_BOLD]}
        scan={scan}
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

    await user.selectOptions(screen.getByLabelText('Limit replacements to'), 'instance:I:card');
    await user.click(screen.getByRole('button', { name: 'Apply 1 change' }));
    expect(onApply.mock.calls[0]?.[0].entries.map((entry: ReplacementPlanEntry) => entry.nodeId)).toEqual([
      'instance',
    ]);
  });
});
