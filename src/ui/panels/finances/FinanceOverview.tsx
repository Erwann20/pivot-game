// Finances overview: cash and runway with a chart and projection, monthly accounts, capital, loans, founder salary.
import { useState } from 'react';
import type { GameState, Ledger } from '../../../engine/core/types';
import { formatDate, formatMoney, formatMonth, monthIndex } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { founderShare, monthlyCosts, runwayMonths } from '../../../engine/systems/finance';
import { store } from '../../../game/store';
import { Btn, Chip } from '../../kit';
import { LineChart, StackBar, thinLabels } from '../common/charts';
import { founderPerson } from '../common/derive';
import { LEDGER_LINES, pct } from '../common/labels';
import { axisMonth, monthTitle } from '../common/time';
import { Alert, Empty, Header, Icon, Item, Screen, Section, Stepper, useCommand } from '../common/ui';
import { holderColor } from './CapTableScreen';
import { PayoutLink } from '../ambition/ProjectScreens';

const PROJECTION_MONTHS = 6;

/** P&L result of a ledger (revenue minus costs, without cash movements) */
export function ledgerResult(l: Ledger): number {
  let r = 0;
  for (const [k, v] of Object.entries(l.lines)) {
    const def = LEDGER_LINES.find((d) => d.key === k);
    if (def && !def.pnl) continue;
    r += def?.in ? v : -v;
  }
  return r;
}

/** expected change of cash per month: from the runway when the engine gives one, else the last closed month */
export function monthlyNet(g: GameState): number | null {
  const runway = runwayMonths(g, DATA);
  if (Number.isFinite(runway) && runway > 0) return -g.company.cash / runway;
  const last = g.company.months[g.company.months.length - 1];
  // the start of a big project and the yearly corporate tax are one-off: they do not set the pace
  if (last) return ledgerResult(last) + (last.lines.projects ?? 0) + (last.lines.tax ?? 0);
  const costs = monthlyCosts(g, DATA);
  return costs ? -costs : null;
}

export function FinanceOverview({ g }: { g: GameState }) {
  const c = g.company;
  const pending = c.offers.filter((o) => o.status === 'pending');
  return (
    <Screen>
      <Header title="Finances" sub={c.name} />
      {pending.map((o) => (
        <Section key={o.id} title="Offre reçue" right={`Jusqu’au ${formatDate(o.expiresDay)}`}>
          <span className="pn-text">
            <b>{o.investor}</b> propose {formatMoney(o.amount)}
            {o.kind === 'angel' ? ' contre une part du capital.' : ' en prêt.'}
          </span>
          <Btn onClick={() => store.open('finances', `offer:${o.id}`)}>Voir l’offre</Btn>
        </Section>
      ))}
      <CashCard g={g} />
      <Accounts g={g} />
      <CapitalCard g={g} />
      <PayoutLink g={g} />
      <Loans g={g} />
      <FounderSalary g={g} />
    </Screen>
  );
}

function CashCard({ g }: { g: GameState }) {
  const cash = g.company.cash;
  const runway = runwayMonths(g, DATA);
  const net = monthlyNet(g);
  const hist = g.history;
  const nowMonth = g.company.current.month;
  const showProj = net !== null && (hist.length > 0 || Number.isFinite(runway));
  const months = [...hist.map((h) => h.month), nowMonth, ...(showProj ? Array.from({ length: PROJECTION_MONTHS }, (_, i) => nowMonth + i + 1) : [])];
  const H = hist.length;
  const past = [...hist.map((h) => h.cash), cash, ...Array<null>(showProj ? PROJECTION_MONTHS : 0).fill(null)];
  const proj = showProj ? [...Array<null>(H).fill(null), cash, ...Array.from({ length: PROJECTION_MONTHS }, (_, i) => cash + net! * (i + 1))] : [];
  // months before the cash runs out: the engine's runway, or the last month's pace while it gives none
  const emptyMonth = Number.isFinite(runway) ? Math.floor(runway) : net !== null && net < 0 ? Math.max(0, Math.floor(cash / -net)) : null;
  const tone = cash < 0 || (emptyMonth !== null && emptyMonth < 3) ? 'warn' : emptyMonth === null ? 'ok' : undefined;
  return (
    <Section>
      <div className="k-between" style={{ alignItems: 'flex-start' }}>
        <div className="pn-col">
          <span className="k-kicker">Trésorerie</span>
          <span className={`pn-big pn-num ${cash < 0 ? 'pn-bad' : ''}`}>{formatMoney(cash)}</span>
        </div>
        {(emptyMonth !== null || (net !== null && net >= 0)) && <Chip tone={tone}>{emptyMonth === null ? 'Pas de perte' : `Runway ${emptyMonth} mois`}</Chip>}
      </div>
      {months.length >= 2 ? (
        <LineChart
          ariaLabel="Trésorerie par mois, avec la projection à ce rythme"
          series={[
            { values: past, color: 'var(--accent)', area: true },
            ...(showProj ? [{ values: proj, color: (net ?? 0) < 0 ? 'var(--warn)' : 'var(--ok)', dashed: true }] : []),
          ]}
          labels={thinLabels(months.map(axisMonth), 6)}
          formatY={formatMoney}
          dot={{ index: H, value: cash, color: 'var(--accent)' }}
        />
      ) : (
        <Empty>La courbe se dessine à chaque fin de mois.</Empty>
      )}
      {emptyMonth !== null && <span className="pn-strong" style={{ color: 'var(--warn)', fontSize: 13 }}>À ce rythme, la caisse est vide vers {formatMonth(nowMonth + emptyMonth)}.</span>}
      {emptyMonth === null && net !== null && net > 0 && <span className="pn-strong pn-ok" style={{ fontSize: 13 }}>La société gagne environ {formatMoney(net)} par mois.</span>}
      {g.company.negativeMonths > 0 && <Alert>Trésorerie négative à la dernière clôture. Une deuxième fois de suite et c’est la faillite.</Alert>}
    </Section>
  );
}

function Accounts({ g }: { g: GameState }) {
  const all = [...g.company.months, g.company.current];
  const [idx, setIdx] = useState(all.length - 1);
  const i = Math.min(idx, all.length - 1);
  const l = all[i];
  const isCurrent = i === all.length - 1;
  const live = g.products.filter((p) => p.stage === 'live');
  const label = (key: string) => (key === 'revenue' && live.length === 1 ? `Revenus de ${live[0].name}` : key === 'rent' ? 'Loyer' : LEDGER_LINES.find((d) => d.key === key)?.label ?? key);
  const keys = Object.keys(l.lines).filter((k) => l.lines[k]);
  const known = LEDGER_LINES.map((d) => d.key);
  const ordered = [...known.filter((k) => keys.includes(k)), ...keys.filter((k) => !known.includes(k))];
  const pnl = ordered.filter((k) => LEDGER_LINES.find((d) => d.key === k)?.pnl ?? true);
  const moves = ordered.filter((k) => LEDGER_LINES.find((d) => d.key === k)?.pnl === false);
  const result = ledgerResult(l);
  const sign = (k: string) => (LEDGER_LINES.find((d) => d.key === k)?.in ? 1 : -1);
  return (
    <Section>
      <div className="k-between">
        <Btn kind="plain" label="Mois précédent" onClick={() => setIdx(i - 1)} disabled={i === 0}>
          <Icon name="back" size={18} />
        </Btn>
        <div className="pn-col" style={{ alignItems: 'center', gap: 0 }}>
          <span className="k-kicker">{isCurrent ? 'Ce mois-ci' : 'Comptes du mois'}</span>
          <b>{monthTitle(l.month)}</b>
        </div>
        <Btn kind="plain" label="Mois suivant" onClick={() => setIdx(i + 1)} disabled={isCurrent}>
          <Icon name="chevron" size={18} />
        </Btn>
      </div>
      {!pnl.length && !moves.length && <Empty>Aucun mouvement {isCurrent ? 'pour l’instant ce mois-ci' : 'ce mois-là'}.</Empty>}
      {pnl.map((k) => (
        <div key={k} className={`pn-line ${sign(k) > 0 ? 'pn-ok' : ''}`}>
          <span>{label(k)}</span>
          <span>{formatMoney(sign(k) * l.lines[k], { sign: true })}</span>
        </div>
      ))}
      {pnl.length > 0 && (
        <div className="pn-line total" style={{ color: result < 0 ? 'var(--warn)' : 'var(--ok)' }}>
          <span>{isCurrent ? 'Résultat à date' : 'Résultat du mois'}</span>
          <span>{formatMoney(result, { sign: true })}</span>
        </div>
      )}
      {moves.length > 0 && <span className="k-kicker" style={{ marginTop: 4 }}>Mouvements de trésorerie</span>}
      {moves.map((k) => (
        <div key={k} className="pn-line sub">
          <span>{label(k)}</span>
          <span>{formatMoney(sign(k) * l.lines[k], { sign: true })}</span>
        </div>
      ))}
      {isCurrent && <span className="k-muted">Salaires, loyer, serveurs et marketing sont payés à la clôture du mois.</span>}
    </Section>
  );
}

function CapitalCard({ g }: { g: GameState }) {
  const share = founderShare(g);
  const holders = g.company.capTable;
  return (
    <Section title="Capital" right={<b style={{ color: 'var(--ink)' }}>Toi {pct(Math.round(share * 1000) / 10, 1)}</b>}>
      <StackBar ariaLabel="Répartition du capital" slices={holders.map((h, i) => ({ id: h.id, label: h.name, value: h.shares, color: holderColor(h, i) }))} />
      {g.company.requests.length > 0 && <span className="k-muted">{g.company.requests.length} demande{g.company.requests.length > 1 ? 's' : ''} de financement en cours.</span>}
      <div className="pn-btns">
        <Btn kind="primary" onClick={() => store.open('finances', 'funding')}>Se financer</Btn>
        <Btn onClick={() => store.open('finances', 'captable')}>Détail</Btn>
      </div>
    </Section>
  );
}

function Loans({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  const loans = g.company.loans.filter((l) => l.remaining > 0);
  if (!loans.length) return null;
  return (
    <Section title="Prêts en cours">
      {error && <Alert>{error}</Alert>}
      <div className="pn-list">
        {loans.map((l) => (
          <div key={l.id} className="pn-item">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">{l.lender}</b>
              <span className="k-muted">Reste {formatMoney(l.remaining)} sur {formatMoney(l.principal)} à {pct(Math.round(l.rate * 1000) / 10, 1)}</span>
              <span className="k-muted">{formatMoney(l.monthly)} par mois jusqu’en {formatMonth(monthIndex(l.startDay) + l.months)}</span>
            </div>
            <Btn kind="plain" onClick={() => run({ type: 'finance/repayLoan', loanId: l.id })}>Rembourser</Btn>
          </div>
        ))}
      </div>
    </Section>
  );
}

function FounderSalary({ g }: { g: GameState }) {
  const f = founderPerson(g);
  const current = f?.salary ?? 0;
  const [amount, setAmount] = useState(current);
  const { run, error } = useCommand();
  return (
    <Section title="Ton salaire" right={current ? `${formatMoney(current)} par mois` : 'Aucun pour l’instant'}>
      <Stepper label="Ce que la société te verse par mois" value={amount} onChange={setAmount} step={100} max={50000} suffix="€" />
      <span className="k-muted">Ton salaire passe de la trésorerie à ton argent perso, qui compte dans ta fortune.</span>
      {error && <Alert>{error}</Alert>}
      {amount !== current && <Btn onClick={() => run({ type: 'finance/setFounderSalary', amount })}>Passer à {formatMoney(amount)} par mois</Btn>}
      {/* wealth system: what the personal money can do lives in the « Moi » tab */}
      <Item onClick={() => store.open('moi', null)} label="Ton argent perso">
        <div className="pn-grow pn-col" style={{ gap: 1 }}>
          <b className="pn-name">Ton argent perso : {formatMoney(g.founder.cash)}</b>
          <span className="k-muted">Train de vie, placements, business angel, prêt à la société, dons</span>
        </div>
      </Item>
    </Section>
  );
}
