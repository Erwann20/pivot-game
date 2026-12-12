// Messages report (pnpm sim): how many notices the player gets per month of play, and which ones repeat most.
// Same bot games as the balance report (prudent and aggressive, seeds 1 to 3, 6 years).
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameState, Notice } from '../core/types';
import { dateToDay, formatDate, isWeekend } from '../core/util';
import { DATA } from '../data';
import { newGame, simulateDays } from '../game';
import { BOT_PRODUCT, BOT_SETUP, botDay, type BotOptions, type Strategy } from './bot';

const OUT = process.env.MESSAGES_OUT ?? 'messages-report.txt';
writeFileSync(OUT, '');
const out = (line: string) => appendFileSync(OUT, line + '\n');

/** the template of a message: names, numbers and quoted parts blanked, to count the repeats */
const template = (t: string) =>
  t
    .replace(/« [^»]* »/g, '«…»')
    .replace(/[0-9][0-9  ,.]*/g, '#')
    .slice(0, 70);

interface Tally {
  months: number;
  total: number;
  byYear: number[];
  byLevel: Record<string, number>;
  templates: Map<string, number>;
}

/** plays a bot game and collects every notice as it appears */
function tally(strategy: Strategy, seed: number, years: number, opts: BotOptions): Tally {
  const s: GameState = newGame({ ...BOT_SETUP, seed });
  if (opts.ambition && !opts.decisions) opts = { ...opts, decisions: [] };
  const t: Tally = { months: 0, total: 0, byYear: [], byLevel: {}, templates: new Map() };
  // ids grow with the game's counter: a notice whose number is above the last one seen is new (a notice merged into an
  // older one keeps its id and is not counted again)
  const num = (n: Notice) => Number(n.id.slice(1));
  let seen = s.notices.reduce((a, n) => Math.max(a, num(n)), 0);
  const start = s.company.months.length;
  for (let d = 0; d < 365 * years && s.status === 'playing'; d++) {
    botDay(s, strategy, DATA, BOT_PRODUCT, opts);
    simulateDays(s, 1, DATA);
    const fresh = s.notices.filter((n) => num(n) > seen);
    for (const n of fresh) seen = Math.max(seen, num(n));
    const y = Math.floor(d / 365);
    for (const n of fresh) {
      t.total++;
      t.byYear[y] = (t.byYear[y] ?? 0) + 1;
      const level = n.level ?? 'info';
      t.byLevel[level] = (t.byLevel[level] ?? 0) + 1;
      const k = template(n.text);
      t.templates.set(k, (t.templates.get(k) ?? 0) + 1);
    }
  }
  t.months = s.company.months.length - start;
  return t;
}

describe('messages', () => {
  const results: Record<string, number> = {};
  const games: [string, Strategy, BotOptions][] = [
    ['prudent', 'prudent', {}],
    ['aggressive', 'aggressive', {}],
    ['prudent + ambitions', 'prudent', { ambition: 'prudent' }],
    ['aggressive + ambitions', 'aggressive', { ambition: 'aggressive' }],
  ];
  for (const [label, strategy, opts] of games) {
    it(`${label}: messages per month over 6 years`, () => {
      const all: Tally[] = [1, 2, 3].map((seed) => tally(strategy, seed, 6, opts));
      const months = all.reduce((a, t) => a + t.months, 0);
      const total = all.reduce((a, t) => a + t.total, 0);
      const perMonth = total / Math.max(1, months);
      results[label] = perMonth;
      out(`\n${label} · graines 1 à 3 · 6 ans · ${total} messages en ${months} mois · ${perMonth.toFixed(1)} par mois`);
      out(`par année (moyenne des graines, par mois) : ${[0, 1, 2, 3, 4, 5].map((y) => (all.reduce((a, t) => a + (t.byYear[y] ?? 0), 0) / all.length / 12).toFixed(1)).join(' · ')}`);
      const levels: Record<string, number> = {};
      for (const t of all) for (const [k, v] of Object.entries(t.byLevel)) levels[k] = (levels[k] ?? 0) + v;
      out(`par niveau : ${Object.entries(levels).map(([k, v]) => `${k} ${(v / months).toFixed(1)}/mois`).join(' · ')}`);
      const merged = new Map<string, number>();
      for (const t of all) for (const [k, v] of t.templates) merged.set(k, (merged.get(k) ?? 0) + v);
      out('messages les plus fréquents (total des 3 graines) :');
      for (const [k, v] of [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) out(`${String(v).padStart(6)}  ${k}`);
      if (process.env.MESSAGES_MAX) expect(perMonth).toBeLessThan(Number(process.env.MESSAGES_MAX));
    }, 900000);
  }

  // the start of the game (garage, 2000 to 2002): how often something asks for the player's attention (a decision:
  // world event, crisis, garage moment), in real minutes at speed ×2, and when the revenue takes off
  for (const strategy of ['prudent', 'aggressive'] as Strategy[]) {
    it(`${strategy}: pulse of the garage years`, () => {
      out(`\nrythme du garage · ${strategy} · jusqu’à la fin 2002 ou la sortie du garage`);
      out('graine  décisions  écart moyen (min réelles ×2)  écart max  premier objectif  2 500 €/mois  5 000 €/mois  moments');
      for (const seed of [1, 2, 3]) {
        const s: GameState = newGame({ ...BOT_SETUP, seed });
        const end = dateToDay(2003, 1, 1);
        /** real seconds of a day at ×2: 12 hours of 0.5 s, four times faster on weekends */
        const realSeconds = (day: number) => (isWeekend(day) ? 1.5 : 6);
        const moments: number[] = [];
        let lastEvent = s.fired['event:last'];
        let crises = 0;
        let firstObjective: number | null = null;
        let r2500: number | null = null;
        let r5000: number | null = null;
        while (s.clock.day < end && s.status === 'playing' && (s.ambition?.stage ?? 'garage') === 'garage') {
          botDay(s, strategy, DATA, BOT_PRODUCT);
          simulateDays(s, 1, DATA);
          const n = s.crises?.list.length ?? 0;
          if (s.fired['event:last'] !== lastEvent || n > crises) moments.push(s.clock.day);
          lastEvent = s.fired['event:last'];
          crises = n;
          if (firstObjective === null && s.ambition?.past.some((o) => o.status === 'done')) firstObjective = s.clock.day;
          const rev = s.company.months.at(-1)?.lines.revenue ?? 0;
          if (r2500 === null && rev >= 2500) r2500 = s.clock.day;
          if (r5000 === null && rev >= 5000) r5000 = s.clock.day;
        }
        const start = s.company.foundedDay;
        const points = [start, ...moments];
        const gaps: number[] = [];
        for (let i = 1; i < points.length; i++) {
          let sec = 0;
          for (let d = points[i - 1]; d < points[i]; d++) sec += realSeconds(d);
          gaps.push(sec / 60);
        }
        const avg = gaps.length ? gaps.reduce((a, g) => a + g, 0) / gaps.length : 0;
        const ids = (s.crises?.list ?? []).filter((c) => c.defId.startsWith('g-')).map((c) => c.defId.slice(2)).reverse().join(', ');
        const date = (d: number | null) => (d === null ? 'non' : formatDate(d)).padStart(16);
        out([String(seed).padStart(6), String(moments.length).padStart(10), avg.toFixed(1).padStart(29), Math.max(0, ...gaps).toFixed(1).padStart(10), date(firstObjective), date(r2500), date(r5000)].join(' ') + `  ${ids}`);
      }
    }, 900000);
  }
});
