// World: dated news of the era, random events with decisions, technology variation per game.
// STUB written by the engine skeleton: the content-and-world agent replaces the bodies, keeping the exported signatures.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type CommandResult, type WorldCommand } from '../../core/commands';
import type { GameState } from '../../core/types';

export const worldSystem: System = { id: 'world' };

export function handleWorldCommand(s: GameState, _ctx: Ctx, cmd: WorldCommand): CommandResult {
  switch (cmd.type) {
    case 'world/readNotices':
      for (const n of s.notices) if (!cmd.ids || cmd.ids.includes(n.id)) n.read = true;
      return ok();
    case 'world/setAutoPause':
      s.settings.autoPause = cmd.on;
      return ok();
    case 'world/choose':
      if (!s.event || s.event.id !== cmd.eventId) return fail('Cette décision n’est plus ouverte.');
      s.event = null;
      return ok();
  }
}
