// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FontVariablesSnapshot } from '../../src/shared/contracts';
import { App } from '../../src/ui/App';
import {
  FAMILY_SCAN,
  INTER,
  MISSING_SCAN,
  POPPINS_REGULAR,
  POPPINS_SEMI_BOLD,
  READY,
  SCAN,
  TestTransport,
  applyResponse,
  chooseFont,
  planResponse,
  readyResponse,
} from './helpers';

type User = ReturnType<typeof userEvent.setup>;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function openScanned(scan = FAMILY_SCAN): { transport: TestTransport; user: User } {
  const transport = new TestTransport();
  const user = userEvent.setup();
  render(<App transport={transport} />);
  act(() => transport.emit(readyResponse()));
  act(() => transport.emit({ type: 'scanResult', summary: scan }));
  return { transport, user };
}

async function chooseFamily(user: User, family: string, label = 'Replace Inter with'): Promise<void> {
  await chooseFont(user, label, family, family);
}

function emitPlan(transport: TestTransport, options: Parameters<typeof planResponse>[0]): void {
  act(() => transport.emit(planResponse(options)));
}

const variables: FontVariablesSnapshot = {
  collections: [
    {
      id: 'C:type',
      name: 'Typography',
      modes: [{ modeId: 'M:base', name: 'Base' }],
      variables: [
        {
          id: 'V:family',
          name: 'font/family',
          collectionId: 'C:type',
          collectionName: 'Typography',
          resolvedType: 'STRING',
          fields: [],
          valuesByMode: [{ modeId: 'M:base', modeName: 'Base', value: 'Inter' }],
        },
        {
          id: 'V:weight',
          name: 'font/weight',
          collectionId: 'C:type',
          collectionName: 'Typography',
          resolvedType: 'FLOAT',
          fields: [],
          valuesByMode: [{ modeId: 'M:base', modeName: 'Base', value: 600 }],
        },
      ],
    },
  ],
  unsupported: [],
};

describe('one-screen Fonts flow', () => {
  it('replaces the Inventory and Replace tabs with a single auto-scanned Fonts tab', async () => {
    const transport = new TestTransport();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));

    expect(screen.getByRole('tab', { name: 'Fonts' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Inventory' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Replace' })).not.toBeInTheDocument();

    // The panel scans the current scope as soon as the document is ready.
    expect(transport.ofType('scan')).toEqual([{ type: 'scan', scope: 'page' }]);

    act(() => transport.emit({ type: 'scanResult', summary: FAMILY_SCAN }));

    expect(screen.getByRole('table')).toHaveTextContent('Inter');
    expect(screen.getByText('Regular · Semi Bold')).toBeInTheDocument();
    expect(screen.getByText('1 font family · 3 text layers')).toBeInTheDocument();
  });

  it('waits for a manual scan when an empty selection scope has nothing to read', () => {
    const transport = new TestTransport();
    render(<App transport={transport} />);
    act(() =>
      transport.emit({
        ...readyResponse({ scope: 'selection' }),
        info: { ...READY.info, selectionCount: 0 },
      }),
    );

    expect(transport.ofType('scan')).toHaveLength(0);
    expect(screen.getByText('No scan yet')).toBeInTheDocument();
  });

  it('maps every weight in a family to the equivalent style', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');

    expect(screen.getByRole('button', { name: 'Apply 3 changes' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    expect(transport.ofType('plan')).toHaveLength(1);
    expect(transport.ofType('plan')[0]).toMatchObject({
      type: 'plan',
      scope: 'page',
      mappings: [
        { fromKey: 'inter::regular', to: { family: 'Poppins', style: 'Regular' } },
        { fromKey: 'inter::semi bold', to: { family: 'Poppins', style: 'SemiBold' } },
      ],
    });
  });

  it('shows the weight fallback when the target family lacks a style', async () => {
    const { user } = await openScanned();
    await chooseFamily(user, 'Roboto Mono');

    expect(screen.getByText('Semi Bold → Regular')).toBeInTheDocument();
  });

  it('plans and applies from the family choice without a preview step', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');

    await user.click(screen.getByRole('button', { name: 'Apply 3 changes' }));
    expect(transport.ofType('plan')).toHaveLength(1);
    expect(transport.ofType('apply')).toHaveLength(0);

    emitPlan(transport, { replace: 3 });
    await vi.waitFor(() => expect(transport.ofType('apply')).toHaveLength(1));
    expect(transport.ofType('apply')[0]?.plan.totals.replace).toBe(3);
  });

  it('invalidates the plan when a family target changes', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 3 });
    expect(screen.getByRole('heading', { name: 'Review changes' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to fonts' }));
    await chooseFamily(user, 'Roboto Mono');

    expect(screen.queryByRole('heading', { name: 'Review changes' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply 3 changes' })).toBeEnabled();
  });

  it('requires confirmation above 25 changes', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 30 });

    await user.click(screen.getByRole('button', { name: 'Apply 30 changes' }));
    expect(screen.getByLabelText('Confirm apply')).toBeInTheDocument();
    expect(transport.ofType('apply')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Yes, apply' }));
    expect(transport.ofType('apply')).toHaveLength(1);
  });

  it('requires confirmation for a file-wide run', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { scope: 'file', replace: 1 });

    await user.click(screen.getByRole('button', { name: 'Apply 1 change' }));
    expect(screen.getByLabelText('Confirm apply')).toBeInTheDocument();
  });

  it('suggests substitutes for a missing family and maps it by weight', async () => {
    const { transport, user } = await openScanned(MISSING_SCAN);

    expect(screen.getByText('missing')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Inter' }));
    await user.click(screen.getByRole('button', { name: 'Review plan' }));

    const mappings = transport.ofType('plan')[0]?.mappings ?? [];
    expect(mappings).toContainEqual({ fromKey: 'missing sans::regular', to: INTER });
  });

  it('skips a missing family without blocking the other mappings', async () => {
    const { transport, user } = await openScanned(MISSING_SCAN);
    await chooseFamily(user, 'Poppins');

    await user.click(screen.getByRole('button', { name: 'Skip missing' }));

    expect(transport.ofType('setSettings').at(-1)).toEqual({
      type: 'setSettings',
      settings: { ignoredFontKeys: ['missing sans::regular'] },
    });
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    expect(
      transport.ofType('plan')[0]?.mappings.some((mapping) => mapping.fromKey === 'missing sans::regular'),
    ).toBe(false);
  });

  it('binds a variable target to every style in the family', async () => {
    const { transport, user } = await openScanned();
    act(() => transport.emit({ type: 'fontVariablesResult', snapshot: variables }));

    const picker = screen.getByRole('combobox', { name: 'Replace Inter with' });
    await user.click(picker);
    await user.click(screen.getByRole('option', { name: 'Use variables' }));
    const family = await screen.findByLabelText('Family variable for Replacement for Inter');
    await user.selectOptions(family, 'V:family');

    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    const mappings = transport.ofType('plan')[0]?.mappings ?? [];
    expect(mappings).toHaveLength(2);
    expect(mappings.every((mapping) => 'kind' in mapping.to)).toBe(true);
    expect(mappings[0]?.to).toMatchObject({
      kind: 'variables',
      family: { id: 'V:family', name: 'font/family' },
    });
  });

  it('reports apply results and rescans for the next run', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 3 });

    await user.click(screen.getByRole('button', { name: 'Apply 3 changes' }));
    act(() => transport.emit(applyResponse(3)));

    expect(screen.getByLabelText('Apply result')).toHaveTextContent('3 changed');
    expect(transport.ofType('scan')).toHaveLength(2);
  });

  it('keeps the plan when an apply changes nothing', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 3 });

    await user.click(screen.getByRole('button', { name: 'Apply 3 changes' }));
    act(() => transport.emit(applyResponse(0)));

    expect(screen.getByRole('heading', { name: 'Review changes' })).toBeInTheDocument();
    expect(transport.ofType('scan')).toHaveLength(1);
  });

  it('offers a rescan after a failed apply and refreshes the scan', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 3 });

    await user.click(screen.getByRole('button', { name: 'Apply 3 changes' }));
    act(() =>
      transport.emit(
        applyResponse(0, {
          failed: 1,
          errors: [
            {
              nodeId: 'n1',
              nodeName: 'Node 1',
              code: 'node-changed',
              message: 'Font changed since planning. Rescan and apply again.',
            },
          ],
        }),
      ),
    );

    expect(screen.getByLabelText('Apply result')).toHaveTextContent('1 failed');
    expect(screen.getByRole('button', { name: 'Rescan and try again' })).toBeInTheDocument();
    // The failure triggers a fresh scan so the next Apply is not stale.
    expect(transport.ofType('scan')).toHaveLength(2);
    act(() => transport.emit({ type: 'scanResult', summary: FAMILY_SCAN }));

    await user.click(screen.getByRole('button', { name: 'Rescan and try again' }));
    expect(transport.ofType('scan')).toHaveLength(3);
  });

  it('builds, copies and downloads the audit report', async () => {
    const { transport, user } = await openScanned(FAMILY_SCAN);
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 3 });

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

    await user.click(screen.getByRole('button', { name: 'Download CSV' }));
    act(() =>
      transport.emit({ type: 'exportResult', filename: 'font-swap-audit-page.csv', content: 'a,b\r\n' }),
    );
    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Downloaded font-swap-audit-page.csv')).toBeInTheDocument();
  });

  it('keeps the family choice when switching tabs', async () => {
    const { user } = await openScanned();
    await chooseFamily(user, 'Poppins');

    await user.click(screen.getByRole('tab', { name: 'Styles' }));
    await user.click(screen.getByRole('tab', { name: 'Fonts' }));

    expect(screen.getByRole('combobox', { name: 'Replace Inter with' })).toHaveValue('Poppins');
  });

  it('shows the simple scan state before the first result', async () => {
    const transport = new TestTransport();
    render(<App transport={transport} />);
    act(() => transport.emit({ ...readyResponse({ scope: 'selection' }), info: { ...READY.info, selectionCount: 0 } }));

    await userEvent.setup().click(screen.getByRole('button', { name: 'Scan now' }));
    expect(screen.getByText('Scanning the document…')).toBeInTheDocument();
    expect(screen.getByText('Working on your document…')).toBeInTheDocument();

    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));
    expect(screen.queryByText('Scanning the document…')).not.toBeInTheDocument();
    expect(screen.getByText('Inter')).toBeInTheDocument();
  });

  it('keeps the previous plan when a scan result is replaced', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));
    emitPlan(transport, { replace: 3 });

    act(() => transport.emit({ type: 'scanResult', summary: FAMILY_SCAN }));

    expect(screen.getByRole('heading', { name: 'Review changes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply 3 changes' })).toBeEnabled();
  });
});

describe('weight preservation in the plan input', () => {
  it('uses the target family styles rather than the picked style', async () => {
    const { transport, user } = await openScanned();
    await chooseFamily(user, 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));

    const mappings = transport.ofType('plan')[0]?.mappings ?? [];
    expect(mappings[0]?.to).toEqual(POPPINS_REGULAR);
    expect(mappings[1]?.to).toEqual(POPPINS_SEMI_BOLD);
  });
});
