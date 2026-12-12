// Balance report: plays several games with the bot and prints a yearly table (pnpm sim).
// The assertions only catch broken economies; the printed table is what the balancing is read from.
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDate } from '../core/util';
import { DATA } from '../data';
import { bestRevenueModel, BOT_PRODUCT, playBot, type Strategy } from './bot';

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
        const k = r.crises;
        out(`crises : ${k.count} (${k.grave} graves, ${k.good} bonnes surprises, ${k.expired} sans réponse) · bilan direct ${k.money} € et ${k.users} utilisateurs · ${k.ids.join(', ') || 'aucune'}`);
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
  it('crises: how often they come and what they cost, with and without', () => {
    // same bot, same seeds: a game with crises against the same game without any (flags.calm)
    out('\ncrises · 5 ans · graines 1 à 3 · même joueur avec et sans crises');
    out('stratégie    difficulté  graine  crises/an  graves  bonnes  bilan direct €  utilisateurs   trésorerie 2004 (sans)      fortune 2004 (sans)   statut');
    const byType = new Map<string, { n: number; money: number; users: number }>();
    for (const strategy of ['prudent', 'aggressive'] as Strategy[]) {
      for (const difficulty of ['normal', 'hard'] as const) {
        for (const seed of [1, 2, 3]) {
          const r = playBot(strategy, seed, 5, DATA, undefined, { difficulty });
          const calm = playBot(strategy, seed, 5, DATA, undefined, { difficulty, noCrises: true });
          const k = r.crises;
          const last = r.rows.at(-1);
          const lastCalm = calm.rows.at(-1);
          const years = Math.max(1, r.rows.length);
          out([strategy.padEnd(12), difficulty.padEnd(10), String(seed).padStart(6), (k.count / years).toFixed(1).padStart(10), String(k.grave).padStart(7), String(k.good).padStart(7), String(k.money).padStart(15), String(k.users).padStart(13), `${last?.cash ?? 0} (${lastCalm?.cash ?? 0})`.padStart(26), `${last?.fortune ?? 0} (${lastCalm?.fortune ?? 0})`.padStart(24), `  ${r.status}`].join(' '));
          for (const id of k.ids) {
            const t = byType.get(id) ?? { n: 0, money: 0, users: 0 };
            t.n++;
            byType.set(id, t);
          }
          // a reasonable player is never driven to bankruptcy by the crises
          expect(r.status, `${strategy} ${difficulty} ${seed}`).toBe('playing');
        }
      }
    }
    out('\ncrises par type (toutes les parties ci-dessus) : ' + [...byType.entries()].sort((a, b) => b[1].n - a[1].n).map(([id, t]) => `${id} ${t.n}`).join(' · '));
  }, 1_800_000);
  // ambition system: stages crossed, decisions taken (funds, countries, acquisitions, stock market), end of the career
  for (const [strategy, temper] of [['aggressive', 'aggressive'], ['prudent', 'prudent']] as const) {
    it(`${strategy} player with ambitions over 9 years`, () => {
      const reports = [1, 2].map((seed) => playBot(strategy, seed, 9, DATA, BOT_PRODUCT, { ambition: temper }));
      for (const r of reports) {
        const a = r.ambition;
        out(`\nambitions ${temper} · graine ${r.seed} · ${r.status} au ${formatDate(r.endDay)}${a.end ? ` (fin : ${a.end})` : ''}`);
        out('année  trésorerie  utilisateurs  revenus/mois  équipe  fortune      étape');
        for (const row of r.rows) out([row.year, row.cash, row.users, row.revenue, row.people, row.fortune].map((v) => String(v).padStart(11)).join(' ') + '  ' + row.stage);
        out(`étapes : ${Object.entries(a.reached).map(([k, d]) => `${k} ${formatDate(d!)}`).join(' · ')}`);
        const counts = a.decisions.reduce<Record<string, number>>((x, d) => ((x[d] = (x[d] ?? 0) + 1), x), {});
        out(`décisions : ${Object.entries(counts).map(([k, n]) => `${k.replace('finance/', '')} ×${n}`).join(', ') || 'aucune'} · séries ${a.rounds} · pays ${a.countries} · filiales ${a.subsidiaries} · coté ${a.listed ? 'oui' : 'non'} · objectifs atteints ${a.objectives}`);
      }
      for (const r of reports) {
        const reached = r.ambition.reached;
        // a player who works gets past the garage, and nobody becomes a tech giant in a few years
        expect(reached.startup, `startup, seed ${r.seed}`).toBeDefined();
        expect(reached.giant).toBeUndefined();
        if (temper === 'aggressive') expect(r.ambition.rounds, `rounds, seed ${r.seed}`).toBeGreaterThan(0);
      }
      // several products and their datacenter: two long games
    }, 1_800_000);
  }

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
