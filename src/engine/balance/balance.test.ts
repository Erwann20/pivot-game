// Balance report: plays several games with the bot and prints a yearly table (pnpm sim).
// The assertions only catch broken economies; the printed table is what the balancing is read from.
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDate } from '../core/util';
import { playBot, type Strategy } from './bot';

const STRATEGIES: Strategy[] = ['passive', 'prudent', 'aggressive'];
/** the report is written to a file (vitest hides console output of passing tests); path from BALANCE_OUT */
const OUT = process.env.BALANCE_OUT ?? 'balance-report.txt';
writeFileSync(OUT, '');
const out = (line: string) => appendFileSync(OUT, line + '\n');

describe('balance', () => {
  for (const strategy of STRATEGIES) {
    it(`${strategy} player over 5 years`, () => {
      const reports = [1, 2, 3].map((seed) => playBot(strategy, seed, 5));
      for (const r of reports) {
        out(`\n${strategy} · graine ${r.seed} · ${r.status} au ${formatDate(r.endDay)} · lancement ${r.launchDay === null ? 'jamais' : formatDate(r.launchDay)}`);
        out('année  trésorerie  utilisateurs  revenus/mois  équipe  fortune');
        for (const row of r.rows) out([row.year, row.cash, row.users, row.revenue, row.people, row.fortune].map((v) => String(v).padStart(11)).join(' '));
      }
      if (strategy !== 'passive') {
        // a player who works ships a product in the first months
        for (const r of reports) expect(r.launchDay).not.toBeNull();
      }
    }, 120000);
  }
});
