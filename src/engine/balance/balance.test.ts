// Balance report: plays several games with the bot and prints a yearly table (pnpm sim).
// The assertions only catch broken economies; the printed table is what the balancing is read from.
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDate } from '../core/util';
import { DATA } from '../data';
import { bestRevenueModel, playBot, type Strategy } from './bot';

const STRATEGIES: Strategy[] = ['passive', 'solo', 'prudent', 'aggressive', 'inventor', 'platform'];
/** last-year revenue and status of each strategy (for the solo versus team check) */
const results: Partial<Record<Strategy, { revenue: number; users: number; bankrupt: number }>> = {};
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
        out('année  trésorerie  utilisateurs  revenus/mois  équipe  fortune     qualité  satisf.  contrats  métiers');
        for (const row of r.rows) out([row.year, row.cash, row.users, row.revenue, row.people, row.fortune, row.quality, row.satisfaction, row.contracts].map((v) => String(v).padStart(11)).join(' ') + '  ' + row.roles);
        if (r.inventions || r.innovations.length) out(`inventions en ligne : ${r.inventions} · innovations : ${r.innovations.join(', ') || 'aucune'}`);
        out(`cadence : ${r.paces.careful} fonctionnalités au rythme normal, ${r.paces.fast} cartes passées au plus vite · courses gagnées ${r.paces.won}, perdues ${r.paces.lost} · charge du fondateur en fin d’année : ${r.loads.map((v) => `${Math.round(v * 100)} %`).join(', ')}`);
        if (r.brick !== undefined) out(r.brick ? `brique : lancée ${r.brick.launchDay === null ? 'jamais' : formatDate(r.brick.launchDay)} · ${r.brick.clients} clients B2B (${r.brick.contracts} € par mois) · ${r.brick.leads} prospects · ${r.brick.lost} départs ou fins · revenus du dernier mois ${r.brick.revenue} €` : 'brique : jamais commencée');
      }
      if (strategy !== 'passive') {
        // a player who works ships a product in the first months
        for (const r of reports) expect(r.launchDay).not.toBeNull();
      }
      const avg = (f: (r: (typeof reports)[number]) => number) => reports.reduce((a, r) => a + f(r), 0) / reports.length;
      results[strategy] = { revenue: avg((r) => r.rows.at(-1)?.revenue ?? 0), users: avg((r) => r.rows.at(-1)?.users ?? 0), bankrupt: reports.filter((r) => r.status !== 'playing').length };
    }, 480000);
  }

  it('the founder alone plateaus far below the players who hire, without going bankrupt', () => {
    const solo = results.solo;
    const prudent = results.prudent;
    const aggressive = results.aggressive;
    if (!solo || !prudent || !aggressive) return;
    out(`\nseul contre équipe, revenus du dernier mois (moyenne des graines) : seul ${Math.round(solo.revenue)} €, prudent ${Math.round(prudent.revenue)} €, agressif ${Math.round(aggressive.revenue)} €`);
    expect(solo.bankrupt).toBe(0);
    expect(solo.revenue).toBeGreaterThan(0);
    expect(solo.revenue * 10).toBeLessThan(prudent.revenue);
    expect(solo.revenue * 10).toBeLessThan(aggressive.revenue);
  });

  it('every product type open in 2000, prudent player over 3 years', () => {
    // the catalogue's balance: same player, same marketing, each type with its best paying revenue model
    out('\ntypes de 2000 · prudent · 3 ans · moyenne des graines 1 à 3 · modèle le plus rémunérateur');
    out('type                   modèle         lancement  util. 2001  util. 2002  revenus/mois  trésorerie');
    const rows: { id: string; revenue: number }[] = [];
    for (const t of DATA.productTypes.filter((x) => x.fromYear <= 2000 && x.category !== 'platform')) {
      const model = bestRevenueModel(DATA, t.id);
      const reports = [1, 2, 3].map((seed) => playBot('prudent', seed, 3, DATA, { typeId: t.id, revenueModel: model }));
      const avg = (f: (r: (typeof reports)[number]) => number) => Math.round(reports.reduce((a, r) => a + f(r), 0) / reports.length);
      const launch = avg((r) => r.launchDay ?? 0);
      const revenue = avg((r) => r.rows.at(-1)?.revenue ?? 0);
      rows.push({ id: t.id, revenue });
      out([t.id.padEnd(22), model.padEnd(14), formatDate(launch).padStart(10), String(avg((r) => r.rows[1]?.users ?? 0)).padStart(11), String(avg((r) => r.rows[2]?.users ?? 0)).padStart(11), String(revenue).padStart(13), String(avg((r) => r.rows.at(-1)?.cash ?? 0)).padStart(11)].join(' '));
      for (const r of reports) expect(r.launchDay, t.id).not.toBeNull();
    }
  }, 600000);
});
