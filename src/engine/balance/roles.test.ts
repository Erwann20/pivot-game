// Balance of the roles (pnpm sim): the founder alone must plateau; each first hire must pay or help within 3 to 6
// months, each in its own way; a balanced team must clearly beat eight developers. Prints a report to read the balance
// from (ROLES_OUT, default roles-report.txt); the assertions only catch what would break the design.
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Role } from '../core/types';
import { monthIndex } from '../core/util';
import { DATA } from '../data';
import { BOT_PRODUCT, playBot, type BotReport, type Strategy } from './bot';

const OUT = process.env.ROLES_OUT ?? 'roles-report.txt';
writeFileSync(OUT, '');
const out = (line: string) => appendFileSync(OUT, line + '\n');
const SEEDS = (process.env.ROLES_SEEDS ?? '1,2,3').split(',').map(Number);
const YEARS = 3;

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const pad = (v: string | number, n = 9) => String(v).padStart(n);

/** the month row of a report at a month index (or the last one before) */
function monthAt(r: BotReport, month: number) {
  return r.months.filter((m) => m.month <= month).at(-1) ?? { month, users: 0, revenue: 0, cash: 0, quality: 0, satisfaction: 0, tickets: 0, bugs: 0 };
}

interface Line {
  name: string;
  reports: BotReport[];
}

function summary(l: Line) {
  const r = l.reports;
  const at = (month: number, f: (m: ReturnType<typeof monthAt>) => number) => Math.round(avg(r.map((x) => f(monthAt(x, month)))));
  return {
    users2000: at(11, (m) => m.users),
    users2001: at(23, (m) => m.users),
    users2002: at(35, (m) => m.users),
    revenue2002: at(35, (m) => m.revenue),
    cash2002: at(35, (m) => m.cash),
    fortune: Math.round(avg(r.map((x) => x.rows.at(-1)?.fortune ?? 0))),
    quality: Math.round(avg(r.map((x) => x.rows.at(-1)?.quality ?? 0))),
    satisfaction: Math.round(avg(r.map((x) => x.rows.at(-1)?.satisfaction ?? 0))),
    contracts: Math.round(avg(r.map((x) => x.rows.at(-1)?.contracts ?? 0))),
    bankrupt: r.filter((x) => x.status !== 'playing').length,
  };
}

function table(title: string, lines: Line[]) {
  out(`\n${title}`);
  out(`${'scénario'.padEnd(22)}${pad('util. 2000')}${pad('util. 2001')}${pad('util. 2002')}${pad('rev./mois', 10)}${pad('trésor.', 10)}${pad('fortune', 10)}${pad('qualité', 8)}${pad('satisf.', 8)}${pad('contrats', 9)}${pad('faillites', 10)}`);
  for (const l of lines) {
    const x = summary(l);
    out(`${l.name.padEnd(22)}${pad(x.users2000)}${pad(x.users2001)}${pad(x.users2002)}${pad(x.revenue2002, 10)}${pad(x.cash2002, 10)}${pad(x.fortune, 10)}${pad(x.quality, 8)}${pad(x.satisfaction, 8)}${pad(x.contracts, 9)}${pad(x.bankrupt, 10)}`);
  }
}

/** the effect of a hire compared with the founder alone (same seeds), 3 and 6 months after the arrival */
function hireEffect(solo: BotReport[], plus: BotReport[]) {
  const rows = plus.map((p, i) => {
    const s = solo[i];
    const arrival = p.hireDay === null ? null : monthIndex(p.hireDay);
    if (arrival === null) return null;
    const d = (k: number, f: (m: ReturnType<typeof monthAt>) => number) => f(monthAt(p, arrival + k)) - f(monthAt(s, arrival + k));
    return { users3: d(3, (m) => m.users), users6: d(6, (m) => m.users), revenue6: d(6, (m) => m.revenue), cash6: d(6, (m) => m.cash), cash12: d(12, (m) => m.cash), arrival };
  });
  const ok = rows.filter((x): x is NonNullable<typeof x> => !!x);
  return {
    arrival: Math.round(avg(ok.map((x) => x.arrival))),
    users3: Math.round(avg(ok.map((x) => x.users3))),
    users6: Math.round(avg(ok.map((x) => x.users6))),
    revenue6: Math.round(avg(ok.map((x) => x.revenue6))),
    cash6: Math.round(avg(ok.map((x) => x.cash6))),
    cash12: Math.round(avg(ok.map((x) => x.cash12))),
  };
}

const ROLES: Role[] = ['developer', 'designer', 'support', 'marketing', 'sales'];

describe('roles', () => {
  it('the founder alone plateaus, each first hire helps in its own way, a balanced team beats eight developers', () => {
    const play = (st: Strategy, plus?: Role, also?: Role[]) => SEEDS.map((seed) => playBot(st, seed, YEARS, DATA, BOT_PRODUCT, { plus, also }));
    const solo = play('solo');
    const plus = Object.fromEntries(ROLES.map((r) => [r, play('solo', r)])) as Record<Role, BotReport[]>;
    table(`fondateur seul et fondateur + un métier · petites annonces, publicité · ${YEARS} ans · graines ${SEEDS.join(', ')}`, [
      { name: 'seul', reports: solo },
      ...ROLES.map((r) => ({ name: `+ ${r}`, reports: plus[r] })),
    ]);
    out('\neffet de l’embauche par rapport au fondateur seul (mêmes graines) : différence à +3 et +6 mois de l’arrivée');
    out(`${'métier'.padEnd(14)}${pad('arrivée', 10)}${pad('util. +3', 10)}${pad('util. +6', 10)}${pad('rev. +6', 10)}${pad('trés. +6', 10)}${pad('trés. +12', 10)}`);
    for (const r of ROLES) {
      const e = hireEffect(solo, plus[r]);
      out(`${r.padEnd(14)}${pad(e.arrival, 10)}${pad(e.users3, 10)}${pad(e.users6, 10)}${pad(e.revenue6, 10)}${pad(e.cash6, 10)}${pad(e.cash12, 10)}`);
    }

    const balanced = play('balanced');
    const devs = play('devs');
    const devsManager = play('devs', undefined, ['manager']);
    table('équipes de 8 · même rythme d’embauche et même budget', [
      { name: 'équilibrée', reports: balanced },
      { name: '8 développeurs', reports: devs },
      { name: '8 dév. + manager', reports: devsManager },
    ]);

    // the founder alone: a plateau of a few thousand to a few tens of thousands of users, no fortune
    const s = summary({ name: 'seul', reports: solo });
    expect(s.users2001).toBeGreaterThan(2000);
    expect(s.users2002).toBeLessThan(60000);
    // a balanced team clearly beats eight developers
    const b = summary({ name: 'b', reports: balanced });
    const d = summary({ name: 'd', reports: devs });
    expect(b.users2002).toBeGreaterThan(d.users2002 * 1.2);
    expect(b.revenue2002).toBeGreaterThan(d.revenue2002 * 1.2);
  }, 900000);
});
