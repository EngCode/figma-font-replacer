// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FontUsageGroup, ScanSummary } from '../../src/shared/contracts';
import { App } from '../../src/ui/App';
import {
  TestTransport,
  applyResponse,
  chooseFont,
  planResponse,
  SCAN,
  readyResponse,
  type PlanOptions,
} from './helpers';

type User = ReturnType<typeof userEvent.setup>;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function openScannedReplace(
  scan: typeof SCAN = SCAN,
): Promise<{ transport: TestTransport; user: User }> {
  const transport = new TestTransport();
  const user = userEvent.setup();
  render(<App transport={transport} />);

  expect(transport.requests).toEqual([{ type: 'ready' }]);
  act(() => transport.emit(readyResponse()));

  await user.click(screen.getByRole('tab', { name: 'Replace' }));
  await user.click(screen.getByRole('button', { name: /scan now/i }));
  act(() => transport.emit({ type: 'scanResult', summary: scan }));
  return { transport, user };
}

async function mapAndPreview(transport: TestTransport, user: User): Promise<void> {
  await chooseFont(user, 'Target font for Inter Regular', 'Poppins', 'Poppins Bold');
  await user.click(screen.getByRole('button', { name: /preview plan/i }));
  expect(transport.ofType('plan')).toHaveLength(1);
  expect(transport.ofType('plan')[0]).toMatchObject({
    type: 'plan',
    scope: 'page',
    mappings: [{ fromKey: 'inter::regular', to: { family: 'Poppins', style: 'Bold' } }],
  });
}

function emit(transport: TestTransport, options: PlanOptions): void {
  act(() => transport.emit(planResponse(options)));
}

describe('ReplacePanel safety flows', () => {
  it('shows an intentional empty state and a visible busy state before the first scan', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);

    act(() => transport.emit(readyResponse()));
    await user.click(screen.getByRole('tab', { name: 'Replace' }));

    expect(screen.getByText('No scan yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Scan now' }));

    expect(screen.getByText('Scanning the document…')).toBeInTheDocument();
    expect(screen.getByText('Working on your document…')).toBeInTheDocument();

    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));
    expect(screen.queryByText('Scanning the document…')).not.toBeInTheDocument();
    expect(screen.getByText('Choose targets')).toBeInTheDocument();
  });

  it('keeps the chosen mapping and plan when switching tabs', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 2 });

    await user.click(screen.getByRole('tab', { name: /^Inventory/ }));
    await user.click(screen.getByRole('tab', { name: 'Replace' }));

    expect(screen.getByRole('combobox', { name: 'Target font for Inter Regular' })).toHaveValue(
      'Poppins Bold',
    );
    expect(screen.getByLabelText('Plan preview')).toHaveTextContent('2 to replace');
    expect(screen.getByRole('button', { name: /apply 2 changes/i })).toBeEnabled();
  });

  it('invalidates the plan when a target mapping changes', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 2 });
    expect(screen.getByLabelText('Plan preview')).toHaveTextContent('2 to replace');

    await chooseFont(user, 'Target font for Inter Regular', 'Inter', 'Inter Bold');

    expect(screen.queryByLabelText('Plan preview')).not.toBeInTheDocument();
    // The mapping is still actionable, so Apply stays enabled and a fresh plan
    // will be built when it is pressed.
    expect(screen.getByRole('button', { name: /apply 2 changes/i })).toBeEnabled();
  });

  it('invalidates the plan when a planning setting changes', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 1 });
    expect(screen.getByLabelText('Plan preview')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    await user.selectOptions(screen.getByLabelText('Style-linked text'), 'replace');

    expect(transport.ofType('setSettings').at(-1)).toEqual({
      type: 'setSettings',
      settings: { styleLinkedPolicy: 'replace' },
    });

    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    expect(screen.queryByLabelText('Plan preview')).not.toBeInTheDocument();
  });

  it('requires confirmation above 25 changes and applies only after confirming', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 30 });

    expect(screen.getByLabelText('Plan preview')).toHaveTextContent('30 to replace');
    expect(screen.queryByLabelText('Confirm apply')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /apply 30 changes/i }));
    expect(screen.getByLabelText('Confirm apply')).toBeInTheDocument();
    expect(transport.ofType('apply')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /yes, apply/i }));
    expect(transport.ofType('apply')).toHaveLength(1);
    expect(transport.ofType('apply')[0]?.plan.totals.replace).toBe(30);
  });

  it('requires confirmation for a single file-wide change', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { scope: 'file', replace: 1 });

    await user.click(screen.getByRole('button', { name: /apply 1 change/i }));
    expect(screen.getByLabelText('Confirm apply')).toBeInTheDocument();
    expect(transport.ofType('apply')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /yes, apply/i }));
    expect(transport.ofType('apply')).toHaveLength(1);
  });

  it('clears the plan and rescans after a successful apply', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 2 });

    await user.click(screen.getByRole('button', { name: /apply 2 changes/i }));
    expect(transport.ofType('apply')).toHaveLength(1);

    act(() => transport.emit(applyResponse(2)));

    expect(screen.queryByLabelText('Plan preview')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Apply result')).toHaveTextContent('2 changed');
    expect(transport.ofType('scan')).toHaveLength(2);
    expect(transport.ofType('scan').at(-1)).toEqual({ type: 'scan', scope: 'page' });
  });

  it('keeps the plan when an apply changes nothing', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 2 });

    await user.click(screen.getByRole('button', { name: /apply 2 changes/i }));
    act(() => transport.emit(applyResponse(0)));

    expect(screen.getByLabelText('Plan preview')).toBeInTheDocument();
    expect(transport.ofType('scan')).toHaveLength(1);
  });

  it('plans and applies from a mapping without a preview step', async () => {
    const { transport, user } = await openScannedReplace();
    await chooseFont(user, 'Target font for Inter Regular', 'Poppins', 'Poppins Bold');

    await user.click(screen.getByRole('button', { name: /apply 2 changes/i }));

    expect(transport.ofType('plan')).toHaveLength(1);
    expect(transport.ofType('apply')).toHaveLength(0);

    emit(transport, { replace: 2 });
    await vi.waitFor(() => expect(transport.ofType('apply')).toHaveLength(1));
    expect(transport.ofType('apply')[0]?.plan.totals.replace).toBe(2);
  });

  it('does not let an unmapped missing font block mapped replacements', async () => {
    const missingGroup: FontUsageGroup = {
      key: 'missing sans::regular',
      font: { family: 'Missing Sans', style: 'Regular' },
      count: 1,
      nodeIds: ['n3'],
      mixedNodeIds: [],
      styleLinkedNodeIds: [],
      instanceNodeIds: [],
      missing: true,
    };
    const scan: ScanSummary = {
      ...SCAN,
      groups: [...SCAN.groups, missingGroup],
      missingFontKeys: [missingGroup.key],
    };
    const { transport, user } = await openScannedReplace(scan);
    await chooseFont(user, 'Target font for Inter Regular', 'Poppins', 'Poppins Bold');

    expect(screen.getByText(/1 node will be skipped/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /apply 2 changes/i }));
    emit(transport, { replace: 2, skipReasons: ['missing-source-font'] });

    await vi.waitFor(() => expect(transport.ofType('apply')).toHaveLength(1));
    expect(transport.ofType('apply')[0]?.plan.entries.some((entry) => entry.reason === 'missing-source-font')).toBe(
      true,
    );
  });

  it('builds, copies and downloads the audit report', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 1 });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const createObjectURL = vi.fn(() => 'blob:report');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectURL, configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await user.click(screen.getByRole('tab', { name: 'Report' }));
    const preview = screen.getByLabelText('Report preview');
    expect(preview).toHaveTextContent('Font Swap audit');
    expect(preview).toHaveTextContent('Document: Test file');

    await user.click(screen.getByRole('button', { name: 'Copy text' }));
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(String(writeText.mock.calls[0]?.[0] ?? '')).toContain('Font Swap audit');
    expect(screen.getByText('Report copied to clipboard.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Download CSV' }));
    const request = transport.ofType('exportAudit').at(-1);
    expect(request?.format).toBe('csv');
    expect(request?.report.documentName).toBe('Test file');

    act(() =>
      transport.emit({ type: 'exportResult', filename: 'font-swap-audit-page.csv', content: 'a,b\r\n' }),
    );

    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Downloaded font-swap-audit-page.csv')).toBeInTheDocument();
  });
});
