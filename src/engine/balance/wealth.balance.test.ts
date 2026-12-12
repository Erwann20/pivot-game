// Balance of the personal investments (pnpm sim): what 100 000 € held from 2000 to 2026 become in each class (crypto
// from 2010), and a business angel portfolio, averaged over several seeds. Placements must stay a side road: far below
// what a company brings (the ranking's fortunes are in the billions), so they never become a money machine.
// The table is written next to the balance report (BALANCE_OUT, « -wealth » added).
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../core/ctx';
import type { AssetId } from '../core/wealthTypes';
import { dateToDay, yearOf } from '../core/util';
import { DATA } from '../data';
import { newGame } from '../game';
import { newPitch, stakeEvent } from '../systems/wealth/angels';
import { drawCryptoCurve, investMonth } from '../systems/wealth/invest';
import { wealthOf } from '../systems/wealth/state';
import { assetPrice, holdingValue } from '../systems/wealth/value';

const OUT = (process.env.BALANCE_OUT ?? 'balance-report.txt').replace(/\.txt$/, '') + '-wealth.txt';
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);
const AMOUNT = 100_000;
const END = dateToDay(2026, 1, 1);

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
};

/** first days of the months from a day to END */
function months(from: number): number[] {
  const out: number[] = [];
  for (let y = 2000; y <= 2026; y++) for (let m = 1; m <= 12; m++) {
    const d = dateToDay(y, m, 1);
    if (d > from && d <= END) out.push(d);
  }
  return out;
}

/** multiple of AMOUNT put in an asset class on `from` and held to 2026 (rents included) */
function hold(seed: number, asset: AssetId, from: number): number {
  const s = newGame({ ...setup, seed });
  const ctx = makeCtx(s, DATA);
  const w = wealthOf(s);
  w.crypto = drawCryptoCurve(ctx.rng);
  s.clock.day = from;
  s.founder.cash = 0;
  const fee = asset === 'realestate' ? 0.07 : asset === 'savings' ? 0 : asset === 'stocks' ? 0.005 : 0.01;
  w.holdings.push({ asset, units: (AMOUNT * (1 - fee)) / assetPrice(w, asset, from), invested: AMOUNT });
  for (const d of months(from)) {
    s.clock.day = d;
    investMonth(s, ctx, w);
  }
  const h = w.holdings[0];
  return (holdingValue(w, h, END) + s.founder.cash) / AMOUNT;
}

/** a portfolio of 20 tickets in start-ups from 2000 to 2015: what came back (sales) plus what is still alive, per € put in */
function angels(seed: number): { multiple: number; failed: number; sold: number; best: number } {
  const s = newGame({ ...setup, seed });
  const ctx = makeCtx(s, DATA);
  const w = wealthOf(s);
  for (let i = 0; i < 20; i++) {
    s.clock.day = dateToDay(2000 + Math.floor((i * 16) / 20), 1 + (i % 12), 1);
    const p = newPitch(s, ctx, w);
    w.angels.push({ id: p.id, name: p.name, sector: p.sector, invested: p.ask, stake: p.ask / (p.preMoney + p.ask), value: p.preMoney + p.ask, status: 'alive', quality: p.quality, day: s.clock.day, nextDay: s.clock.day + ctx.rng.int(240, 600), rounds: 0 });
  }
  s.founder.cash = 0;
  for (let guard = 0; guard < 400; guard++) {
    const next = w.angels.filter((a) => a.status === 'alive' && a.nextDay <= END).sort((a, b) => a.nextDay - b.nextDay)[0];
    if (!next) break;
    s.clock.day = next.nextDay;
    stakeEvent(s, ctx, w, next);
  }
  const put = w.angels.reduce((a, x) => a + x.invested, 0);
  const alive = w.angels.reduce((a, x) => a + (x.status === 'alive' ? x.stake * x.value : 0), 0);
  return {
    multiple: (s.founder.cash + alive) / put,
    failed: w.angels.filter((a) => a.status === 'failed').length,
    sold: w.angels.filter((a) => a.status === 'exited').length,
    best: Math.max(...w.angels.map((a) => (a.payout ?? 0) / a.invested)),
  };
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const fmt = (v: number) => `×${v.toFixed(2).replace('.', ',')}`;

describe('wealth balance', () => {
  it('investments held for the long run stay far from a money machine', () => {
    writeFileSync(OUT, 'placements · 100 000 € gardés jusqu’au 1er janvier 2026 · moyenne (min – max) sur 12 graines\n');
    const rows: [string, AssetId, number][] = [
      ['livret 2000', 'savings', dateToDay(2000, 1, 3)],
      ['actions 2000', 'stocks', dateToDay(2000, 1, 3)],
      ['actions 2009', 'stocks', dateToDay(2009, 3, 1)],
      ['immobilier 2000', 'realestate', dateToDay(2000, 1, 3)],
      ['crypto 2010', 'crypto', dateToDay(2010, 1, 1)],
      ['crypto 2013', 'crypto', dateToDay(2013, 1, 1)],
    ];
    const res: Record<string, number> = {};
    for (const [label, asset, from] of rows) {
      const m = SEEDS.map((seed) => hold(seed, asset, from));
      res[label] = mean(m);
      writeFileSync(OUT, `${label.padEnd(16)} ${fmt(mean(m)).padStart(8)}  (${fmt(Math.min(...m))} – ${fmt(Math.max(...m))})\n`, { flag: 'a' });
    }
    const a = SEEDS.map(angels);
    writeFileSync(OUT, `business angel   ${fmt(mean(a.map((x) => x.multiple))).padStart(8)}  (${fmt(Math.min(...a.map((x) => x.multiple)))} – ${fmt(Math.max(...a.map((x) => x.multiple)))}) · sur 20 tickets : ${mean(a.map((x) => x.failed)).toFixed(1)} faillites, ${mean(a.map((x) => x.sold)).toFixed(1)} ventes, meilleure vente ${fmt(Math.max(...a.map((x) => x.best)))}\n`, { flag: 'a' });
    writeFileSync(OUT, `(année de fin ${Math.floor(yearOf(END))})\n`, { flag: 'a' });
    expect(res['livret 2000']).toBeGreaterThan(1.3);
    expect(res['livret 2000']).toBeLessThan(2.2);
    expect(res['actions 2000']).toBeGreaterThan(1.5);
    expect(res['actions 2000']).toBeLessThan(5);
    expect(res['immobilier 2000']).toBeLessThan(5);
    expect(res['crypto 2010']).toBeLessThan(15);
    const angel = mean(a.map((x) => x.multiple));
    expect(angel).toBeGreaterThan(0.5);
    expect(angel).toBeLessThan(5);
  });
});
