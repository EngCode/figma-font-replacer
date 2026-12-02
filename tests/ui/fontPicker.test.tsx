// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FontRef } from '../../src/shared/contracts';
import { FontPicker } from '../../src/ui/components/FontPicker';
import { INTER, INTER_BOLD, POPPINS_BOLD } from './helpers';

afterEach(cleanup);

const FONTS: FontRef[] = [INTER, INTER_BOLD, POPPINS_BOLD];

function renderPicker(value: FontRef | null = null, onChange = vi.fn()): void {
  render(
    <FontPicker
      fonts={FONTS}
      value={value}
      onChange={onChange}
      label="Target font"
      inputAriaLabel="Target font"
    />,
  );
}

describe('FontPicker', () => {
  it('groups results by family and filters on family or style', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.click(screen.getByRole('combobox', { name: 'Target font' }));
    expect(screen.getByText('Inter')).toBeInTheDocument();
    expect(screen.getByText('Poppins')).toBeInTheDocument();

    await user.type(screen.getByRole('combobox', { name: 'Target font' }), 'poppins');
    expect(screen.getByRole('option', { name: 'Poppins Bold' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Inter Regular' })).not.toBeInTheDocument();

    await user.clear(screen.getByRole('combobox', { name: 'Target font' }));
    await user.type(screen.getByRole('combobox', { name: 'Target font' }), 'bold');
    expect(screen.getByRole('option', { name: 'Inter Bold' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Poppins Bold' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Inter Regular' })).not.toBeInTheDocument();
  });

  it('selects the active result with the keyboard', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    renderPicker(null, onChange);

    const input = screen.getByRole('combobox', { name: 'Target font' });
    await user.click(input);
    await user.type(input, 'poppins');
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledWith(POPPINS_BOLD);
  });

  it('shows the selected font and clears it from the compact control', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <FontPicker
        compact
        fonts={FONTS}
        value={POPPINS_BOLD}
        onChange={onChange}
        label="Target font for Body"
        inputAriaLabel="Target font for Body"
      />,
    );

    expect(screen.getByRole('combobox', { name: 'Target font for Body' })).toHaveValue('Poppins Bold');
    await user.click(screen.getByRole('button', { name: 'Clear target font for body' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('reports an empty search', async () => {
    const user = userEvent.setup();
    renderPicker();

    await user.type(screen.getByRole('combobox', { name: 'Target font' }), 'missing');
    expect(screen.getByText('No matching fonts')).toBeInTheDocument();
  });
});
