// Team: work output, energy, morale, recruiting (job posts, candidates, interviews), salaries, office.
// STUB written by the engine skeleton: the team-and-finance agent replaces the bodies, keeping the exported signatures.
import type { Ctx, System } from '../../core/ctx';
import { fail, type CommandResult, type TeamCommand } from '../../core/commands';
import type { GameData, GameState, OfficeDef } from '../../core/types';

export const teamSystem: System = { id: 'team' };

export function handleTeamCommand(_s: GameState, _ctx: Ctx, _cmd: TeamCommand): CommandResult {
  return fail('Pas encore disponible.');
}

export function officeOf(s: GameState, data: GameData): OfficeDef {
  return data.offices.find((o) => o.id === s.company.office) ?? data.offices[0];
}

/** desk indexes nobody uses */
export function freeDesks(s: GameState, data: GameData): number[] {
  const used = new Set(s.people.map((p) => p.desk));
  return Array.from({ length: officeOf(s, data).desks }, (_, i) => i).filter((i) => !used.has(i));
}
