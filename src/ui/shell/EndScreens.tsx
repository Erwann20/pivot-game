// Bankruptcy. Normal difficulty: the company is liquidated, the founder keeps his money and can start again.
// Hard difficulty (or status « over »): the game ends with a summary. After the sale of the company (status « sold »,
// chosen or imposed by the board): « Et maintenant ? », a new company or retirement.
import { useState } from 'react';
import type { GameState } from '../../engine/core/types';
import { SKILLS } from '../../engine/core/types';
import { formatDate, formatMoney, formatMonth, formatNumber, yearOf } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { START_DAY } from '../../engine/game';
import { activeNonCompete, careerSummary, finalFortune, readCareer, serialBonus } from '../../engine/systems/ambition';
import { fortune } from '../../engine/systems/finance';
import { store, useStore } from '../../game/store';
import { act, Btn, Card, Field, Icon, Kicker, SKILL_LABEL, toast } from '../kit';

export function EndScreens() {
  const ui = useStore();
  const g = ui.game!;
  if (g.status === 'playing') return null;
  const restartable = g.status === 'bankrupt' && g.difficulty === 'normal';
  const sold = g.status === 'sold';
  return (
    <div className="g-end" role="dialog" aria-modal="true" aria-label={sold ? 'Et maintenant ?' : restartable ? 'Faillite' : 'Fin de partie'}>
      <div className="g-end-col">{sold ? <AfterSale g={g} /> : restartable ? <Bankrupt g={g} /> : <GameOver g={g} />}</div>
    </div>
  );
}

/** the name and the money of a new company (after a bankruptcy or a sale) */
function useNewCompanyForm(g: GameState, start: number) {
  const [name, setName] = useState('');
  const savings = Math.max(0, Math.floor(g.founder.cash));
  const step = savings > 2_000_000 ? 50_000 : savings > 200_000 ? 5_000 : 500;
  const [amount, setAmount] = useState(Math.min(savings, start));
  const fields = (
    <>
      <Field label="Nom de ta nouvelle société" value={name} onChange={setName} maxLength={24} placeholder="Ex. Netalis" />
      <div className="k-between">
        <span className="k-muted">Apport</span>
        <b>{formatMoney(amount)}</b>
      </div>
      <input
        className="s-range"
        type="range"
        min={0}
        max={savings}
        step={step}
        value={amount}
        disabled={savings <= 0}
        onChange={(e) => setAmount(Number(e.target.value))}
        aria-label="Argent versé à la nouvelle société"
        aria-valuetext={formatMoney(amount)}
        style={{ '--pct': `${savings ? (amount / savings) * 100 : 0}%` } as React.CSSProperties}
      />
      <p className="k-muted">Tu gardes {formatMoney(savings - amount)} pour toi.</p>
    </>
  );
  return { name, amount, fields };
}

function restart(name: string, amount: number) {
  const companyName = name.trim();
  if (!companyName) {
    toast('Donne un nom à ta nouvelle société.', 'bad');
    return;
  }
  const r = act({ type: 'finance/restart', companyName, investment: amount }, `${companyName} est créée. Bonne chance !`);
  if (r.ok) store.open('bureau');
}

/** the companies sold so far */
function ExitsCard({ g }: { g: GameState }) {
  const exits = readCareer(g).exits;
  if (!exits.length) return null;
  return (
    <Card>
      <Kicker>{exits.length > 1 ? 'Tes sociétés vendues' : 'Ta société vendue'}</Kicker>
      {exits.map((x, i) => (
        <Line key={i} ok title={`${x.name} · ${Math.floor(yearOf(x.day))}`} text={x.reason === 'ousted' ? `Vendue par ton conseil à ${x.buyer}, tu as touché ${formatMoney(x.proceeds)}` : `Vendue à ${x.buyer}, tu as touché ${formatMoney(x.proceeds)}`} value={formatMoney(x.price)} />
      ))}
    </Card>
  );
}

/** after a sale: the founder chooses, a new company or retirement */
function AfterSale({ g }: { g: GameState }) {
  const last = readCareer(g).exits.at(-1);
  const form = useNewCompanyForm(g, Math.max(25_000, Math.round((g.founder.cash * 0.1) / 1000) * 1000));
  const bonus = Math.round(serialBonus(g) * 100);
  const clause = activeNonCompete(g).at(-1);
  const markets = clause ? clause.typeIds.map((id) => `« ${DATA.productTypes.find((t) => t.id === id)?.name ?? id} »`).join(', ') : '';
  const ousted = last?.reason === 'ousted';
  return (
    <>
      <header className="g-end-head">
        <span>{formatDate(g.clock.day)} · {ousted ? 'vente imposée par ton conseil' : 'sortie réussie'}</span>
        <h1>Et maintenant ?</h1>
        <p>{last ? (ousted ? `Ton conseil a vendu ${last.name} à ${last.buyer} pour ${formatMoney(last.price)}. Tu touches ${formatMoney(last.proceeds)}.` : `Tu as vendu ${last.name} à ${last.buyer} pour ${formatMoney(last.price)}. Tu touches ${formatMoney(last.proceeds)}.`) : `${g.company.name} est vendue.`} La partie continue.</p>
      </header>
      <Card>
        <Kicker>Ce que tu as maintenant</Kicker>
        <Line ok title="Ton argent personnel" text="La vente est encaissée" value={formatMoney(g.founder.cash)} />
        <Line ok title="Ta fortune" text="Placements, participations et patrimoine compris" value={formatMoney(fortune(g, DATA))} />
        <Line ok title="Ta réputation" text={bonus ? `Investisseurs plus confiants : +${bonus} % sur leur intérêt et leurs valorisations` : 'Elle te suit dans ta prochaine aventure'} value={`${Math.round(g.founder.reputation)} sur 100`} />
      </Card>
      <ExitsCard g={g} />
      <Card>
        <Kicker>Fonder une nouvelle société</Kicker>
        <p className="g-end-text">Tu repars du garage : pas de produits, toi seul, pas de conseil ni de fonds. Ta fortune, ta réputation, ton train de vie, tes placements et tes participations te suivent.</p>
        {clause && <p className="k-muted">Non-concurrence : pas de produit sur le marché {markets} avant le {formatDate(clause.untilDay)}.</p>}
        {form.fields}
      </Card>
      <div className="g-end-actions">
        <Btn kind="primary" onClick={() => restart(form.name, form.amount)}>Fonder une nouvelle société</Btn>
        <Btn onClick={() => act({ type: 'finance/retire' })}>Prendre ta retraite</Btn>
        <span className="k-muted" style={{ color: '#fff', textAlign: 'center' }}>La retraite termine la partie avec le bilan de ta carrière.</span>
      </div>
    </>
  );
}

/** cash at each month close, then today */
function CashChart({ g }: { g: GameState }) {
  const pts = [...g.history.slice(-12).map((h) => ({ m: h.month, v: h.cash })), { m: g.company.current.month, v: g.company.cash }];
  if (pts.length < 2) return null;
  const W = 300;
  const H = 90;
  const max = Math.max(1, ...pts.map((p) => p.v));
  const min = Math.min(0, ...pts.map((p) => p.v));
  const x = (i: number) => 8 + (i / (pts.length - 1)) * (W - 16);
  const y = (v: number) => 8 + (1 - (v - min) / (max - min || 1)) * (H - 16);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <figure className="g-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Trésorerie de ${formatMoney(pts[0].v)} à ${formatMoney(last.v)}`}>
        <path d={`${line} L${x(pts.length - 1)} ${H - 4} L${x(0)} ${H - 4} Z`} fill="#fbe9d7" />
        <line x1="4" x2={W - 4} y1={y(0)} y2={y(0)} stroke="#e6ddf0" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path d={line} fill="none" stroke="#9c4609" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <figcaption className="k-between k-muted">
        <span>{formatMonth(pts[0].m, true)}</span>
        <span>{formatMonth(last.m, true)}</span>
      </figcaption>
    </figure>
  );
}

function Line({ ok, title, text, value }: { ok: boolean; title: string; text: string; value?: string }) {
  return (
    <div className="g-end-line">
      <span className={`g-end-mark ${ok ? 'ok' : 'warn'}`} aria-hidden="true"><Icon name={ok ? 'check' : 'close'} size={18} stroke={2.6} /></span>
      <div>
        <b>{title}</b>
        <span>{text}</span>
      </div>
      {value && <em className={ok ? 'ok' : 'warn'}>{value}</em>}
    </div>
  );
}

function Bankrupt({ g }: { g: GameState }) {
  const founder = g.people.find((p) => p.founder);
  const staff = g.people.filter((p) => !p.founder);
  const products = g.products.filter((p) => p.stage !== 'closed');
  const recent = g.history.slice(-3);
  const burn = recent.length ? recent.reduce((a, h) => a + h.revenue - h.costs, 0) / recent.length : 0;
  const form = useNewCompanyForm(g, 25000);
  return (
    <>
      <header className="g-end-head">
        <span>{formatDate(g.clock.day)} · difficulté Normal</span>
        <h1>{g.company.name} est en faillite</h1>
        <p>La caisse est vide : tu ne peux plus payer ce que tu dois.</p>
      </header>
      <Card>
        <div className="k-between">
          <Kicker>Trésorerie de {g.company.name}</Kicker>
          <b>{formatMoney(g.company.cash)}</b>
        </div>
        <CashChart g={g} />
        {burn < 0 && <p className="g-end-text">Tu perdais {formatMoney(-burn)} par mois et l’argent n’est pas arrivé à temps.</p>}
      </Card>
      <Card>
        <Kicker>La société est liquidée</Kicker>
        <Line ok={false} title={`${g.company.name} ferme`} text="Tes parts ne valent plus rien" />
        {products.map((p) => <Line key={p.id} ok={false} title={`${p.name} s’arrête`} text="Le site et son code sont vendus pour payer les dettes" />)}
        {staff.length > 0 && <Line ok={false} title={staff.length === 1 ? `${staff[0].name.split(' ')[0]} s’en va` : `${staff.map((p) => p.name.split(' ')[0]).join(', ')} s’en vont`} text="Ils pourront retravailler avec toi, s’ils le veulent encore" />}
      </Card>
      <Card>
        <Kicker>Ce que tu gardes</Kicker>
        <Line ok title="Ton patrimoine personnel" text="Ton argent n’était pas dans la société" value={formatMoney(g.founder.cash)} />
        {founder && <Line ok title="Tes compétences" text={SKILLS.map((k) => `${SKILL_LABEL[k].toLowerCase()} ${Math.round(founder.skills[k])}`).join(', ')} />}
        <Line ok={false} title="Ta réputation" text="Banques et investisseurs se méfient un moment" value={`${Math.round(g.founder.reputation)} sur 100`} />
      </Card>
      <Card>
        <Kicker>Relancer une société</Kicker>
        {form.fields}
      </Card>
      <div className="g-end-actions">
        <Btn kind="primary" onClick={() => restart(form.name, form.amount)}>Relancer une société</Btn>
        <Btn kind="plain" onClick={() => store.quit()}>Revenir à l’écran titre</Btn>
      </div>
    </>
  );
}

function GameOver({ g }: { g: GameState }) {
  const months = Math.max(0, g.company.current.month);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const duration = [years ? `${years} an${years > 1 ? 's' : ''}` : '', rest ? `${rest} mois` : ''].filter(Boolean).join(' et ') || 'moins d’un mois';
  const peak = (f: (h: GameState['history'][number]) => number) => g.history.reduce((a, h) => Math.max(a, f(h)), 0);
  const career = careerSummary(g, DATA);
  const bankrupt = g.status === 'bankrupt' || (!career.reason && g.company.cash < 0);
  const title = career.reason === 'sold' ? 'Bonne retraite' : career.reason === 'ousted' ? 'Ton conseil a vendu' : career.reason === 'era' ? 'Fin de l’époque' : 'Fin de partie';
  return (
    <>
      <header className="g-end-head">
        <span>{formatDate(g.clock.day)} · difficulté {g.difficulty === 'hard' ? 'Difficile' : 'Normal'}</span>
        <h1>{title}</h1>
        <p>{career.reason ? career.line : bankrupt ? `${g.company.name} a fait faillite : l’aventure s’arrête ici.` : 'L’aventure s’arrête ici.'}</p>
      </header>
      <Card>
        <Kicker>Ta carrière</Kicker>
        <b className="g-end-title">{career.title}</b>
        <div className="g-end-stats">
          <div><span>Classement des fortunes</span><b>{career.rank}e sur {career.of}</b></div>
          <div><span>Étape atteinte</span><b>{career.stage}</b></div>
          <div><span>Objectifs atteints</span><b>{formatNumber(career.objectives)}</b></div>
          <div><span>Levées · pays · filiales</span><b>{career.rounds} · {career.countries} · {career.subsidiaries}</b></div>
        </div>
        {career.stages.length > 1 && <p className="k-muted">{career.stages.map((x) => `${x.name} le ${formatDate(x.day)}`).join(' · ')}</p>}
      </Card>
      <Card>
        <Kicker>Ton bilan</Kicker>
        <div className="g-end-stats">
          <div><span>Fortune finale</span><b>{formatMoney(finalFortune(g, DATA))}</b></div>
          <div><span>Durée</span><b>{duration}</b></div>
          <div><span>Record d’utilisateurs</span><b>{formatNumber(peak((h) => h.users))}</b></div>
          <div><span>Plus grande équipe</span><b>{formatNumber(Math.max(1, peak((h) => h.headcount)))}</b></div>
          <div><span>Meilleur mois</span><b>{formatMoney(peak((h) => h.revenue))}</b></div>
          <div><span>Depuis le</span><b>{formatDate(START_DAY)}</b></div>
        </div>
        {g.history.length > 1 && <CashChart g={g} />}
      </Card>
      <ExitsCard g={g} />
      <div className="g-end-actions">
        <Btn kind="primary" onClick={() => store.quit('new')}>Nouvelle partie</Btn>
        <Btn kind="plain" onClick={() => store.quit()}>Revenir à l’écran titre</Btn>
      </div>
    </>
  );
}
