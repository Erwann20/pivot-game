// Routes: every target the engine writes in a notification still leads somewhere (a panel, a page of a section), the
// old routes are redirected, and each screen belongs to a page of its section (the tab lit at the top).
import { describe, expect, it } from 'vitest';
import type { Tab } from '../engine/core/types';
import { PANELS } from '../ui/panels/registry';
import { ownerPage, SECTIONS, sectionOf } from '../ui/shell/sections';
import { resolveRoute } from './routes';

/** the shapes of the targets the engine notifies (grep « tab: » in src/engine) */
const TARGETS: [Tab, string | null][] = [
  ['produits', null], ['produits', 'p1'], ['produits', 'p1:board'], ['produits', 'p1:money'], ['produits', 'new'], ['produits', 'ecosystem'], ['produits', 'ecosystem:p2'], ['produits', 'infra:product:p1'],
  ['equipe', null], ['equipe', 'person:x'], ['equipe', 'task:x'], ['equipe', 'org'], ['equipe', 'hire'], ['equipe', 'hire:support'], ['equipe', 'candidate:c1'], ['equipe', 'candidates'], ['equipe', 'jobs'],
  ['finances', null], ['finances', 'board'], ['finances', 'ipo'], ['finances', 'rounds'], ['finances', 'funding'], ['finances', 'offer:o1'], ['finances', 'buyout:b1'], ['finances', 'exit'], ['finances', 'moi'],
  ['marche', null], ['marche', 'competitor:c1'], ['marche', 'group'],
  ['actus', null], ['actus', 'crise:k1'], ['actus', 'crise'],
  ['ambitions', null], ['moi', null], ['plus', null], ['bureau', 'x'],
];

describe('routes', () => {
  it('redirects the old routes', () => {
    expect(resolveRoute('produits', 'ecosystem:p2')).toEqual({ tab: 'produits', sub: 'p2' });
    expect(resolveRoute('produits', 'ecosystem:')).toEqual({ tab: 'produits', sub: 'ecosystem' });
    expect(resolveRoute('equipe', 'candidates')).toEqual({ tab: 'equipe', sub: null });
    expect(resolveRoute('equipe', 'recrutement')).toEqual({ tab: 'equipe', sub: null });
    expect(resolveRoute('equipe', 'jobs')).toEqual({ tab: 'equipe', sub: null });
    expect(resolveRoute('finances', 'moi')).toEqual({ tab: 'moi', sub: null });
    expect(resolveRoute('actus', 'crise')).toEqual({ tab: 'actus', sub: 'crises' });
    expect(resolveRoute('plus', null)).toEqual({ tab: 'plus', sub: 'saves' });
    expect(resolveRoute('bureau', 'x')).toEqual({ tab: 'bureau', sub: null });
    expect(resolveRoute('bureau', 'decor')).toEqual({ tab: 'bureau', sub: 'decor' });
    expect(resolveRoute('equipe', '')).toEqual({ tab: 'equipe', sub: null });
  });

  it('never lands nowhere: every notification target has a panel and a page of its section', () => {
    for (const [tab, sub] of TARGETS) {
      const r = resolveRoute(tab, sub);
      if (r.tab === 'bureau') continue;
      expect(r.tab === 'plus' || !!PANELS[r.tab], `${tab} ${sub}`).toBe(true);
      expect(sectionOf(r.tab), `${tab} ${sub}`).not.toBeNull();
      expect(ownerPage(r.tab, r.sub), `${tab} ${sub}`).not.toBeNull();
    }
  });

  it('lights the right tab: two pages per section at most, every other screen belongs to one of them', () => {
    expect(ownerPage('equipe', 'person:x')?.label).toBe('Personnes');
    expect(ownerPage('equipe', 'org:x')?.label).toBe('Organigramme');
    expect(ownerPage('equipe', 'hire:team:t1')?.label).toBe('Personnes');
    expect(ownerPage('equipe', 'candidate:c1')?.label).toBe('Personnes');
    expect(ownerPage('produits', 'infra:machine:m1')?.label).toBe('Infrastructure');
    expect(ownerPage('produits', 'portfolio')?.label).toBe('Produits');
    expect(ownerPage('produits', 'ecosystem')?.label).toBe('Produits');
    expect(ownerPage('actus', 'crise:k1')?.label).toBe('Actualités');
    expect(ownerPage('actus', 'crises')?.label).toBe('Actualités');
    expect(ownerPage('finances', 'offer:o1')?.label).toBe('Société');
    expect(ownerPage('finances', 'funding')?.label).toBe('Société');
    expect(ownerPage('ambitions', 'ranking')?.label).toBe('Ambitions');
    for (const sec of SECTIONS) if (sec.id !== 'partie') expect(sec.pages.length, sec.id).toBeLessThanOrEqual(2);
  });
});
