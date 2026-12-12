// Panel « moi »: the founder's fortune (personal money + value of the shares + personal assets), its curve, reputation,
// what the personal money can do (me/WealthScreens), the company's logo (brand/BrandScreens), the ranking.
import type { GameState } from '../../engine/core/types';
import { formatMoney } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { fortune, founderShare, valuation } from '../../engine/systems/finance';
import { personalAssets } from '../../engine/systems/wealth';
import { store, useStore } from '../../game/store';
import { Bar, Btn } from '../kit';
import { RankCard } from './ambition/AmbitionsPanel';
import { LineChart, Legend, StackBar, thinLabels } from './common/charts';
import { founderPerson } from './common/derive';
import { pct, reputationLabel } from './common/labels';
import { axisMonth } from './common/time';
import { Empty, Header, Screen, Section, Stat } from './common/ui';
import { CompanyBrandCard, CompanyBrandScreen } from './brand/BrandScreens';
import { WealthOverview, wealthScreen } from './me/WealthScreens';

export function MeView({ g }: { g: GameState }) {
  const total = fortune(g, DATA);
  const share = founderShare(g);
  const value = valuation(g, DATA);
  const stake = share * value;
  const personal = g.founder.cash;
  const assets = personalAssets(g, DATA);
  const h = g.history;
  const prev = h.length ? h[h.length - 1].fortune : null;
  const diff = prev === null ? null : total - prev;
  const salary = founderPerson(g)?.salary ?? 0;
  const months = [...h.map((x) => x.month), g.company.current.month];
  const values = [...h.map((x) => x.fortune), total];
  return (
    <Screen>
      <Header title="Moi" sub={g.founder.name} />
      <Section title="Ta fortune">
        <span className="pn-big pn-num" style={{ fontSize: 40 }}>{formatMoney(total)}</span>
        {diff !== null && <span className={`pn-strong ${diff < 0 ? 'pn-warn' : 'pn-ok'}`} style={{ fontSize: 13 }}>{formatMoney(diff, { sign: true })} depuis la fin du mois dernier</span>}
        <StackBar
          ariaLabel="Répartition de ta fortune"
          slices={[
            { id: 'cash', label: 'Argent perso', value: Math.max(0, personal), color: '#1F8A6A' },
            { id: 'stake', label: 'Parts', value: Math.max(0, stake), color: 'var(--accent)' },
            { id: 'assets', label: 'Placements et biens', value: Math.max(0, assets), color: '#D9A21B' },
          ]}
        />
        <Legend items={[{ label: 'Argent perso', color: '#1F8A6A' }, { label: 'Valeur de tes parts', color: 'var(--accent)' }, ...(assets > 0 ? [{ label: 'Placements et biens', color: '#D9A21B' }] : [])]} />
        <span className="k-muted">
          Les ventes vont dans la trésorerie de {g.company.name} ({formatMoney(g.company.cash)}), pas dans ton argent perso. Ton argent perso grandit avec ton salaire et tes placements ; la valeur de tes parts grandit avec les ventes et la croissance de la société.
        </span>
      </Section>
      <div className="pn-stats">
        <Stat label="Argent perso" value={formatMoney(personal)} sub={salary ? `+${formatMoney(salary)} de salaire par mois` : 'Sans salaire pour l’instant'} />
        <Stat label="Valeur de tes parts" value={formatMoney(stake)} sub={`${pct(Math.round(share * 1000) / 10, 1)} de ${g.company.name}`} />
      </div>
      <WealthOverview g={g} />
      <Section title="Évolution" right={h.length ? `${h.length + 1} mois` : undefined}>
        {months.length >= 2 ? (
          <LineChart ariaLabel="Ta fortune par mois" series={[{ values, color: 'var(--accent)', area: true }]} labels={thinLabels(months.map(axisMonth))} formatY={formatMoney} dot={{ index: months.length - 1, value: total, color: 'var(--accent)' }} />
        ) : (
          <Empty>La courbe se dessine à chaque fin de mois.</Empty>
        )}
        <span className="k-muted">Valeur estimée de {g.company.name} : {formatMoney(value)}.</span>
      </Section>
      <Section title="Réputation" right={`${Math.round(g.founder.reputation)} sur 100`}>
        <Bar pct={g.founder.reputation} />
        <span className="pn-text">{reputationLabel(g.founder.reputation)}.</span>
        <span className="k-muted">Elle ouvre les portes des investisseurs et attire les bons profils.{g.founder.bankruptcies ? ` Faillites passées : ${g.founder.bankruptcies}.` : ''}</span>
      </Section>
      <CompanyBrandCard g={g} />
      <RankCard g={g} />
      <Btn onClick={() => store.open('finances', null)}>Régler ton salaire dans Finances</Btn>
    </Screen>
  );
}

/** « moi » sub: null overview · brand the company's logo (identity) · lifestyle · invest · angels · angel:<id> · company ·
 *  giving (the personal money, see me/WealthScreens) */
export function MeScreens({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub === 'brand') return <CompanyBrandScreen g={g} />;
  const wealth = wealthScreen(g, sub);
  if (wealth) return <>{wealth}</>;
  return <MeView g={g} />;
}

export default function MePanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <MeScreens key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
