// End of game report (pnpm sim): the same bot over 6 years, seeds 3 and 4, prudent and aggressive, with and without
// ambitions. Prints cash, revenue and fortune by year, and what the company spent its money on (ledger lines), so the
// curve of 2003-2005 and the use of big treasuries can be read. ENDGAME_OUT sets the file (default: the system temp folder).
import { appendFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatDate } from '../core/util';
import { DATA } from '../data';
import { BOT_PRODUCT, playBot, type BotReport, type Strategy } from './bot';
import type { AmbitionTemper } from './ambitionBot';

const OUT = process.env.ENDGAME_OUT ?? join(tmpdir(), 'pivot-endgame-report.txt');
writeFileSync(OUT, '');
const out = (line: string) => appendFileSync(OUT, line + '\n');

const k = (v: number) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)} M` : `${Math.round(v / 1000)} k`);

function print(label: string, r: BotReport): void {
  out(`\n${label} · graine ${r.seed} · ${r.status} au ${formatDate(r.endDay)}${r.ambition.end ? ` (fin : ${r.ambition.end})` : ''}`);
  out('année   trésorerie   revenus/mois   fortune   utilisateurs  équipe  étape');
  for (const row of r.rows) out([row.year, k(row.cash), k(row.revenue), k(row.fortune), k(row.users), row.people].map((v) => String(v).padStart(11)).join(' ') + '  ' + row.stage);
  r.spend.forEach((year, i) => {
    const top = Object.entries(year).filter(([, v]) => Math.abs(v) >= 1000).sort((a, b) => b[1] - a[1]).map(([line, v]) => `${line} ${k(v)}`);
    out(`  dépenses ${2000 + i} : ${top.join(' · ') || 'rien'}`);
  });
  const counts = r.ambition.decisions.reduce<Record<string, number>>((x, d) => ((x[d] = (x[d] ?? 0) + 1), x), {});
  out(`  décisions : ${Object.entries(counts).map(([c, n]) => `${c.replace(/^[a-z]+\//, '')} ×${n}`).join(', ') || 'aucune'}`);
  out(`  crises : ${r.crises.count} (${r.crises.grave} graves) · ${r.crises.ids.join(', ')}`);
}

describe('endgame', () => {
  const cases: [Strategy, AmbitionTemper | undefined][] = [['prudent', undefined], ['aggressive', undefined], ['prudent', 'prudent'], ['aggressive', 'aggressive']];
  for (const [strategy, temper] of cases) {
    it(`${strategy}${temper ? ' with ambitions' : ''} over 6 years`, () => {
      for (const seed of [3, 4]) {
        const r = playBot(strategy, seed, 6, DATA, BOT_PRODUCT, temper ? { ambition: temper } : {});
        print(`${strategy}${temper ? ` + ambitions ${temper}` : ''}`, r);
        expect(r.rows.length).toBeGreaterThan(0);
      }
    }, 1_200_000);
  }
});
