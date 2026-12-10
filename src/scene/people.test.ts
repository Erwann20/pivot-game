import { describe, expect, it } from 'vitest';
import type { GameState, Person, Product } from '../engine/core/types';
import { dateToDay } from '../engine/core/util';
import { DATA } from '../engine/data';
import { newGame } from '../engine/game';
import { layoutFor } from './layouts';
import { moodOf, officeView, presence, taskLabel, tiredOf } from './people';

const look = { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' };
const setup = { founderName: 'Camille Durand', companyName: 'Kelvia', look, skills: { dev: 6, design: 3, sales: 4, management: 2 }, country: 'fr', region: 'ara', difficulty: 'normal' as const, investment: 25000, seed: 3 };
const MONDAY = dateToDay(2000, 5, 22);
const SATURDAY = dateToDay(2000, 5, 27);

const product: Product = {
  id: 'p1', name: 'Petitsprix', typeId: 'classifieds', stage: 'building', createdDay: 0, launchDay: null, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' },
  features: [{ id: 'search', status: 'building', mode: 'careful', total: { dev: 120, design: 30 }, done: { dev: 45, design: 7.5 } }],
  quality: 60, bugs: 7.2, debt: 0, users: 0, revenueModel: 'ads', price: 2, marketing: 0, servers: 0, load: 0, monthRevenue: 0, history: [],
};

function employee(id: string, desk: number, extra: Partial<Person> = {}): Person {
  return { id, name: `Léa ${id}`, role: 'developer', seniority: 'junior', founder: false, look, skills: { dev: 5, design: 2, sales: 1, management: 1 }, tech: {}, traits: [], salary: 1900, energy: 80, morale: 80, task: { kind: 'sales' }, desk, hiredDay: 0, ...extra };
}

function game(hour: number, day = MONDAY): GameState {
  const s = newGame(setup);
  s.clock = { day, hour };
  s.products = [product];
  return s;
}

describe('office view', () => {
  it('names tasks in short French', () => {
    const s = game(10);
    expect(taskLabel({ kind: 'feature', productId: 'p1', featureId: 'search' }, s, DATA)).toBe('recherche par catégorie 35 %');
    expect(taskLabel({ kind: 'feature', productId: 'p1', featureId: 'search' }, s, DATA, true)).toBe('recherche pa… 35 %');
    expect(taskLabel({ kind: 'bugs', productId: 'p1' }, s, DATA)).toBe('bugs (7)');
    expect(taskLabel({ kind: 'training', techId: 'php4' }, s, DATA)).toBe('formation PHP 4');
    expect(taskLabel({ kind: 'rest' }, s, DATA)).toBe('pause');
    expect(taskLabel(null, s, DATA)).toBe('sans tâche');
  });

  it('seats people at their desk during work hours, with their mood and tiredness', () => {
    const s = game(10);
    s.people.push(employee('a', 1, { morale: 20, energy: 10 }), employee('b', 2, { task: null }), employee('c', 3, { task: { kind: 'rest' } }));
    const v = officeView(s, DATA, layoutFor('garage', 4), 4);
    expect(v.actors.map((a) => [a.short, a.pose, a.desk])).toEqual([['Camille', 'idle', 0], ['Léa', 'type', 1], ['Léa', 'idle', 2], ['Léa', 'rest', 3]]);
    expect(v.actors[1].mood).toBe('sad');
    expect(v.actors[1].tired).toBeGreaterThan(0.5);
    expect(v.desks.every((d) => d.owner && d.present)).toBe(true);
  });

  it('empties the office in the evening and at the weekend, except a few', () => {
    const late = game(19);
    late.people[0].task = { kind: 'feature', productId: 'p1', featureId: 'search' };
    late.people.push(employee('a', 1));
    expect(presence(late.people[1], late)).toBe('away');
    const weekend = game(11, SATURDAY);
    weekend.people.push(employee('a', 1));
    const v = officeView(weekend, DATA, layoutFor('garage', 4), 4);
    expect(v.actors).toHaveLength(0);
    expect(v.desks.filter((d) => d.owner)).toHaveLength(2);
  });

  it('shows the candidates of the day standing, and free desks', () => {
    const s = game(14);
    s.candidates.push({ id: 'c1', name: 'Inès Morel', role: 'designer', seniority: 'junior', look, skills: { dev: 1, design: 5, sales: 1, management: 1 }, shown: { dev: 1, design: 5, sales: 1, management: 1 }, tech: {}, traits: [], ask: 2000, availableDay: MONDAY, expiresDay: MONDAY + 9, jobId: null, interviewed: false, interviewDay: MONDAY });
    s.candidates.push({ ...s.candidates[0], id: 'c2', interviewDay: MONDAY + 1 });
    const v = officeView(s, DATA, layoutFor('small-office', 8), 8);
    const cand = v.actors.filter((a) => a.kind === 'candidate');
    expect(cand.map((a) => [a.id, a.pose, a.task])).toEqual([['c1', 'stand', 'entretien']]);
    expect(v.desks).toHaveLength(8);
    expect(v.desks.filter((d) => !d.owner)).toHaveLength(7);
  });

  it('has a layout with enough desks for every office', () => {
    for (const o of DATA.offices) expect(layoutFor(o.id, o.desks).desks.length).toBeGreaterThanOrEqual(o.desks);
    expect(layoutFor('castle', 40).desks).toHaveLength(40);
  });

  it('maps morale and energy', () => {
    expect([moodOf(90), moodOf(50), moodOf(10)]).toEqual(['happy', 'focus', 'sad']);
    expect(tiredOf(80)).toBe(0);
    expect(tiredOf(5)).toBe(1);
  });
});
