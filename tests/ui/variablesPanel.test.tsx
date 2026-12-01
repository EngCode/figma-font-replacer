// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FontVariablesSnapshot } from '../../src/shared/contracts';
import { VariablesPanel } from '../../src/ui/components/VariablesPanel';

afterEach(cleanup);

const snapshot: FontVariablesSnapshot = {
  collections: [
    {
      id: 'C:type',
      name: 'Typography',
      modes: [
        { modeId: 'M:light', name: 'Light' },
        { modeId: 'M:dark', name: 'Dark' },
      ],
      variables: [
        {
          id: 'V:family',
          name: 'font/family',
          collectionId: 'C:type',
          collectionName: 'Typography',
          resolvedType: 'STRING',
          fields: ['fontFamily'],
          valuesByMode: [
            { modeId: 'M:light', modeName: 'Light', value: 'Inter' },
            { modeId: 'M:dark', modeName: 'Dark', value: 'Inter' },
          ],
        },
        {
          id: 'V:style',
          name: 'font/style',
          collectionId: 'C:type',
          collectionName: 'Typography',
          resolvedType: 'STRING',
          fields: ['fontStyle'],
          valuesByMode: [
            { modeId: 'M:light', modeName: 'Light', value: 'Regular' },
            { modeId: 'M:dark', modeName: 'Dark', value: 'Regular' },
          ],
        },
        {
          id: 'V:weight',
          name: 'font/weight',
          collectionId: 'C:type',
          collectionName: 'Typography',
          resolvedType: 'FLOAT',
          fields: ['fontWeight'],
          valuesByMode: [
            { modeId: 'M:light', modeName: 'Light', value: 400 },
            { modeId: 'M:dark', modeName: 'Dark', value: 400 },
          ],
        },
      ],
    },
  ],
  unsupported: [{ id: 'V:color', name: 'surface', resolvedType: 'COLOR', reason: 'not-bound-to-font' }],
};

function renderPanel(onApply = vi.fn()): void {
  render(<VariablesPanel snapshot={snapshot} busy={false} result={null} onApply={onApply} />);
}

describe('VariablesPanel', () => {
  it('renders a modes × values matrix with read-only unsupported entries', () => {
    renderPanel();

    expect(screen.getByLabelText('Collection Typography')).toBeInTheDocument();
    expect(screen.getByLabelText('font/family Light')).toHaveValue('Inter');
    expect(screen.getByLabelText('font/family Dark')).toHaveValue('Inter');
    expect(screen.getByLabelText('font/weight Light')).toHaveValue(400);
    expect(screen.getByText('1 unsupported variable')).toBeInTheDocument();
  });

  it('edits one mode without changing the others', async () => {
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderPanel(onApply);

    const light = screen.getByLabelText('font/family Light');
    await user.clear(light);
    await user.type(light, 'Poppins');

    expect(screen.getByLabelText('font/family Dark')).toHaveValue('Inter');
    await user.click(screen.getByRole('button', { name: /apply 1 value/i }));
    expect(onApply.mock.calls[0]?.[0]).toMatchObject({
      entries: [
        {
          variableId: 'V:family',
          modeId: 'M:light',
          modeName: 'Light',
          value: 'Poppins',
        },
      ],
      totals: { total: 1, update: 1 },
    });
  });

  it('can apply one value to every mode', async () => {
    const onApply = vi.fn();
    const user = userEvent.setup();
    renderPanel(onApply);

    await user.click(screen.getByLabelText('Apply font/weight to all modes'));
    const light = screen.getByLabelText('font/weight Light');
    await user.clear(light);
    await user.type(light, '600');

    expect(screen.getByLabelText('font/weight Dark')).toHaveValue(600);
    await user.click(screen.getByRole('button', { name: /apply 2 values/i }));
    expect(onApply.mock.calls[0]?.[0].entries).toEqual([
      expect.objectContaining({ variableId: 'V:weight', modeId: 'M:light', value: 600 }),
      expect.objectContaining({ variableId: 'V:weight', modeId: 'M:dark', value: 600 }),
    ]);
  });

  it('shows an empty state when no font variables exist', () => {
    render(
      <VariablesPanel
        snapshot={{ collections: [], unsupported: [] }}
        busy={false}
        result={null}
        onApply={() => undefined}
      />,
    );
    expect(screen.getByText(/No font variables found/)).toBeInTheDocument();
  });
});
