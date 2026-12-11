import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../../engine/core/types';
import { ambitionOf, newBoard } from '../../../engine/systems/ambition';
import { demoGame, emptyGame } from '../demo/demoState';
import { FinancesView } from '../FinancesPanel';
import { MarketView } from '../MarketPanel';
import { AmbitionsView } from './AmbitionsPanel';

/** a game well into its ambitions: a board with a target, an IPO, an offer, a subsidiary, a country */
function ambitious(): GameState {
  const g = demoGame();
  const a = ambitionOf(g);
  a.stage = 'group';
  a.reached.startup = g.clock.day - 600;
  a.reached.scaleup = g.clock.day - 300;
  a.reached.group = g.clock.day - 10;
  a.board = { ...newBoard(), seats: 2, rounds: 1, stakes: [{ holderId: 'fund-x', name: 'Fusée Ventures', invested: 1_000_000, preference: 1.5 }] };
  a.board.target = { revenue: 200_000, from: 50_000, startDay: g.clock.day - 100, deadline: g.clock.day + 300, series: 'A' };
  a.sheets.push({ id: 'ts1', fund: 'Sésame Capital', fundId: 'sesame', series: 'B', style: 'calm', amount: 2_000_000, preMoney: 10_000_000, growth: 2, months: 24, seats: 1, preference: 1, expiresDay: g.clock.day + 20, status: 'pending' });
  a.ipo = { status: 'listed', day: g.clock.day - 200, price: 12, ipoPrice: 10, raised: 30_000_000, quarter: 0, expected: 900_000, results: [], misses: 0, lockupDay: g.clock.day - 20, lastSaleDay: null, history: [] };
  a.buyouts.push({ id: 'bo1', buyer: 'Orbis', buyerId: 'hallberg', price: 90_000_000, day: g.clock.day, expiresDay: g.clock.day + 30, status: 'pending' });
  a.markets.push({ country: 'be', day: g.clock.day - 50, monthly: 15_000, setup: 120_000 });
  const c = g.competitors[0];
  if (c) a.subsidiaries.push({ competitorId: c.id, boughtDay: g.clock.day - 40, price: 500_000, mode: 'grow', baseMarketing: 3000, revenue: 20_000, costs: 15_000 });
  return g;
}

describe('ambition screens render', () => {
  for (const [name, make] of [['new', emptyGame], ['filled', demoGame], ['ambitious', ambitious]] as const) {
    it(`every screen renders (${name} game)`, () => {
      const g = make();
      const competitor = g.competitors[0]?.id ?? 'x';
      const list: [string, React.ReactElement][] = [
        ...[null, 'stages', 'ranking', 'career'].map((sub) => [`ambitions ${sub}`, <AmbitionsView g={g} sub={sub} />] as [string, React.ReactElement]),
        ...['rounds', 'board', 'ipo', 'exit', 'buyout:bo1', 'funding'].map((sub) => [`finances ${sub}`, <FinancesView g={g} sub={sub} />] as [string, React.ReactElement]),
        ...['group', `buy:${competitor}`, `competitor:${competitor}`, null].map((sub) => [`marche ${sub}`, <MarketView g={g} sub={sub} />] as [string, React.ReactElement]),
      ];
      for (const [label, el] of list) {
        const html = renderToStaticMarkup(el);
        expect(html.length, label).toBeGreaterThan(50);
        expect(html, label).not.toMatch(/NaN|undefined|Infinity/);
      }
    });
  }

  it('shows the stage, the objectives and the ranking', () => {
    const g = ambitious();
    const html = renderToStaticMarkup(<AmbitionsView g={g} sub={null} />);
    expect(html).toContain('Groupe');
    expect(html).toContain('Fortunes de la tech');
    expect(html).toContain('(toi)');
  });
});
