// Finances screens of the ambition system: rounds (venture funds and their term sheets) · board (investors' board,
// growth target, preferences) · ipo (stock market) · exit (being bought) · buyout:<id> (an offer). docs/v1.md section 6.
import { useState } from 'react';
import type { BuyoutOffer, TermSheet } from '../../../engine/core/ambitionTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate, formatMoney, formatMonth } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  expectedRevenue,
  founderProceeds,
  FUNDS,
  fundsView,
  investorShare,
  IPO_DAYS,
  IPO_FEES,
  IPO_FLOAT,
  ipoRefusal,
  LOCKUP_DAYS,
  readAmbition,
  formatSharePrice,
  roundRange,
  roundRefusal,
  saleRefusal,
  salePreview,
  SALE_TAX,
  seekRefusal,
  SERIES,
  sheetStake,
  BANKER_FEE,
} from '../../../engine/systems/ambition';
import { founderShare, monthlyRevenue, valuation } from '../../../engine/systems/finance';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, confirmDialog, Seg } from '../../kit';
import { LineChart, thinLabels } from '../common/charts';
import { pct } from '../common/labels';
import { axisMonth } from '../common/time';
import { Alert, Empty, Header, Item, Screen, Section, Stat, Stepper, useCommand } from '../common/ui';
import './ambition.css';
import { PayoutScreen } from './ProjectScreens';

const sharePct = (v: number) => pct(Math.round(v * 1000) / 10, 1);
const back = () => store.open('finances', 'funding');

function SheetCard({ g, t }: { g: GameState; t: TermSheet }) {
  const { run, error } = useCommand();
  const fund = FUNDS.find((f) => f.id === t.fundId);
  const target = Math.max(5000, monthlyRevenue(g)) * t.growth;
  const accept = async () => {
    const yes = await confirmDialog({ title: `Accepter l’offre de ${t.fund} ?`, body: `${formatMoney(t.amount)} contre ${sharePct(sheetStake(t))} de ${g.company.name}. Ton conseil suivra l’objectif de ${formatMoney(target)} de revenus par mois pendant ${t.months} mois.`, ok: 'Accepter' });
    if (yes) run({ type: 'finance/acceptSheet', sheetId: t.id }, () => store.open('finances', 'board'));
  };
  return (
    <Section title={`${t.fund} · série ${t.series}`} right={`Jusqu’au ${formatDate(t.expiresDay)}`}>
      {fund && <span className="k-muted">{fund.blurb}</span>}
      <div className="pn-stats">
        <Stat label="Montant" value={formatMoney(t.amount)} />
        <Stat label="Part cédée" value={sharePct(sheetStake(t))} sub={`Valorisation ${formatMoney(t.preMoney)}`} />
      </div>
      <div className="am-terms">
        <div className="pn-line"><span>Objectif imposé</span><span>× {t.growth} en {t.months} mois</span></div>
        <div className="pn-line sub"><span>Soit des revenus mensuels de</span><span>{formatMoney(target)}</span></div>
        <div className="pn-line"><span>Sièges au conseil</span><span>{t.seats}</span></div>
        <div className="pn-line"><span>Préférence en cas de vente</span><span>{t.preference.toLocaleString('fr-FR')} ×</span></div>
      </div>
      <span className="k-muted">
        Objectif manqué : les fonds reçoivent des actions en pénalité et le conseil perd confiance. Au deuxième objectif manqué, si les investisseurs sont majoritaires et n’ont plus confiance, ils peuvent vendre la société sans toi.
      </span>
      {error && <Alert>{error}</Alert>}
      <div className="pn-btns">
        <Btn kind="primary" onClick={accept}>Accepter</Btn>
        <Btn onClick={() => run({ type: 'finance/rejectSheet', sheetId: t.id })}>Refuser</Btn>
      </div>
    </Section>
  );
}

export function RoundsScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const n = a.board?.rounds ?? 0;
  const [lo, hi] = roundRange(n);
  const [amount, setAmount] = useState(Math.max(lo, Math.min(hi, Math.round((monthlyRevenue(g) * 18) / 100000) * 100000)));
  const { run, error } = useCommand();
  const refusal = roundRefusal(g, a);
  const view = fundsView(g, DATA, a);
  const sheets = a.sheets.filter((t) => t.status === 'pending');
  const series = SERIES[Math.min(SERIES.length - 1, n)];
  return (
    <Screen>
      <Header title="Fonds d’investissement" sub={`Série ${series} · trésorerie ${formatMoney(g.company.cash)}`} onBack={back} />
      {sheets.map((t) => <SheetCard key={t.id} g={g} t={t} />)}
      {a.request && <Alert tone="info">Les fonds étudient ton dossier de {formatMoney(a.request.amount)} : réponse vers le {formatDate(a.request.readyDay)}.</Alert>}
      <Section title="Lever une série">
        <span className="pn-text">Un fonds met beaucoup plus d’argent que des business angels. En échange, il prend des parts, un siège au conseil et t’impose un objectif de croissance pour des années.</span>
        <div className="pn-line"><span>Un fonds prudent</span><span>valorisation plus basse, objectif × 2</span></div>
        <div className="pn-line"><span>Un fonds pressé</span><span>paie plus cher, objectif × 3</span></div>
        <div className="pn-line sub"><span>Ton dossier aujourd’hui</span><span>{view.score >= 0.5 ? 'très solide' : view.score >= 0.3 ? 'correct' : 'trop faible'}</span></div>
        <div className="pn-line sub"><span>Valorisation jugée juste</span><span>{formatMoney(view.fair)}</span></div>
        {refusal ? (
          <Alert>{refusal}</Alert>
        ) : (
          <>
            <Stepper label="Montant demandé" value={amount} onChange={setAmount} step={100000} min={lo} max={hi} suffix="€" />
            {view.reasons.length > 0 && <span className="k-muted">Attention : {view.reasons.join(', ')}.</span>}
            {error && <Alert>{error}</Alert>}
            <Btn kind="primary" onClick={() => run({ type: 'finance/requestRound', amount })}>Envoyer le dossier aux fonds</Btn>
          </>
        )}
      </Section>
      {a.board && (
        <Item onClick={() => store.open('finances', 'board')} label="Ton conseil d’administration">
          <div className="pn-grow pn-col" style={{ gap: 1 }}>
            <b className="pn-name">Ton conseil d’administration</b>
            <span className="k-muted">Confiance {Math.round(a.board.confidence)} sur 100 · {a.board.seats} sièges pour les fonds</span>
          </div>
        </Item>
      )}
    </Screen>
  );
}

export function BoardScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const b = a.board;
  if (!b) {
    return (
      <Screen>
        <Header title="Conseil d’administration" onBack={back} />
        <Section><Empty>Aucun fonds n’est encore entré au capital : tu décides seul.</Empty></Section>
      </Screen>
    );
  }
  const revenue = monthlyRevenue(g);
  const t = b.target;
  const expected = expectedRevenue(b, g.clock.day);
  const share = investorShare(g);
  return (
    <Screen>
      <Header title="Conseil d’administration" sub={`${b.seats} sièges pour les fonds · ${b.rounds} série${b.rounds > 1 ? 's' : ''}`} onBack={back} />
      {b.saleDay && <Alert>Les investisseurs, majoritaires, ont voté la vente de {g.company.name} d’ici le {formatDate(b.saleDay)}. Remonte la confiance au-dessus de 45 pour l’arrêter.</Alert>}
      {b.frozenUntil && b.frozenUntil > g.clock.day && <Alert>Levées et rachats gelés par le conseil jusqu’au {formatDate(b.frozenUntil)}.</Alert>}
      <Section title="Confiance du conseil" right={`${Math.round(b.confidence)} sur 100`}>
        <Bar pct={b.confidence} color={b.confidence < 30 ? 'var(--bad)' : b.confidence < 50 ? 'var(--warn)' : undefined} />
        <span className="k-muted">Elle monte quand tu tiens le rythme promis, baisse quand tu décroches. Sous 25, le conseil prend la main.</span>
      </Section>
      <Section title="Objectif imposé" right={t ? `Série ${t.series}` : undefined}>
        {t ? (
          <>
            <div className="pn-line"><span>Revenus visés</span><span>{formatMoney(t.revenue)} par mois</span></div>
            <div className="pn-line"><span>Échéance</span><span>{formatDate(t.deadline)}</span></div>
            <div className="pn-line"><span>Aujourd’hui</span><span className={revenue >= expected * 0.9 ? 'pn-ok' : 'pn-warn'}>{formatMoney(revenue)}</span></div>
            <div className="pn-line sub"><span>Attendu à cette date</span><span>{formatMoney(expected)}</span></div>
            <Bar pct={(revenue / t.revenue) * 100} />
          </>
        ) : (
          <Empty>Pas d’objectif en cours : le dernier a été atteint.</Empty>
        )}
        {b.misses > 0 && <span className="k-muted">Objectifs manqués : {b.misses}.</span>}
      </Section>
      <Section title="Qui pèse au capital">
        <div className="pn-line"><span>Toi</span><span>{sharePct(founderShare(g))}</span></div>
        <div className="pn-line"><span>Investisseurs</span><span className={share > 0.5 ? 'pn-warn' : ''}>{sharePct(share)}</span></div>
        {share > 0.5 && <span className="k-muted">Les investisseurs sont majoritaires : après deux objectifs manqués, s’ils perdent confiance, ils peuvent vendre la société sans toi.</span>}
        <span className="k-kicker" style={{ marginTop: 4 }}>Préférences en cas de vente</span>
        {b.stakes.map((st, i) => (
          <div key={i} className="pn-line sub"><span>{st.name}</span><span>{formatMoney(st.invested * st.preference)}</span></div>
        ))}
        <span className="k-muted">À la vente, chaque fonds reprend d’abord sa préférence (ou sa part si elle vaut plus). Tu touches ta part de ce qui reste.</span>
      </Section>
    </Screen>
  );
}

export function IpoScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const ipo = a.ipo;
  const { run, error } = useCommand();
  const [fraction, setFraction] = useState<'0.05' | '0.1' | '0.25'>('0.1');
  if (!ipo || ipo.status === 'preparing') {
    const refusal = ipoRefusal(g, a);
    const start = async () => {
      const yes = await confirmDialog({ title: 'Lancer l’introduction en Bourse ?', body: `Trois mois de préparation. Tu vendras environ ${Math.round(IPO_FLOAT * 100)} % de la société au public, les banques prendront ${Math.round(IPO_FEES * 100)} % de l’argent levé, et ta fortune suivra le cours de l’action.`, ok: 'Lancer' });
      if (yes) run({ type: 'finance/ipo' });
    };
    return (
      <Screen>
        <Header title="Bourse" sub="Introduction en Bourse" onBack={back} />
        {ipo && <Alert tone="info">Introduction en préparation : cotation prévue le {formatDate(ipo.day)}.</Alert>}
        <Section title="Entrer en Bourse">
          <span className="pn-text">La Bourse lève beaucoup d’argent et rend tes parts faciles à vendre. Mais chaque trimestre, les analystes comparent tes revenus à leurs attentes, et l’action réagit.</span>
          <div className="pn-line"><span>Préparation</span><span>{IPO_DAYS / 30} mois</span></div>
          <div className="pn-line"><span>Part vendue au public</span><span>{pct(IPO_FLOAT * 100)}</span></div>
          <div className="pn-line"><span>Frais des banques</span><span>{pct(IPO_FEES * 100)} de la levée</span></div>
          <div className="pn-line"><span>Tes actions bloquées</span><span>{LOCKUP_DAYS / 30} mois</span></div>
          {!ipo && (refusal ? <Alert>{refusal}</Alert> : <Btn kind="primary" onClick={start}>Lancer l’introduction</Btn>)}
          {error && <Alert>{error}</Alert>}
        </Section>
      </Screen>
    );
  }
  const months = ipo.history.map((h) => h.month);
  const prices = ipo.history.map((h) => h.price);
  const change = ipo.price / ipo.ipoPrice - 1;
  const value = valuation(g, DATA);
  const sale = saleRefusal(g, a, Number(fraction));
  const preview = salePreview(g, a, Number(fraction));
  const sell = async () => {
    const yes = await confirmDialog({ title: `Vendre ${Math.round(Number(fraction) * 100)} % de tes actions ?`, body: `Tu touches ${formatMoney(preview.net)} après ${formatMoney(preview.tax)} d’impôt. Le cours recule d’environ ${Math.round(preview.drop * 1000) / 10} %.`, ok: 'Vendre' });
    if (yes) run({ type: 'finance/sellShares', fraction: Number(fraction) });
  };
  return (
    <Screen>
      <Header title="Bourse" sub={`Cotée depuis le ${formatDate(ipo.day)}`} onBack={back} />
      <div className="pn-stats">
        <Stat label="Cours de l’action" value={formatSharePrice(ipo.price)} sub={`${change >= 0 ? '+' : ''}${Math.round(change * 100)} % depuis l’introduction`} tone={change >= 0 ? 'ok' : 'warn'} />
        <Stat label="Capitalisation" value={formatMoney(value)} sub={`Ta part : ${formatMoney(value * founderShare(g))}`} />
      </div>
      <Section title="Le cours" right={`Introduit à ${formatSharePrice(ipo.ipoPrice)}`}>
        {months.length >= 2 ? <LineChart ariaLabel="Cours de l’action par mois" series={[{ values: prices, color: 'var(--accent)', area: true }]} labels={thinLabels(months.map(axisMonth))} formatY={formatMoney} /> : <Empty>La courbe se dessine à chaque fin de mois.</Empty>}
      </Section>
      <Section title="Attentes des analystes" right={`Trimestre de ${formatMonth(ipo.quarter)}`}>
        <div className="pn-line"><span>Revenus attendus sur le trimestre</span><span>{formatMoney(ipo.expected)}</span></div>
        {ipo.results.slice(0, 4).map((r) => (
          <div key={r.quarter} className="pn-line sub">
            <span>{formatMonth(r.quarter, true)} : {formatMoney(r.revenue)}</span>
            <Chip tone={r.move >= 0 ? 'ok' : 'warn'}>{r.move >= 0 ? '+' : ''}{Math.round(r.move * 100)} %</Chip>
          </div>
        ))}
        {ipo.misses >= 2 && <Alert>Tu as manqué {ipo.misses} trimestres d’affilée : les actionnaires s’impatientent.</Alert>}
      </Section>
      <Section title="Vendre tes actions" right={`Tu détiens ${sharePct(founderShare(g))}`}>
        <span className="pn-text">Transforme une partie de ta fortune en argent personnel. Chaque vente fait baisser le cours et l’État prélève {pct(SALE_TAX * 100)}.</span>
        <Seg options={[{ id: '0.05', label: '5 %' }, { id: '0.1', label: '10 %' }, { id: '0.25', label: '25 %' }]} value={fraction} onChange={setFraction} />
        <div className="pn-line"><span>Tu toucherais</span><span>{formatMoney(preview.net)}</span></div>
        <div className="pn-line sub"><span>Impôt</span><span>{formatMoney(preview.tax)}</span></div>
        {sale ? <Alert>{sale}</Alert> : <Btn kind="primary" onClick={sell}>Vendre</Btn>}
        {error && <Alert>{error}</Alert>}
      </Section>
    </Screen>
  );
}

/** « 1 fois ta valeur estimée, sans prime » · « 1,4 fois ta valeur, 40 % de prime » · « 0,9 fois ta valeur, 10 % de décote » */
export function premiumText(ratio: number): string {
  const r = Math.round(ratio * 100) / 100;
  const x = r.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
  if (Math.abs(r - 1) < 0.01) return '1 fois ta valeur estimée, sans prime';
  return r > 1 ? `${x} fois ta valeur, ${pct(Math.round((r - 1) * 100))} de prime` : `${x} fois ta valeur, ${pct(Math.round((1 - r) * 100))} de décote`;
}

function OfferRow({ g, o }: { g: GameState; o: BuyoutOffer }) {
  return (
    <Item onClick={() => store.open('finances', `buyout:${o.id}`)} label={`Offre de ${o.buyer}`}>
      <div className="pn-grow pn-col" style={{ gap: 1 }}>
        <b className="pn-name">{o.buyer} · {formatMoney(o.price)}</b>
        <span className="k-muted">Tu toucherais {formatMoney(founderProceeds(g, o.solicited ? o.price * (1 - BANKER_FEE) : o.price))} · jusqu’au {formatDate(o.expiresDay)}</span>
      </div>
    </Item>
  );
}

export function ExitScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const { run, error } = useCommand();
  const pending = a.buyouts.filter((o) => o.status === 'pending');
  const old = a.buyouts.filter((o) => o.status !== 'pending').slice(0, 5);
  const refusal = seekRefusal(g, a);
  const value = valuation(g, DATA);
  return (
    <Screen>
      <Header title="Se faire racheter" sub={`Valeur estimée ${formatMoney(value)}`} onBack={back} />
      <Section title="Offres en cours">
        {pending.length ? <div className="pn-list">{pending.map((o) => <OfferRow key={o.id} g={g} o={o} />)}</div> : <Empty>Aucune offre pour l’instant. Les géants approchent les startups qui grandissent.</Empty>}
      </Section>
      <Section title="Chercher un acheteur">
        <span className="pn-text">Des banquiers cherchent un acheteur pendant deux à trois mois, contre {pct(BANKER_FEE * 100)} du prix. Vendre fait de ta part de l’argent personnel, et tu continues à jouer : tu fondes une nouvelle société ou tu prends ta retraite.</span>
        <span className="k-muted">Aujourd’hui, à {formatMoney(value)}, tu toucherais environ {formatMoney(founderProceeds(g, value * (1 - BANKER_FEE)))}.</span>
        {a.saleSearch ? <Alert tone="info">Recherche en cours : réponse vers le {formatDate(a.saleSearch)}.</Alert> : refusal ? <Alert>{refusal}</Alert> : <Btn onClick={() => run({ type: 'finance/seekBuyer' })}>Mandater des banquiers</Btn>}
        {error && <Alert>{error}</Alert>}
      </Section>
      {old.length > 0 && (
        <Section title="Offres passées">
          {old.map((o) => (
            <div key={o.id} className="pn-line sub"><span>{o.buyer} · {formatMoney(o.price)}</span><span>{o.status === 'rejected' ? 'refusée' : o.status === 'accepted' ? 'acceptée' : 'expirée'}</span></div>
          ))}
        </Section>
      )}
    </Screen>
  );
}

export function BuyoutScreen({ g, offer: o }: { g: GameState; offer: BuyoutOffer }) {
  const { run, error } = useCommand();
  const value = valuation(g, DATA);
  const net = o.solicited ? o.price * (1 - BANKER_FEE) : o.price;
  const proceeds = founderProceeds(g, net);
  const plain = founderShare(g) * net;
  const pending = o.status === 'pending';
  const ratio = value > 0 ? o.price / value : 1;
  const accept = async () => {
    const yes = await confirmDialog({ title: `Vendre ${g.company.name} à ${o.buyer} ?`, body: `Tu touches ${formatMoney(proceeds)} en argent personnel. Ensuite, tu choisis : fonder une nouvelle société ou prendre ta retraite.`, ok: 'Vendre', danger: true });
    if (yes) run({ type: 'finance/acceptBuyout', offerId: o.id });
  };
  return (
    <Screen>
      <Header title={`Offre de ${o.buyer}`} sub={`Reçue le ${formatDate(o.day)}`} onBack={() => store.open('finances', 'exit')} />
      <div className="pn-stats">
        <Stat label="Prix proposé" value={formatMoney(o.price)} sub={value > 0 ? premiumText(ratio) : undefined} />
        <Stat label="Pour toi" value={formatMoney(proceeds)} sub={proceeds < plain * 0.99 ? 'Après les préférences des fonds' : `Tes ${sharePct(founderShare(g))} du capital`} tone="ok" />
      </div>
      <Section title="Ce que ça change">
        <span className="pn-text">Accepter : tu touches {formatMoney(proceeds)} en argent personnel ({formatMoney(g.founder.cash + proceeds)} au total). {g.company.name} passe à {o.buyer}, avec ses produits et son équipe.</span>
        <span className="pn-text">Et tu continues à jouer : fonde une nouvelle société avec cet argent (ta fortune, ta réputation et tes placements te suivent), ou prends ta retraite avec le bilan de ta carrière.</span>
        <span className="k-muted">Pendant deux ans, tu ne pourras pas relancer de produit sur les marchés de {g.company.name}.</span>
        {!o.solicited && <span className="pn-text">Refuser, c’est parier que tu feras mieux seul. Mais un géant éconduit peut lancer son propre service contre toi.</span>}
        {o.forced && <Alert>Vente imposée par ton conseil.</Alert>}
        {!pending && <Alert tone="info">Cette offre n’est plus valable.</Alert>}
        {error && <Alert>{error}</Alert>}
        {pending && (
          <div className="pn-btns">
            <Btn kind="primary" onClick={accept}>Accepter</Btn>
            {!o.forced && <Btn onClick={() => run({ type: 'finance/rejectBuyout', offerId: o.id }, () => store.open('finances', 'exit'))}>Refuser</Btn>}
          </div>
        )}
      </Section>
    </Screen>
  );
}

function LinkItem({ sub, title, text }: { sub: string; title: string; text: string }) {
  return (
    <Item onClick={() => store.open('finances', sub)} label={title}>
      <div className="pn-grow pn-col" style={{ gap: 1 }}>
        <b className="pn-name">{title}</b>
        <span className="k-muted">{text}</span>
      </div>
    </Item>
  );
}

/** the big decisions in « Se financer »: venture funds, board, stock market, being bought */
export function AmbitionFunding({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const pendingSheets = a.sheets.filter((t) => t.status === 'pending').length;
  const pendingOffers = a.buyouts.filter((o) => o.status === 'pending').length;
  const series = SERIES[Math.min(SERIES.length - 1, a.board?.rounds ?? 0)];
  return (
    <Section title="Grandes décisions">
      <div className="pn-list">
        <LinkItem sub="rounds" title="Fonds d’investissement" text={pendingSheets ? `${pendingSheets === 1 ? 'Une offre attend' : 'Deux offres attendent'} ta réponse.` : a.ipo ? 'Ta société se finance en Bourse.' : `Série ${series} : beaucoup d’argent, contre des parts, un siège au conseil et un objectif de croissance.`} />
        {a.board && <LinkItem sub="board" title="Conseil d’administration" text={`Confiance ${Math.round(a.board.confidence)} sur 100${a.board.target ? ` · objectif ${formatMoney(a.board.target.revenue)} par mois` : ''}.`} />}
        <LinkItem sub="ipo" title="Bourse" text={a.ipo?.status === 'listed' ? `Action à ${formatSharePrice(a.ipo.price)}.` : a.ipo ? 'Introduction en préparation.' : 'Entrer en Bourse à l’étape Groupe : une grosse levée, et ta fortune suit le cours.'} />
        <LinkItem sub="exit" title="Se faire racheter" text={pendingOffers ? `${pendingOffers} offre${pendingOffers > 1 ? 's' : ''} de rachat en cours.` : 'Vends la société, encaisse ta part, puis recommence ou prends ta retraite.'} />
      </div>
    </Section>
  );
}

/** routes of the ambition system in the Finances tab, or null when the screen is not one of them */
export function ambitionFinanceScreen(g: GameState, sub: string | null) {
  if (sub === 'rounds') return <RoundsScreen g={g} />;
  if (sub === 'board') return <BoardScreen g={g} />;
  if (sub === 'ipo') return <IpoScreen g={g} />;
  if (sub === 'exit') return <ExitScreen g={g} />;
  if (sub === 'payout') return <PayoutScreen g={g} />;
  if (sub?.startsWith('buyout:')) {
    const o = readAmbition(g).buyouts.find((x) => x.id === sub.slice(7));
    if (o) return <BuyoutScreen g={g} offer={o} />;
  }
  return null;
}
