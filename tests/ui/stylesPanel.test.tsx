// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TextStyleInfo } from '../../src/shared/contracts';
import { StylesPanel } from '../../src/ui/components/StylesPanel';
import { INTER, POPPINS_BOLD, SCAN } from './helpers';

afterEach(cleanup);

const styles: TextStyleInfo[] = [
  { id: 'S:body', name: 'Body', font: INTER, remote: false, isLibrary: false },
  { id: 'S:heading', name: 'Heading', font: POPPINS_BOLD, remote: false, isLibrary: false },
  { id: 'S:remote', name: 'Remote', font: INTER, remote: true, isLibrary: true },
];

function renderPanel(onApply = vi.fn()): void {
  render(
    <StylesPanel
      styles={styles}
      fonts={[INTER, POPPINS_BOLD]}
      scan={SCAN}
      busy={false}
      ignoredFontKeys={[]}
      result={null}
      onApply={onApply}
    />,
  );
}

describe('StylesPanel', () => {
  it('marks library styles read-only and hides their target control', () => {
    renderPanel();

    expect(screen.getByText('read-only')).toBeInTheDocument();
    expect(screen.queryByLabelText('Target font for style Remote')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Target font for style Body')).toBeInTheDocument();
  });

  it('maps a style font and applies the plan once', async () => {
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderPanel(onApply);

    await user.selectOptions(screen.getByLabelText('Target font for style Body'), 'poppins::bold');
    expect(screen.getByLabelText('Style plan')).toHaveTextContent('1 update, 2 skip');

    await user.click(screen.getByRole('button', { name: /apply 1 style update/i }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply.mock.calls[0]?.[0]).toMatchObject({
      entries: [{ styleId: 'S:body', styleName: 'Body', from: INTER, to: POPPINS_BOLD }],
      totals: { total: 3, update: 1, skip: 2 },
    });
  });

  it('filters styles by name', async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.type(screen.getByLabelText('Filter styles'), 'Heading');
    expect(screen.getByText('Heading')).toBeInTheDocument();
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
  });

  it('shows an empty state', () => {
    render(
      <StylesPanel
        styles={[]}
        fonts={[INTER]}
        scan={null}
        busy={false}
        ignoredFontKeys={[]}
        result={null}
        onApply={() => undefined}
      />,
    );
    expect(screen.getByText('No text styles in this file.')).toBeInTheDocument();
  });
});
