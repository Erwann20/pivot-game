// Screens of the company's money at scale (docs/v1.md section 6):
// - ambitions/projects: the big projects (research lab, brand campaigns, headquarters, lobbying, technology bets,
//   patent bank), with their cost, odds, effects and risks, and what each one gave;
// - ambitions/pressure: what weighs on a big company (technology shifts, mature markets, antitrust, the giants);
// - finances/payout: dividends, share buybacks, money placed, corporate tax.
// Kept simple on purpose: the navigation is being redone elsewhere and will place them.
import { useState } from 'react';
import type { ProjectRun } from '../../../engine/core/ambitionTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  antitrustRisk,
  ANTITRUST_SHARE,
  buybackPreview,
  CUSHION_MONTHS,
  DIVIDEND_TAX,
  dividendPreview,
  marketsView,
  oddsText,
  otherShares,
  placementRate,
  projectDef,
  projectsView,
  readAmbition,
  shiftsView,
  spareCash,
  WITHDRAW_DAYS,
} from '../../../engine/systems/ambition';
import { founderShare, monthlyCosts } from '../../../engine/systems/finance';
import { FIRST_TAXED_YEAR, taxableYears, taxOn } from '../../../engine/systems/finance/close';
import { store } from '../../../game/store';
import { Btn, Chip, confirmDialog, Seg } from '../../kit';
import { pct } from '../common/labels';
import { Alert, Empty, Header, Item, Screen, Section, Stat, Stepper, useCommand } from '../common/ui';
import './ambition.css';

const percent = (v: number) => pct(Math.round(v * 100));

const STATUS: Record<ProjectRun['status'], { label: string; tone?: 'ok' | 'warn' | 'bad' | 'accent' }> = {
  running: { label: 'En cours', tone: 'accent' },
  done: { label: 'Réussi', tone: 'ok' },
  failed: { label: 'Échoué', tone: 'bad' },
  stopped: { label: 'Arrêté' },
};

function runLabel(g: GameState, r: ProjectRun): string {
  if (r.status === 'running') return `Résultat le ${formatDate(r.readyDay)}`;
  if (r.status === 'done') return r.untilDay === null ? 'Effet durable' : r.untilDay >= g.clock.day ? `Effet jusqu’au ${formatDate(r.untilDay)}` : 'Effet terminé';
  return formatDate(r.untilDay ?? r.startDay);
}

function RunLine({ g, r }: { g: GameState; r: ProjectRun }) {
  const { run, error } = useCommand();
  const def = projectDef(r.defId);
  const st = r.status === 'done' && r.untilDay !== null && r.untilDay < g.clock.day ? { label: 'Terminé' as string, tone: undefined } : STATUS[r.status];
  const stoppable = r.monthly > 0 && (r.status === 'running' || (r.status === 'done' && (r.untilDay === null || r.untilDay >= g.clock.day)));
  const stop = async () => {
    const yes = await confirmDialog({ title: `Arrêter « ${def?.name ?? 'ce projet'} » ?`, body: 'Tu ne paies plus chaque mois, et son effet s’arrête aujourd’hui.', ok: 'Arrêter' });
    if (yes) run({ type: 'finance/stopProject', runId: r.id });
  };
  return (
    <div className="am-obj">
      <div className="k-between">
        <b>{def?.name ?? r.defId}</b>
        <Chip tone={st.tone}>{st.label}</Chip>
      </div>
      <div className="am-meta">
        <span>{formatMoney(r.spent)} dépensés{r.monthly ? ` · ${formatMoney(r.monthly)} par mois` : ''}</span>
        <span>{runLabel(g, r)}</span>
      </div>
      {r.outcome.length > 1 && <span className="k-muted">{r.outcome.slice(1).join(' ')}</span>}
      {error && <Alert>{error}</Alert>}
      {stoppable && <Btn kind="plain" onClick={stop}>Arrêter</Btn>}
    </div>
  );
}

export function ProjectsScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const { run, error } = useCommand();
  const list = projectsView(g, DATA, a);
  const runs = a.projects ?? [];
  const start = async (id: string, name: string, cost: number, monthly: number) => {
    const yes = await confirmDialog({ title: `Lancer « ${name} » ?`, body: `${formatMoney(cost)} tout de suite${monthly ? `, puis ${formatMoney(monthly)} par mois` : ''}. Le résultat n’est pas garanti.`, ok: 'Lancer' });
    if (yes) run({ type: 'finance/startProject', projectId: id });
  };
  return (
    <Screen>
      <Header title="Grands projets" sub={`Trésorerie ${formatMoney(g.company.cash)}`} onBack={() => store.open('ambitions', null)} />
      <Section>
        <span className="k-muted">Ce qu’une société qui gagne de l’argent peut en faire. Chaque projet coûte cher, son résultat se découvre à la livraison, et son effet dure. Aucun n’est rentable pour tout le monde.</span>
      </Section>
      {runs.length > 0 && (
        <Section title="Tes projets" right={`${runs.length}`}>
          {runs.map((r) => <RunLine key={r.id} g={g} r={r} />)}
        </Section>
      )}
      {error && <Alert>{error}</Alert>}
      {list.map(({ def, reason, cost, monthly, odds }) => (
        <Section key={def.id} title={def.name} right={cost ? formatMoney(cost) : `${formatMoney(monthly)} par mois`}>
          <span className="pn-text">{def.blurb}</span>
          <div className="am-terms">
            {cost > 0 && monthly > 0 && <div className="pn-line"><span>Puis chaque mois</span><span>{formatMoney(monthly)}</span></div>}
            <div className="pn-line"><span>Délai</span><span>{def.days} jours</span></div>
            <div className="pn-line"><span>{oddsText(odds)}</span><span>{def.lasts === null ? 'Effet durable' : `Effet ${Math.round(def.lasts / 30)} mois`}</span></div>
          </div>
          <ul className="am-list am-pros">{def.effects(g, DATA).map((x) => <li key={x}>{x}</li>)}</ul>
          <ul className="am-list am-cons">{def.risks(g, DATA).map((x) => <li key={x}>{x}</li>)}</ul>
          {reason ? <span className="k-muted">{reason}</span> : <Btn kind="primary" onClick={() => start(def.id, def.name, cost, monthly)}>Lancer</Btn>}
        </Section>
      ))}
    </Screen>
  );
}

/** the short card of the Ambitions overview */
export function ProjectsCard({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const running = (a.projects ?? []).filter((r) => r.status === 'running' || (r.status === 'done' && (r.untilDay === null || r.untilDay >= g.clock.day)));
  const open = projectsView(g, DATA, a).filter((v) => !v.reason).length;
  return (
    <Section title="Grands projets" right={running.length ? `${running.length} en cours` : undefined}>
      <div className="pn-list">
        <Item onClick={() => store.open('ambitions', 'projects')} label="Grands projets">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">Laboratoire, campagnes, siège, paris technologiques</b>
            <span className="k-muted">{running.length ? running.map((r) => projectDef(r.defId)?.name).join(' · ') : open ? `${open} projet${open > 1 ? 's' : ''} à ta portée` : 'Ils s’ouvrent avec la taille de ta société'}</span>
          </div>
        </Item>
        <Item onClick={() => store.open('ambitions', 'pressure')} label="Ce qui menace un grand">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">Ce qui menace un grand</b>
            <span className="k-muted">Ruptures technologiques, marchés qui vieillissent, autorités de la concurrence</span>
          </div>
        </Item>
      </div>
    </Section>
  );
}

export function PressureScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const shifts = shiftsView(g, DATA);
  const markets = marketsView(g, DATA);
  const risk = antitrustRisk(g);
  const frozen = a.endgame?.antitrustUntil && a.endgame.antitrustUntil > g.clock.day ? a.endgame.antitrustUntil : null;
  const lost = a.endgame?.lost ?? { mature: 0, shift: 0 };
  return (
    <Screen>
      <Header title="Ce qui menace un grand" sub="Une grande société ne tourne pas toute seule" onBack={() => store.open('ambitions', null)} />
      <Section title="Ruptures technologiques">
        <span className="k-muted">À chaque époque, une nouvelle façon d’utiliser Internet. Les produits qui ne suivent pas perdent des utilisateurs chaque mois : il faut pivoter, produit par produit avec la bonne fonction, ou d’un coup avec un pari technologique.</span>
        {shifts.length ? shifts.map((v) => (
          <div key={v.shift.id} className="am-obj">
            <div className="k-between">
              <b>{v.shift.name}</b>
              <Chip tone={v.strength > 0 ? 'warn' : undefined}>{v.strength > 0 ? `En cours, ${percent(v.strength)}` : `Dans ${Math.max(1, Math.round(v.inYears * 12))} mois`}</Chip>
            </div>
            <span className="k-muted">Pour suivre : {v.shift.needs}.</span>
            {v.products.map(({ product, follows }) => (
              <div key={product.id} className="pn-line"><span>{product.name}</span><span className={follows ? '' : 'pn-warn'}>{follows ? 'Suit la vague' : `En retard : jusqu’à −${percent(v.shift.churn)} d’utilisateurs par mois`}</span></div>
            ))}
          </div>
        )) : <Empty>Aucune rupture à l’horizon des deux prochaines années.</Empty>}
        {lost.shift > 0 && <span className="k-muted">Utilisateurs perdus jusqu’ici faute d’avoir suivi : {formatNumber(lost.shift)}.</span>}
      </Section>
      <Section title="Tes marchés">
        {markets.length ? markets.map((m) => (
          <div key={m.typeId} className="am-obj">
            <div className="k-between">
              <b>{m.name}</b>
              <Chip tone={m.decline > 0 ? 'warn' : m.matureDay !== null ? 'accent' : 'ok'}>{m.decline > 0 ? 'En déclin' : m.matureDay !== null ? 'À maturité' : 'En croissance'}</Chip>
            </div>
            <div className="am-meta">
              <span>{percent(Math.min(1, m.saturation))} du public possible</span>
              <span>Ta part : {percent(m.share)}</span>
            </div>
            {m.decline > 0 && <span className="k-muted">Tout le marché perd environ {pct(Math.round(m.decline * 1000) / 10, 1)} de ses utilisateurs par mois.</span>}
            {m.matureDay !== null && m.decline === 0 && <span className="k-muted">Saturé depuis le {formatDate(m.matureDay)} : le déclin commence un an après.</span>}
          </div>
        )) : <Empty>Pas encore de produit en ligne.</Empty>}
        {lost.mature > 0 && <span className="k-muted">Utilisateurs perdus avec le déclin des marchés : {formatNumber(lost.mature)}.</span>}
      </Section>
      <Section title="Autorités de la concurrence">
        {frozen ? <Alert>Rachats interdits jusqu’au {formatDate(frozen)}.</Alert> : null}
        <span className="pn-text">
          {risk ? <>Tu détiens {percent(risk.share)} d’un marché : au-delà de {percent(ANTITRUST_SHARE)}, une enquête pour abus de position dominante peut s’ouvrir. Le lobbying la rend deux fois moins probable.</> : <>Aucun de tes marchés ne dépasse {percent(ANTITRUST_SHARE)} avec plus d’un demi-million d’utilisateurs : les autorités ne te regardent pas.</>}
        </span>
      </Section>
      <Section title="Les géants">
        <span className="pn-text">{a.threat ? `${a.threat.buyer} prépare une offensive sur ton marché pour le ${formatDate(a.threat.day)}.` : 'Un groupe, ou une scale-up qui domine un gros marché, attire les géants : ils lancent leur propre service avec des moyens énormes. Plus tu domines, plus ils viennent.'}</span>
      </Section>
    </Screen>
  );
}

// ——— finances/payout ———

export function PayoutScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const spare = spareCash(g, DATA);
  const costs = monthlyCosts(g, DATA);
  const step = spare > 10_000_000 ? 500_000 : spare > 1_000_000 ? 50_000 : 5000;
  const [kind, setKind] = useState<'dividend' | 'buyback'>('dividend');
  const [amount, setAmount] = useState(Math.round((spare * 0.3) / step) * step);
  const t = a.treasury ?? { placed: 0, pending: null, earned: 0 };
  const placeable = Math.max(0, g.company.cash - costs * 3);
  const [place, setPlace] = useState(Math.round((placeable * 0.5) / step) * step);
  const { run, error } = useCommand();
  const div = dividendPreview(g, amount);
  const bb = buybackPreview(g, DATA, amount);
  const others = otherShares(g) > 0;
  const taxes = taxableYears(g).slice(-1)[0];
  const pay = async () => {
    const body = kind === 'dividend' ? `${formatMoney(div.net)} pour toi après ${formatMoney(div.tax)} d’impôt${div.others > 1 ? `, ${formatMoney(div.others)} pour les autres actionnaires` : ''}.` : `Tu rachètes ${formatNumber(bb.shares)} actions : ta part passe à ${pct(Math.round(bb.after * 1000) / 10, 1)}.`;
    const yes = await confirmDialog({ title: kind === 'dividend' ? `Verser ${formatMoney(amount)} de dividende ?` : `Racheter des actions pour ${formatMoney(amount)} ?`, body, ok: 'Confirmer' });
    if (yes) run({ type: 'finance/payout', kind, amount });
  };
  return (
    <Screen>
      <Header title="L’argent de la société" sub={`Trésorerie ${formatMoney(g.company.cash)}`} onBack={() => store.open('finances', null)} />
      <div className="pn-stats">
        <Stat label="Disponible" value={formatMoney(spare)} sub={`Au-delà de ${CUSHION_MONTHS} mois de dépenses`} />
        <Stat label="Placé" value={formatMoney(t.placed)} sub={`${pct(Math.round(placementRate(g.clock.day) * 1000) / 10, 1)} par an`} />
      </div>
      <Section title="Rendre de l’argent aux actionnaires">
        <Seg options={[{ id: 'dividend', label: 'Dividende' }, ...(others ? [{ id: 'buyback' as const, label: 'Rachat d’actions' }] : [])]} value={kind} onChange={setKind} />
        <Stepper label="Montant" value={amount} onChange={setAmount} step={step} max={Math.max(step, spare)} suffix="€" />
        {kind === 'dividend' ? (
          <span className="pn-text">Tu touches {formatMoney(div.net)} sur ton compte personnel après {pct(DIVIDEND_TAX * 100)} d’impôt{div.others > 1 ? ` ; ${formatMoney(div.others)} vont aux autres actionnaires` : ''}. Ta fortune ne grossit pas : l’argent change de poche, mais il est à l’abri des crises de la société.</span>
        ) : (
          <span className="pn-text">La société rachète {formatNumber(bb.shares)} actions à {formatMoney(bb.price)} pièce (avec une prime) et les annule : ta part passe de {pct(Math.round(founderShare(g) * 1000) / 10, 1)} à {pct(Math.round(bb.after * 1000) / 10, 1)}. Moins d’investisseurs au capital, moins de pression. Pour racheter un associé précis (un business angel, un fonds), touche « Racheter » à côté de son nom dans la carte Capital.</span>
        )}
        {error && <Alert>{error}</Alert>}
        <Btn kind="primary" onClick={pay} disabled={amount <= 0}>{kind === 'dividend' ? 'Verser le dividende' : 'Racheter'}</Btn>
      </Section>
      <Section title="Placer la trésorerie" right={t.earned > 0 ? `${formatMoney(t.earned)} d’intérêts reçus` : undefined}>
        <span className="k-muted">L’argent placé rapporte le taux du moment et compte toujours dans la valeur de ta société, mais il met {WITHDRAW_DAYS} jours à revenir. En cas de trésorerie négative, il est récupéré en urgence avec une pénalité de 5 %.</span>
        <Stepper label="À placer" value={place} onChange={setPlace} step={step} max={Math.max(step, placeable)} suffix="€" />
        <div className="pn-btns">
          <Btn onClick={() => run({ type: 'finance/placeCash', amount: place })} disabled={place <= 0}>Placer</Btn>
          {t.placed > 0 && <Btn kind="plain" onClick={() => run({ type: 'finance/withdrawCash', amount: t.placed })}>Tout récupérer</Btn>}
        </div>
        {t.pending && <span className="k-muted">{formatMoney(t.pending.amount)} reviennent le {formatDate(t.pending.day)}.</span>}
      </Section>
      <Section title="Impôt sur les sociétés">
        <span className="k-muted">Chaque 1er mai, la société paie l’impôt sur le bénéfice de l’année passée : 15 % jusqu’à 38 120 €, puis 33,3 % (moins à partir de 2020). Les pertes des années passées s’en déduisent, comme tes grands projets. Les bénéfices de 2000 et 2001, ceux d’une jeune société, n’en paient pas.</span>
        {taxes && <div className="pn-line"><span>Bénéfice {taxes.year} avant impôt{taxes.year === Math.floor(yearOf(g.clock.day)) ? ', à ce jour' : ''}</span><span>{formatMoney(taxes.profit)}</span></div>}
        {taxes && taxes.carried > 0 && <div className="pn-line"><span>Pertes à reporter</span><span>{formatMoney(taxes.carried)}</span></div>}
        {taxes && taxes.taxable > 0 && taxes.year >= FIRST_TAXED_YEAR && <div className="pn-line"><span>{taxes.year === Math.floor(yearOf(g.clock.day)) ? 'Impôt estimé' : 'Impôt correspondant'}</span><span>{formatMoney(taxOn(taxes.taxable, taxes.year))}</span></div>}
      </Section>
      {(a.payouts ?? []).length > 0 && (
        <Section title="Déjà versé">
          {(a.payouts ?? []).map((p, i) => (
            <div key={i} className="pn-line"><span>{p.kind === 'dividend' ? 'Dividende' : 'Rachat d’actions'} du {formatDate(p.day)}</span><span>{formatMoney(p.amount)}</span></div>
          ))}
        </Section>
      )}
    </Screen>
  );
}

/** the link in the Finances overview */
export function PayoutLink({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const placed = a.treasury?.placed ?? 0;
  return (
    <Section>
      <div className="pn-list">
        <Item onClick={() => store.open('finances', 'payout')} label="L’argent de la société">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">Dividendes, rachat d’actions, placements</b>
            <span className="k-muted">{placed > 0 ? `${formatMoney(placed)} placés` : 'Rendre l’argent aux actionnaires ou le faire travailler'}</span>
          </div>
        </Item>
      </div>
    </Section>
  );
}
