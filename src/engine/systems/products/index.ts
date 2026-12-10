// Products: features built by the team's work, quality, bugs, debt, users, revenue, infrastructure.
// STUB written by the engine skeleton: the products agent replaces the bodies, keeping the exported signatures.
import type { Ctx, System } from '../../core/ctx';
import { fail, type CommandResult, type ProductCommand } from '../../core/commands';
import type { GameState, Person, SkillMap, Task } from '../../core/types';

export const productsSystem: System = { id: 'products' };

export function handleProductCommand(_s: GameState, _ctx: Ctx, _cmd: ProductCommand): CommandResult {
  return fail('Pas encore disponible.');
}

/** Called by the team system for each hour of work on a product task (feature, bugs, debt, support).
 *  points: work points produced this hour per skill (1 point = 1 hour of a skill-5 person in good shape). */
export function applyWork(_s: GameState, _ctx: Ctx, _person: Person, _task: Task, _points: Partial<SkillMap>): void {}
