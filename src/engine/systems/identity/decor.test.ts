import { describe, expect, it } from 'vitest';
import type { GameState } from '../../core/types';
import { dispatch, simulateDays } from '../../game';
import { game } from '../products/testkit';
import { OFFICES } from '../../data/economy';
import {
  baseItems, blockedCells, DECOR_BY_ID, DECOR_DEFS, decorAttraction, decorEffects, decorEnergy, decorMorale, decorOf, decorUpkeep, footprint, gridOf, itemPrice,
  lockedReason, officePlan, placeRefusal, planOf, readDecor,
} from './decor';
import { moraleFactors } from '../team/mood';
import { DATA } from '../../data';

/** first free anchor for an item, scanning the grid */
function freeSpot(s: GameState, def: string, rot = 0): { x: number; z: number } {
  const plan = planOf(s);
  const g = gridOf(plan);
  const items = readDecor(s).items;
  for (let z = 0; z < g.nz; z++) for (let x = 0; x < g.nx; x++) if (!placeRefusal(plan, items, DECOR_BY_ID[def], x, z, rot)) return { x, z };
  throw new Error(`no room for ${def}`);
}

function place(s: GameState, def: string, rot = 0) {
  const at = freeSpot(s, def, rot);
  return dispatch(s, { type: 'decor/place', def, x: at.x, z: at.z, rot });
}

describe('office decoration', () => {
  it('an older save without decoration shows the office as delivered, with no effect', () => {
    const s = game();
    expect(s.decor).toBeUndefined();
    const d = readDecor(s);
    expect(d.office).toBe('garage');
    expect(d.items.length).toBe(officePlan('garage', 4).base.length);
    expect(decorMorale(s)).toBe(0);
    expect(decorEnergy(s)).toBe(0);
    expect(decorAttraction(s)).toBe(0);
    simulateDays(s, 35);
    expect(s.decor).toBeUndefined();
  });

  it('every plan keeps its delivered furniture inside the room', () => {
    for (const o of OFFICES) {
      const plan = officePlan(o.id, o.desks);
      const g = gridOf(plan);
      expect(blockedCells(plan).length).toBe(g.nx * g.nz);
      for (const it of baseItems(plan)) {
        const def = DECOR_BY_ID[it.def];
        const { fw, fd } = footprint(def, it.rot);
        expect(it.x, `${o.id} ${it.def}`).toBeGreaterThanOrEqual(0);
        expect(it.z, `${o.id} ${it.def}`).toBeGreaterThanOrEqual(0);
        expect(it.x + fw, `${o.id} ${it.def}`).toBeLessThanOrEqual(g.nx);
        expect(it.z + fd, `${o.id} ${it.def}`).toBeLessThanOrEqual(g.nz);
      }
    }
  });

  it('buying an item costs the company money, raises morale, energy and appeal; putting it away goes to the store room', () => {
    const s = game();
    s.company.cash = 20000;
    const cash = s.company.cash;
    const r = place(s, 'plant');
    expect(r.ok).toBe(true);
    expect(s.company.cash).toBe(cash - itemPrice(s, DECOR_BY_ID.plant));
    expect(s.company.current.lines.decor).toBe(itemPrice(s, DECOR_BY_ID.plant));
    expect(decorMorale(s)).toBeGreaterThan(0);
    place(s, 'beanbags');
    place(s, 'coffee');
    expect(decorEnergy(s)).toBeGreaterThan(0);
    expect(decorAttraction(s)).toBeGreaterThan(0);
    const f = s.people[0];
    expect(moraleFactors(s, DATA, f).some((x) => x.label === 'Bureau bien aménagé')).toBe(true);
    const id = r.ok ? r.id! : '';
    expect(dispatch(s, { type: 'decor/remove', itemId: id }).ok).toBe(true);
    expect(readDecor(s).stock).toContain('plant');
    const back = freeSpot(s, 'plant');
    const before = s.company.cash;
    expect(dispatch(s, { type: 'decor/place', def: 'plant', x: back.x, z: back.z, rot: 0, fromStock: true }).ok).toBe(true);
    expect(s.company.cash).toBe(before);
    expect(readDecor(s).stock).not.toContain('plant');
  });

  it('effects stay light and taking the delivered furniture away lowers morale', () => {
    const s = game();
    s.company.cash = 1e6;
    const d = decorOf(s);
    d.items = [];
    expect(decorMorale(s)).toBeLessThan(0);
    d.items = baseItems(planOf(s));
    for (let i = 0; i < 12; i++) if (place(s, 'plant').ok === false) break;
    const fx = decorEffects(s);
    expect(fx.morale).toBeLessThanOrEqual(6);
    expect(fx.energy).toBeLessThanOrEqual(2);
    expect(fx.attract).toBeLessThanOrEqual(0.08);
  });

  it('refuses desks, overlaps, items of a later era or of a bigger office, and an empty cash', () => {
    const s = game();
    s.company.cash = 1e6;
    const plan = planOf(s);
    const desk = plan.desks[0];
    const g = gridOf(plan);
    const cx = Math.floor((desk.x - g.ox) / 0.5), cz = Math.floor((desk.z - g.oz) / 0.5);
    expect(dispatch(s, { type: 'decor/place', def: 'plant', x: cx, z: cz, rot: 0 }).ok).toBe(false);
    const at = freeSpot(s, 'plant');
    expect(dispatch(s, { type: 'decor/place', def: 'plant', x: at.x, z: at.z, rot: 0 }).ok).toBe(true);
    expect(dispatch(s, { type: 'decor/place', def: 'lamp', x: at.x, z: at.z, rot: 0 }).ok).toBe(false);
    expect(lockedReason(s, DECOR_BY_ID.kitchen)).toMatch(/locaux/);
    expect(lockedReason(s, DECOR_BY_ID.napPod)).toMatch(/2010/);
    expect(dispatch(s, { type: 'decor/place', def: 'kitchen', x: 0, z: 0, rot: 0 }).ok).toBe(false);
    s.company.cash = 10;
    const free = freeSpot(s, 'beanbags');
    const r = dispatch(s, { type: 'decor/place', def: 'beanbags', x: free.x, z: free.z, rot: 0 });
    expect(r.ok).toBe(false);
  });

  it('wall items hang on a wall, away from the windows', () => {
    const s = game();
    s.company.cash = 1e6;
    const plan = planOf(s);
    const g = gridOf(plan);
    expect(placeRefusal(plan, [], DECOR_BY_ID.painting, 3, 4, 0)).not.toBeNull();
    // the left wall of the garage has room near its front end
    const ok = Array.from({ length: g.nz }, (_, z) => z).filter((z) => !placeRefusal(plan, [], DECOR_BY_ID.painting, 0, z, 1));
    expect(ok.length).toBeGreaterThan(0);
    expect(dispatch(s, { type: 'decor/place', def: 'painting', x: 0, z: ok[0], rot: 1 }).ok).toBe(true);
    expect(dispatch(s, { type: 'decor/place', def: 'painting', x: 0, z: ok[0], rot: 1 }).ok).toBe(false);
  });

  it('paints the walls and the floor, and charges the upkeep every month', () => {
    const s = game();
    s.company.cash = 1e6;
    expect(dispatch(s, { type: 'decor/paint', part: 'wall', color: 'mint' }).ok).toBe(true);
    expect(readDecor(s).wall).toBe('mint');
    expect(dispatch(s, { type: 'decor/paint', part: 'wall', color: 'mint' }).ok).toBe(false);
    expect(dispatch(s, { type: 'decor/paint', part: 'floor', color: 'nope' }).ok).toBe(false);
    place(s, 'coffee');
    expect(decorUpkeep(s)).toBeGreaterThan(0);
    const before = s.company.months.length;
    simulateDays(s, 40);
    expect(s.company.months.length).toBeGreaterThan(before);
    expect(s.company.months.at(-1)!.lines.decor ?? 0).toBeGreaterThan(0);
  });

  it('a move sends the furniture bought to the store room of the new office', () => {
    const s = game();
    s.company.cash = 1e6;
    place(s, 'beanbags');
    expect(dispatch(s, { type: 'team/moveOffice', officeId: 'incubator' }).ok).toBe(true);
    const d = readDecor(s);
    expect(d.office).toBe('incubator');
    expect(d.stock).toContain('beanbags');
    expect(d.items.every((i) => i.base)).toBe(true);
    simulateDays(s, 1);
    expect(s.decor?.office).toBe('incubator');
  });

  it('the catalogue opens with the eras and the offices', () => {
    expect(DECOR_DEFS.length).toBeGreaterThanOrEqual(18);
    for (const d of DECOR_DEFS) expect(d.name).not.toMatch(/[A-Z]{2}/);
  });
});
