// The founder's personal wealth: way of life (home, car, pleasures, trips), investments by era (savings account, stocks, real
// estate, crypto from 2009) with the crashes of history, business angel stakes in fictional start-ups, the current
// account lent to the company, philanthropy. The personal money is GameState.founder.cash: it never goes through
// ctx.book (only the company's side of a loan to the company does).
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type Command, type CommandResult } from '../../core/commands';
import type { WealthCommand } from '../../core/wealthTypes';
import type { GameData, GameState } from '../../core/types';
import { formatMoney, yearOf } from '../../core/util';
import { readWealth, wealthOf } from './state';
import { loanValue, partsTotal, wealthParts } from './value';
import { buyLuxury, energyOf, lifestyleMonth, moraleOf, sellLuxury, setCar, setHome, takeTrip } from './lifestyle';
import { divest, drawCryptoCurve, invest, investMonth } from './invest';
import { angelsDay, investPitch, passPitch, pitchesMonth } from './angels';
import { foundationMonth, give, giveFoundation } from './giving';

export * from './data';
export * from './state';
export * from './value';
export { criticism, EXCESS_SHARE, HOME_BUY_FEE, HOME_SELL_FEE, homeMoveCost, lifestyleCost, lifestyleOpen, lifestyleStatus, LUXURY_CAP, LUXURY_SELL_FEE, luxuryEffects, tripStrength, TRIP_GLOW_DAYS } from './lifestyle';
export { assetMin, drawCryptoCurve, savingsRate } from './invest';
export { MAX_PITCHES, PITCH_FROM } from './angels';
export { FOUNDATION_BONUS, giftReputation } from './giving';

export const wealthSystem: System = {
  id: 'wealth',
  start(s) {
    wealthOf(s);
  },
  day(s, ctx) {
    if (s.status !== 'playing') return;
    const w = wealthOf(s);
    // a new company after a bankruptcy: the current account in the old one is lost
    if (w.loan > 0 && w.loanCompany !== s.company.foundedDay) {
      ctx.log(`Ton compte courant de ${formatMoney(w.loan)} est perdu avec ton ancienne société`, 'money');
      w.loan = 0;
      w.loanCompany = s.company.foundedDay;
    }
    // crypto opens in 2009 with this game's own curve
    if (!w.crypto && yearOf(s.clock.day) >= 2009) w.crypto = drawCryptoCurve(ctx.rng);
    angelsDay(s, ctx, w);
  },
  month(s, ctx) {
    if (s.status !== 'playing') return;
    const w = wealthOf(s);
    w.last = { spent: Math.round(w.month.spent), income: Math.round(w.month.income) };
    w.month = { spent: 0, income: 0 };
    investMonth(s, ctx, w);
    lifestyleMonth(s, ctx, w);
    foundationMonth(s, w);
    pitchesMonth(s, ctx, w);
  },
};

export function isWealthCommand(cmd: Command): cmd is WealthCommand {
  return cmd.type.startsWith('wealth/');
}

const result = (why: string | null): CommandResult => (why ? fail(why) : ok());

export function handleWealthCommand(s: GameState, ctx: Ctx, cmd: WealthCommand): CommandResult {
  const w = wealthOf(s);
  switch (cmd.type) {
    case 'wealth/setHome':
      return result(setHome(s, ctx, w, cmd.homeId));
    case 'wealth/setCar':
      return result(setCar(s, ctx, w, cmd.carId));
    case 'wealth/buyLuxury':
      return result(buyLuxury(s, ctx, w, cmd.itemId));
    case 'wealth/sellLuxury':
      return result(sellLuxury(s, ctx, w, cmd.itemId));
    case 'wealth/trip':
      return result(takeTrip(s, ctx, w, cmd.tripId));
    case 'wealth/invest':
      return result(invest(s, ctx, w, cmd.asset, cmd.amount));
    case 'wealth/divest':
      return result(divest(s, ctx, w, cmd.asset, cmd.amount));
    case 'wealth/angel':
      return result(investPitch(s, ctx, w, cmd.pitchId));
    case 'wealth/passPitch':
      return result(passPitch(s, ctx, w, cmd.pitchId));
    case 'wealth/lend': {
      if (s.status !== 'playing') return fail('Ta société n’est plus en activité.');
      const amount = Math.round(cmd.amount);
      if (!(amount > 0)) return fail('Indique un montant.');
      if (amount > s.founder.cash) return fail(`Tu n’as que ${formatMoney(s.founder.cash)} d’argent perso.`);
      if (w.loanCompany !== s.company.foundedDay) {
        w.loan = 0;
        w.loanCompany = s.company.foundedDay;
      }
      s.founder.cash -= amount;
      w.loan += amount;
      ctx.book('loanIn', amount);
      ctx.log(`Tu prêtes ${formatMoney(amount)} à ${s.company.name} (compte courant)`, 'money');
      return ok();
    }
    case 'wealth/recall': {
      if (s.status !== 'playing') return fail('Ta société n’est plus en activité.');
      const owed = loanValue(s, w);
      const amount = Math.round(Math.min(cmd.amount, owed));
      if (owed <= 0) return fail(`${s.company.name} ne te doit rien.`);
      if (!(amount > 0)) return fail('Indique un montant.');
      if (amount > s.company.cash) return fail(`${s.company.name} n’a que ${formatMoney(s.company.cash)} de trésorerie.`);
      w.loan -= amount;
      s.founder.cash += amount;
      ctx.book('loanRepay', amount);
      ctx.log(`${s.company.name} te rembourse ${formatMoney(amount)} de ton compte courant`, 'money');
      return ok();
    }
    case 'wealth/give':
      return result(give(s, ctx, w, cmd.cause, cmd.amount));
    case 'wealth/foundation':
      return result(giveFoundation(s, ctx, w, cmd.amount));
  }
  return fail('Commande inconnue.');
}

/** what the founder owns besides his cash and his shares: investments, stakes, home, car and pleasures, current
 *  account, € */
export function personalAssets(s: GameState, _data: GameData): number {
  if (!s.wealth) return 0;
  return partsTotal(wealthParts(s, readWealth(s)));
}

/** what the company owes the founder (current account), € (0 once the company is gone) */
export function founderLoan(s: GameState): number {
  return s.wealth ? loanValue(s, s.wealth) : 0;
}

/** the company is sold: its buyer pays back the current account; returns the € to add to the founder's cash (loan set to 0) */
export function settleFounderLoan(s: GameState): number {
  if (!s.wealth) return 0;
  const owed = loanValue(s, s.wealth);
  s.wealth.loan = 0;
  return owed;
}

/** morale points the way of life gives the founder (can be negative when he lives beyond his means) */
export function lifestyleMorale(s: GameState): number {
  return s.wealth ? moraleOf(s, s.wealth) : 0;
}

/** extra energy the founder recovers each night thanks to his home */
export function lifestyleEnergy(s: GameState): number {
  return s.wealth ? energyOf(s.wealth) : 0;
}
