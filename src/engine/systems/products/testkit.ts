// Helpers for the products and market tests: a new game, and the founder's work without the team system.
import type { Command } from '../../core/commands';
import { makeCtx } from '../../core/ctx';
import type { GameState, SkillMap, Task } from '../../core/types';
import { isWorkHour } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, step, type NewGameSetup } from '../../game';
import { applyWork } from './work';

export const SETUP: NewGameSetup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short', outfit: 'hoodie', top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal',
  investment: 25000,
  seed: 42,
};

export function game(seed = 42): GameState {
  return newGame({ ...SETUP, seed });
}

export function run(s: GameState, cmd: Command) {
  const r = dispatch(s, cmd);
  if (!r.ok) throw new Error(`${cmd.type}: ${r.reason}`);
  return r.id as string;
}

/** founder's hourly output like the team system would compute it: skill / 5 × stack speed (PHP 4 1.15)
 *  × 0.8 for energy, morale and a stack not fully mastered yet */
export function founderPoints(s: GameState): Partial<SkillMap> {
  const f = s.people[0];
  const k = 1.15 * 0.8;
  return { dev: (f.skills.dev / 5) * k, design: (f.skills.design / 5) * k, sales: (f.skills.sales / 5) * 0.8 };
}

/** advances hour by hour; during work hours the founder works on what choose() returns (null = nothing).
 *  A decision of the world pauses the clock (step() does nothing): like simulateDays, it is resolved with its first
 *  (cautious) choice, otherwise the founder would keep working on a frozen hour forever. */
export function play(s: GameState, hours: number, choose: (s: GameState) => Task | null): void {
  for (let i = 0; i < hours && s.status === 'playing'; i++) {
    if (s.event) dispatch(s, { type: 'world/choose', eventId: s.event.id, choiceId: s.event.choices[0].id });
    if (isWorkHour(s)) {
      const task = choose(s);
      if (task) applyWork(s, makeCtx(s, DATA), s.people[0], task, founderPoints(s));
    }
    step(s);
  }
}

/** next feature of a product still to build, as a task */
export function nextFeature(s: GameState, productId: string): Task | null {
  const p = s.products.find((x) => x.id === productId);
  const f = p?.features.find((x) => x.status !== 'live');
  return p && f ? { kind: 'feature', productId, featureId: f.id } : null;
}

export const HOURS_PER_DAY = 12;
