// Cap table: who owns what, and what each stake is worth at the current valuation.
import type { GameState, Shareholder } from '../../../engine/core/types';
import { formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { valuation } from '../../../engine/systems/finance';
import { store } from '../../../game/store';
import { Btn } from '../../kit';
import { canBuyOut } from './BuyoutHolder';
import { Donut, Legend } from '../common/charts';
import { TILE_COLORS } from '../common/derive';
import { pct } from '../common/labels';
import { Header, Screen, Section } from '../common/ui';

const KIND_LABEL: Record<Shareholder['kind'], string> = { founder: 'Fondateur', angel: 'Business angel', fund: 'Fonds', employees: 'Salariés', public: 'Bourse' };
const KIND_COLOR: Record<Shareholder['kind'], string> = { founder: '#6247d9', angel: '#D9662B', fund: '#1F8A6A', employees: '#C2477A', public: '#3F6C80' };

export function holderColor(h: Shareholder, i: number): string {
  return h.kind === 'founder' ? KIND_COLOR.founder : i > 0 && h.kind === 'angel' ? TILE_COLORS[(i * 3) % TILE_COLORS.length] : KIND_COLOR[h.kind];
}

export function CapTableScreen({ g }: { g: GameState }) {
  const holders = g.company.capTable;
  const total = holders.reduce((a, h) => a + h.shares, 0) || 1;
  const value = valuation(g, DATA);
  return (
    <Screen>
      <Header title="Table de capitalisation" sub={`${formatNumber(total)} parts`} onBack={() => store.open('finances', null)} />
      <Section>
        <div className="pn-donut">
          <Donut
            ariaLabel="Répartition du capital"
            size={120}
            slices={holders.map((h, i) => ({ id: h.id, label: h.name, value: h.shares, color: holderColor(h, i) }))}
            center={
              <>
                <b style={{ fontSize: 18 }}>{holders.length}</b>
                <span className="k-muted">associé{holders.length > 1 ? 's' : ''}</span>
              </>
            }
          />
          <div className="pn-col pn-min0">
            <span className="k-muted">Valeur estimée de la société</span>
            <b style={{ fontSize: 22, fontWeight: 900 }}>{formatMoney(value)}</b>
            {g.company.lastPostMoney !== null && <span className="k-muted">Dernière levée : {formatMoney(g.company.lastPostMoney)} après l’argent</span>}
          </div>
        </div>
        <Legend items={holders.map((h, i) => ({ label: h.name, color: holderColor(h, i) }))} />
      </Section>
      <Section title="Associés">
        <div className="pn-list">
          {holders.map((h) => (
            <div key={h.id} className="pn-item">
              <div className="pn-grow pn-col" style={{ gap: 1 }}>
                <b className="pn-name">{h.kind === 'founder' ? `${h.name} (toi)` : h.name}</b>
                <span className="k-muted">{KIND_LABEL[h.kind]} · {formatNumber(h.shares)} parts</span>
              </div>
              <div className="pn-col" style={{ alignItems: 'flex-end', gap: 1 }}>
                <b className="pn-num">{pct(Math.round((1000 * h.shares) / total) / 10, 1)}</b>
                <span className="k-muted pn-num">{formatMoney((value * h.shares) / total)}</span>
              </div>
              {canBuyOut(h) && <Btn onClick={() => store.open('finances', `holder:${h.id}`)}>Racheter</Btn>}
            </div>
          ))}
        </div>
      </Section>
    </Screen>
  );
}
