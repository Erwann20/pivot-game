// World: dated news of the era, random events with decisions, technology variation per game.
// News and climate live in ./news (content in data/history.ts), events in ./events.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type CommandResult, type WorldCommand } from '../../core/commands';
import type { GameState } from '../../core/types';
import { applyEvent, maybeEvent } from './events';
import { publishDueNews, rollTechVariation, startNews, techNews } from './news';

export { worldFactor, techSignal, type TechSignal } from './news';
export { EVENTS, eligibleEvents, openEvent, type EventDef } from './events';

export const worldSystem: System = {
  id: 'world',
  start(s, ctx) {
    rollTechVariation(s, ctx);
    startNews(s, ctx);
  },
  hour(s, ctx) {
    publishDueNews(s, ctx);
    maybeEvent(s, ctx);
  },
  month(s, ctx) {
    techNews(s, ctx);
  },
};

export function handleWorldCommand(s: GameState, ctx: Ctx, cmd: WorldCommand): CommandResult {
  switch (cmd.type) {
    case 'world/readNotices':
      for (const n of s.notices) if (!cmd.ids || cmd.ids.includes(n.id)) n.read = true;
      return ok();
    case 'world/setAutoPause':
      s.settings.autoPause = cmd.on;
      return ok();
    case 'world/choose':
      if (!s.event || s.event.id !== cmd.eventId) return fail('Cette décision n’est plus ouverte.');
      if (!s.event.choices.some((c) => c.id === cmd.choiceId)) return fail('Ce choix n’existe pas.');
      applyEvent(s, ctx, cmd.choiceId);
      return ok();
  }
}
