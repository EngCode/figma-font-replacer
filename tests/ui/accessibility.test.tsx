// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../src/ui/App';
import { TestTransport, chooseFont, planResponse, readyResponse, SCAN } from './helpers';

afterEach(cleanup);

describe('accessibility', () => {
  it('moves between tabs with the arrow keys and keeps focus on the selected tab', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));

    screen.getByRole('tab', { name: 'Inventory' }).focus();
    await user.keyboard('{ArrowRight}');

    const replace = screen.getByRole('tab', { name: 'Replace' });
    expect(replace).toHaveFocus();
    expect(replace).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Replace');
  });

  it('announces scan and plan outcomes through one polite live region', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    const { container } = render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));

    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    await user.click(screen.getByRole('button', { name: 'Scan now' }));
    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));

    const live = container.querySelector<HTMLElement>('[role="status"][aria-live="polite"].visuallyHidden');
    expect(live).toHaveTextContent('Scan finished: 1 font across 2 text nodes.');

    await chooseFont(user, 'Target font for Inter Regular', 'Poppins', 'Poppins Bold');
    await user.click(screen.getByRole('button', { name: 'Preview plan' }));
    act(() => transport.emit(planResponse({ replace: 1 })));

    expect(live).toHaveTextContent('Plan ready: 1 to replace, 0 to skip.');
  });

  it('gives repeated inventory actions a unique accessible name', async () => {
    const transport = new TestTransport();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));
    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));

    expect(screen.getByRole('button', { name: 'Locate Inter Regular' })).toBeInTheDocument();
  });

  it('completes scan, map, preview and apply with the keyboard only', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));

    screen.getByRole('tab', { name: 'Inventory' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Replace' })).toHaveAttribute('aria-selected', 'true');

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Scan now' }));
    await user.keyboard('{Enter}');
    expect(transport.ofType('scan')).toHaveLength(1);
    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));

    const target = screen.getByRole('combobox', { name: 'Target font for Inter Regular' });
    await tabTo(user, target);
    await user.keyboard('Poppins');
    await user.keyboard('{Enter}');
    expect(target).toHaveValue('Poppins Bold');

    const preview = screen.getByRole('button', { name: 'Preview plan' });
    await tabTo(user, preview);
    await user.keyboard('{Enter}');
    expect(transport.ofType('plan')).toHaveLength(1);
    act(() => transport.emit(planResponse({ replace: 1 })));

    const apply = await screen.findByRole('button', { name: 'Apply 1 change' });
    await tabTo(user, apply);
    await user.keyboard('{Enter}');
    expect(transport.ofType('apply')).toHaveLength(1);
  });
});

async function tabTo(user: ReturnType<typeof userEvent.setup>, element: HTMLElement): Promise<void> {
  for (let step = 0; step < 40; step += 1) {
    if (document.activeElement === element) return;
    await user.tab();
  }
  throw new Error(
    `Could not reach ${element.getAttribute('aria-label') ?? element.textContent ?? 'control'}`,
  );
}
