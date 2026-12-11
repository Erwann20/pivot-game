// Whole games through every system together: the automatic player (balance/bot.ts) plays like the UI would,
// and the founder alone builds a first product through the real team and products systems.
import { describe, expect, it } from 'vitest';
import { botDay, BOT_SETUP } from './balance/bot';
import { CASH_IN } from './core/ctx';
import type { GameState, Task } from './core/types';
import { dispatch, newGame, simulateDays, START_DAY } from './game';
import { DATA } from './data';

/** paths of the numbers of the state that are NaN or infinite */
function badNumbers(value: unknown, path = 's', out: string[] = []): string[] {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) out.push(`${path} = ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => badNumbers(v, `${path}[${i}]`, out));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) badNumbers(v, `${path}.${k}`, out);
  }
  return out;
}

/** cash the accounts explain: every ledger line since the creation, in or out */
function ledgerCash(s: GameState): number {
  let cash = 0;
  for (const l of [...s.company.months, s.company.current]) for (const [line, v] of Object.entries(l.lines)) cash += CASH_IN.has(line) ? v : -v;
  return cash;
}

describe('a whole game played by the automatic player (prudent, 2 years)', () => {
  for (const seed of [1, 2, 3]) {
    it(`stays consistent day after day (seed ${seed})`, () => {
      const s = newGame({ ...BOT_SETUP, seed });
      expect(badNumbers(s)).toEqual([]);
      for (let d = 0; d < 2 * 365 && s.status === 'playing'; d++) {
        botDay(s, 'prudent');
        simulateDays(s, 1);
        // nothing becomes NaN or infinite, anywhere in the state
        const bad = badNumbers(s);
        expect(bad, `day ${s.clock.day}`).toEqual([]);
        // the cash is exactly what the accounts say
        expect(s.company.cash, `day ${s.clock.day}`).toBeCloseTo(ledgerCash(s), 4);
      }
      // a prudent player is still in business, and launched its product in 2 to 4 months
      expect(s.status).toBe('playing');
      const p = s.products[0];
      expect(p.launchDay).not.toBeNull();
      const days = p.launchDay! - START_DAY;
      expect(days).toBeGreaterThanOrEqual(60);
      expect(days).toBeLessThanOrEqual(122);
      // the history of the closed months adds up with the ledgers
      expect(s.company.months).toHaveLength(s.history.length);
      for (const [i, m] of s.company.months.entries()) expect(s.history[i].month).toBe(m.month);
      expect(s.history.at(-1)!.cash).toBeCloseTo(ledgerCash({ ...s, company: { ...s.company, current: { month: -1, lines: {} } } }), 4);
    }, 60000);
  }
});

describe('a founder alone (development 6) through the real team and products systems', () => {
  /** the founder works on the next unfinished feature, rests when exhausted; days until the core is live */
  function buildCore(typeId: string, stack: { lang: string; db: string; hosting: string }, seed: number, board = false): number {
    const s = newGame({ ...BOT_SETUP, seed });
    const type = DATA.productTypes.find((t) => t.id === typeId)!;
    const r = dispatch(s, { type: 'product/create', name: 'Premier', typeId, stack, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: type.revenueModels[0] });
    expect(r.ok, r.ok ? '' : r.reason).toBe(true);
    const p = s.products[0];
    const founder = s.people[0];
    const start = s.clock.day;
    while (p.features.some((f) => f.status !== 'live') && s.clock.day < start + 365) {
      const next = p.features.find((f) => f.status !== 'live')!;
      const work: Task = board ? { kind: 'board', productId: p.id } : { kind: 'feature', productId: p.id, featureId: next.id };
      const task: Task = founder.energy < 15 ? { kind: 'rest' } : work;
      if (JSON.stringify(task) !== JSON.stringify(founder.task)) dispatch(s, { type: 'team/assign', personId: founder.id, task });
      simulateDays(s, 1);
    }
    return s.clock.day - start;
  }

  it('builds the core features of every type of 2000 in 2 to 3 months on PHP 4 and MySQL', () => {
    // the whole first catalogue (a rich choice for the first product), each on both hostings of 2000
    // platform bricks are not first products (systems/platforms)
    const types = DATA.productTypes.filter((t) => t.fromYear <= 2000 && t.category !== 'platform');
    expect(types.length).toBeGreaterThanOrEqual(20);
    for (const type of types) {
      for (const hosting of ['own-servers', 'shared-hosting']) {
        const days = buildCore(type.id, { lang: 'php4', db: 'mysql', hosting }, 5);
        expect(days, `${type.id} on ${hosting}`).toBeGreaterThanOrEqual(60);
        expect(days, `${type.id} on ${hosting}`).toBeLessThanOrEqual(92);
      }
    }
  }, 60000);

  it('the same when the founder simply works on the product board', () => {
    for (const type of DATA.productTypes.filter((t) => t.fromYear <= 2000 && t.category !== 'platform')) {
      const days = buildCore(type.id, { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, 5, true);
      expect(days, type.id).toBeGreaterThanOrEqual(60);
      expect(days, type.id).toBeLessThanOrEqual(92);
    }
  });

  it('takes longer on a slower stack', () => {
    const php = buildCore('classifieds', { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, 6);
    const java = buildCore('classifieds', { lang: 'java', db: 'oracle', hosting: 'own-servers' }, 6);
    expect(java).toBeGreaterThan(php * 1.25);
  });
});
