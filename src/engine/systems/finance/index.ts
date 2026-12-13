// Company finances: month close and recurring costs, loans, business angels, cap table, valuation,
// founder's fortune, bankruptcy and restart.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type CommandResult, type FinanceCommand } from '../../core/commands';
import type { FundingRequest, GameState } from '../../core/types';
import { formatDay, formatMoney } from '../../core/util';
import { closeMonth, restartCompany } from './close';
import { acceptOffer, EARLY_REPAY_FEE, founderInvest, fundingDay, investorOf } from './funding';
import { valuation } from './selectors';

export {
  founderShare,
  fortune,
  ledgerCosts,
  ledgerResult,
  ledgerRevenue,
  monthlyCosts,
  monthlyPayroll,
  monthlyRevenue,
  outstandingDebt,
  rentOf,
  revenueMultiple,
  runwayMonths,
  valuation,
} from './selectors';
export { payLeaver, GUARANTEE_SHARE } from './close';
export { angelView, availableInvestors, bankCapacity, creditClimate, investorClimate, investorOf, loanMonthly, loanRate, type AngelView } from './funding';
export { issueShares, sellNewShares, transferShares } from './funding';

/** monthly salary the founder may pay himself at most */
export const MAX_FOUNDER_SALARY = 20000;
/** bank loans last 3 to 5 years */
export const LOAN_MONTHS: [number, number] = [36, 60];

export const financeSystem: System = {
  id: 'finance',
  day(s, ctx) {
    if (s.status === 'playing') fundingDay(s, ctx);
  },
  month(s, ctx) {
    closeMonth(s, ctx);
  },
};

function pending(s: GameState, kind: FundingRequest['kind']): FundingRequest | undefined {
  return s.company.requests.find((r) => r.kind === kind);
}

export function handleFinanceCommand(s: GameState, ctx: Ctx, cmd: FinanceCommand): CommandResult {
  const { data, rng } = ctx;
  const c = s.company;
  const today = s.clock.day;
  switch (cmd.type) {
    case 'finance/invest': {
      if (!(cmd.amount > 0) || !Number.isFinite(cmd.amount)) return fail('Indique un montant.');
      if (cmd.amount > s.founder.cash) return fail(`Tu n’as que ${formatMoney(s.founder.cash)} d’argent personnel.`);
      founderInvest(s, ctx, Math.round(cmd.amount), valuation(s, data));
      return ok();
    }

    case 'finance/requestLoan': {
      const bank = investorOf(s, data, 'bank');
      if (pending(s, 'loan')) return fail(`${bank.name} étudie déjà une demande.`);
      if (!(cmd.amount >= bank.ticket[0] && cmd.amount <= bank.ticket[1])) return fail(`${bank.name} prête entre ${formatMoney(bank.ticket[0])} et ${formatMoney(bank.ticket[1])}.`);
      if (!(cmd.months >= LOAN_MONTHS[0] && cmd.months <= LOAN_MONTHS[1])) return fail('La banque prête sur 3 à 5 ans (36 à 60 mois).');
      const wait = rng.int(3, 6) + (c.months.length && c.months[c.months.length - 1].lines.revenue ? 0 : 2);
      const req: FundingRequest = { id: ctx.id('r'), kind: 'loan', amount: Math.round(cmd.amount), preMoney: null, startedDay: today, readyDay: today + wait, months: Math.round(cmd.months) };
      c.requests.push(req);
      ctx.log(`Demande de prêt de ${formatMoney(req.amount)} à ${bank.name}, réponse vers le ${formatDay(req.readyDay)}`, 'money');
      return ok(req.id);
    }

    case 'finance/requestAngels': {
      const angels = investorOf(s, data, 'angel');
      if (pending(s, 'angel')) return fail(`${angels.name} étudient déjà ton dossier.`);
      if (!(cmd.amount >= angels.ticket[0] && cmd.amount <= angels.ticket[1])) return fail(`${angels.name} investissent entre ${formatMoney(angels.ticket[0])} et ${formatMoney(angels.ticket[1])}.`);
      if (!(cmd.preMoney >= 50000) || !Number.isFinite(cmd.preMoney)) return fail('Indique une valorisation d’au moins 50 000 € avant l’argent.');
      const req: FundingRequest = { id: ctx.id('r'), kind: 'angel', amount: Math.round(cmd.amount), preMoney: Math.round(cmd.preMoney), startedDay: today, readyDay: today + rng.int(21, 42) };
      c.requests.push(req);
      ctx.log(`Dossier envoyé à ${angels.name} : ${formatMoney(req.amount)} demandés, réponse dans 3 à 6 semaines`, 'money');
      return ok(req.id);
    }

    case 'finance/acceptOffer': {
      const o = c.offers.find((x) => x.id === cmd.offerId);
      if (!o) return fail('Cette offre n’existe pas.');
      if (o.status !== 'pending' || o.expiresDay < today) return fail('Cette offre n’est plus valable.');
      acceptOffer(s, ctx, o);
      return ok(o.id);
    }

    case 'finance/rejectOffer': {
      const o = c.offers.find((x) => x.id === cmd.offerId);
      if (!o) return fail('Cette offre n’existe pas.');
      if (o.status !== 'pending') return fail('Cette offre n’est plus valable.');
      o.status = 'rejected';
      ctx.log(`Offre de ${o.investor} refusée`, 'money');
      return ok(o.id);
    }

    case 'finance/repayLoan': {
      const loan = c.loans.find((l) => l.id === cmd.loanId);
      if (!loan) return fail('Ce prêt n’existe pas.');
      const fee = Math.round(loan.remaining * EARLY_REPAY_FEE);
      const total = loan.remaining + fee;
      if (c.cash < total) return fail(`Il faut ${formatMoney(total)} de trésorerie pour solder ce prêt (dont ${formatMoney(fee)} de pénalité).`);
      ctx.book('loanRepay', loan.remaining);
      if (fee > 0) ctx.book('interest', fee);
      c.loans = c.loans.filter((l) => l.id !== loan.id);
      ctx.log(`Prêt de ${loan.lender} remboursé par anticipation (${formatMoney(total)})`, 'money');
      return ok(loan.id);
    }

    case 'finance/setFounderSalary': {
      if (!(cmd.amount >= 0 && cmd.amount <= MAX_FOUNDER_SALARY)) return fail(`Ton salaire doit être entre 0 et ${formatMoney(MAX_FOUNDER_SALARY)} par mois.`);
      const f = s.people.find((p) => p.founder);
      if (!f) return fail('Fondateur introuvable.');
      f.salary = Math.round(cmd.amount);
      ctx.log(`Ton salaire passe à ${formatMoney(f.salary)} par mois`, 'money');
      return ok(f.id);
    }

    case 'finance/restart': {
      // after a sale (chosen or imposed by the board) in any difficulty; after a bankruptcy in normal difficulty only
      if (s.status !== 'bankrupt' && s.status !== 'sold') return fail(s.status === 'over' ? 'La partie est terminée.' : 'Ta société est toujours en activité.');
      if (s.status === 'bankrupt' && s.difficulty !== 'normal') return fail('En mode Difficile, la faillite termine la partie.');
      const name = cmd.companyName.trim();
      if (!name) return fail('Donne un nom à ta nouvelle société.');
      if (s.founder.cash <= 0) return fail('Il ne te reste plus d’argent personnel pour relancer une société.');
      if (!(cmd.investment > 0) || cmd.investment > s.founder.cash) return fail(`Ton apport doit être entre 1 € et ${formatMoney(s.founder.cash)}.`);
      if (name.toLowerCase() === s.company.name.toLowerCase() && s.status === 'sold') return fail(`${s.company.name} appartient maintenant à son acheteur : choisis un autre nom.`);
      restartCompany(s, ctx, name, Math.round(cmd.investment));
      return ok();
    }
  }
}
