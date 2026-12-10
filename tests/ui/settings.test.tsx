// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../../src/ui/App';
import { TestTransport, readyResponse } from './helpers';

afterEach(() => {
  cleanup();
  delete document.documentElement.dataset.theme;
});

describe('appearance setting', () => {
  it('switches the UI theme from Settings and persists it', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    const group = screen.getByRole('group', { name: 'Theme' });

    await user.click(within(group).getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(transport.ofType('setSettings').at(-1)).toEqual({
      type: 'setSettings',
      settings: { theme: 'dark' },
    });

    await user.click(within(group).getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(transport.ofType('setSettings').at(-1)).toEqual({
      type: 'setSettings',
      settings: { theme: 'light' },
    });
  });

  it('shows the saved mode as pressed', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse({ theme: 'dark' })));

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    const group = screen.getByRole('group', { name: 'Theme' });
    expect(within(group).getByRole('button', { name: 'Dark' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
