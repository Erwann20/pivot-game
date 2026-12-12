// Delegation report (pnpm sim): the servers' notices, the failures and the users the outages cost over six years of
// a growing company, and how many products it runs in 2005. Written to delegation-report.txt (DELEGATION_OUT).
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatDate } from '../core/util';
import { DATA } from '../data';
import { BOT_PRODUCT, playBot, type BotReport, type Strategy } from './bot';
import type { AmbitionTemper } from './ambitionBot';

const OUT = process.env.DELEGATION_OUT ?? 'delegation-report.txt';
writeFileSync(OUT, '');
const out = (line: string) => appendFileSync(OUT, line + '\n');

const GAMES: [Strategy, AmbitionTemper, number][] = [
  ['aggressive', 'aggressive', 1],
  ['aggressive', 'aggressive', 2],
  ['prudent', 'prudent', 1],
];

function line(r: BotReport, temper: string): string {
  const k = r.infra;
  const m = Math.max(1, k.months);
  const all = Object.values(k.notices).reduce((a, v) => a + v, 0);
  const per = (v: number) => (v / m).toFixed(1);
  return [
    `${r.strategy}/${temper}`.padEnd(30),
    String(r.seed).padStart(3),
    `${r.status} ${formatDate(r.endDay)}`.padEnd(22),
    String(k.failures).padStart(8),
    per(k.failures).padStart(7),
    String(all).padStart(9),
    per(all).padStart(7),
    String(k.notices.overheat).padStart(10),
    String(k.notices.hot).padStart(7),
    String(k.notices.saturated).padStart(9),
    String(k.lost).padStart(12),
    String(k.products[4] ?? k.products.at(-1) ?? 0).padStart(10),
    String(k.products.at(-1) ?? 0).padStart(8),
    String(r.rows.at(-1)?.users ?? 0).padStart(12),
    String(r.rows.at(-1)?.revenue ?? 0).padStart(12),
  ].join(' ');
}

describe('delegation', () => {
  it('servers and products of a growing company over 6 years', () => {
    out('délégation · 6 ans · joueurs avec ambitions');
    out('joueur                         gr. fin                     pannes  /mois  messages  /mois  surchauffe  chaud  saturés  util.perdus  prod.2005  prod.fin  utilisateurs  revenus/mois');
    for (const [strategy, temper, seed] of GAMES) {
      for (const manual of [true, false]) {
        const r = playBot(strategy, seed, 6, DATA, BOT_PRODUCT, { ambition: temper, manualInfra: manual, oneProduct: manual });
        out(line(r, `${temper}${manual ? ' (avant)' : ''}`));
        out(`  notices : ${Object.entries(r.infra.notices).map(([k, v]) => `${k} ${v}`).join(' · ')} · produits par an : ${r.infra.products.join(', ')}`);
        expect(r.launchDay).not.toBeNull();
      }
    }
  }, 1_800_000);
});
