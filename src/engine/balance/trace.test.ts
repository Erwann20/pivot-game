// Monthly trace of one bot game (pnpm sim, for balancing by hand): TRACE=strategy[:role] TRACE_SEED=1 TRACE_YEARS=3.
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import type { Role } from '../core/types';
import { formatMonth } from '../core/util';
import { DATA } from '../data';
import { newGame, simulateDays } from '../game';
import { BOT_PRODUCT, BOT_SETUP, botDay, type Strategy } from './bot';
import { contractRevenue, openLeads, waitDays } from '../systems/products';

const spec = process.env.TRACE;

describe.skipIf(!spec)('trace', () => {
  it('prints a monthly trace', () => {
    const [st, plus] = (spec ?? 'solo').split(':') as [Strategy, Role | undefined];
    const OUT = process.env.TRACE_OUT ?? 'trace.txt';
    writeFileSync(OUT, '');
    const out = (l: string) => appendFileSync(OUT, l + '\n');
    const s = newGame({ ...BOT_SETUP, seed: Number(process.env.TRACE_SEED ?? 1) });
    const tasks: Record<string, number> = {};
    out('mois        util  gain/j  qual satis  tick  attente  bugs  inc  aware  leads contrats revenu  tréso  équipe  tâches du fondateur');
    for (let d = 0; d < 365 * Number(process.env.TRACE_YEARS ?? 3) && s.status === 'playing'; d++) {
      botDay(s, st, DATA, BOT_PRODUCT, { plus });
      const f = s.people[0];
      const k = f.task?.kind ?? 'none';
      tasks[k] = (tasks[k] ?? 0) + 1;
      const n = s.company.months.length;
      simulateDays(s, 1);
      if (s.company.months.length > n) {
        const p = s.products[0];
        const m = s.company.months.at(-1)!;
        const o = p?.ops;
        const t = Object.entries(tasks).map(([a, b]) => `${a}:${b}`).join(' ');
        for (const key of Object.keys(tasks)) delete tasks[key];
        const costs = Object.entries(m.lines).filter(([k]) => !['revenue', 'equity', 'loanIn'].includes(k)).map(([k, v]) => `${k.slice(0, 4)}=${Math.round(v)}`).join(' ');
        out(`${formatMonth(m.month, true).padEnd(10)} ${String(p?.users ?? 0).padStart(6)} ${String(Math.round(p?.gain ?? 0)).padStart(6)} ${String(Math.round(p?.quality ?? 0)).padStart(5)} ${String(Math.round(o?.satisfaction ?? 0)).padStart(5)} ${String(Math.round(o?.tickets ?? 0)).padStart(5)} ${(p ? waitDays(p) : 0).toFixed(1).padStart(8)} ${String(Math.round(p?.bugs ?? 0)).padStart(5)} ${String(o?.incidents.length ?? 0).padStart(4)} ${String(Math.round(o?.awareness ?? 0)).padStart(6)} ${String(p ? openLeads(p).length : 0).padStart(6)} ${String(Math.round(p ? contractRevenue(p, s.clock.day) : 0)).padStart(8)} ${String(Math.round(m.lines.revenue ?? 0)).padStart(6)} ${String(Math.round(s.company.cash)).padStart(6)} ${String(s.people.length).padStart(6)}  ${t}  | ${costs}`);
      }
    }
    out(`fin : ${s.status}`);
  }, 300000);
});
