// Demo page of the panels (panels.html): mounts one panel in a phone or side-panel frame with a hand-filled game.
// URL: ?tab=produits&sub=p1&w=390&h=844&state=empty. Clicking around navigates through the real store.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Tab } from '../../../engine/core/types';
import { store, useStore } from '../../../game/store';
import '../../kit/theme.css';
import { PANELS } from '../registry';
import { demoGame, emptyGame } from './demoState';

const params = new URLSearchParams(location.search);
const W = Number(params.get('w') ?? 390);
const H = Number(params.get('h') ?? 844);
store.get().game = params.get('state') === 'empty' ? emptyGame() : demoGame();
store.open((params.get('tab') as Tab) ?? 'produits', params.get('sub'));

const TABS = Object.keys(PANELS) as Tab[];

function Demo() {
  const ui = useStore();
  const panel = PANELS[ui.tab];
  const wide = W > 420;
  return (
    <div style={{ display: 'flex', gap: 20, padding: 16, alignItems: 'flex-start', height: '100%', overflow: 'auto' }}>
      <div
        id="frame"
        style={{
          width: W,
          height: H,
          flex: 'none',
          overflow: 'hidden',
          borderRadius: wide ? 28 : 0,
          background: wide ? 'linear-gradient(180deg, #f6eefb, #ece4fb)' : 'var(--bg)',
          boxShadow: wide ? 'var(--shadow-lg)' : '0 0 0 1px rgba(0,0,0,0.08)',
        }}
      >
        {panel ? <panel.Component /> : null}
      </div>
      <nav style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }} aria-label="Démo">
        {TABS.map((t) => (
          <button key={t} className="k-btn" onClick={() => store.open(t, null)}>
            {PANELS[t]?.title}
          </button>
        ))}
        <code>sub = {String(ui.sub)}</code>
      </nav>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Demo />
  </StrictMode>,
);
