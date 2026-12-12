// The stock market: listing (three months of preparation, new shares sold to the public), a share price that follows
// the company's figures and the era's mood, quarterly results against the analysts' expectations, and the founder's
// own sales (after a lock-up, taxed, and they weigh on the price). The founder's fortune follows the share price.
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, IpoState } from '../../core/ambitionTypes';
import type { GameData, GameState } from '../../core/types';
import { clamp, FOUNDER_ID, formatDay, formatMoney, monthIndex } from '../../core/util';
import { investorClimate, sellNewShares, transferShares } from '../finance';
import { ledgerRevenue, monthlyRevenue, outstandingDebt, revenueGrowth, revenueMultiple, totalShares } from '../finance/selectors';
import { atLeast } from './stages';
import { placedCash } from './perks';

/** monthly revenue a company needs to be listed, € (about 10 M€ a year) */
export const IPO_REVENUE = 800_000;
/** days of preparation (banks, prospectus, roadshow) */
export const IPO_DAYS = 90;
/** share of the company sold to the public at the listing (new shares) */
export const IPO_FLOAT = 0.2;
/** banks' fees, share of the money raised */
export const IPO_FEES = 0.06;
/** the founder cannot sell during this many days after the listing */
export const LOCKUP_DAYS = 180;
/** days between two sales by the founder */
export const SALE_GAP = 90;
/** most of his shares the founder may sell at once */
export const MAX_SALE = 0.25;
/** tax on the money from a sale of shares */
export const SALE_TAX = 0.3;
/** investors' mood below which a listing is postponed */
export const IPO_CLIMATE = 0.6;

/** what the market thinks the company is worth: revenue multiple of the era (growth, course), net cash, the mood */
export function fundamentalValue(s: GameState): number {
  const revenue = monthlyRevenue(s);
  const growth = clamp(revenueGrowth(s) * 10, -0.4, 1.5);
  const netCash = s.company.cash + placedCash(s) - outstandingDebt(s);
  const mood = Math.sqrt(Math.max(0.3, investorClimate(s.clock.day)));
  return Math.max(0, revenue * 12 * revenueMultiple(s.clock.day) * (1 + growth) * (s.ambition?.valueMul ?? 1) * mood + Math.max(0, netCash));
}

/** a share price with its cents (« 4,15 € ») */
export function formatSharePrice(v: number): string {
  return `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`.replace(/ /g, ' ');
}

export function ipoRefusal(s: GameState, a: AmbitionState): string | null {
  if (a.ipo?.status === 'listed') return 'Ta société est déjà cotée.';
  if (a.ipo) return 'L’introduction en Bourse est en préparation.';
  if (!atLeast(a, 'group')) return 'La Bourse s’ouvre à l’étape Groupe.';
  const revenue = monthlyRevenue(s);
  if (revenue < IPO_REVENUE) return `Les banques veulent au moins ${formatMoney(IPO_REVENUE)} de revenus par mois (tu fais ${formatMoney(revenue)}).`;
  if (investorClimate(s.clock.day) < IPO_CLIMATE) return 'La Bourse est fermée aux nouvelles sociétés en ce moment : attends que le climat se réchauffe.';
  if (a.board?.saleDay) return 'Ton conseil a décidé de vendre la société.';
  if (s.company.cash < 0) return 'Une société en trésorerie négative ne peut pas entrer en Bourse.';
  return null;
}

export function startIpo(s: GameState, ctx: Ctx, a: AmbitionState): void {
  a.ipo = { status: 'preparing', day: s.clock.day + IPO_DAYS, price: 0, ipoPrice: 0, raised: 0, quarter: 0, expected: 0, results: [], misses: 0, lockupDay: 0, lastSaleDay: null, history: [] };
  ctx.log(`Préparation de l’introduction en Bourse, cotation prévue le ${formatDay(a.ipo.day)}`, 'milestone');
}

/** revenue of the three closed months starting at `month` */
function quarterRevenue(s: GameState, month: number): number {
  return s.company.months.filter((l) => l.month >= month && l.month < month + 3).reduce((x, l) => x + ledgerRevenue(l), 0);
}

/** the quarter that started at the latest quarter start before `month` */
function quarterOf(month: number): number {
  return month - (((month % 3) + 3) % 3);
}

/** expectation for a new quarter: last quarter's revenue grown by the recent pace (analysts stay a bit cautious) */
function expectationFrom(s: GameState, lastQuarter: number): number {
  const g = clamp(Math.pow(1 + revenueGrowth(s), 3) - 1, 0.02, 0.5);
  return Math.max(1, lastQuarter * (1 + g * 0.9));
}

function list(s: GameState, ctx: Ctx, ipo: IpoState): void {
  const value = fundamentalValue(s) * ctx.rng.range(0.92, 1.15);
  const before = totalShares(s);
  const pre = Math.max(1, value);
  const raised = Math.round((pre * IPO_FLOAT) / (1 - IPO_FLOAT) / 1000) * 1000;
  sellNewShares(s, ctx, { id: 'public', name: 'Actionnaires en Bourse', kind: 'public' }, raised, pre);
  const fees = Math.round(raised * IPO_FEES);
  ctx.book('fees', fees);
  ipo.status = 'listed';
  ipo.day = s.clock.day;
  ipo.price = pre / before;
  ipo.ipoPrice = ipo.price;
  ipo.raised = raised;
  ipo.lockupDay = s.clock.day + LOCKUP_DAYS;
  const m = monthIndex(s.clock.day);
  ipo.quarter = quarterOf(m);
  // the running quarter is expected at the pace of the last three months
  const last3 = s.company.months.slice(-3).reduce((x, l) => x + ledgerRevenue(l), 0);
  ipo.expected = expectationFrom(s, last3);
  s.founder.reputation = Math.min(100, s.founder.reputation + 6);
  const name = s.company.name;
  ctx.notify(`${name} entre en Bourse : ${formatMoney(raised)} levés, l’action démarre à ${formatSharePrice(ipo.price)}.`, 'money', { tab: 'finances', id: 'ipo' });
  ctx.log(`Introduction en Bourse : ${formatMoney(raised)} levés (frais ${formatMoney(fees)})`, 'milestone');
  ctx.news({ title: `${name} fait son entrée en Bourse`, body: `L’action ${name} démarre à ${formatSharePrice(ipo.price)}, pour une valeur de ${formatMoney(pre + raised)}.`, effect: 'Ta fortune suit désormais le cours de l’action.', tag: 'company' });
}

/** daily: listing day, then the share price drifting toward what the market thinks (with noise) */
export function stockDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const ipo = a.ipo;
  if (!ipo) return;
  if (ipo.status === 'preparing') {
    if (s.clock.day < ipo.day) return;
    if (investorClimate(s.clock.day) < IPO_CLIMATE || s.company.cash < 0) {
      ipo.day = s.clock.day + 60;
      ctx.notify(`Marchés trop agités : ton introduction en Bourse est repoussée au ${formatDay(ipo.day)}.`, 'money', { tab: 'finances', id: 'ipo' });
      return;
    }
    if (a.board?.saleDay) {
      a.ipo = null;
      ctx.notify('Ton conseil a voté la vente de la société : l’introduction en Bourse est annulée.', 'money', { tab: 'finances', id: 'board' });
      return;
    }
    list(s, ctx, ipo);
    // listed, the funds can sell on the market: their growth target ends with the listing
    if (a.board) {
      a.board.target = null;
      a.board.confidence = Math.max(a.board.confidence, 60);
    }
    return;
  }
  const shares = totalShares(s);
  const target = fundamentalValue(s) / Math.max(1, shares);
  const vol = 0.012 + 0.012 * Math.abs(1 - investorClimate(s.clock.day));
  const drift = 0.03 * Math.log(Math.max(1e-6, target) / Math.max(1e-6, ipo.price));
  ipo.price = Math.max(0.01, ipo.price * Math.exp(drift + vol * ctx.rng.gauss()));
}

/** monthly (after the close): price history, and the quarterly results at the start of a quarter */
export function stockMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const ipo = a.ipo;
  if (!ipo || ipo.status !== 'listed') return;
  const m = monthIndex(s.clock.day);
  ipo.history.push({ month: m - 1, price: ipo.price });
  if (ipo.history.length > 120) ipo.history.shift();
  if (m % 3 !== 0 || m - 3 < ipo.quarter) return;
  const q = m - 3;
  const revenue = quarterRevenue(s, q);
  const expected = q === ipo.quarter ? ipo.expected : expectationFrom(s, quarterRevenue(s, q - 3));
  const surprise = revenue / Math.max(1, expected) - 1;
  const move = clamp(surprise * 2.5, -0.3, 0.2);
  ipo.price = Math.max(0.01, ipo.price * (1 + move));
  ipo.results.unshift({ quarter: q, revenue, expected, move });
  if (ipo.results.length > 8) ipo.results.length = 8;
  ipo.misses = surprise < -0.02 ? ipo.misses + 1 : 0;
  ipo.quarter = m;
  ipo.expected = expectationFrom(s, revenue);
  const pct = `${move >= 0 ? '+' : ''}${Math.round(move * 100)} %`;
  ctx.notify(`Résultats du trimestre : ${formatMoney(revenue)} de revenus pour ${formatMoney(expected)} attendus. L’action ${move >= 0 ? 'prend' : 'perd'} ${pct.replace(/^[+-]/, '')}.`, 'money', { tab: 'finances', id: 'ipo' });
  if (ipo.misses >= 3) {
    s.founder.reputation = Math.max(0, s.founder.reputation - 5);
    ctx.notify('Trois trimestres manqués d’affilée : les actionnaires grondent et la presse s’interroge sur ta stratégie.', 'money', { tab: 'finances', id: 'ipo' });
  }
}

export function saleRefusal(s: GameState, a: AmbitionState, fraction: number): string | null {
  const ipo = a.ipo;
  if (!ipo || ipo.status !== 'listed') return 'Tu ne peux vendre tes actions qu’une fois la société cotée.';
  if (s.clock.day < ipo.lockupDay) return `Tes actions sont bloquées jusqu’au ${formatDay(ipo.lockupDay)} (période d’engagement après l’introduction).`;
  if (ipo.lastSaleDay !== null && s.clock.day - ipo.lastSaleDay < SALE_GAP) return `Une vente tous les trois mois au plus : prochaine possible le ${formatDay(ipo.lastSaleDay + SALE_GAP)}.`;
  if (!(fraction > 0 && fraction <= MAX_SALE)) return `Tu peux vendre jusqu’à ${Math.round(MAX_SALE * 100)} % de tes actions à la fois.`;
  if (!s.company.capTable.some((h) => h.id === FOUNDER_ID && h.shares > 0)) return 'Tu n’as plus d’actions.';
  return null;
}

/** what a sale would bring: shares, gross money, tax, net money, the price drop */
export function salePreview(s: GameState, a: AmbitionState, fraction: number): { shares: number; gross: number; tax: number; net: number; drop: number } {
  const own = s.company.capTable.find((h) => h.id === FOUNDER_ID)?.shares ?? 0;
  const shares = Math.round(own * fraction);
  const drop = clamp((shares / Math.max(1, totalShares(s))) * 2, 0, 0.5);
  const gross = shares * (a.ipo?.price ?? 0) * (1 - drop / 2);
  const tax = gross * SALE_TAX;
  return { shares, gross, tax, net: gross - tax, drop };
}

export function sellShares(s: GameState, ctx: Ctx, a: AmbitionState, fraction: number): void {
  const ipo = a.ipo!;
  const v = salePreview(s, a, fraction);
  transferShares(s, FOUNDER_ID, { id: 'public', name: 'Actionnaires en Bourse', kind: 'public' }, v.shares);
  ipo.price *= 1 - v.drop;
  ipo.lastSaleDay = s.clock.day;
  s.founder.cash += Math.round(v.net);
  ctx.log(`Tu vends ${Math.round(fraction * 100)} % de tes actions : ${formatMoney(v.net)} après impôt`, 'money');
  ctx.notify(`Vente de tes actions : ${formatMoney(v.net)} sur ton compte après ${formatMoney(v.tax)} d’impôt. Le cours recule de ${Math.round(v.drop * 1000) / 10} %.`, 'money', { tab: 'finances', id: 'ipo' });
}

export function marketCap(s: GameState, data: GameData): number {
  void data;
  const ipo = s.ambition?.ipo;
  return ipo?.status === 'listed' ? ipo.price * totalShares(s) : 0;
}
