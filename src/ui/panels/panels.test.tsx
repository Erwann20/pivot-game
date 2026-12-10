// Panels: every screen renders with a filled game and with a new one, and the small computations hold.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../engine/core/types';
import { featureProgress, fitScore, lifeStage, taskLabel } from './common/derive';
import { thinLabels } from './common/charts';
import { demoGame, emptyGame } from './demo/demoState';
import { ledgerResult } from './finances/FinanceOverview';
import { dilution, loanPayment } from './finances/Funding';
import { FinancesView } from './FinancesPanel';
import { MarketView } from './MarketPanel';
import { MeView } from './MePanel';
import { NewsView } from './NewsPanel';
import { ProductsView } from './ProductsPanel';
import { TeamView } from './TeamPanel';

function screens(g: GameState): [string, () => string][] {
  const r = (el: React.ReactElement) => () => renderToStaticMarkup(el);
  const subs = (ids: (string | null)[], View: (p: { g: GameState; sub: string | null }) => React.ReactElement) => ids.map((sub) => [String(sub), r(<View g={g} sub={sub} />)] as [string, () => string]);
  const product = g.products[0]?.id;
  const person = g.people[g.people.length - 1].id;
  const candidate = g.candidates[0]?.id;
  const offer = g.company.offers[0]?.id;
  const competitor = g.competitors[0]?.id;
  return [
    ...subs([null, 'new', product ?? 'x', `${product ?? 'x'}:features`, `${product ?? 'x'}:board`, `${g.products[1]?.id ?? 'y'}:board`, g.products[1]?.id ?? 'y'], ProductsView),
    ...subs([null, `person:${person}`, `person:founder`, `task:${person}`, 'hire', `candidate:${candidate ?? 'x'}`, 'office'], TeamView),
    ...subs([null, 'funding', 'loan', 'angels', 'captable', `offer:${offer ?? 'x'}`], FinancesView),
    ...subs([null, `competitor:${competitor ?? 'x'}`], MarketView),
    ['moi', r(<MeView g={g} />)],
    ['actus', r(<NewsView g={g} />)],
  ];
}

describe('panels render', () => {
  for (const [name, make] of [['filled', demoGame], ['new', emptyGame]] as const) {
    it(`every screen renders (${name} game)`, () => {
      const g = make();
      for (const [sub, render] of screens(g)) {
        const html = render();
        expect(html.length, sub).toBeGreaterThan(50);
        expect(html, sub).not.toMatch(/NaN|undefined|Infinity/);
      }
    });
  }

  it('shows the filled game where it should', () => {
    const g = demoGame();
    expect(renderToStaticMarkup(<ProductsView g={g} sub={null} />)).toContain('Troczone');
    expect(renderToStaticMarkup(<ProductsView g={g} sub="p1" />)).toContain('Comptes membres');
    expect(renderToStaticMarkup(<TeamView g={g} sub={null} />)).toContain('Inès Morel');
    expect(renderToStaticMarkup(<FinancesView g={g} sub="offer:o1" />)).toContain('23,1');
    expect(renderToStaticMarkup(<MarketView g={g} sub={null} />)).toContain('Bazardo');
    expect(renderToStaticMarkup(<NewsView g={g} />)).toContain('Effet : ');
  });

  it('gives useful empty states', () => {
    const g = emptyGame();
    expect(renderToStaticMarkup(<ProductsView g={g} sub={null} />)).toContain('Ton premier produit');
    expect(renderToStaticMarkup(<TeamView g={g} sub={null} />)).toContain('Publie une annonce');
    // a new game opens with the news of its first day; the empty state is for a game without any
    expect(g.news.length).toBeGreaterThan(0);
    expect(renderToStaticMarkup(<NewsView g={g} />)).toContain(g.news[0].title);
    expect(renderToStaticMarkup(<NewsView g={{ ...g, news: [] }} />)).toContain('Rien de neuf');
  });

  it('shows the product board with its ideas and its product manager', () => {
    const g = demoGame();
    const p = g.products[0];
    const pm = g.people[g.people.length - 1];
    pm.role = 'product';
    pm.task = { kind: 'pm' };
    const live = p.features.find((f) => f.status === 'live')!;
    p.board = {
      cards: [],
      ideas: [{ id: 'i1', kind: 'improve', featureId: live.id, level: 2, source: 'users', segment: undefined, demand: 120, day: g.clock.day }],
      done: [],
      managerId: pm.id,
      auto: true,
      heading: 'quality',
      decisions: [{ day: g.clock.day, text: 'met « Comptes membres » en tête' }],
    };
    const html = renderToStaticMarkup(<ProductsView g={g} sub={`${p.id}:board`} />);
    // one column at a time until the panel is measured: « À faire » first, the idea counted in its pill
    expect(html).toContain('Idées (1)');
    expect(html).toContain('À faire (');
    expect(html).toContain('Automatique');
    expect(html).toContain('met « Comptes membres » en tête');
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
    expect(renderToStaticMarkup(<ProductsView g={g} sub={p.id} />)).toContain('Ouvrir le tableau');
    expect(renderToStaticMarkup(<TeamView g={g} sub={`task:${pm.id}`} />)).toContain('Pilotage des produits');
  });
});

describe('panel computations', () => {
  it('measures progress, fit and stage', () => {
    const g = demoGame();
    const p = g.products[0];
    const accounts = p.features.find((f) => f.id === 'accounts')!;
    expect(Math.round(featureProgress(accounts))).toBe(62);
    expect(taskLabel(g, g.people[0].task)).toBe('Comptes membres');
    expect(taskLabel(g, { kind: 'bugs', productId: 'p1' })).toBe('Bugs de Troczone');
    expect(fitScore(g.people[1], { dev: 1 })).toBe(7);
    expect(lifeStage(g, p)).toBe('growth');
    expect(lifeStage(g, g.products[1])).toBe('building');
  });

  it('computes money', () => {
    expect(dilution(150000, 500000)).toBeCloseTo(0.2308, 3);
    expect(loanPayment(20000, 48, 0.07)).toBeCloseTo(478.9, 0);
    expect(loanPayment(12000, 12, 0)).toBe(1000);
    expect(ledgerResult({ month: 0, lines: { revenue: 3000, salaries: 4800, equity: 25000, loanRepay: 300 } })).toBe(-1800);
  });

  it('thins axis labels', () => {
    const l = thinLabels(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'], 5);
    expect(l.filter(Boolean).length).toBeLessThanOrEqual(6);
    expect(l[0]).toBe('a');
    expect(l[10]).toBe('k');
  });
});
