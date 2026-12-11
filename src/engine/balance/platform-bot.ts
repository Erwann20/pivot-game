// The « platform » strategy of the scripted player: a prudent player with a consumer product who, once it has an
// audience and a small team, builds an ad server, plugs it into the product, and sells it to other companies
// (his competitors included) with his salespeople.
import type { GameData, GameState, Person, Product, Task } from '../core/types';
import { DATA } from '../data';
import { dispatch } from '../game';
import { boardCards, boardTaskFor, cardRefusal } from '../systems/products';
import { BRICK_TEAM, brickDef } from '../systems/platforms/rules';

/** the brick the platform player builds */
export const PLATFORM_BRICK = 'pf-ad-server';
/** users of the first product and cash before starting the brick */
export const PLATFORM_USERS = 3000;
export const PLATFORM_CASH = 25000;

export function playerBrick(s: GameState): Product | undefined {
  return s.products.find((x) => x.typeId === PLATFORM_BRICK && x.stage !== 'closed');
}

/** the platform player's moves of the day on the brick: start it, plug it in, launch it, keep its board full */
export function platformBotDay(s: GameState, data: GameData = DATA): void {
  const p = s.products[0];
  if (!p || p.stage !== 'live') return;
  let b = playerBrick(s);
  const type = data.productTypes.find((t) => t.id === PLATFORM_BRICK)!;
  if (!b) {
    const setup = brickDef(PLATFORM_BRICK)?.setup ?? 0;
    if (p.users < PLATFORM_USERS || s.people.length < BRICK_TEAM || s.company.cash < PLATFORM_CASH + setup) return;
    const r = dispatch(s, { type: 'product/create', name: 'Régie maison', typeId: type.id, stack: { ...p.stack }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: 'usage' }, data);
    if (!r.ok) return;
    b = s.products.find((x) => x.id === r.id)!;
  }
  if (!b.platform?.links.includes(p.id)) dispatch(s, { type: 'product/link', productId: b.id, targetId: p.id, on: true }, data);
  if (b.stage === 'building' && b.features.every((f) => f.status === 'live')) dispatch(s, { type: 'product/launch', productId: b.id }, data);
  if (b.stage !== 'live') return;
  if (!boardCards(b).some((c) => c.kind === 'feature' || c.kind === 'bugs')) {
    const next = type.features.find((f) => !cardRefusal(s, data, b, 'feature', f.id) && (f.requires ?? []).every((r) => b.features.some((x) => x.id === r && x.status === 'live')));
    if (next) dispatch(s, { type: 'product/addFeature', productId: b.id, featureId: next.id, mode: 'careful' }, data);
    else if (b.bugs >= 5) dispatch(s, { type: 'product/planCard', productId: b.id, kind: 'bugs' }, data);
  }
  if (b.load > 0.85) dispatch(s, { type: 'product/addServer', productId: b.id }, data);
}

/** who works on the brick: while it is built, every developer but the first (all of them when the product has nothing
 *  left to build); once live, every second developer when its board has work */
export function platformTask(s: GameState, data: GameData, person: Person, task: Task | null): Task | null {
  const b = playerBrick(s);
  if (!b || person.role !== 'developer' || person.hiredDay > s.clock.day) return task;
  const devs = s.people.filter((x) => x.role === 'developer' && x.hiredDay <= s.clock.day).sort((x, y) => x.hiredDay - y.hiredDay);
  const i = devs.indexOf(person);
  const p = s.products[0];
  const idle = !p || !boardCards(p).some((c) => c.kind === 'feature');
  const mine = b.stage === 'building' ? i > 0 || idle : i % 2 === 1;
  if (!mine || !boardTaskFor(s, data, person, b.id)) return task;
  return { kind: 'board', productId: b.id };
}
