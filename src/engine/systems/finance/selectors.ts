// Read-only views on the company's money: recurring costs, runway, valuation, founder's share and fortune.
// Also used by the team system (morale reads the runway) and by the interface.
import type { GameData, GameState, Ledger, Person } from '../../core/types';
import { dateToDay, FOUNDER_ID, monthIndex, yearOf } from '../../core/util';
import { officeOf } from '../team/rules';
import { monthlyMarketing, monthlyServerCost } from '../products';
import { founderLoan, personalAssets } from '../wealth';
import { placedCash } from '../ambition/perks';

/** ledger lines that are cash movements, not income or costs */
export const NON_PNL = new Set(['revenue', 'equity', 'loanIn', 'loanRepay',
  /** ambition system: companies bought (or sold back, negative), an investment rather than a cost */
  'acquisitions',
  /** products system (resale.ts): a product sold to a buyer, an exceptional income rather than revenue */
  'productSale',
  /** ambition system (payouts.ts): money handed to the shareholders, shares bought back, money placed (negative when
   *  it comes back) */
  'dividends', 'buyback', 'treasury']);

export function ledgerRevenue(l: Ledger): number {
  return l.lines.revenue ?? 0;
}

/** operating costs of a month (everything but revenue, equity, loans in and loan repayments) */
export function ledgerCosts(l: Ledger): number {
  return Object.entries(l.lines).reduce((a, [k, v]) => a + (NON_PNL.has(k) ? 0 : v), 0);
}

/** result of a month: revenue - costs */
export function ledgerResult(l: Ledger): number {
  return ledgerRevenue(l) - ledgerCosts(l);
}

/** first day and length of a month index */
export function monthBounds(month: number): { start: number; days: number } {
  const y = 2000 + Math.floor(month / 12);
  const m = ((month % 12) + 12) % 12;
  const start = dateToDay(y, m + 1, 1);
  const next = m === 11 ? dateToDay(y + 1, 1, 1) : dateToDay(y, m + 2, 1);
  return { start, days: next - start };
}

/** share 0..1 of a month (index) a person is paid for: from arrival (or the 1st) to `untilDay` excluded (default: end of month) */
export function paidFraction(p: Person, month: number, untilDay?: number): number {
  const { start, days } = monthBounds(month);
  const from = Math.max(start, p.hiredDay);
  const to = Math.min(start + days, untilDay ?? start + days);
  return Math.max(0, to - from) / days;
}

/** monthly rent of the current office, with the country's and region's indexes */
export function rentOf(s: GameState, data: GameData, officeId = s.company.office): number {
  const office = data.offices.find((o) => o.id === officeId) ?? officeOf(s, data);
  return office.rent * localCostIndex(s, data, 'rent');
}

/** multiplier of local costs: country index (salaries or rents) x region cost index */
export function localCostIndex(s: GameState, data: GameData, kind: 'salary' | 'rent'): number {
  const country = data.countries.find((c) => c.id === s.country) ?? data.countries[0];
  const region = country.regions.find((r) => r.id === s.region);
  return (kind === 'salary' ? country.salaryIndex : country.rentIndex) * (region?.costIndex ?? 1);
}

/** monthly payroll at the current pace, founder's salary and people hired but not yet arrived included */
export function monthlyPayroll(s: GameState): number {
  return s.people.reduce((a, p) => a + p.salary, 0);
}

export function monthlyLoanPayments(s: GameState): number {
  return s.company.loans.reduce((a, l) => a + Math.min(l.monthly, l.remaining * (1 + l.rate / 12)), 0);
}

/** recurring costs of a month at the current pace (salaries, rent, servers, marketing, loans), € */
export function monthlyCosts(s: GameState, data: GameData): number {
  return monthlyPayroll(s) + rentOf(s, data) + monthlyServerCost(s, data) + monthlyMarketing(s, data) + monthlyLoanPayments(s);
}

/** revenue of a month at the current pace: the last closed month, or the running month projected when none is closed */
export function monthlyRevenue(s: GameState): number {
  const last = s.company.months[s.company.months.length - 1];
  if (last) return ledgerRevenue(last);
  const { start, days } = monthBounds(s.company.current.month);
  const elapsed = Math.max(1, s.clock.day - start);
  return ledgerRevenue(s.company.current) * (days / elapsed);
}

/** months before the cash runs out at the current pace; Infinity when the company earns money */
export function runwayMonths(s: GameState, data: GameData): number {
  const burn = monthlyCosts(s, data) - monthlyRevenue(s);
  if (burn <= 0) return Infinity;
  return Math.max(0, s.company.cash) / burn;
}

/** share of the company the founder owns, 0..1 */
export function founderShare(s: GameState): number {
  const total = s.company.capTable.reduce((a, h) => a + h.shares, 0);
  return total ? (s.company.capTable.find((h) => h.id === FOUNDER_ID)?.shares ?? 0) / total : 0;
}

export function totalShares(s: GameState): number {
  return s.company.capTable.reduce((a, h) => a + h.shares, 0);
}

export function outstandingDebt(s: GameState): number {
  return s.company.loans.reduce((a, l) => a + l.remaining, 0);
}

/** day of the Nasdaq peak: from there on investors turn cold */
export const CRASH_DAY = dateToDay(2000, 3, 10);

/** multiple of annual revenue a buyer or investor pays for a web company, by era */
export function revenueMultiple(day: number): number {
  const y = yearOf(day);
  if (day < CRASH_DAY) return 10;
  if (y < 2001) return 3;
  if (y < 2003) return 2;
  if (y < 2004) return 2.5;
  return Math.min(5, 3 + (y - 2004) * 0.5);
}

/** monthly revenue growth over the last 3 closed months (0.1 = +10 % a month), 0 without history */
export function revenueGrowth(s: GameState): number {
  const m = s.company.months;
  if (m.length < 4) return 0;
  const now = ledgerRevenue(m[m.length - 1]);
  const before = ledgerRevenue(m[m.length - 4]);
  if (before <= 0) return now > 0 ? 0.3 : 0;
  return Math.pow(now / before, 1 / 3) - 1;
}

/** estimated value of the company, €: revenue multiple of the era (boosted by growth) plus net cash,
 *  at least the last round's post-money while the company is healthy, never below its net cash */
export function valuation(s: GameState, _data: GameData): number {
  if (s.status !== 'playing') return 0;
  // ambition system: a listed company is worth its market capitalisation
  const ipo = s.ambition?.ipo;
  if (ipo?.status === 'listed') return Math.max(0, ipo.price * totalShares(s));
  const c = s.company;
  // wealth system: the founder's current account is a debt of the company too (it is counted in his fortune);
  // ambition system: money placed is still the company's (payouts.ts)
  const netCash = c.cash + placedCash(s) - outstandingDebt(s) - founderLoan(s);
  const growth = Math.max(-0.3, Math.min(1.5, revenueGrowth(s) * 10));
  // ambition system: the company's course (specialist leader, diversified group) moves the multiple
  const ops = monthlyRevenue(s) * 12 * revenueMultiple(s.clock.day) * (1 + growth) * (s.ambition?.valueMul ?? 1);
  const healthy = c.cash >= 0 && c.negativeMonths === 0;
  const floor = healthy && c.lastPostMoney ? c.lastPostMoney : 0;
  return Math.max(0, ops + Math.max(0, netCash), floor, netCash);
}

/** founder's fortune: personal cash + value of the shares + personal assets (wealth system: investments, stakes,
 *  home and car, current account lent to the company) */
export function fortune(s: GameState, data: GameData): number {
  return s.founder.cash + founderShare(s) * valuation(s, data) + personalAssets(s, data);
}

/** month index of today */
export function currentMonth(s: GameState): number {
  return monthIndex(s.clock.day);
}
