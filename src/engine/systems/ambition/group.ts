// Group decisions: buying competitors (merged into a product, or kept as subsidiaries with their own brand), running
// the subsidiaries (grow, steady, harvest, merge, sell), opening foreign countries, and the company's course.
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, Subsidiary } from '../../core/ambitionTypes';
import type { Competitor, GameData, GameState, Product } from '../../core/types';
import { formatDay, formatMoney, formatNumber, inCountry } from '../../core/util';
import { issueShares } from '../finance';
import { revenueMultiple, totalShares, valuation } from '../finance/selectors';
import { competitorMonthlyResult, competitorRevenuePerUser, countryScale } from '../market';
import { isBrick } from '../platforms/rules';
import { atLeast, companyMetrics, STAGE_DEFS } from './stages';
import { countryCost, eraIndex } from './expansion';

/** control premium paid over a competitor's value */
export const CONTROL_PREMIUM = 1.3;
/** users who stay when a competitor is merged into a product (the diversified group integrates better) */
export const MERGE_KEEP = { base: 0.65, diversify: 0.8 };
/** technical debt a merge adds to the product (two code bases to bring together) */
export const MERGE_DEBT = 12;
/** a subsidiary never runs out of cash: the group backs it (its result is consolidated every day) */
const SUB_CASH = 50_000_000;
/** marketing of a subsidiary, compared with its budget when bought */
export const SUB_MARKETING: Record<Subsidiary['mode'], number> = { grow: 2.2, steady: 1, harvest: 0.25 };
/** at least this many days between two changes of course */
export const STRATEGY_DAYS = 365;

export function isOwned(s: GameState, competitorId: string): boolean {
  return !!s.ambition?.subsidiaries.some((x) => x.competitorId === competitorId);
}

/** what a competitor is worth to its owners today (revenue multiple of the era, cash, users) */
export function competitorValue(s: GameState, data: GameData, c: Competitor): number {
  const money = countryScale(s, data).money;
  const annual = c.users * competitorRevenuePerUser(data, c, s.clock.day) * money * 12;
  return Math.max(100_000, annual * revenueMultiple(s.clock.day) + Math.max(0, c.cash) * 0.5 + c.users * 2);
}

/** price to buy a competitor (control premium; a diversified group negotiates 15 % lower) */
export function acquisitionPrice(s: GameState, data: GameData, c: Competitor): number {
  const k = s.ambition?.strategy === 'diversify' ? 0.85 : 1;
  return Math.round((competitorValue(s, data, c) * CONTROL_PREMIUM * k) / 10000) * 10000;
}

/** the player's live product a competitor of this market can be merged into (the biggest), or null */
export function mergeTarget(s: GameState, typeId: string): Product | null {
  return s.products.filter((p) => p.typeId === typeId && p.stage === 'live' && !isBrick(p)).sort((a, b) => b.users - a.users)[0] ?? null;
}

export function acquisitionRefusal(s: GameState, data: GameData, a: AmbitionState, c: Competitor | undefined, pay: 'cash' | 'shares', mode: 'merge' | 'keep'): string | null {
  if (!atLeast(a, 'scaleup')) return 'Les rachats s’ouvrent à l’étape Scale-up.';
  if (!c || !c.alive) return 'Cette société n’existe plus.';
  if (isOwned(s, c.id)) return `${c.name} est déjà ta filiale.`;
  if (a.board?.frozenUntil && a.board.frozenUntil > s.clock.day) return `Ton conseil gèle les rachats jusqu’au ${formatDay(a.board.frozenUntil)}.`;
  if (a.board?.saleDay) return 'Ton conseil a décidé de vendre la société.';
  const frozen = a.endgame?.antitrustUntil;
  if (frozen && frozen > s.clock.day) return `L’autorité de la concurrence t’interdit tout rachat jusqu’au ${formatDay(frozen)}.`;
  const price = acquisitionPrice(s, data, c);
  const value = valuation(s, data);
  const cap = STAGE_DEFS[a.stage].acquisitionCap;
  if (price > value * cap) return `À l’étape ${STAGE_DEFS[a.stage].name}, tu ne peux pas racheter une société de plus de ${Math.round(cap * 100)} % de ta propre valeur (${formatMoney(value * cap)}).`;
  if (mode === 'merge' && !mergeTarget(s, c.typeId)) return 'Pour fusionner, il te faut un produit en ligne sur ce marché. Tu peux la garder comme filiale.';
  if (pay === 'cash' && s.company.cash < price) return `Il faut ${formatMoney(price)} de trésorerie (tu as ${formatMoney(s.company.cash)}).`;
  if (pay === 'shares' && price / (value + price) > 0.4) return 'Payer en actions donnerait plus de 40 % de ta société aux vendeurs.';
  return null;
}

/** what paying in shares would give away: shares and share of the company after the deal */
export function sharesFor(s: GameState, data: GameData, price: number): { shares: number; stake: number } {
  const value = Math.max(1, valuation(s, data));
  const shares = Math.round((totalShares(s) * price) / value);
  return { shares, stake: shares / (totalShares(s) + shares) };
}

/** a competitor merged into a product: part of its users come over, the product inherits some quality and debt */
function merge(s: GameState, a: AmbitionState, c: Competitor, p: Product): number {
  const keep = a.strategy === 'diversify' ? MERGE_KEEP.diversify : MERGE_KEEP.base;
  const users = Math.round(c.users * keep);
  p.users += users;
  p.debt = Math.min(100, p.debt + MERGE_DEBT);
  if (c.quality > p.quality) p.quality += (c.quality - p.quality) * 0.25;
  c.alive = false;
  c.users = 0;
  c.marketing = 0;
  c.lastMove = `fusionné dans ${p.name}`;
  c.lastMoveDay = s.clock.day;
  a.subsidiaries = a.subsidiaries.filter((x) => x.competitorId !== c.id);
  return users;
}

// ——— integration of a big acquisition ———

/** an acquisition weighs this share of the buyer's value or more: its integration may go wrong */
export const BIG_DEAL = 0.15;

/** chances that the integration goes badly (rough) or fails, from the size of the deal, the course and the management */
export function integrationOdds(s: GameState, data: GameData, a: AmbitionState, c: Competitor): { rough: number; failed: number; big: boolean } {
  const ratio = acquisitionPrice(s, data, c) / Math.max(1, valuation(s, data));
  if (ratio < BIG_DEAL) return { rough: 0, failed: 0, big: false };
  const managers = s.people.filter((p) => p.hiredDay <= s.clock.day && (p.role === 'manager' || p.lead)).length;
  const failed = Math.max(0.05, Math.min(0.4, 0.1 + 0.25 * Math.min(1, ratio) - (a.strategy === 'diversify' ? 0.07 : 0) - Math.min(0.06, managers * 0.015)));
  return { rough: 0.25, failed, big: true };
}

/** draws how the integration goes and applies it: users lost, debt, morale. Returns a sentence (empty when smooth) */
function integrate(s: GameState, ctx: Ctx, a: AmbitionState, c: Competitor, mode: 'merge' | 'keep', odds: ReturnType<typeof integrationOdds>, p: Product | null): string {
  if (!odds.big) return '';
  const r = ctx.rng.next();
  const result: 'smooth' | 'rough' | 'failed' = r < odds.failed ? 'failed' : r < odds.failed + odds.rough ? 'rough' : 'smooth';
  let lost = 0;
  if (result !== 'smooth') {
    const share = result === 'failed' ? 0.3 : 0.12;
    if (mode === 'merge' && p) {
      lost = Math.round(p.users * share * 0.5);
      p.users -= lost;
      p.debt = Math.min(100, p.debt + (result === 'failed' ? 12 : 5));
    } else {
      lost = Math.round(c.users * share);
      c.users -= lost;
      c.quality = Math.max(20, c.quality - (result === 'failed' ? 12 : 5));
    }
    if (result === 'failed') for (const x of s.people) if (!x.founder) x.morale = Math.max(0, x.morale - 8);
  }
  (a.integrations ??= []).unshift({ name: c.name, day: s.clock.day, result, users: lost });
  if (a.integrations.length > 8) a.integrations.length = 8;
  if (result === 'smooth') return ' L’intégration se passe bien.';
  return result === 'failed'
    ? ` L’intégration tourne mal : cultures qui s’opposent, départs en série, ${formatNumber(lost)} utilisateurs perdus et le moral de l’équipe en berne.`
    : ` L’intégration est laborieuse : ${formatNumber(lost)} utilisateurs perdus en route.`;
}

export function acquire(s: GameState, ctx: Ctx, a: AmbitionState, c: Competitor, pay: 'cash' | 'shares', mode: 'merge' | 'keep'): void {
  const data = ctx.data;
  const price = acquisitionPrice(s, data, c);
  // drawn before the deal changes the company's value
  const odds = integrationOdds(s, data, a, c);
  if (pay === 'cash') ctx.book('acquisitions', price);
  else issueShares(s, { id: `seller-${c.id}`, name: `Anciens actionnaires de ${c.name}`, kind: 'fund' }, sharesFor(s, data, price).shares);
  const name = s.company.name;
  let text: string;
  if (mode === 'merge') {
    const p = mergeTarget(s, c.typeId)!;
    const users = merge(s, a, c, p);
    text = `${name} rachète ${c.name} pour ${formatMoney(price)} et l’intègre à ${p.name} : ${formatNumber(users)} utilisateurs passent chez toi.` + integrate(s, ctx, a, c, mode, odds, p);
  } else {
    a.subsidiaries.push({ competitorId: c.id, boughtDay: s.clock.day, price, mode: 'steady', baseMarketing: Math.max(500, c.marketing) });
    c.cash = SUB_CASH;
    c.lastMove = `racheté par ${name}`;
    c.lastMoveDay = s.clock.day;
    text = `${name} rachète ${c.name} pour ${formatMoney(price)} et en fait une filiale.` + integrate(s, ctx, a, c, mode, odds, null);
  }
  s.founder.reputation = Math.min(100, s.founder.reputation + 2);
  ctx.log(text, 'milestone');
  ctx.notify(text, 'money', { tab: 'marche', id: 'group' });
  ctx.news({ title: `${name} rachète ${c.name}`, body: text, effect: pay === 'shares' ? 'Payé en actions : les vendeurs entrent à ton capital.' : 'Payé comptant.', tag: 'company' });
}

/** daily: the subsidiaries' accounts are consolidated with the company's (revenue in, costs out) and their marketing follows their course */
export function subsidiariesDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  if (!a.subsidiaries.length) return;
  const data = ctx.data;
  const money = countryScale(s, data).money;
  const keep: Subsidiary[] = [];
  for (const sub of a.subsidiaries) {
    const c = s.competitors.find((x) => x.id === sub.competitorId);
    if (!c || !c.alive) continue;
    keep.push(sub);
    c.marketing = Math.round(sub.baseMarketing * SUB_MARKETING[sub.mode]);
    if (sub.mode === 'harvest') c.quality = Math.max(25, c.quality - 0.02);
    c.cash = SUB_CASH;
    const revenue = (c.users * competitorRevenuePerUser(data, c, s.clock.day) * money) / 30.4;
    const result = competitorMonthlyResult(data, c, s.clock.day, money) / 30.4;
    const costs = Math.max(0, revenue - result);
    if (revenue > 0) ctx.book('revenue', revenue);
    if (costs > 0) ctx.book('subsidiaries', costs);
    sub.revenue = revenue * 30.4;
    sub.costs = costs * 30.4;
  }
  a.subsidiaries = keep;
}

export function subsidiaryAction(s: GameState, ctx: Ctx, a: AmbitionState, sub: Subsidiary, action: 'grow' | 'steady' | 'harvest' | 'merge' | 'sell'): string | null {
  const c = s.competitors.find((x) => x.id === sub.competitorId);
  if (!c || !c.alive) return 'Cette filiale n’existe plus.';
  if (action === 'grow' || action === 'steady' || action === 'harvest') {
    sub.mode = action;
    c.marketing = Math.round(sub.baseMarketing * SUB_MARKETING[action]);
    ctx.log(`${c.name} : cap « ${SUB_MODE_NAME[action]} »`, 'money');
    return null;
  }
  if (action === 'merge') {
    const p = mergeTarget(s, c.typeId);
    if (!p) return 'Il te faut un produit en ligne sur ce marché pour y fusionner la filiale.';
    const users = merge(s, a, c, p);
    ctx.log(`${c.name} fusionne dans ${p.name} : ${formatNumber(users)} utilisateurs`, 'product');
    return null;
  }
  const price = Math.round((competitorValue(s, ctx.data, c) * 0.95) / 10000) * 10000;
  ctx.book('acquisitions', -price);
  a.subsidiaries = a.subsidiaries.filter((x) => x !== sub);
  c.cash = Math.round(price * 0.3);
  c.lastMove = `revendu par ${s.company.name}`;
  c.lastMoveDay = s.clock.day;
  ctx.log(`${c.name} revendue pour ${formatMoney(price)}`, 'milestone');
  ctx.notify(`${c.name} est revendue pour ${formatMoney(price)}.`, 'money', { tab: 'marche', id: 'group' });
  return null;
}

export const SUB_MODE_NAME: Record<Subsidiary['mode'], string> = { grow: 'Croissance', steady: 'Équilibre', harvest: 'Rentabilité' };

// ——— foreign countries ———

export function countryRefusal(s: GameState, data: GameData, a: AmbitionState, id: string): string | null {
  if (!atLeast(a, 'scaleup')) return 'Ouvrir un pays étranger demande l’étape Scale-up.';
  const c = data.countries.find((x) => x.id === id);
  if (!c) return 'Ce pays n’existe pas.';
  if (id === s.country) return 'C’est ton pays.';
  if (a.markets.some((m) => m.country === id)) return `Tu es déjà présent : ${c.name}.`;
  const max = STAGE_DEFS[a.stage].maxCountries;
  if (a.markets.length >= max) return `À l’étape ${STAGE_DEFS[a.stage].name}, tu peux ouvrir ${max === 1 ? 'un seul pays' : `${max} pays`} au plus.`;
  const cost = countryCost(s, data, id);
  if (s.company.cash < cost.setup) return `Il faut ${formatMoney(cost.setup)} de trésorerie pour t’installer.`;
  return null;
}

export function openCountry(s: GameState, ctx: Ctx, a: AmbitionState, id: string): void {
  const cost = countryCost(s, ctx.data, id);
  const c = ctx.data.countries.find((x) => x.id === id)!;
  ctx.book('expansion', cost.setup);
  a.markets.push({ country: id, day: s.clock.day, monthly: cost.monthly, setup: cost.setup });
  ctx.log(`${s.company.name} s’installe ${inCountry(c)}`, 'milestone');
  ctx.news({ title: `${s.company.name} part à la conquête du marché « ${c.name} »`, body: `${s.company.name} ouvre un bureau local et traduit ses produits.`, effect: `Tes produits touchent peu à peu les internautes de ce pays (${formatMoney(cost.monthly)} par mois d’équipe locale).`, tag: 'company' });
}

/** monthly costs of the foreign teams and of the stage's overheads (booked on the 1st for the month that starts) */
export function groupMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const local = a.markets.reduce((x, m) => x + m.monthly, 0);
  if (local > 0) ctx.book('expansion', local);
  const overheads = structureCost(s, ctx.data, a);
  if (overheads > 0) ctx.book('structure', overheads);
}

/** the stage's overheads this month, with the country's wages and the era */
export function structureCost(s: GameState, data: GameData, a: AmbitionState): number {
  const base = STAGE_DEFS[a.stage].structure;
  if (!base) return 0;
  const country = data.countries.find((c) => c.id === s.country);
  return Math.round((base * (country?.salaryIndex ?? 1) * eraIndex(s.clock.day)) / 100) * 100;
}

// ——— course ———

export const STRATEGY_INFO: Record<AmbitionState['strategy'], { name: string; pros: string[]; cons: string[] }> = {
  none: { name: 'Sans cap affiché', pros: ['Aucun engagement'], cons: ['Aucun avantage particulier'] },
  focus: {
    name: 'Spécialiste',
    pros: ['Valorisation +20 % quand tu domines ton marché (35 % et premier)', 'L’étape Groupe s’obtient en dominant ton marché', 'Les géants te font plus souvent des offres'],
    cons: ['Plus exposé aux crises (tout repose sur un marché)', 'Les rachats coûtent le prix fort'],
  },
  diversify: {
    name: 'Groupe diversifié',
    pros: ['Moins exposé aux crises', 'Rachats 15 % moins chers', 'Fusions mieux réussies (80 % des utilisateurs gardés)'],
    cons: ['Décote de conglomérat : valorisation −10 % avec plusieurs activités'],
  },
};

export function strategyRefusal(s: GameState, a: AmbitionState, strategy: AmbitionState['strategy']): string | null {
  if (!atLeast(a, 'scaleup')) return 'Le cap stratégique se choisit à l’étape Scale-up.';
  if (strategy === a.strategy) return 'C’est déjà ton cap.';
  if (a.strategyDay !== null && s.clock.day - a.strategyDay < STRATEGY_DAYS) return `Un changement de cap par an au plus : prochain possible le ${formatDay(a.strategyDay + STRATEGY_DAYS)}.`;
  return null;
}

/** daily: the valuation multiplier and the exposure to crises from the stage, the course and the listing */
export function refreshCourse(s: GameState, a: AmbitionState): void {
  const m = companyMetrics(s);
  let mul = 1;
  let exposure = STAGE_DEFS[a.stage].exposure;
  if (a.strategy === 'focus') {
    if (m.main && m.main.share >= 0.35 && m.leaderIn >= 1) mul = 1.2;
    exposure *= 1.2;
  } else if (a.strategy === 'diversify') {
    if (m.activities >= 2) mul = 0.9;
    exposure *= 0.8;
  }
  if (a.ipo?.status === 'listed') exposure *= 1.1;
  a.valueMul = mul;
  a.exposure = Math.round(exposure * 100) / 100;
}
