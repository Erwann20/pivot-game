// Funding: bank loans and business angels of the player's country (Banque du Confluent and Rhône Angels in France):
// requests examined over a few days or weeks, offers with conditions, acceptance (cash, loans, dilution), expiry.
// The economic climate (investors, credit) is the world's (systems/world worldFactor).
import type { Ctx } from '../../core/ctx';
import type { FundingOffer, FundingRequest, GameData, GameState, InvestorDef, Shareholder } from '../../core/types';
import { clamp, FOUNDER_ID, formatMoney, formatNumber, monthIndex, yearOf } from '../../core/util';
import { worldFactor } from '../world';
import { GUARANTEE_SHARE } from './close';
import { serialBonus } from '../ambition/career';
import { CRASH_DAY, monthlyRevenue, outstandingDebt, revenueMultiple, totalShares } from './selectors';

/** days an offer stays open */
export const OFFER_DAYS = { loan: 14, angel: 21 };
/** early repayment fee, share of what is left */
export const EARLY_REPAY_FEE = 0.01;

/** lenders and investors the player can deal with: those of the player's country, and those without a country */
export function availableInvestors(s: GameState, data: GameData, kind?: InvestorDef['kind']): InvestorDef[] {
  return data.investors.filter((i) => (!kind || i.kind === kind) && (!i.country || i.country === s.country));
}

/** the bank or the angels the player deals with: the reference ones in France (Banque du Confluent, Rhône Angels),
 *  otherwise the first of the player's country, then one that works everywhere */
export function investorOf(s: GameState, data: GameData, kind: 'bank' | 'angel'): InvestorDef {
  const preferred = kind === 'bank' ? 'confluent' : 'rhone-angels';
  const list = availableInvestors(s, data, kind);
  return (
    list.find((i) => i.id === preferred) ??
    list.find((i) => i.country === s.country) ??
    list[0] ??
    data.investors.find((i) => i.kind === kind) ??
    data.investors[0]
  );
}

/** fixed monthly payment of a loan (annuity) */
export function loanMonthly(amount: number, rate: number, months: number): number {
  const r = rate / 12;
  if (r === 0) return amount / months;
  return (amount * r) / (1 - Math.pow(1 + r, -months));
}

/** investors' appetite (1 = normal): the world's climate, hot before the March 2000 crash, cold after, slowly warming up.
 *  The world system is the only source of the economic climate. */
export function investorClimate(day: number): number {
  return worldFactor('investors', day);
}

/** banks' appetite for loans (1 = normal), from the world's climate */
export function creditClimate(day: number): number {
  return worldFactor('credit', day);
}

/** users of the products on line */
export function liveUsers(s: GameState): number {
  return s.products.reduce((a, p) => a + (p.stage === 'live' ? p.users : 0), 0);
}

/** users n months ago, from the products' monthly history (0 when unknown) */
export function usersMonthsAgo(s: GameState, n: number): number {
  const m = monthIndex(s.clock.day) - n;
  return s.products.reduce((a, p) => a + (p.history.find((h) => h.month === m)?.users ?? 0), 0);
}

export interface AngelView {
  /** interest 0..1 (above about 0.3 they make an offer) */
  score: number;
  /** pre-money valuation they find fair, € */
  fairPreMoney: number;
  users: number;
  revenue: number;
  climate: number;
}

/** how business angels see the company today: traction, revenue, growth, reputation, region and era */
export function angelView(s: GameState, data: GameData): AngelView {
  const users = liveUsers(s);
  const revenue = monthlyRevenue(s);
  const live = s.products.some((p) => p.stage === 'live');
  const traction = live ? clamp((Math.log10(Math.max(1, users)) - 2) / 3, 0, 1) : 0;
  const money = live ? clamp((Math.log10(Math.max(1, revenue)) - 2) / 2.5, 0, 1) : 0;
  const before = usersMonthsAgo(s, 3);
  const growth = live && before > 0 ? clamp((users / before - 1) / 1.5, 0, 1) : live && users > 0 && before === 0 ? 0.3 : 0;
  const rep = s.founder.reputation / 100;
  const country = data.countries.find((c) => c.id === s.country) ?? data.countries[0];
  const region = country.regions.find((r) => r.id === s.region);
  const climate = investorClimate(s.clock.day);
  // a founder who already sold a company is trusted more (ambition/career.ts)
  const serial = 1 + serialBonus(s);
  const score = (0.35 * traction + 0.25 * money + 0.2 * growth + 0.2 * rep) * climate * (0.7 + 0.6 * (region?.investors ?? 0.5)) * serial;
  const fairPreMoney = Math.round(((60000 + users * 5 + revenue * 12 * revenueMultiple(s.clock.day)) * (0.6 + score) * Math.min(climate, 1.3) * serial) / 10000) * 10000;
  return { score, fairPreMoney: Math.max(50000, fairPreMoney), users, revenue, climate };
}

/** what the bank could lend today: personal guarantee capacity, revenue, reputation, minus current debt */
export function bankCapacity(s: GameState, data: GameData): number {
  const bank = investorOf(s, data, 'bank');
  const cap = (Math.max(0, s.founder.cash) * 2 + monthlyRevenue(s) * 12 * 0.6 + (s.founder.reputation - 30) * 500) * creditClimate(s.clock.day) - outstandingDebt(s);
  return clamp(cap, 0, bank.ticket[1]);
}

/** annual rate a bank asks: 6 to 8 % in 2000 depending on the risk, more when credit is tight, less when it is easy */
export function loanRate(s: GameState): number {
  const annual = monthlyRevenue(s) * 12;
  const risk = clamp(1 - annual / 100000 - (s.founder.reputation - 30) / 100, 0, 1);
  const tightness = clamp(1 - creditClimate(s.clock.day), -0.3, 0.5);
  return Math.round(clamp(0.06 + 0.02 * risk + 0.04 * tightness, 0.03, 0.12) * 400) / 400;
}

function capitalize(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function refuse(ctx: Ctx, investor: string, why: string): void {
  ctx.notify(`Refus de ${investor} : ${why}`, 'money', { tab: 'finances', id: 'funding' });
  ctx.log(`Refus de ${investor} : ${why}`, 'money');
}

function offerReady(s: GameState, ctx: Ctx, offer: FundingOffer, text: string): void {
  s.company.offers.push(offer);
  ctx.notify(text, 'money', { tab: 'finances', id: `offer:${offer.id}` }, { level: 'act', key: `offer:${offer.id}` });
  ctx.log(text, 'money');
}

export function answerLoan(s: GameState, ctx: Ctx, req: FundingRequest): void {
  const { data } = ctx;
  const bank = investorOf(s, data, 'bank');
  const c = s.company;
  if (c.cash < 0 || c.negativeMonths > 0) return refuse(ctx, bank.name, 'elle ne prête pas à une société dont la trésorerie est négative.');
  const capacity = bankCapacity(s, data);
  if (capacity < bank.ticket[0]) {
    const tight = creditClimate(s.clock.day) < 0.9 ? ' Les banques prêtent peu en ce moment.' : '';
    return refuse(ctx, bank.name, `ta caution personnelle ne couvre pas assez, il faudrait plus d’argent personnel ou des revenus réguliers.${tight}`);
  }
  const amount = Math.min(req.amount, Math.floor(capacity / 1000) * 1000);
  const rate = loanRate(s);
  const months = req.months ?? 48;
  const monthly = loanMonthly(amount, rate, months);
  const conditions = [
    `Caution personnelle du fondateur sur ${Math.round(GUARANTEE_SHARE * 100)} % du prêt`,
    `Mensualité de ${formatMoney(monthly)} pendant ${months} mois`,
  ];
  if (amount < req.amount) conditions.push(`Montant réduit : la banque ne suit pas au-delà de ${formatMoney(amount)}`);
  const offer: FundingOffer = { id: ctx.id('o'), investor: bank.name, kind: 'loan', amount, preMoney: null, rate, months, conditions, expiresDay: s.clock.day + OFFER_DAYS.loan, status: 'pending' };
  offerReady(s, ctx, offer, `${bank.name} te propose un prêt de ${formatMoney(amount)} à ${(rate * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} %`);
}

export function answerAngels(s: GameState, ctx: Ctx, req: FundingRequest): void {
  const { data, rng } = ctx;
  const angels = investorOf(s, data, 'angel');
  const v = angelView(s, data);
  if (v.score + rng.gauss() * 0.04 < 0.3) {
    const reasons: string[] = [];
    if (!s.products.some((p) => p.stage === 'live')) reasons.push('il n’y a pas encore de produit en ligne');
    else {
      if (v.users < 2000) reasons.push(`trop peu d’utilisateurs pour l’instant (${formatNumber(v.users)})`);
      if (v.revenue < 1000) reasons.push('les revenus sont encore trop faibles');
    }
    if (v.climate < 0.8) reasons.push(s.clock.day >= CRASH_DAY && yearOf(s.clock.day) < 2006 ? 'depuis le krach de mars 2000, les investisseurs sont frileux' : 'les investisseurs sont frileux en ce moment');
    const why = reasons.length ? reasons.slice(0, 2).join(' et ') : 'le dossier ne les a pas convaincus cette fois';
    return refuse(ctx, angels.name, `${why}.`);
  }
  const preMoney = Math.min(req.preMoney ?? v.fairPreMoney, Math.round((v.fairPreMoney * rng.range(0.9, 1.1)) / 10000) * 10000);
  const maxByScore = 50000 + v.score * 500000;
  const maxByDilution = (preMoney * 0.35) / 0.65;
  const amount = Math.floor(Math.min(req.amount, angels.ticket[1], maxByScore, maxByDilution) / 5000) * 5000;
  if (amount < angels.ticket[0]) return refuse(ctx, angels.name, `à cette valorisation (${formatMoney(preMoney)}), le montant ne vaut pas le déplacement.`);
  const stake = amount / (preMoney + amount);
  const conditions = [
    `${capitalize(angels.name)} prendraient ${(stake * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % du capital`,
    'Un siège d’observateur au conseil',
    'Un point mensuel sur les chiffres',
  ];
  if (v.score < 0.45) conditions.push('Priorité de remboursement en cas de vente (1×)');
  if (req.preMoney && preMoney < req.preMoney) conditions.push(`Valorisation ramenée de ${formatMoney(req.preMoney)} à ${formatMoney(preMoney)}`);
  const offer: FundingOffer = { id: ctx.id('o'), investor: angels.name, kind: 'angel', amount, preMoney, rate: null, months: null, conditions, expiresDay: s.clock.day + OFFER_DAYS.angel, status: 'pending' };
  offerReady(s, ctx, offer, `${angels.name} proposent ${formatMoney(amount)} pour ${(stake * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} % du capital`);
}

/** end of day: answers of requests that are ready, offers that expire, cash alert */
export function fundingDay(s: GameState, ctx: Ctx): void {
  const c = s.company;
  const today = s.clock.day;
  const ready = c.requests.filter((r) => r.readyDay <= today);
  c.requests = c.requests.filter((r) => r.readyDay > today);
  for (const r of ready) (r.kind === 'loan' ? answerLoan : answerAngels)(s, ctx, r);
  for (const o of c.offers) {
    if (o.status === 'pending' && o.expiresDay < today) {
      o.status = 'expired';
      ctx.notify(`L’offre de ${o.investor} a expiré`, 'money', { tab: 'finances', id: `offer:${o.id}` });
    }
  }
  if (c.cash < 0 && !s.notices.some((n) => n.kind === 'money' && n.text.startsWith('Trésorerie négative') && today - n.day < 30)) {
    ctx.notify(`Trésorerie négative (${formatMoney(c.cash)}) : trouve de l’argent avant la clôture du mois, sinon c’est la faillite au mois suivant`, 'money', { tab: 'finances', id: 'funding' }, { level: 'act', key: 'cash' });
  }
}

/** accepts a pending offer: money in, loan or new shares */
export function acceptOffer(s: GameState, ctx: Ctx, offer: FundingOffer): void {
  const c = s.company;
  offer.status = 'accepted';
  if (offer.kind === 'loan') {
    const rate = offer.rate ?? 0.07;
    const months = offer.months ?? 48;
    c.loans.push({ id: ctx.id('l'), lender: offer.investor, principal: offer.amount, remaining: offer.amount, rate, monthly: Math.round(loanMonthly(offer.amount, rate, months) * 100) / 100, startDay: s.clock.day, months });
    ctx.book('loanIn', offer.amount);
    ctx.log(`Prêt de ${formatMoney(offer.amount)} accordé par ${offer.investor}`, 'money');
    return;
  }
  const pre = offer.preMoney ?? offer.amount * 4;
  const shares = Math.round((totalShares(s) * offer.amount) / pre);
  const def = ctx.data.investors.find((i) => i.name === offer.investor);
  const id = def?.id ?? `inv-${offer.investor}`;
  const holder = c.capTable.find((h) => h.id === id);
  if (holder) holder.shares += shares;
  else c.capTable.push({ id, name: offer.investor, kind: 'angel', shares });
  c.lastPostMoney = pre + offer.amount;
  ctx.book('equity', offer.amount);
  s.founder.reputation = Math.min(100, s.founder.reputation + 3);
  ctx.log(`Levée de ${formatMoney(offer.amount)} auprès de ${offer.investor} (valorisation ${formatMoney(pre)} avant l’argent)`, 'milestone');
}

/** founder's personal money into the company; new shares at the current valuation when there are other shareholders */
export function founderInvest(s: GameState, ctx: Ctx, amount: number, valuationNow: number): void {
  const c = s.company;
  if (c.capTable.length > 1) {
    const shares = Math.round((totalShares(s) * amount) / Math.max(valuationNow, amount));
    const f = c.capTable.find((h) => h.id === FOUNDER_ID);
    if (f) f.shares += shares;
  }
  s.founder.cash -= amount;
  ctx.book('equity', amount);
  ctx.log(`Apport personnel de ${formatMoney(amount)}`, 'money');
}

// ——— shares (also used by the ambition system: funds, acquisitions paid in shares, stock market) ———

/** creates `shares` new shares for a shareholder (added to its line when it already holds some) */
export function issueShares(s: GameState, holder: Omit<Shareholder, 'shares'>, shares: number): void {
  const n = Math.max(0, Math.round(shares));
  const line = s.company.capTable.find((h) => h.id === holder.id);
  if (line) line.shares += n;
  else s.company.capTable.push({ ...holder, shares: n });
}

/** sells new shares for money at a valuation before the money: shares issued, cash in (equity), post-money kept */
export function sellNewShares(s: GameState, ctx: Ctx, holder: Omit<Shareholder, 'shares'>, amount: number, preMoney: number): number {
  const shares = Math.round((totalShares(s) * amount) / Math.max(1, preMoney));
  issueShares(s, holder, shares);
  s.company.lastPostMoney = preMoney + amount;
  ctx.book('equity', amount);
  return shares;
}

/** moves shares from one shareholder to another (sale on the market, penalty...); returns the shares moved */
export function transferShares(s: GameState, fromId: string, to: Omit<Shareholder, 'shares'>, shares: number): number {
  const from = s.company.capTable.find((h) => h.id === fromId);
  if (!from) return 0;
  const n = Math.max(0, Math.min(from.shares, Math.round(shares)));
  from.shares -= n;
  issueShares(s, to, n);
  return n;
}
