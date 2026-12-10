// Month close (recurring costs, loans, snapshot), bankruptcy, liquidation and restart.
import type { Ctx } from '../../core/ctx';
import type { Company, GameState, Ledger, Person } from '../../core/types';
import { FOUNDER_ID, formatMoney, formatMonth, monthIndex } from '../../core/util';
import { monthlyMarketing, monthlyServerCost } from '../products';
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
      ctx.notify(`Prêt de ${loan.lender} remboursé`, 'money', { tab: 'finances' });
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

/** the month close (first thing on the 1st): costs, closing, cash alerts, bankruptcy */
export function closeMonth(s: GameState, ctx: Ctx): void {
  if (s.status !== 'playing') return;
  bookMonthlyCosts(s, ctx);
  const c = s.company;
  c.negativeMonths = c.cash < 0 ? c.negativeMonths + 1 : 0;
  const closed = closeLedger(s, ctx);
  // monthly summary once the company sells: makes it plain that sales go to the company's cash, not to the founder
  const revenue = ledgerRevenue(closed);
  if (revenue > 0 && c.negativeMonths < 2) {
    const costs = ledgerCosts(closed);
    ctx.notify(`Bilan de ${formatMonth(closed.month)} : ${formatMoney(revenue)} de ventes, ${formatMoney(costs)} de dépenses. Trésorerie de ${c.name} : ${formatMoney(c.cash)}`, 'money', { tab: 'finances' });
  }
  if (c.negativeMonths >= 2) {
    goBankrupt(s, ctx);
    return;
  }
  if (c.negativeMonths === 1) {
    ctx.notify(`Trésorerie négative à la clôture de ${formatMonth(closed.month)} (${formatMoney(c.cash)}) : si elle l’est encore à la prochaine clôture, c’est la faillite`, 'money', { tab: 'finances', id: 'funding' });
    return;
  }
  const runway = runwayMonths(s, ctx.data);
  if (runway < 3) ctx.notify(`Il reste moins de ${Math.max(1, Math.ceil(runway))} mois de trésorerie au rythme actuel`, 'money', { tab: 'finances', id: 'funding' });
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

/** normal difficulty, after a bankruptcy: a new company with part of the personal money; keeps the era, the founder and his money */
export function restartCompany(s: GameState, ctx: Ctx, companyName: string, investment: number): void {
  const company = newCompany(companyName, s.clock.day);
  company.capTable[0].name = s.founder.name;
  s.company = company;
  s.founder.cash -= investment;
  const f = s.people.find((p) => p.founder);
  s.people = f ? [{ ...f, desk: 0, salary: 0, task: null, energy: 100, morale: 75, hiredDay: s.clock.day }] : [];
  s.candidates = [];
  s.jobs = [];
  s.products = [];
  s.status = 'playing';
  ctx.book('equity', investment);
  ctx.notify(`${companyName} est créée avec ${formatMoney(investment)} d’apport`, 'money', { tab: 'finances' });
  ctx.log(`Création de ${companyName} avec ${formatMoney(investment)} d’apport`, 'milestone');
}
