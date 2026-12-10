// Balance report: plays several games with the bot and prints a yearly table (pnpm sim).
// The assertions only catch broken economies; the printed table is what the balancing is read from.
import { describe, expect, it } from 'vitest';
import { formatDate } from '../core/util';
import { playBot, type Strategy } from './bot';

const STRATEGIES: Strategy[] = ['passive', 'prudent', 'aggressive'];

describe('balance', () => {
  for (const strategy of STRATEGIES) {
    it(`${strategy} player over 5 years`, () => {
      const reports = [1, 2, 3].map((seed) => playBot(strategy, seed, 5));
      for (const r of reports) {
        console.log(`\n${strategy} · graine ${r.seed} · ${r.status} au ${formatDate(r.endDay)} · lancement ${r.launchDay === null ? 'jamais' : formatDate(r.launchDay)}`);
        console.table(r.rows);
      }
      if (strategy !== 'passive') {
        // a player who works ships a product in the first months
        for (const r of reports) expect(r.launchDay).not.toBeNull();
      }
    }, 120000);
  }
});
