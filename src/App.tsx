// Root: start screen when no game runs, the game screen otherwise. MINIMAL version written by the skeleton:
// the shell agent replaces it (title screen, founder creation, HUD, navigation, panels, dialogs).
import { DATA } from './engine/data';
import { formatDay, formatHour, formatMoney } from './engine/core/util';
import { store, useStore } from './game/store';
import { Btn, Card } from './ui/kit';

export default function App() {
  const ui = useStore();
  const g = ui.game;
  if (!g) {
    return (
      <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 420 }}>
        <h1 style={{ fontSize: 40, fontWeight: 900 }}>Pivot</h1>
        <Btn kind="primary" onClick={() => store.newGame({ founderName: 'Toi', companyName: 'Kelvia', look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short', outfit: 'hoodie', top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' }, skills: { dev: 6, design: 3, sales: 4, management: 2 }, country: 'fr', region: 'ara', difficulty: 'normal', investment: 25000 })}>Nouvelle partie</Btn>
      </div>
    );
  }
  return (
    <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 12, maxWidth: 420 }}>
      <Card>
        <b>{formatDay(g.clock.day)} · {formatHour(g.clock.hour)}</b>
        <span>Trésorerie {formatMoney(g.company.cash)} · {DATA.countries.find((c) => c.id === g.country)?.name}</span>
        <Btn kind="primary" onClick={() => store.togglePause()}>{ui.speed ? 'Pause' : 'Jouer'}</Btn>
      </Card>
    </div>
  );
}
