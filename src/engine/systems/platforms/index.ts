// Ecosystem: the platform bricks (ad-tech, payment, cloud, analytics, identity, recommendation, messaging, AI) the
// player builds like his other products, plugs into them (effects.ts) and sells to other companies, his competitors
// included (clients.ts). Rival platforms are competitors of the brick types (market system); this system adds their
// moves (rivals.ts), warns when a brick fails the products that depend on it, and when outside providers raise their prices.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type { GameState, Product } from '../../core/types';
import { clientsMonth, ecosystemOf, handleClientAccess, inquiriesDay } from './clients';
import { brickDef, isBrick, playerBricks, PROVIDER_FAMILIES, PROVIDER_ROLE, servedBy, thirdParty } from './rules';
import { rivalsDay, rivalsMonth } from './rivals';

/** days between two notices of a brick's outage */
const OUTAGE_NOTICE_DAYS = 5;
/** outside providers' markup from which the player is told they squeeze him */
const SQUEEZE_NOTICE = 1.1;

export const platformsSystem: System = {
  id: 'platforms',
  day: platformsDay,
  month: platformsMonth,
};

export function platformsDay(s: GameState, ctx: Ctx): void {
  const day = s.clock.day;
  rivalsDay(s, ctx);
  const eco = s.ecosystem;
  for (const b of playerBricks(s)) {
    // links to closed products go away
    if (b.platform) b.platform.links = b.platform.links.filter((id) => s.products.some((p) => p.id === id && p.stage !== 'closed'));
    if (b.stage !== 'live') continue;
    const down = b.downtime ?? 0;
    const served = servedBy(s, b).filter((p) => p.stage === 'live');
    if (down < 0.1 || !served.length) continue;
    const marks = ecosystemOf(s).marks;
    const last = marks[`down:${b.id}`];
    if (last !== undefined && day - last < OUTAGE_NOTICE_DAYS) continue;
    marks[`down:${b.id}`] = day;
    const names = served.map((p) => p.name).join(', ');
    ctx.notify(`${b.name} est en panne : ${names} en ${served.length > 1 ? 'souffrent' : 'souffre'} (inscriptions en baisse, départs en hausse).`, 'product', { tab: 'produits', id: `ecosystem:${b.id}` }, { level: 'act' });
  }
  if (eco) inquiriesDay(s, ctx);
}

export function platformsMonth(s: GameState, ctx: Ctx): void {
  for (const b of playerBricks(s)) clientsMonth(s, ctx, b);
  rivalsMonth(s, ctx);
  squeezeNotices(s, ctx);
}

/** tells the player once when outside providers start squeezing the products that depend on them */
function squeezeNotices(s: GameState, ctx: Ctx): void {
  if (!s.products.some((p) => p.stage === 'live')) return;
  const marks = ecosystemOf(s).marks;
  for (const f of PROVIDER_FAMILIES) {
    const t = thirdParty(s, f);
    const key = `squeeze:${f}`;
    if (t.markup < SQUEEZE_NOTICE || marks[key] !== undefined || !t.name) continue;
    marks[key] = s.clock.day;
    ctx.notify(`${t.name} (${PROVIDER_ROLE[f].toLowerCase()}) augmente ses tarifs de ${Math.round((t.markup - 1) * 100)} % : sans service maison, tes produits paient.`, 'money', { tab: 'produits', id: 'ecosystem' });
  }
}

/** a brick being created: its infrastructure is paid now, and it starts with no product plugged in */
export function startBrick(_s: GameState, ctx: Ctx, p: Product): void {
  const def = brickDef(p.typeId);
  if (!def) return;
  if (def.setup > 0) ctx.book('servers', def.setup);
  p.platform = { links: [] };
}

type PlatformCommand = Extract<ProductCommand, { type: 'product/link' | 'product/platformClient' }>;

export function isPlatformCommand(cmd: ProductCommand): cmd is PlatformCommand {
  return cmd.type === 'product/link' || cmd.type === 'product/platformClient';
}

export function handlePlatformCommand(s: GameState, ctx: Ctx, b: Product, cmd: PlatformCommand): CommandResult {
  if (!isBrick(b)) return fail(`${b.name} n’est pas un service maison.`);
  if (cmd.type === 'product/platformClient') return handleClientAccess(s, ctx, b, cmd.dealId, cmd.action);
  const target = s.products.find((p) => p.id === cmd.targetId);
  if (!target) return fail('Ce produit n’existe pas.');
  if (target.id === b.id) return fail('Un service maison ne se branche pas sur lui-même.');
  if (isBrick(target) && cmd.on) return fail('Un service maison se branche sur un produit, pas sur un autre service.');
  if (target.stage === 'closed') return fail(`${target.name} est fermé.`);
  const links = (b.platform ??= { links: [] }).links;
  const on = links.includes(target.id);
  if (cmd.on === on) return ok(b.id);
  if (cmd.on) {
    links.push(target.id);
    ctx.log(`${b.name} branchée sur ${target.name}`, 'product');
  } else {
    b.platform.links = links.filter((id) => id !== target.id);
    ctx.log(`${b.name} débranchée de ${target.name}`, 'product');
  }
  return ok(b.id);
}

export { platformDealsDay } from './clients';
export { brickCreateBlock } from './rules';
