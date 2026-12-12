// Furniture and decoration of the office, placed on a grid of the floor (plants, sofas, table football, kitchen,
// meeting room, paintings, colours of the walls and the floor). Light but real effects on morale, energy and how
// candidates see the company; unlocked by era and by the size of the office.
import type { Ctx } from '../../core/ctx';
import { fail, type CommandResult } from '../../core/commands';
import type { DecorCommand } from '../../core/identityTypes';
import type { GameData, GameState } from '../../core/types';

/** morale points the office's decoration gives everyone (compared with the office as delivered) */
export function decorMorale(_s: GameState, _data: GameData): number {
  return 0;
}

/** extra energy recovered each night thanks to the decoration (rest corners, kitchen) */
export function decorEnergy(_s: GameState, _data: GameData): number {
  return 0;
}

/** how much the office helps convince candidates, added to the chance they accept (0.05 = +5 points) */
export function decorAttraction(_s: GameState): number {
  return 0;
}

export function handleDecorCommand(_s: GameState, _ctx: Ctx, _cmd: DecorCommand): CommandResult {
  return fail('Pas encore disponible.');
}
