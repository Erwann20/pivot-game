// The company's money back to its owners, or put to work: dividends (the founder's part reaches his own money, after
// tax), share buybacks (the other shareholders' shares are bought back and cancelled: the founder's share grows), and
// money placed at the era's rate (it earns a little, but comes back only after a notice). None is free: a dividend
// is taxed, a buyback pays a premium, placed money is not there when a crisis hits.
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, PayoutRecord, TreasuryState } from '../../core/ambitionTypes';
import type { Curve, GameData, GameState } from '../../core/types';
import { clamp, curveAt, formatDay, formatMoney, formatNumber, FOUNDER_ID, yearOf } from '../../core/util';
import { founderShare, monthlyCosts, totalShares, valuation } from '../finance/selectors';

/** tax on the founder's dividends */
export const DIVIDEND_TAX = 0.3;
/** premium paid over the value of a share in a buyback */
export const BUYBACK_PREMIUM = { listed: 0.04, private: 0.12 };
/** most of the other shareholders' shares bought back at once */
export const MAX_BUYBACK = 0.25;
/** months of costs the company keeps in cash after a payout */
export const CUSHION_MONTHS = 6;
/** days before placed money comes back */
export const WITHDRAW_DAYS = 30;
/** yearly rate of placed money (money market), by year */
export const RATE_CURVE: Curve = [[2000, 0.042], [2001, 0.04], [2003, 0.022], [2005, 0.021], [2007, 0.04], [2008.7, 0.04], [2009.5, 0.008], [2012, 0.002], [2015, 0], [2021.5, 0], [2023, 0.035], [2026, 0.025]];

export function treasuryOf(a: AmbitionState): TreasuryState {
  return (a.treasury ??= { placed: 0, pending: null, earned: 0 });
}

export function placementRate(day: number): number {
  return Math.max(0, curveAt(RATE_CURVE, yearOf(day)));
}

/** money the company can hand out or place without eating its cushion, € */
export function spareCash(s: GameState, data: GameData): number {
  return Math.max(0, s.company.cash - monthlyCosts(s, data) * CUSHION_MONTHS);
}

/** what a dividend would give: the founder's part before and after tax, the others' part */
export function dividendPreview(s: GameState, amount: number): { founder: number; tax: number; net: number; others: number } {
  const share = founderShare(s);
  const founder = amount * share;
  const tax = founder * DIVIDEND_TAX;
  return { founder, tax, net: founder - tax, others: amount - founder };
}

/** price of one share in a buyback (market price or value, with a premium) */
export function buybackPrice(s: GameState, data: GameData): number {
  const ipo = s.ambition?.ipo;
  if (ipo?.status === 'listed') return ipo.price * (1 + BUYBACK_PREMIUM.listed);
  return (valuation(s, data) / Math.max(1, totalShares(s))) * (1 + BUYBACK_PREMIUM.private);
}

/** shares held by others than the founder */
export function otherShares(s: GameState): number {
  return s.company.capTable.filter((h) => h.id !== FOUNDER_ID).reduce((a, h) => a + h.shares, 0);
}

/** what a buyback would do: shares bought, the founder's share after */
export function buybackPreview(s: GameState, data: GameData, amount: number): { shares: number; price: number; after: number } {
  const price = buybackPrice(s, data);
  const shares = Math.min(Math.floor(amount / Math.max(0.0001, price)), Math.floor(otherShares(s) * MAX_BUYBACK));
  const mine = s.company.capTable.find((h) => h.id === FOUNDER_ID)?.shares ?? 0;
  return { shares, price, after: mine / Math.max(1, totalShares(s) - shares) };
}

export function payoutRefusal(s: GameState, data: GameData, a: AmbitionState, kind: 'dividend' | 'buyback', amount: number): string | null {
  if (!(amount > 0) || !Number.isFinite(amount)) return 'Indique un montant.';
  if (a.board?.saleDay) return 'Ton conseil a décidé de vendre la société.';
  const spare = spareCash(s, data);
  if (amount > spare) return `Garde au moins ${CUSHION_MONTHS} mois de dépenses en caisse : tu peux distribuer jusqu’à ${formatMoney(spare)}.`;
  const last12 = s.company.months.slice(-12);
  if (last12.length < 6 || last12.reduce((x, l) => x + (l.lines.revenue ?? 0), 0) <= 0) return 'Il faut au moins six mois de comptes avec des ventes.';
  if (kind === 'dividend') {
    const recent = (a.payouts ?? []).find((p) => p.kind === 'dividend');
    if (recent && s.clock.day - recent.day < 180) return `Un dividende tous les six mois au plus : prochain possible le ${formatDay(recent.day + 180)}.`;
    return null;
  }
  if (otherShares(s) <= 0) return 'Tu détiens déjà toutes les actions : il n’y a rien à racheter.';
  const p = buybackPreview(s, data, amount);
  if (p.shares < 1) return 'Ce montant ne suffit pas pour racheter une action.';
  return null;
}

function record(a: AmbitionState, r: PayoutRecord): void {
  (a.payouts ??= []).unshift(r);
  if (a.payouts.length > 12) a.payouts.length = 12;
}

/** pays a dividend: the founder's part (after tax) reaches his own money, the others' part leaves the company too */
export function payDividend(s: GameState, ctx: Ctx, a: AmbitionState, amount: number): void {
  const v = dividendPreview(s, amount);
  ctx.book('dividends', amount);
  s.founder.cash += Math.round(v.net);
  if (a.board) a.board.confidence = clamp(a.board.confidence + 4, 0, 100);
  record(a, { kind: 'dividend', day: s.clock.day, amount: Math.round(amount), founder: Math.round(v.net) });
  ctx.log(`Dividende de ${formatMoney(amount)} : ${formatMoney(v.net)} pour toi après ${formatMoney(v.tax)} d’impôt`, 'money');
}

/** buys back shares from the other shareholders (in proportion) and cancels them; their funds' preferences shrink alike */
export function buyBack(s: GameState, ctx: Ctx, a: AmbitionState, amount: number): void {
  const p = buybackPreview(s, ctx.data, amount);
  const others = s.company.capTable.filter((h) => h.id !== FOUNDER_ID && h.shares > 0);
  const total = others.reduce((x, h) => x + h.shares, 0);
  let bought = 0;
  others.forEach((h, i) => {
    const n = i === others.length - 1 ? p.shares - bought : Math.round((p.shares * h.shares) / total);
    const take = Math.max(0, Math.min(h.shares, n));
    const stake = a.board?.stakes.filter((x) => x.holderId === h.id) ?? [];
    for (const st of stake) st.invested *= 1 - take / h.shares;
    h.shares -= take;
    bought += take;
  });
  s.company.capTable = s.company.capTable.filter((h) => h.shares > 0 || h.id === FOUNDER_ID);
  const cost = Math.round(bought * p.price);
  ctx.book('buyback', cost);
  // a buyback pleases the market a little
  if (a.ipo?.status === 'listed') a.ipo.price *= 1.02;
  const after = founderShare(s);
  record(a, { kind: 'buyback', day: s.clock.day, amount: cost, founder: after });
  ctx.log(`Rachat d’actions : ${formatMoney(cost)}, tu détiens désormais ${Math.round(after * 1000) / 10} % de ${s.company.name}`, 'money');
}

// ——— placed money ———

export function placeRefusal(s: GameState, data: GameData, a: AmbitionState, amount: number): string | null {
  if (!(amount > 0) || !Number.isFinite(amount)) return 'Indique un montant.';
  const spare = Math.max(0, s.company.cash - monthlyCosts(s, data) * 3);
  if (amount > spare) return `Garde au moins trois mois de dépenses disponibles : tu peux placer jusqu’à ${formatMoney(spare)}.`;
  void a;
  return null;
}

export function placeCash(s: GameState, ctx: Ctx, a: AmbitionState, amount: number): void {
  const t = treasuryOf(a);
  ctx.book('treasury', amount);
  t.placed += amount;
  ctx.log(`${formatMoney(amount)} placés à ${(placementRate(s.clock.day) * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % par an`, 'money');
}

export function withdrawRefusal(a: AmbitionState, amount: number): string | null {
  const t = treasuryOf(a);
  if (!(amount > 0) || !Number.isFinite(amount)) return 'Indique un montant.';
  if (t.pending) return `Un retrait est déjà en route : il arrive le ${formatDay(t.pending.day)}.`;
  if (amount > t.placed + 0.5) return `Tu n’as placé que ${formatMoney(t.placed)}.`;
  return null;
}

export function withdrawCash(s: GameState, ctx: Ctx, a: AmbitionState, amount: number): void {
  const t = treasuryOf(a);
  const n = Math.min(t.placed, amount);
  t.placed -= n;
  t.pending = { amount: n, day: s.clock.day + WITHDRAW_DAYS };
  ctx.log(`Retrait de ${formatMoney(n)} demandé : l’argent arrive le ${formatDay(t.pending.day)}`, 'money');
}

/** daily: a withdrawal that arrives */
export function treasuryDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const t = a.treasury;
  if (!t?.pending || s.clock.day < t.pending.day) return;
  ctx.book('treasury', -t.pending.amount);
  ctx.notify(`${formatMoney(t.pending.amount)} de trésorerie placée sont de retour dans ta caisse.`, 'money', { tab: 'finances', id: 'payout' });
  t.pending = null;
}

/** monthly: interest on what is placed (a negative cost on the « placements » line); an emergency withdrawal when the
 *  cash fell below zero (5 % penalty) */
export function treasuryMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const t = a.treasury;
  if (!t || (t.placed <= 0 && !t.pending)) return;
  const interest = Math.round((t.placed * placementRate(s.clock.day)) / 12);
  if (interest > 0) {
    ctx.book('placements', -interest);
    t.earned += interest;
  }
  if (s.company.cash < 0 && t.placed > 0) {
    const need = Math.min(t.placed, -s.company.cash * 1.5);
    const penalty = Math.round(need * 0.05);
    t.placed -= need;
    ctx.book('treasury', -need);
    ctx.book('placements', penalty);
    ctx.notify(`Trésorerie négative : ${formatMoney(need)} de placements récupérés en urgence (pénalité de ${formatMoney(penalty)}).`, 'money', { tab: 'finances', id: 'payout' });
  }
}

// ——— buying back one shareholder ———

export interface HolderBuyout {
  /** shares bought, price of one (with the premium), total cost, € */
  shares: number;
  price: number;
  cost: number;
  /** the founder's share before and after */
  before: number;
  after: number;
  /** the money the company keeps (CUSHION_MONTHS of costs) and the cash after, € */
  cushion: number;
  cashAfter: number;
  /** why it cannot be done (null: it can) */
  refusal: string | null;
}

/** what buying back `fraction` (0..1) of one shareholder's shares would cost and give */
export function holderBuyout(s: GameState, data: GameData, a: AmbitionState | undefined, holderId: string, fraction: number): HolderBuyout {
  const h = s.company.capTable.find((x) => x.id === holderId);
  const total = Math.max(1, totalShares(s));
  const mine = s.company.capTable.find((x) => x.id === FOUNDER_ID)?.shares ?? 0;
  const f = clamp(fraction, 0, 1);
  const shares = h ? (f >= 1 ? h.shares : Math.floor(h.shares * f)) : 0;
  const price = (valuation(s, data) / total) * (1 + BUYBACK_PREMIUM.private);
  const cost = Math.round(shares * price);
  const cushion = Math.round(monthlyCosts(s, data) * CUSHION_MONTHS);
  const q: HolderBuyout = { shares, price, cost, before: mine / total, after: mine / Math.max(1, total - shares), cushion, cashAfter: s.company.cash - cost, refusal: null };
  if (!h || h.id === FOUNDER_ID) q.refusal = 'Cet associé n’existe plus.';
  else if (h.kind === 'public') q.refusal = 'Les actions en Bourse se rachètent sur le marché : utilise le rachat d’actions.';
  else if (h.kind === 'employees') q.refusal = 'Les parts des salariés restent à eux.';
  else if (a?.board?.saleDay) q.refusal = 'Ton conseil a décidé de vendre la société.';
  else if (!(f > 0) || shares < 1) q.refusal = 'Choisis une part à racheter.';
  else if (s.company.cash - cost < cushion) {
    const missing = cost + cushion - s.company.cash;
    q.refusal = `Il manque ${formatMoney(missing)} : la société doit garder ${formatMoney(cushion)} en caisse (${CUSHION_MONTHS} mois de dépenses) après avoir payé ${formatMoney(cost)}.`;
  }
  return q;
}

/** buys back part or all of one shareholder's shares and cancels them; a fund's preference shrinks alike */
export function buyOutHolder(s: GameState, ctx: Ctx, a: AmbitionState, holderId: string, fraction: number): void {
  const q = holderBuyout(s, ctx.data, a, holderId, fraction);
  const h = s.company.capTable.find((x) => x.id === holderId);
  if (!h || q.refusal) return;
  for (const st of a.board?.stakes.filter((x) => x.holderId === h.id) ?? []) st.invested *= 1 - q.shares / h.shares;
  const all = q.shares >= h.shares;
  if (a.board && all) a.board.stakes = a.board.stakes.filter((x) => x.holderId !== h.id);
  h.shares -= q.shares;
  s.company.capTable = s.company.capTable.filter((x) => x.shares > 0 || x.id === FOUNDER_ID);
  ctx.book('buyback', q.cost);
  const after = founderShare(s);
  record(a, { kind: 'buyback', day: s.clock.day, amount: q.cost, founder: after });
  ctx.log(`${h.name} : ${all ? 'toutes ses parts rachetées' : `${formatNumber(q.shares)} parts rachetées`} pour ${formatMoney(q.cost)}, tu détiens désormais ${Math.round(after * 1000) / 10} % de ${s.company.name}`, 'money');
}
