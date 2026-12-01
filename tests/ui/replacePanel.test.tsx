// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../src/ui/App';
import { TestTransport, applyResponse, planResponse, SCAN, readyResponse, type PlanOptions } from './helpers';

type User = ReturnType<typeof userEvent.setup>;

afterEach(cleanup);

async function openScannedReplace(): Promise<{ transport: TestTransport; user: User }> {
  const transport = new TestTransport();
  const user = userEvent.setup();
  render(<App transport={transport} />);

  expect(transport.requests).toEqual([{ type: 'ready' }]);
  act(() => transport.emit(readyResponse()));

  await user.click(screen.getByRole('tab', { name: 'Replace' }));
  await user.click(screen.getByRole('button', { name: /scan now/i }));
  act(() => transport.emit({ type: 'scanResult', summary: SCAN }));
  return { transport, user };
}

async function mapAndPreview(transport: TestTransport, user: User): Promise<void> {
  await user.selectOptions(screen.getByLabelText('Target font for Inter Regular'), 'poppins::bold');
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
  it('invalidates the plan when a target mapping changes', async () => {
    const { transport, user } = await openScannedReplace();
    await mapAndPreview(transport, user);
    emit(transport, { replace: 2 });
    expect(screen.getByLabelText('Plan preview')).toHaveTextContent('2 to replace');

    await user.selectOptions(screen.getByLabelText('Target font for Inter Regular'), 'inter::bold');

    expect(screen.queryByLabelText('Plan preview')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /apply 0 changes/i })).toBeDisabled();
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

    await user.click(screen.getByRole('button', { name: /review 30 changes/i }));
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

    await user.click(screen.getByRole('button', { name: /review 1 change/i }));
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
});
