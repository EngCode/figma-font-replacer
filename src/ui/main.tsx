import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createFigmaTransport, isInsideFigma, type UiTransport } from './transport';
import { createMockTransport, fixtureFromSearch } from './dev/mockTransport';
import './styles.css';

const params = new URLSearchParams(window.location.search);
const theme = params.get('theme');
if (theme === 'light' || theme === 'dark') {
  document.documentElement.dataset.theme = theme;
}

// The 360px harness embeds the UI in an iframe; ?mock=1 keeps the in-memory router.
const forceMock = params.get('mock') === '1';
const transport: UiTransport =
  !forceMock && isInsideFigma()
    ? createFigmaTransport()
    : (() => {
        const fixture = fixtureFromSearch(window.location.search);
        document.documentElement.dataset.fixture = fixture;
        return createMockTransport(fixture);
      })();

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root container.');

createRoot(container).render(<App transport={transport} />);
