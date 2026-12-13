// Leaving the game: buyout offers from the giants (or found by bankers), the board's forced sale, the end of the
// playable era, the bankruptcy, and the career summary. Turning down a giant has a price: it may enter your market.
import type { Ctx } from '../../core/ctx';
import type { AmbitionState, BuyoutOffer, CareerEnd, CareerEndReason, PastCompany } from '../../core/ambitionTypes';
import type { GameData, GameState } from '../../core/types';
import { clamp, dateToDay, FOUNDER_ID, formatDay, formatMoney } from '../../core/util';
import { fortune, founderShare, monthlyRevenue, totalShares, valuation } from '../finance/selectors';
import { investorClimate } from '../finance';
import { personalAssets, settleFounderLoan } from '../wealth';
import { companyMetrics, stageIndex, STAGE_DEFS } from './stages';
import { giants, playerRank, ranking, type RivalDef } from './rivals';
import { careerOf, NON_COMPETE_DAYS, readCareer } from './career';
import { isBrick } from '../platforms/rules';

/** the playable era ends on this day: the career is summed up */
export const END_DAY = dateToDay(2030, 1, 1);
/** monthly chance of an unsolicited offer, by stage (garage: none) */
const OFFER_CHANCE = [0, 0.03, 0.05, 0.06, 0.04];
/** days an offer stays open */
export const BUYOUT_DAYS = 30;
/** chance that a giant turned down attacks the player's main market */
export const RETALIATION = 0.5;
/** bankers' fee on a sale they found */
export const BANKER_FEE = 0.02;

/** what the founder would receive for a sale at `price`: the funds' liquidation preferences come first (non-participating:
 *  each fund takes the larger of its preference and its share), the rest is shared by the other shareholders */
export function founderProceeds(s: GameState, price: number): number {
  const total = totalShares(s);
  if (!total) return 0;
  const stakes = new Map<string, number>();
  for (const st of s.ambition?.board?.stakes ?? []) stakes.set(st.holderId, (stakes.get(st.holderId) ?? 0) + st.invested * st.preference);
  let taken = 0;
  let prefShares = 0;
  for (const [id, pref] of stakes) {
    const line = s.company.capTable.find((h) => h.id === id);
    const part = line ? (line.shares / total) * price : 0;
    taken += Math.max(pref, part);
    prefShares += line?.shares ?? 0;
  }
  const rest = Math.max(0, price - taken);
  const others = total - prefShares;
  const mine = s.company.capTable.find((h) => h.id === FOUNDER_ID)?.shares ?? 0;
  return others > 0 ? (rest * mine) / others : 0;
}

function addOffer(s: GameState, ctx: Ctx, a: AmbitionState, buyer: RivalDef, price: number, extra: Partial<BuyoutOffer> = {}): BuyoutOffer {
  const o: BuyoutOffer = { id: ctx.id('bo'), buyer: buyer.company, buyerId: buyer.id, price: Math.round(price / 10000) * 10000, day: s.clock.day, expiresDay: s.clock.day + BUYOUT_DAYS, status: 'pending', ...extra };
  a.buyouts.unshift(o);
  if (a.buyouts.length > 12) a.buyouts.length = 12;
  return o;
}

/** monthly: a giant may knock at the door (more often for a specialist leader) */
export function buyoutMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  if (a.buyouts.some((o) => o.status === 'pending') || a.board?.saleDay) return;
  const value = valuation(s, ctx.data);
  if (value < 500_000) return;
  const chance = OFFER_CHANCE[stageIndex(a.stage)] * (a.strategy === 'focus' ? 1.4 : 1) * clamp(investorClimate(s.clock.day), 0.5, 1.4);
  if (!ctx.rng.chance(chance)) return;
  const list = giants(s);
  if (!list.length) return;
  const buyer = ctx.rng.pick(list);
  const premium = a.ipo?.status === 'listed' ? ctx.rng.range(1.25, 1.5) : ctx.rng.range(1.2, 1.6);
  const o = addOffer(s, ctx, a, buyer, value * premium);
  ctx.notify(`${buyer.company} veut racheter ${s.company.name} pour ${formatMoney(o.price)}. Tu toucherais ${formatMoney(founderProceeds(s, o.price))}.`, 'money', { tab: 'finances', id: `buyout:${o.id}` }, { level: 'act', key: `buyout:${o.id}` });
  ctx.log(`Offre de rachat de ${buyer.company} : ${formatMoney(o.price)}`, 'money');
}

export function seekRefusal(_s: GameState, a: AmbitionState): string | null {
  if (a.stage === 'garage') return 'Personne n’achète un garage : atteins d’abord l’étape Startup.';
  if (a.saleSearch) return 'Des banquiers cherchent déjà un acheteur.';
  if (a.buyouts.some((o) => o.status === 'pending')) return 'Réponds d’abord à l’offre en cours.';
  if (a.board?.saleDay) return 'Ton conseil s’occupe déjà de la vente.';
  return null;
}

/** daily: offers that expire, the bankers' search, the board's forced sale, a giant entering the market, the end of the era */
export function exitsDay(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const today = s.clock.day;
  for (const o of a.buyouts) {
    if (o.status === 'pending' && o.expiresDay < today && !o.forced) {
      o.status = 'expired';
      ctx.notify(`L’offre de rachat de ${o.buyer} a expiré`, 'money', { tab: 'finances', id: `buyout:${o.id}` });
    }
  }
  if (a.saleSearch && today >= a.saleSearch) {
    a.saleSearch = null;
    const value = valuation(s, ctx.data);
    const list = giants(s);
    if (value < 300_000 || !list.length || ctx.rng.chance(clamp(0.5 - investorClimate(today) * 0.3, 0.05, 0.4))) {
      ctx.notify('Les banquiers n’ont trouvé aucun acheteur sérieux pour l’instant.', 'money', { tab: 'finances', id: 'exit' });
    } else {
      const buyer = ctx.rng.pick(list);
      const o = addOffer(s, ctx, a, buyer, value * ctx.rng.range(0.95, 1.3), { solicited: true });
      ctx.notify(`Les banquiers ont trouvé un acheteur : ${buyer.company} propose ${formatMoney(o.price)}.`, 'money', { tab: 'finances', id: `buyout:${o.id}` }, { level: 'act', key: `buyout:${o.id}` });
    }
  }
  const b = a.board;
  if (b?.saleDay && today >= b.saleDay) {
    const list = giants(s);
    const buyer = list.length ? ctx.rng.pick(list) : null;
    const price = valuation(s, ctx.data) * 0.85;
    if (buyer) {
      const o = addOffer(s, ctx, a, buyer, price, { forced: true });
      completeSale(s, ctx, a, o, 'ousted');
      return;
    }
    b.saleDay = today + 30;
  }
  if (a.threat && today >= a.threat.day) giantEnters(s, ctx, a);
  if (today >= END_DAY && s.status === 'playing') endCareer(s, ctx, a, 'era');
}

/** reputation a sale brings the founder: from 1 point (a small sale) to 10 (a sale in the billions) */
export function exitReputation(price: number): number {
  return clamp(Math.round(2 * Math.log10(Math.max(1, price) / 1_000_000) + 3), 1, 10);
}

/** accepts an offer: the founder is paid (after the funds' preferences), the sale joins his track record, and he
 *  chooses what comes next (status « sold »: a new company or retirement). The game goes on. */
export function completeSale(s: GameState, ctx: Ctx, a: AmbitionState, o: BuyoutOffer, reason: 'sold' | 'ousted' = 'sold'): void {
  const net = o.solicited ? o.price * (1 - BANKER_FEE) : o.price;
  const proceeds = Math.round(founderProceeds(s, net));
  o.status = 'accepted';
  for (const x of a.buyouts) if (x !== o && x.status === 'pending') x.status = 'expired';
  s.founder.cash += proceeds;
  // wealth system: the buyer pays back the founder's current account
  s.founder.cash += settleFounderLoan(s);
  const name = s.company.name;
  // the serial entrepreneur: the sale is remembered, the buyer keeps him off its markets for a while
  const career = careerOf(s);
  const typeIds = [...new Set(s.products.filter((p) => p.stage !== 'closed' && !isBrick(p)).map((p) => p.typeId))];
  career.exits.push({ name, buyer: o.buyer, price: o.price, proceeds, day: s.clock.day, reason, stage: a.stage, typeIds });
  if (typeIds.length) career.nonCompete.push({ company: name, typeIds, untilDay: s.clock.day + NON_COMPETE_DAYS });
  const rep = reason === 'sold' ? exitReputation(o.price) : 0;
  if (rep) s.founder.reputation = Math.min(100, s.founder.reputation + rep);
  ctx.news({ title: `${o.buyer} rachète ${name}`, body: `${o.buyer} met la main sur ${name} pour ${formatMoney(o.price)}.`, effect: reason === 'ousted' ? 'Vendue par son conseil d’administration.' : 'Une sortie qui fait parler.', tag: 'company' });
  ctx.log(reason === 'ousted' ? `Le conseil vend ${name} à ${o.buyer} : tu touches ${formatMoney(proceeds)}` : `${name} est vendue à ${o.buyer} : tu touches ${formatMoney(proceeds)}`, 'milestone');
  ctx.notify(reason === 'ousted' ? `Ton conseil a vendu ${name} à ${o.buyer}. Tu touches ${formatMoney(proceeds)}.` : `${name} est vendue à ${o.buyer}. Tu touches ${formatMoney(proceeds)}.${rep ? ` Ta réputation gagne ${rep} point${rep > 1 ? 's' : ''}.` : ''}`, 'money', { tab: 'ambitions' });
  s.status = 'sold';
}

/** after a sale: the founder retires, the career ends with its summary */
export function retire(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const last = readCareer(s).exits.at(-1);
  ctx.log('Tu prends ta retraite', 'milestone');
  endCareer(s, ctx, a, last?.reason ?? 'sold', last ? { proceeds: last.proceeds, buyer: last.buyer, price: last.price } : {});
}

export function rejectOffer(s: GameState, ctx: Ctx, a: AmbitionState, o: BuyoutOffer): void {
  o.status = 'rejected';
  ctx.log(`Offre de rachat de ${o.buyer} refusée`, 'money');
  if (o.solicited) return;
  s.founder.reputation = Math.min(100, s.founder.reputation + 1);
  const main = companyMetrics(s).main;
  if (main && !a.threat && ctx.rng.chance(RETALIATION)) {
    a.threat = { day: s.clock.day + ctx.rng.int(60, 150), buyer: o.buyer, typeId: main.typeId };
    ctx.notify(`${o.buyer} encaisse mal ton refus : la rumeur dit qu’il prépare son propre service sur ton marché.`, 'world', { tab: 'marche' });
  }
}

/** monthly, for groups and giants: a giant may decide to attack the main market on its own (rumour three months ahead) */
export function giantsMonth(s: GameState, ctx: Ctx, a: AmbitionState): void {
  if (a.threat) return;
  const main = companyMetrics(s).main;
  // a group or a giant, or a scale-up that dominates a big market: the giants want its users (more often the bigger
  // and the more dominant it is)
  const leader = !!main && main.share >= 0.5 && stageIndex(a.stage) >= stageIndex('scaleup') && companyMetrics(s).users >= 1_000_000;
  if (stageIndex(a.stage) < stageIndex('group') && !leader) return;
  const base = a.stage === 'giant' ? 0.04 : a.stage === 'group' ? 0.025 : 0.02;
  if (!ctx.rng.chance(base * Math.max(1, a.exposure) * (1 + (main?.share ?? 0)))) return;
  const list = giants(s);
  if (!main || !list.length) return;
  const buyer = ctx.rng.pick(list);
  a.threat = { day: s.clock.day + 90, buyer: buyer.company, typeId: main.typeId };
  ctx.notify(`Rumeur : ${buyer.company} prépare une offensive sur ton marché d’ici trois mois. Soigne ton produit et tes utilisateurs.`, 'world', { tab: 'marche' });
}

/** the giant launches its own service: a rich competitor, cheap and well made, with a huge marketing budget */
function giantEnters(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const t = a.threat!;
  a.threat = null;
  const type = ctx.data.productTypes.find((x) => x.id === t.typeId);
  if (!type) return;
  const mine = s.products.filter((p) => p.typeId === t.typeId && p.stage === 'live');
  const users = mine.reduce((x, p) => x + p.users, 0);
  const tech = mine[0]?.stack.lang ?? 'php4';
  const marketing = Math.round(Math.max(20000, monthlyRevenue(s) * 0.4, users * 0.3) / 1000) * 1000;
  s.competitors.push({ id: ctx.id('c'), name: `${t.buyer} ${ctx.rng.pick(['Live', 'Plus', 'One', 'Go', 'Hub'])}`, typeId: t.typeId, color: '#2B2F3A', users: Math.round(users * 0.05), quality: 72, priceLevel: 0.35, marketing, cash: 250_000_000, techId: tech, foundedDay: s.clock.day, alive: true, lastMove: 'entre sur le marché', lastMoveDay: s.clock.day });
  ctx.news({ title: `${t.buyer} se lance sur le marché « ${type.name} »`, body: `Le géant ${t.buyer} lance son propre service, avec des moyens considérables et des prix cassés.`, effect: 'Un concurrent très riche s’attaque à tes utilisateurs.', tag: 'competitor' });
  ctx.notify(`${t.buyer} attaque ton marché « ${type.name} » avec un budget marketing de ${formatMoney(marketing)} par mois.`, 'world', { tab: 'marche' });
}

/** the career ends: a summary is kept, the game stops */
export function endCareer(s: GameState, ctx: Ctx, a: AmbitionState, reason: CareerEndReason, extra: Partial<CareerEnd> = {}): void {
  if (a.end) return;
  // wealth system: what the founder owns besides his cash (investments, stakes, home...) stays his
  const f = reason === 'sold' || reason === 'ousted' || reason === 'bankrupt' || s.status !== 'playing' ? s.founder.cash + personalAssets(s, ctx.data) : fortune(s, ctx.data);
  a.end = { reason, day: s.clock.day, fortune: Math.round(f), stage: a.stage, rank: playerRank(s, ctx.data, f), ...extra };
  if (reason === 'era') {
    ctx.log('Fin de l’époque jouable : bilan de ta carrière', 'milestone');
    ctx.notify('Fin de l’époque jouable : voici le bilan de ta carrière.', 'world', { tab: 'ambitions' });
  }
  s.status = 'over';
}

// ——— career summary ———

export interface CareerSummary {
  reason: CareerEndReason | null;
  title: string;
  /** one sentence on how it ended */
  line: string;
  fortune: number;
  rank: number;
  of: number;
  stage: string;
  stages: { name: string; day: number }[];
  objectives: number;
  rounds: number;
  listed: boolean;
  subsidiaries: number;
  countries: number;
  peakUsers: number;
  peakRevenue: number;
  peakTeam: number;
  /** companies sold so far, oldest first (the serial entrepreneur) */
  exits: PastCompany[];
}

/** a title for a fortune */
export function careerTitle(f: number): string {
  if (f >= 1e10) return 'Légende de la tech';
  if (f >= 1e9) return 'Milliardaire de la tech';
  if (f >= 1e8) return 'Magnat du numérique';
  if (f >= 1e7) return 'Entrepreneur à succès';
  if (f >= 1e6) return 'Millionnaire du web';
  if (f >= 1e5) return 'Artisan du web';
  return 'Entrepreneur malchanceux';
}

/** the fortune at the end of the career (fixed at the end), else today's */
export function finalFortune(s: GameState, data: GameData): number {
  return s.ambition?.end?.fortune ?? fortune(s, data);
}

export function careerSummary(s: GameState, data: GameData): CareerSummary {
  const a = s.ambition;
  const end = a?.end ?? null;
  const f = end?.fortune ?? fortune(s, data);
  const rows = ranking(s, data, f);
  const rank = end?.rank ?? rows.find((r) => r.player)!.rank;
  const peak = (k: 'users' | 'revenue' | 'headcount') => s.history.reduce((x, h) => Math.max(x, h[k]), 0);
  const stage = STAGE_DEFS[end?.stage ?? a?.stage ?? 'garage'].name;
  const lines: Record<CareerEndReason, string> = {
    sold: `Tu as vendu ${s.company.name} à ${end?.buyer ?? 'un géant'} pour ${formatMoney(end?.price ?? 0)} et touché ${formatMoney(end?.proceeds ?? 0)}.`,
    ousted: `Ton conseil a vendu ${s.company.name} à ${end?.buyer ?? 'un géant'} : tu as touché ${formatMoney(end?.proceeds ?? 0)}.`,
    era: `L’époque jouable s’achève le ${end ? formatDay(end.day) : ''} : ${s.company.name} est à l’étape ${stage}.`,
    bankrupt: `${s.company.name} a fait faillite à l’étape ${stage}.`,
  };
  return {
    reason: end?.reason ?? null,
    title: careerTitle(f),
    line: end ? lines[end.reason] : `${s.company.name} est à l’étape ${stage}, tu détiens ${Math.round(founderShare(s) * 100)} % du capital.`,
    fortune: f,
    rank,
    of: rows.length,
    stage,
    stages: (['garage', 'startup', 'scaleup', 'group', 'giant'] as const).filter((x) => a?.reached[x] !== undefined).map((x) => ({ name: STAGE_DEFS[x].name, day: a!.reached[x]! })),
    objectives: [...(a?.past ?? [])].filter((o) => o.status === 'done').length,
    rounds: a?.board?.rounds ?? 0,
    listed: a?.ipo?.status === 'listed',
    subsidiaries: a?.subsidiaries.length ?? 0,
    countries: 1 + (a?.markets.length ?? 0),
    peakUsers: peak('users'),
    peakRevenue: peak('revenue'),
    peakTeam: Math.max(1, peak('headcount')),
    exits: readCareer(s).exits,
  };
}

