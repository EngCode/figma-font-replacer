// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type FontRef } from '../../src/shared/contracts';
import { FakeGateway, type FakeNodeSpec } from '../../src/plugin/gateway/fakeGateway';
import { PluginRouter } from '../../src/plugin/router';
import { App } from '../../src/ui/App';
import { createRouterTransport, POPPINS_BOLD } from './helpers';

const INTER: FontRef = { family: 'Inter', style: 'Regular' };

afterEach(cleanup);

const tree: FakeNodeSpec = {
  id: 'page',
  name: 'Page 1',
  type: 'PAGE',
  children: [
    { id: 'plain', name: 'Plain', type: 'TEXT', text: { characters: 'Plain', fonts: [INTER] } },
    {
      id: 'styled',
      name: 'Styled',
      type: 'TEXT',
      text: { characters: 'Styled', fonts: [INTER], textStyleId: 'S:body' },
    },
    {
      id: 'card',
      name: 'Card',
      type: 'INSTANCE',
      children: [
        { id: 'card-text', name: 'Card text', type: 'TEXT', text: { characters: 'Card', fonts: [INTER] } },
      ],
    },
  ],
};

describe('planning policy wiring', () => {
  it('applies style-linked and instance settings to the next plan', async () => {
    const gateway = new FakeGateway({
      tree,
      availableFonts: [INTER, POPPINS_BOLD],
      selectionIds: ['plain'],
      settings: { ...DEFAULT_SETTINGS, scope: 'page' },
    });
    const router = new PluginRouter(gateway, () => undefined);
    const transport = createRouterTransport(router);
    const user = userEvent.setup();

    render(<App transport={transport} />);
    await screen.findByRole('heading', { name: 'Font inventory' });

    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    await user.click(await screen.findByRole('button', { name: /scan now/i }));
    await user.selectOptions(await screen.findByLabelText('Target font for Inter Regular'), 'poppins::bold');
    await user.click(screen.getByRole('button', { name: /preview plan/i }));

    const firstPlan = await screen.findByLabelText('Plan preview');
    expect(firstPlan).toHaveTextContent('Plan: 1 to replace, 2 to skip');
    expect(firstPlan).toHaveTextContent('Inside a component instance: 1');
    expect(firstPlan).toHaveTextContent('Linked to a text style (P8): 1');

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    await user.selectOptions(screen.getByLabelText('Component instances'), 'all');
    await user.selectOptions(screen.getByLabelText('Style-linked text'), 'replace');

    await user.click(screen.getByRole('tab', { name: 'Replace' }));
    await user.selectOptions(screen.getByLabelText('Target font for Inter Regular'), 'poppins::bold');
    await user.click(screen.getByRole('button', { name: /preview plan/i }));

    const secondPlan = await screen.findByLabelText('Plan preview');
    expect(secondPlan).toHaveTextContent('Plan: 3 to replace, 0 to skip');
    expect(secondPlan).not.toHaveTextContent('Inside a component instance');
    expect(secondPlan).not.toHaveTextContent('Linked to a text style');
  });
});
