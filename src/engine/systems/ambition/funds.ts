// Venture funds and their board: a round brings a lot of money for shares, but with conditions that last for years.
// Two funds answer: a calm one (lower valuation, softer target) and a hungry one (higher valuation, harder target,
// more seats, a liquidation preference). Miss the growth target and the board loses faith: penalty shares, frozen
// rounds and acquisitions, and when the investors hold the majority, a sale of the company imposed by the board.
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, BoardState, TermSheet } from '../../core/ambitionTypes';
import type { GameData, GameState } from '../../core/types';
import { clamp, formatDay, formatMoney } from '../../core/util';
import { investorClimate, sellNewShares, issueShares } from '../finance';
import { monthlyRevenue, revenueGrowth, revenueMultiple, totalShares, valuation } from '../finance/selectors';
import { atLeast, companyMetrics } from './stages';
import { roundNice } from './objectives';
import { serialBonus } from './career';

export interface FundDef {
  id: string;
  name: string;
  style: TermSheet['style'];
  blurb: string;
}

export const FUNDS: FundDef[] = [
  { id: 'fund-sesame', name: 'Sésame Capital', style: 'calm', blurb: 'Un fonds patient, qui préfère une croissance saine à une croissance folle.' },
  { id: 'fund-fusee', name: 'Fusée Ventures', style: 'hungry', blurb: 'Des investisseurs pressés : ils paient cher et attendent beaucoup.' },
  { id: 'fund-lumen', name: 'Lumen Partenaires', style: 'calm', blurb: 'Un fonds européen qui accompagne les sociétés sur la durée.' },
  { id: 'fund-northwind', name: 'Northwind Growth', style: 'hungry', blurb: 'Un fonds de croissance américain qui vise les champions de leur marché.' },
];

export const SERIES = ['A', 'B', 'C', 'D', 'E', 'F'];

/** terms of each style: valuation compared with the fair one, money taken at most, growth asked, seats, preference */
export const STYLE_TERMS: Record<TermSheet['style'], { value: [number, number]; maxStake: number; growth: number; months: number; seats: number; preference: number }> = {
  calm: { value: [0.82, 0.95], maxStake: 0.3, growth: 2, months: 24, seats: 1, preference: 1 },
  hungry: { value: [1.2, 1.4], maxStake: 0.35, growth: 3, months: 18, seats: 2, preference: 1.5 },
};

/** amounts a round may ask for, by series index */
export function roundRange(n: number): [number, number] {
  return [[300_000, 15_000_000], [1_000_000, 60_000_000], [3_000_000, 200_000_000]][Math.min(2, n)] as [number, number];
}

/** share of the company held by outside investors (funds, angels, sellers paid in shares) */
export function investorShare(s: GameState): number {
  const total = totalShares(s);
  if (!total) return 0;
  return s.company.capTable.filter((h) => h.kind === 'fund' || h.kind === 'angel').reduce((a, h) => a + h.shares, 0) / total;
}

export interface FundsView {
  /** interest 0..1 (from 0.3 the calm fund offers; the hungry one wants growth too) */
  score: number;
  /** pre-money they find fair, € */
  fair: number;
  growth: number;
  climate: number;
  reasons: string[];
}

/** how the funds see the company today: revenue, growth, users, reputation, the era's climate and the objectives done */
export function fundsView(s: GameState, data: GameData, a: AmbitionState): FundsView {
  const m = companyMetrics(s);
  const growth = revenueGrowth(s);
  const climate = investorClimate(s.clock.day);
  const traction = clamp((Math.log10(Math.max(1, m.revenue)) - 3) / 3, 0, 1);
  const pace = clamp(growth / 0.12, 0, 1);
  const audience = clamp((Math.log10(Math.max(1, m.users)) - 3.5) / 3, 0, 1);
  // a founder who already sold a company is trusted more (career.ts)
  const serial = 1 + serialBonus(s);
  const score = (0.35 * traction + 0.35 * pace + 0.15 * audience + (0.15 * s.founder.reputation) / 100) * climate * (1 + a.investorBonus) * serial;
  const ops = m.revenue * 12 * revenueMultiple(s.clock.day) * (1 + clamp(growth * 10, -0.3, 2));
  const fair = Math.max(valuation(s, data), ops) * Math.min(1.4, Math.max(0.5, climate)) * (1 + a.investorBonus) * serial;
  const reasons: string[] = [];
  if (m.revenue < 20000) reasons.push('tes revenus sont encore trop faibles pour un fonds');
  if (growth < 0.03) reasons.push('ta croissance est trop lente');
  if (climate < 0.7) reasons.push('les fonds sont frileux en ce moment');
  return { score, fair: Math.round(fair / 10000) * 10000, growth, climate, reasons };
}

/** why a round cannot be asked today, or null */
export function roundRefusal(s: GameState, a: AmbitionState): string | null {
  const n = a.board?.rounds ?? 0;
  if (!atLeast(a, 'startup')) return 'Les fonds d’investissement ne regardent que les startups : atteins d’abord l’étape Startup.';
  if (n >= 1 && !atLeast(a, 'scaleup')) return `La série ${SERIES[n]} attend l’étape Scale-up.`;
  if (a.ipo) return 'Ta société est cotée : elle se finance en Bourse.';
  if (a.request) return 'Les fonds étudient déjà ton dossier.';
  if (a.sheets.some((x) => x.status === 'pending')) return 'Réponds d’abord aux offres des fonds.';
  if (a.board?.frozenUntil && a.board.frozenUntil > s.clock.day) return `Ton conseil gèle les levées jusqu’au ${formatDay(a.board.frozenUntil)}.`;
  if (a.board?.saleDay) return 'Ton conseil a décidé de vendre la société.';
  if (s.company.cash < 0) return 'Aucun fonds n’entre dans une société dont la trésorerie est négative.';
  return null;
}

export function requestRound(s: GameState, ctx: Ctx, a: AmbitionState, amount: number): string | null {
  const why = roundRefusal(s, a);
  if (why) return why;
  const [lo, hi] = roundRange(a.board?.rounds ?? 0);
  if (!(amount >= lo && amount <= hi)) return `Pour cette série, les fonds investissent entre ${formatMoney(lo)} et ${formatMoney(hi)}.`;
  a.request = { amount: Math.round(amount), startedDay: s.clock.day, readyDay: s.clock.day + ctx.rng.int(28, 56) };
  ctx.log(`Dossier de levée de ${formatMoney(amount)} envoyé aux fonds`, 'money');
  return null;
}

/** the funds answer: up to two term sheets, or a refusal with the reasons */
export function answerRound(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const req = a.request!;
  a.request = null;
  const v = fundsView(s, ctx.data, a);
  const n = a.board?.rounds ?? 0;
  const series = SERIES[Math.min(SERIES.length - 1, n)];
  const noise = ctx.rng.gauss() * 0.04;
  if (v.score + noise < 0.3) {
    const why = v.reasons.length ? v.reasons.slice(0, 2).join(' et ') : 'ton dossier ne les a pas convaincus cette fois';
    ctx.notify(`Les fonds refusent ta série ${series} : ${why}.`, 'money', { tab: 'finances', id: 'rounds' });
    ctx.log(`Série ${series} refusée : ${why}`, 'money');
    return;
  }
  const styles: TermSheet['style'][] = v.growth >= 0.04 || v.score >= 0.5 ? ['calm', 'hungry'] : ['calm'];
  for (const style of styles) {
    const t = STYLE_TERMS[style];
    const fund = FUNDS.filter((f) => f.style === style)[n % 2];
    const preMoney = Math.max(200_000, Math.round((v.fair * ctx.rng.range(t.value[0], t.value[1])) / 10000) * 10000);
    const amount = Math.floor(Math.min(req.amount, (preMoney * t.maxStake) / (1 - t.maxStake)) / 10000) * 10000;
    if (amount < roundRange(n)[0] / 2) continue;
    a.sheets.push({ id: ctx.id('ts'), fund: fund.name, fundId: fund.id, series, style, amount, preMoney, growth: t.growth, months: t.months, seats: t.seats, preference: t.preference, expiresDay: s.clock.day + 30, status: 'pending' });
  }
  const pending = a.sheets.filter((x) => x.status === 'pending');
  if (!pending.length) {
    ctx.notify(`Les fonds refusent ta série ${series} : à ta valorisation, le montant ne les intéresse pas.`, 'money', { tab: 'finances', id: 'rounds' });
    return;
  }
  ctx.notify(pending.length > 1 ? `Série ${series} : deux fonds te font une offre` : `Série ${series} : ${pending[0].fund} te fait une offre`, 'money', { tab: 'finances', id: 'rounds' }, { level: 'act', key: 'sheets' });
  ctx.log(`Série ${series} : ${pending.map((x) => `${x.fund} propose ${formatMoney(x.amount)}`).join(', ')}`, 'money');
}

/** the stake a term sheet would give the fund */
export function sheetStake(t: TermSheet): number {
  return t.amount / (t.preMoney + t.amount);
}

export function newBoard(): BoardState {
  return { seats: 0, confidence: 70, target: null, misses: 0, saleDay: null, frozenUntil: null, stakes: [], rounds: 0 };
}

export function acceptSheet(s: GameState, ctx: Ctx, a: AmbitionState, t: TermSheet): void {
  t.status = 'accepted';
  for (const o of a.sheets) if (o !== t && o.status === 'pending') o.status = 'rejected';
  sellNewShares(s, ctx, { id: t.fundId, name: t.fund, kind: 'fund' }, t.amount, t.preMoney);
  const b = (a.board ??= newBoard());
  b.seats += t.seats;
  b.rounds++;
  b.stakes.push({ holderId: t.fundId, name: t.fund, invested: t.amount, preference: t.preference });
  b.confidence = Math.min(100, b.confidence + 10);
  const from = Math.max(5000, monthlyRevenue(s));
  const revenue = roundNice(from * t.growth);
  const deadline = s.clock.day + Math.round(t.months * 30.4);
  b.target = b.target && b.target.revenue > revenue ? { ...b.target, deadline: Math.max(b.target.deadline, deadline) } : { revenue, from, startDay: s.clock.day, deadline, series: t.series };
  a.investorBonus = 0;
  s.founder.reputation = Math.min(100, s.founder.reputation + 4);
  ctx.log(`Série ${t.series} : ${formatMoney(t.amount)} levés auprès de ${t.fund} (valorisation ${formatMoney(t.preMoney)} avant l’argent)`, 'milestone');
  ctx.news({ title: `${s.company.name} lève ${formatMoney(t.amount)}`, body: `${t.fund} mène la série ${t.series} de ${s.company.name}. Objectif affiché : ${formatMoney(b.target.revenue)} de revenus par mois d’ici le ${formatDay(b.target.deadline)}.`, effect: 'Ton conseil d’administration suivra cet objectif de près.', tag: 'company' });
}

/** revenue the board expects today on the way to its target (exponential path) */
export function expectedRevenue(b: BoardState, day: number): number {
  const t = b.target;
  if (!t) return 0;
  const span = Math.max(1, t.deadline - t.startDay);
  const k = clamp((day - t.startDay) / span, 0, 1);
  return t.from * Math.pow(t.revenue / Math.max(1, t.from), k);
}

/** monthly: confidence follows the pace, targets met or missed, loss of control */
export function boardMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const b = a.board;
  if (!b) return;
  const today = s.clock.day;
  const revenue = monthlyRevenue(s);
  if (b.target) {
    const t = b.target;
    if (today >= t.deadline) {
      if (revenue >= t.revenue) {
        b.confidence = Math.min(100, b.confidence + 20);
        s.founder.reputation = Math.min(100, s.founder.reputation + 3);
        ctx.notify(`Objectif de la série ${t.series} atteint : ${formatMoney(revenue)} par mois. Ton conseil te fait confiance.`, 'money', { tab: 'finances', id: 'board' });
        ctx.log(`Objectif du conseil atteint (série ${t.series})`, 'milestone');
        b.target = null;
      } else {
        b.misses++;
        b.confidence = Math.max(0, b.confidence - 30);
        // penalty: the funds get extra shares (they paid for a growth that did not come)
        const total = totalShares(s);
        for (const st of b.stakes) {
          const line = s.company.capTable.find((h) => h.id === st.holderId);
          if (line) issueShares(s, line, line.shares * 0.12);
        }
        const extra = totalShares(s) - total;
        b.target = { ...t, deadline: today + 365 };
        ctx.notify(`Objectif de la série ${t.series} manqué (${formatMoney(revenue)} au lieu de ${formatMoney(t.revenue)}) : les fonds reçoivent ${Math.round((extra / totalShares(s)) * 1000) / 10} % du capital en pénalité. Nouveau délai : un an.`, 'money', { tab: 'finances', id: 'board' });
        ctx.log(`Objectif du conseil manqué : pénalité en actions`, 'money');
      }
    } else {
      b.confidence = clamp(b.confidence + (revenue >= expectedRevenue(b, today) * 0.9 ? 2 : -3), 0, 100);
    }
  } else b.confidence = Math.min(100, b.confidence + 1);
  // loss of control: a first miss freezes the raises, a second one with the investors in majority means the sale
  if (b.confidence < 25 && !b.saleDay) {
    if (investorShare(s) > 0.5 && b.misses >= 2) {
      b.saleDay = today + 90;
      ctx.notify(`Ton conseil prend la main : les investisseurs, majoritaires, ont voté la vente de ${s.company.name} d’ici le ${formatDay(b.saleDay)}. Seul un vrai redressement peut l’arrêter.`, 'money', { tab: 'finances', id: 'board' }, { level: 'act' });
      ctx.log('Le conseil vote la vente de la société', 'milestone');
    } else if (!b.frozenUntil || b.frozenUntil < today) {
      b.frozenUntil = today + 365;
      ctx.notify(`Ton conseil perd confiance : levées et rachats gelés jusqu’au ${formatDay(b.frozenUntil)}.`, 'money', { tab: 'finances', id: 'board' });
    }
  }
  if (b.saleDay && b.confidence >= 45) {
    b.saleDay = null;
    ctx.notify('Ton redressement convainc le conseil : la vente de la société est annulée.', 'money', { tab: 'finances', id: 'board' });
  }
}

/** investors' pressure 0..1, for the interface and the crises */
export function boardPressure(s: GameState, a: AmbitionState): number {
  let p = 0;
  if (a.board) p = ((100 - a.board.confidence) / 100) * (0.5 + investorShare(s));
  // listed, the market's patience replaces the funds' (they can sell their shares)
  if (a.ipo?.status === 'listed') p = Math.max(p * 0.4, 0.3 + 0.2 * a.ipo.misses);
  return clamp(p, 0, 1);
}

/** a month index is the start of a quarter (January, April, July, October) */
export function isQuarterStart(month: number): boolean {
  return month % 3 === 0;
}
