// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type FontRef } from '../../src/shared/contracts';
import { FakeGateway, type FakeNodeSpec } from '../../src/plugin/gateway/fakeGateway';
import { PluginRouter } from '../../src/plugin/router';
import { App } from '../../src/ui/App';
import { chooseFont, createRouterTransport, POPPINS_BOLD } from './helpers';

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
    // The Fonts panel scans the page automatically once the document is ready.
    await screen.findByRole('combobox', { name: 'Replace Inter with' });

    await chooseFont(user, 'Replace Inter with', 'Poppins', 'Poppins');
    await user.click(screen.getByRole('button', { name: 'Review plan' }));

    await screen.findByRole('heading', { name: 'Review changes' });
    expect(screen.getByText('Text layers').parentElement).toHaveTextContent('1');
    expect(screen.getByText(/2 layers will be skipped/i)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Settings' }));
    await user.selectOptions(screen.getByLabelText('Component instances'), 'all');
    await user.selectOptions(screen.getByLabelText('Style-linked text'), 'replace');

    await user.click(screen.getByRole('tab', { name: 'Fonts' }));
    await user.click(screen.getByRole('button', { name: 'Review plan' }));

    await screen.findByRole('heading', { name: 'Review changes' });
    expect(screen.getByText('Text layers').parentElement).toHaveTextContent('3');
    expect(screen.queryByText(/layers will be skipped/i)).not.toBeInTheDocument();
  });
});
