// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { FontVariablesSnapshot } from '../../src/shared/contracts';
import { App } from '../../src/ui/App';
import { SCAN, TestTransport, readyResponse } from './helpers';

afterEach(cleanup);

const snapshot: FontVariablesSnapshot = {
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

describe('unified replacement picker', () => {
  it('removes the Variables tab and loads variables in the background', () => {
    const transport = new TestTransport();
    render(<App transport={transport} />);
    act(() => transport.emit(readyResponse()));

    expect(screen.queryByRole('tab', { name: 'Variables' })).not.toBeInTheDocument();
    expect(transport.ofType('listFontVariables')).toHaveLength(1);
  });

  it('maps a source font to a variable target and reports it to the plan', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);

    act(() => transport.emit(readyResponse()));
    act(() => transport.emit({ type: 'fontVariablesResult', snapshot }));

    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    await user.click(screen.getByRole('button', { name: /scan now/i }));
    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));

    // Switch the row's picker (the second of the two TargetPickers) to variables.
    const modeButtons = screen.getAllByRole('button', { name: 'Variables' });
    await user.click(modeButtons[modeButtons.length - 1]!);

    const family = await screen.findByLabelText('Family variable for Target font for Inter Regular');
    await user.selectOptions(family, 'V:family');

    expect(screen.getByText(/Family Inter · Typography/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /preview plan/i }));
    const planRequest = transport.ofType('plan')[0];
    expect(planRequest?.mappings).toEqual([
      {
        fromKey: 'inter::regular',
        to: {
          kind: 'variables',
          family: {
            id: 'V:family',
            name: 'font/family',
            collectionId: 'C:type',
            collectionName: 'Typography',
            resolvedType: 'STRING',
          },
        },
      },
    ]);
  });

  it('reports an empty variable target back to null when all fields are cleared', async () => {
    const transport = new TestTransport();
    const user = userEvent.setup();
    render(<App transport={transport} />);

    act(() => transport.emit(readyResponse()));
    act(() => transport.emit({ type: 'fontVariablesResult', snapshot }));

    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    await user.click(screen.getByRole('button', { name: /scan now/i }));
    act(() => transport.emit({ type: 'scanResult', summary: SCAN }));

    const modeButtons = screen.getAllByRole('button', { name: 'Variables' });
    await user.click(modeButtons[modeButtons.length - 1]!);

    const family = await screen.findByLabelText('Family variable for Target font for Inter Regular');
    await user.selectOptions(family, 'V:family');
    await user.selectOptions(family, '');

    // No fields remain, so the mapping is dropped and Apply stays disabled.
    expect(screen.getByRole('button', { name: /apply 0 changes/i })).toBeDisabled();
  });
});
