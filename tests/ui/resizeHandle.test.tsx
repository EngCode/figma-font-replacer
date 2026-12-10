// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResizeHandle } from '../../src/ui/components/ResizeHandle';

afterEach(cleanup);

describe('ResizeHandle', () => {
  it('resizes with the arrow keys and clamps to the minimum', async () => {
    const onResize = vi.fn();
    const user = userEvent.setup();
    render(<ResizeHandle onResize={onResize} />);
    const handle = screen.getByRole('separator', { name: 'Resize Font Swap window' });
    handle.focus();

    await user.keyboard('{ArrowRight}');
    expect(onResize).toHaveBeenLastCalledWith(window.innerWidth + 16, window.innerHeight, true);

    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    const [width] = onResize.mock.calls.at(-1) ?? [];
    expect(width).toBeGreaterThanOrEqual(360);
  });

  it('uses a larger step with Shift', async () => {
    const onResize = vi.fn();
    const user = userEvent.setup();
    render(<ResizeHandle onResize={onResize} />);
    const handle = screen.getByRole('separator', { name: 'Resize Font Swap window' });
    handle.focus();

    await user.keyboard('{Shift>}{ArrowDown}{/Shift}');
    expect(onResize).toHaveBeenLastCalledWith(window.innerWidth, window.innerHeight + 64, true);
  });
});
