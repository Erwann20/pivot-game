// Month close (recurring costs, loans, snapshot), bankruptcy, liquidation and restart.
import type { Ctx } from '../../core/ctx';
import type { Company, GameState, Ledger, Person } from '../../core/types';
import { FOUNDER_ID, formatMoney, formatMonth, monthIndex } from '../../core/util';
import { monthlyMarketing, monthlyServerCost } from '../products';
import { freshAmbition } from '../ambition/state';
import { fortune, ledgerCosts, ledgerRevenue, outstandingDebt, paidFraction, rentOf, runwayMonths } from './selectors';

/** share of the remaining loans the founder pays from his own money when the company is liquidated (personal guarantee) */
export const GUARANTEE_SHARE = 0.5;
/** reputation lost with a bankruptcy */
export const BANKRUPTCY_REPUTATION = 15;

/** pays a person leaving during the month for the days worked (salaries line) */
export function payLeaver(s: GameState, ctx: Ctx, p: Person): void {
  const amount = Math.round(p.salary * paidFraction(p, s.company.current.month, s.clock.day));
  if (amount > 0) ctx.book('salaries', amount);
}

/** books the recurring costs of the running month: salaries (founder's goes to his personal cash), rent, servers, marketing, loans */
export function bookMonthlyCosts(s: GameState, ctx: Ctx): void {
  const { data } = ctx;
  const c = s.company;
  const month = c.current.month;
  let salaries = 0;
  for (const p of s.people) {
    const pay = Math.round(p.salary * paidFraction(p, month));
    salaries += pay;
    if (p.founder) s.founder.cash += pay;
  }
  if (salaries > 0) ctx.book('salaries', salaries);
  const rent = Math.round(rentOf(s, data));
  if (rent > 0) ctx.book('rent', rent);
  const servers = Math.round(monthlyServerCost(s, data));
  if (servers > 0) ctx.book('servers', servers);
  const marketing = Math.round(monthlyMarketing(s, data));
  if (marketing > 0) ctx.book('marketing', marketing);
  // loans: monthly payment = interest on what is left + principal
  for (const loan of [...c.loans]) {
    const interest = Math.round(loan.remaining * (loan.rate / 12) * 100) / 100;
    const principal = Math.min(loan.remaining, Math.max(0, loan.monthly - interest));
    if (interest > 0) ctx.book('interest', interest);
    if (principal > 0) ctx.book('loanRepay', principal);
    loan.remaining = Math.max(0, loan.remaining - principal);
    if (loan.remaining < 0.5) {
      c.loans = c.loans.filter((l) => l.id !== loan.id);
      ctx.notify(`Prêt de ${loan.lender} remboursé`, 'money', { tab: 'finances' }, { fact: 'loan' });
      ctx.log(`Fin du prêt de ${formatMoney(loan.principal)} auprès de ${loan.lender}`, 'money');
    }
  }
}

/** closes the running month and opens the next one; pushes the month's snapshot */
export function closeLedger(s: GameState, ctx: Ctx): Ledger {
  const c = s.company;
  const closed = c.current;
  c.months.push(closed);
  c.current = { month: closed.month + 1, lines: {} };
  s.history.push({
    month: closed.month,
    cash: c.cash,
    fortune: fortune(s, ctx.data),
    users: s.products.reduce((a, p) => a + (p.stage === 'closed' ? 0 : p.users), 0),
    revenue: ledgerRevenue(closed),
    costs: ledgerCosts(closed),
    headcount: s.people.filter((p) => p.hiredDay <= s.clock.day).length,
  });
  return closed;
}

// ——— corporate tax ———

/** reduced rate of the small companies, up to this profit (France, from 2002) */
export const TAX_SMALL = { upTo: 38_120, rate: 0.15 };

/** normal rate of the corporate tax by year */
export function taxRate(year: number): number {
  return year < 2020 ? 0.333 : year < 2022 ? 0.28 : 0.25;
}

/** tax on a year's taxable profit, € */
export function taxOn(profit: number, year: number): number {
  if (profit <= 0) return 0;
  const small = Math.min(profit, TAX_SMALL.upTo);
  return Math.round(small * TAX_SMALL.rate + (profit - small) * taxRate(year));
}

/** profit of each closed calendar year before tax, and what is taxable once the past losses are carried forward */
export function taxableYears(s: GameState): { year: number; profit: number; taxable: number; carried: number }[] {
  const byYear = new Map<number, number>();
  for (const l of s.company.months) {
    const y = 2000 + Math.floor(l.month / 12);
    byYear.set(y, (byYear.get(y) ?? 0) + ledgerRevenue(l) - ledgerCosts(l) + (l.lines.tax ?? 0));
  }
  const out: { year: number; profit: number; taxable: number; carried: number }[] = [];
  let carry = 0;
  for (const [year, profit] of [...byYear.entries()].sort((a, b) => a[0] - b[0])) {
    const base = profit - carry;
    carry = base < 0 ? -base : 0;
    out.push({ year, profit, taxable: Math.max(0, base), carried: carry });
  }
  return out;
}

/** first year whose profit is taxed (paid in May 2003): the first years of a young company stay untaxed, as with the
 *  French « jeune entreprise innovante » status, and the early game is left as it was */
export const FIRST_TAXED_YEAR = 2002;

/** on the 1st of May: the corporate tax on last year's profit, past losses deducted (at most the cash there is) */
export function payCorporateTax(s: GameState, ctx: Ctx): void {
  const month = s.company.current.month;
  if (month % 12 !== 3) return;
  const year = 2000 + Math.floor(month / 12) - 1;
  if (year < FIRST_TAXED_YEAR) return;
  const row = taxableYears(s).find((x) => x.year === year);
  // a year only partly lived by this company (founded during it) counts as well; a year not closed yet does not
  if (!row || row.taxable <= 0) return;
  const tax = Math.min(taxOn(row.taxable, year), Math.max(0, Math.round(s.company.cash)));
  if (tax <= 0) return;
  ctx.book('tax', tax);
  ctx.notify(`Impôt sur les sociétés pour ${year} : ${formatMoney(tax)} sur ${formatMoney(row.taxable)} de bénéfice imposable.`, 'money', { tab: 'finances' });
}

/** the month close (first thing on the 1st): costs, closing, cash alerts, bankruptcy */
export function closeMonth(s: GameState, ctx: Ctx): void {
  if (s.status !== 'playing') return;
  bookMonthlyCosts(s, ctx);
  payCorporateTax(s, ctx);
  const c = s.company;
  c.negativeMonths = c.cash < 0 ? c.negativeMonths + 1 : 0;
  // the month's summary (sales, costs, the company's cash) is written by the messages system once every system closed
  const closed = closeLedger(s, ctx);
  if (c.negativeMonths >= 2) {
    goBankrupt(s, ctx);
    return;
  }
  if (c.negativeMonths === 1) {
    ctx.notify(`Trésorerie négative à la clôture de ${formatMonth(closed.month)} (${formatMoney(c.cash)}) : si elle l’est encore à la prochaine clôture, c’est la faillite`, 'money', { tab: 'finances', id: 'funding' }, { level: 'act', key: 'cash' });
    return;
  }
  const runway = runwayMonths(s, ctx.data);
  if (runway < 3) ctx.notify(`Il reste moins de ${Math.max(1, Math.ceil(runway))} mois de trésorerie au rythme actuel`, 'money', { tab: 'finances', id: 'funding' }, { level: 'act', key: 'cash', every: 60 });
}

/** two closes in a row with negative cash: liquidation (normal) or end of the game (hard) */
export function goBankrupt(s: GameState, ctx: Ctx): void {
  const c = s.company;
  const debt = outstandingDebt(s);
  const guarantee = Math.min(Math.max(0, s.founder.cash), Math.round(debt * GUARANTEE_SHARE));
  if (guarantee > 0) s.founder.cash -= guarantee;
  c.loans = [];
  c.offers = c.offers.map((o) => (o.status === 'pending' ? { ...o, status: 'expired' as const } : o));
  c.requests = [];
  s.founder.bankruptcies++;
  s.founder.reputation = Math.max(0, s.founder.reputation - BANKRUPTCY_REPUTATION);
  const caution = guarantee > 0 ? ` Ta caution personnelle te coûte ${formatMoney(guarantee)}.` : '';
  if (s.difficulty === 'hard') {
    s.status = 'over';
    ctx.notify(`Faillite de ${c.name} : la partie est terminée.${caution}`, 'money', { tab: 'moi' });
    ctx.log(`Faillite de ${c.name} : fin de la partie`, 'milestone');
  } else {
    s.status = 'bankrupt';
    ctx.notify(`Faillite de ${c.name} : la société est liquidée. Tu gardes ton argent personnel (${formatMoney(s.founder.cash)}).${caution}`, 'money', { tab: 'moi' });
    ctx.log(`Faillite et liquidation de ${c.name}`, 'milestone');
  }
}

/** a fresh company owned 100 % by the founder, in the garage */
export function newCompany(name: string, day: number): Company {
  return {
    name,
    foundedDay: day,
    cash: 0,
    office: 'garage',
    capTable: [{ id: FOUNDER_ID, name: '', kind: 'founder', shares: 1_000_000 }],
    loans: [],
    offers: [],
    requests: [],
    months: [],
    current: { month: monthIndex(day), lines: {} },
    lastPostMoney: null,
    negativeMonths: 0,
  };
}

/** a new company with part of the personal money: after a bankruptcy (normal difficulty) or after the sale of the
 *  company. Keeps the era, the founder (his money, reputation, way of life, investments, stakes, track record) and the
 *  world; everything that belonged to the old company goes with it: products, team and teams, heads, offices and
 *  decoration, servers and sites, funds and board, stock market, subsidiaries, foreign offices, projects, crises, the
 *  ambition stage, and the messages that asked for a decision about it. */
export function restartCompany(s: GameState, ctx: Ctx, companyName: string, investment: number): void {
  const company = newCompany(companyName, s.clock.day);
  company.capTable[0].name = s.founder.name;
  s.company = company;
  s.founder.cash -= investment;
  const f = s.people.find((p) => p.founder);
  const org = { teamId: undefined, lead: undefined, reportsTo: undefined, title: undefined, raiseAsk: undefined, output: undefined, lastOutput: undefined };
  s.people = f ? [{ ...f, ...org, desk: 0, salary: 0, task: null, energy: 100, morale: 75, hiredDay: s.clock.day }] : [];
  s.candidates = [];
  s.jobs = [];
  s.products = [];
  s.event = null;
  delete s.org;
  delete s.infra;
  delete s.ecosystem;
  delete s.crises;
  delete s.decor;
  delete s.teamReport;
  delete s.salesPush;
  s.digest = { month: monthIndex(s.clock.day), facts: {}, team: s.people.length, users: 0 };
  // the ambition starts again from the garage (the objectives done stay in the career's memory)
  s.ambition = { ...freshAmbition(s), past: s.ambition?.past ?? [] };
  // messages about the old company: what asked for a decision goes, the rest is marked read
  s.notices = s.notices.filter((n) => n.level !== 'act').map((n) => ({ ...n, read: true }));
  s.status = 'playing';
  ctx.book('equity', investment);
  ctx.notify(`${companyName} est créée avec ${formatMoney(investment)} d’apport`, 'money', { tab: 'finances' });
  ctx.log(`Création de ${companyName} avec ${formatMoney(investment)} d’apport`, 'milestone');
}
