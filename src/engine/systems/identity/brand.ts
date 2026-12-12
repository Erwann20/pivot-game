// Logos and brand identity of the products and of the company: a logo made of simple choices (shape, mark, colours,
// lettering), generated from the name at first; the player can draw his own, or a designer of the team can redesign it
// (more or less well depending on their talent). A good identity raises notoriety and conversion; a failed one costs.
import type { Ctx } from '../../core/ctx';
import { fail, type CommandResult } from '../../core/commands';
import type { Brand, BrandCommand } from '../../core/identityTypes';
import type { GameState, Id, Person, Product } from '../../core/types';

/** the brand of a product or of the company ('company'); generated from the name when absent (read only) */
export function brandOf(_s: GameState, _target: Id): Brand | null {
  return null;
}

/** multiplier on the new users a product wins, from the quality of its identity (1 = neutral) */
export function brandConversion(_p: Product): number {
  return 1;
}

/** an hour of a designer on a redesign (task { kind: 'brand', target }) */
export function brandWork(_s: GameState, _ctx: Ctx, _p: Person, _target: Id, _points: number): void {}

/** the redesign of this target is over (or gone): the designer's task ends */
export function brandTaskOver(_s: GameState, _target: Id): boolean {
  return true;
}

export function handleBrandCommand(_s: GameState, _ctx: Ctx, _cmd: BrandCommand): CommandResult {
  return fail('Pas encore disponible.');
}
