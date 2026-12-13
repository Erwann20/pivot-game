// Panels: every screen renders with a filled game and with a new one, and the small computations hold.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../engine/core/types';
import { dateToDay } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { dispatch } from '../../engine/game';
import { featureProgress, fitScore, lifeStage, taskLabel, typeGroups, typeState } from './common/derive';
import { suggestedType, TypeStep } from './products/CreateProduct';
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
    ...subs([null, 'new', product ?? 'x', `${product ?? 'x'}:features`, `${product ?? 'x'}:board`, `${g.products[1]?.id ?? 'y'}:board`, g.products[1]?.id ?? 'y', `${product ?? 'x'}:campaigns`, `${product ?? 'x'}:deals`, `${product ?? 'x'}:money`, ...g.products.map((p) => `${p.id}:money`), ...g.products.flatMap((p) => p.features.filter((f) => f.status === 'live').map((f) => `${p.id}:feature:${f.id}`)), `${product ?? 'x'}:feature:nothing`], ProductsView),
    ...subs([null, `person:${person}`, `person:founder`, `task:${person}`, 'task:founder', 'hire', 'hire:support', 'hire:sales', 'hire:manager', `candidate:${candidate ?? 'x'}`, 'office', 'recrutement', 'org', `org:${person}`, 'filtre:idle', 'filtre:watch', 'filtre:developer'], TeamView),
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
    // the team is one dense list: who does what, on which product; the candidates wait on top of it, hired in one touch
    const team = renderToStaticMarkup(<TeamView g={g} sub={null} />);
    expect(team).toContain('Léa');
    expect(team).toContain('Recherche par catégorie');
    expect(team).toContain('Inès Morel');
    expect(team).toContain('Embaucher');
    expect(renderToStaticMarkup(<FinancesView g={g} sub="offer:o1" />)).toContain('23,1');
    expect(renderToStaticMarkup(<MarketView g={g} sub={null} />)).toContain('Bazardo');
    expect(renderToStaticMarkup(<NewsView g={g} />)).toContain('Effet : ');
    // the roles: the product's queues with the role that handles them, the job post with what it would change
    const sheet = renderToStaticMarkup(<ProductsView g={g} sub="p1" />);
    expect(sheet).toContain('Demandes de support');
    expect(sheet).toContain('Campagnes et contrats');
    expect(renderToStaticMarkup(<TeamView g={g} sub="hire:support" />)).toContain('Répond aux demandes');
    expect(renderToStaticMarkup(<TeamView g={g} sub="task:founder" />)).toContain('Diriger la société');
  });

  it('shows the monetization screen of each model and the sheet of a live feature', () => {
    const g = demoGame();
    const p = g.products.find((x) => x.stage === 'live')!;
    const money = (model: string) => {
      p.revenueModel = model;
      const html = renderToStaticMarkup(<ProductsView g={g} sub={`${p.id}:money`} />);
      expect(html, model).not.toMatch(/NaN|undefined|Infinity/);
      return html;
    };
    expect(money('ads')).toContain('Pression publicitaire');
    expect(money('ads')).toContain('Nécessite ta propre régie publicitaire');
    expect(money('subscription')).toContain('Formule gratuite');
    expect(money('commission')).toContain('Options pour les vendeurs');
    expect(money('sale')).toContain('Estimation');
    const f = p.features.find((x) => x.status === 'live')!;
    const sheet = renderToStaticMarkup(<ProductsView g={g} sub={`${p.id}:feature:${f.id}`} />);
    expect(sheet).toContain('Niveaux');
    expect(sheet).toContain('Refaire');
    expect(sheet).toContain('Utilisée par');
  });

  it('shows the named teams, the titles and the dedicated team of a product', () => {
    const g = demoGame();
    const [, lea, karim] = g.people;
    const r = dispatch(g, { type: 'team/createTeam', name: 'Équipe Troczone', leadId: lea.id, memberIds: [karim.id], productId: 'p1' });
    expect(r.ok).toBe(true);
    dispatch(g, { type: 'team/setTitle', personId: lea.id, title: 'Lead dev' });
    const team = renderToStaticMarkup(<TeamView g={g} sub={null} />);
    expect(team).toContain('Équipe Troczone');
    expect(team).toContain('Tâche pour tous');
    expect(team).toContain('Lead dev');
    expect(renderToStaticMarkup(<TeamView g={g} sub={`person:${karim.id}`} />)).toContain('Intitulé et équipe');
    const sheet = renderToStaticMarkup(<ProductsView g={g} sub="p1" />);
    expect(sheet).toContain('Équipe dédiée');
    expect(sheet).toContain('Recruter pour l’équipe');
    expect(renderToStaticMarkup(<TeamView g={g} sub={`hire:team:${r.ok ? r.id : ''}`} />)).toContain('Pour Équipe Troczone');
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

describe('the catalogue by category', () => {
  const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

  it('shows the creation screen one category at a time, with later types greyed and undated', () => {
    const g = emptyGame();
    const groups = typeGroups(g);
    expect(groups.length).toBeGreaterThanOrEqual(10);
    // every type is either open or for later in 2000, none is gone yet
    expect(groups.reduce((a, x) => a + x.types.length, 0)).toBe(DATA.productTypes.filter((t) => t.toYear === undefined || t.toYear > 2000).length);
    const html = renderToStaticMarkup(<ProductsView g={g} sub="new" />);
    // the categories are a row of pills; the category of the type suggested (already chosen) is shown
    for (const x of groups) expect(html, x.name).toContain(x.name);
    const suggested = suggestedType(g);
    const first = groups.find((x) => x.types.some((t) => t.id === suggested))!;
    expect(html).toContain('Conseillé');
    expect(count(html, /role="radio" aria-checked="(true|false)" aria-label="[^"]*" class="pn-pill/g)).toBe(groups.length);
    expect(count(html, /class="pn-option /g)).toBe(first.open);
    expect(html).toContain('Marché : ');
    // the types that do not exist yet are greyed with « Plus tard », without any date (the first category with
    // something to start, as shown when nothing is chosen)
    const open = groups.find((x) => x.open > 0)!;
    const list = renderToStaticMarkup(<TypeStep g={g} typeId={null} suggested={null} onPick={() => {}} />);
    const later = open.types.filter((t) => typeState(g, t) === 'later');
    expect(later.length).toBeGreaterThan(0);
    expect(count(list, /class="pn-later"/g)).toBe(later.length);
    for (const t of later) expect(list).toContain(t.name);
    const laterHtml = list.slice(list.indexOf('class="pn-later"'));
    expect(laterHtml).toContain('Plus tard');
    expect(laterHtml).not.toMatch(/20[0-9]{2}/);
    // the AI wave is announced as a category, with nothing to start in 2000
    expect(groups.find((x) => x.id === 'ai')?.open).toBe(0);
  });

  it('only gives market tabs for the player’s own markets', () => {
    const g = demoGame();
    const html = renderToStaticMarkup(<MarketView g={g} sub={null} />);
    // one product type (classifieds) plus « Autres marchés », not the whole catalogue
    expect(count(html, /class="pn-pill/g)).toBe(2);
    expect(html).toContain('Autres marchés');
    // without any product, the market opens on the browser by category
    const empty = renderToStaticMarkup(<MarketView g={emptyGame()} sub={null} />);
    expect(empty).toContain('Explore les marchés');
    expect(count(empty, /class="pn-item"/g)).toBeLessThanOrEqual(10);
  });

  it('refuses a market that is gone or not there yet', () => {
    const g = emptyGame();
    const late = DATA.productTypes.find((t) => t.fromYear > 2010)!;
    expect(typeState(g, late)).toBe('later');
    const gone = DATA.productTypes.find((t) => t.toYear !== undefined)!;
    expect(typeState({ ...g, clock: { day: dateToDay(gone.toYear! + 1, 1, 1), hour: 9 } }, gone)).toBe('closed');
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
