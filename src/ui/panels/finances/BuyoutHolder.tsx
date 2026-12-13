// Buying back one shareholder (sub « holder:<id> »): who they are, what they hold and what it is worth, how much to buy
// back (a quarter, half, everything), what it costs, the founder's share after, and plainly what blocks it.
import { useState } from 'react';
import type { GameState, Shareholder } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { BUYBACK_PREMIUM, CUSHION_MONTHS, holderBuyout, readAmbition } from '../../../engine/systems/ambition';
import { valuation } from '../../../engine/systems/finance';
import { store } from '../../../game/store';
import { Btn, confirmDialog, Seg } from '../../kit';
import { pct } from '../common/labels';
import { Alert, Header, Screen, Section, useCommand } from '../common/ui';

const KIND: Record<Shareholder['kind'], string> = { founder: 'Fondateur', angel: 'Business angel', fund: 'Fonds d’investissement', employees: 'Salariés', public: 'Bourse' };
const share = (v: number) => pct(Math.round(v * 1000) / 10, 1);

/** can this shareholder be bought back here (angels and funds) */
export function canBuyOut(h: Shareholder): boolean {
  return h.kind === 'angel' || h.kind === 'fund';
}

const PARTS = [
  { id: '1', label: 'Tout' },
  { id: '0.5', label: 'La moitié' },
  { id: '0.25', label: 'Un quart' },
] as const;

export function BuyoutHolderScreen({ g, h }: { g: GameState; h: Shareholder }) {
  const [part, setPart] = useState<(typeof PARTS)[number]['id']>('1');
  const { run, error } = useCommand();
  const total = g.company.capTable.reduce((a, x) => a + x.shares, 0) || 1;
  const value = valuation(g, DATA);
  const fraction = Number(part);
  const q = holderBuyout(g, DATA, readAmbition(g), h.id, fraction);
  const held = h.shares / total;
  const buy = async () => {
    const yes = await confirmDialog({
      title: `Racheter ${part === '1' ? 'toutes les parts' : part === '0.5' ? 'la moitié des parts' : 'un quart des parts'} de ${h.name} ?`,
      body: `La société paie ${formatMoney(q.cost)}. Ta part passe de ${share(q.before)} à ${share(q.after)}.`,
      ok: `Payer ${formatMoney(q.cost)}`,
    });
    if (yes && run({ type: 'finance/buyOutHolder', holderId: h.id, fraction }).ok && part === '1') store.open('finances', null);
  };
  return (
    <Screen>
      <Header title={`Racheter ${h.name}`} sub={KIND[h.kind]} onBack={() => store.open('finances', null)} />
      <Section title="Ses parts">
        <div className="pn-line">
          <span>Sa part de la société</span>
          <b>{share(held)}</b>
        </div>
        <div className="pn-line">
          <span>Ce qu’elle vaut aujourd’hui</span>
          <b>{formatMoney((value * h.shares) / total)}</b>
        </div>
        <span className="k-muted">
          Valeur estimée de la société : {formatMoney(value)}. Pour vendre, {h.name} demande {Math.round(BUYBACK_PREMIUM.private * 100)} % de plus que cette valeur.
        </span>
      </Section>
      <Section title="Combien racheter">
        <Seg options={PARTS.map((p) => ({ id: p.id, label: p.label }))} value={part} onChange={setPart} />
        <div className="pn-line">
          <span>Prix à payer (par la société)</span>
          <b>{formatMoney(q.cost)}</b>
        </div>
        <div className="pn-line">
          <span>Ta part</span>
          <b>
            {share(q.before)} → {share(q.after)}
          </b>
        </div>
        <div className="pn-line">
          <span>Trésorerie après</span>
          <b style={{ color: q.cashAfter < q.cushion ? 'var(--bad)' : undefined }}>{formatMoney(q.cashAfter)}</b>
        </div>
        <span className="k-muted">
          La société doit garder au moins {formatMoney(q.cushion)} en caisse ({CUSHION_MONTHS} mois de dépenses). Les parts rachetées sont annulées : tous les autres associés montent un peu, toi le plus.
        </span>
        {q.refusal && <Alert>{q.refusal}</Alert>}
        {error && <Alert>{error}</Alert>}
        <Btn kind="primary" onClick={buy} disabled={!!q.refusal}>
          {q.refusal ? 'Impossible pour l’instant' : `Racheter pour ${formatMoney(q.cost)}`}
        </Btn>
      </Section>
    </Screen>
  );
}

/** the shareholders on the Société page: each angel or fund with « Racheter » */
export function HolderRows({ g }: { g: GameState }) {
  const total = g.company.capTable.reduce((a, x) => a + x.shares, 0) || 1;
  const others = g.company.capTable.filter((h) => h.kind !== 'founder');
  if (!others.length) return null;
  return (
    <div className="pn-list">
      {others.map((h) => (
        <div key={h.id} className="pn-item">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">{h.name}</b>
            <span className="k-muted">
              {KIND[h.kind]} · {share(h.shares / total)}
            </span>
          </div>
          {canBuyOut(h) && <Btn onClick={() => store.open('finances', `holder:${h.id}`)}>Racheter</Btn>}
        </div>
      ))}
    </div>
  );
}

