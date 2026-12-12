// Identity of the company: logos of the products and of the company (brand.ts), decoration of the office (decor.ts).
import type { Ctx, System } from '../../core/ctx';
import type { BrandCommand, DecorCommand } from '../../core/identityTypes';
import type { Command, CommandResult } from '../../core/commands';
import type { GameState } from '../../core/types';
import { handleBrandCommand } from './brand';
import { handleDecorCommand } from './decor';

export * from './brand';
export * from './decor';

export const identitySystem: System = {
  id: 'identity',
};

export function isIdentityCommand(cmd: Command): cmd is BrandCommand | DecorCommand {
  return cmd.type.startsWith('brand/') || cmd.type.startsWith('decor/');
}

export function handleIdentityCommand(s: GameState, ctx: Ctx, cmd: BrandCommand | DecorCommand): CommandResult {
  return cmd.type.startsWith('brand/') ? handleBrandCommand(s, ctx, cmd as BrandCommand) : handleDecorCommand(s, ctx, cmd as DecorCommand);
}
