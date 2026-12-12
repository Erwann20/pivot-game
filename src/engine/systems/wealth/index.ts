// The founder's personal wealth: way of life (home, car, trips), investments by era (savings account, stocks, real
// estate, crypto from 2009) with the crashes of history, business angel stakes in fictional start-ups, the current
// account lent to the company, philanthropy. The personal money is GameState.founder.cash: it never goes through
// ctx.book (only the company's side of a loan to the company does).
import type { Ctx, System } from '../../core/ctx';
import { fail, type Command, type CommandResult } from '../../core/commands';
import type { WealthCommand } from '../../core/wealthTypes';
import type { GameData, GameState } from '../../core/types';

export const wealthSystem: System = {
  id: 'wealth',
};

export function isWealthCommand(cmd: Command): cmd is WealthCommand {
  return cmd.type.startsWith('wealth/');
}

export function handleWealthCommand(_s: GameState, _ctx: Ctx, _cmd: WealthCommand): CommandResult {
  return fail('Pas encore disponible.');
}

/** what the founder owns besides his cash and his shares: investments, stakes, home and car, current account, € */
export function personalAssets(_s: GameState, _data: GameData): number {
  return 0;
}

/** what the company owes the founder (current account), € (0 once the company is gone) */
export function founderLoan(_s: GameState): number {
  return 0;
}

/** the company is sold: its buyer pays back the current account; returns the € to add to the founder's cash (loan set to 0) */
export function settleFounderLoan(_s: GameState): number {
  return 0;
}

/** morale points the way of life gives the founder (can be negative when he lives beyond his means) */
export function lifestyleMorale(_s: GameState): number {
  return 0;
}

/** extra energy the founder recovers each night thanks to his home */
export function lifestyleEnergy(_s: GameState): number {
  return 0;
}
