// Named teams and job titles: a team (org.teams) is a lead and their people, kept in step with the org chart, and a team
// dedicated to a product works on it by default; a title is the organisation seen from the other side (a domain title
// is the head of the domain, « Head of… » leads a team), with a little morale and a raise.
import { describe, expect, it } from 'vitest';
import { dispatch } from '../../game';
import type { GameState, Person, Role } from '../../core/types';
import { DATA } from '../../data';
import { game, run } from '../products/testkit';
import { simulateDays } from '../../game';
import { isLead, leadOf, moraleFactors, prestigeOf, productTeam, teamById, teamMembers, titleEffect, titleOf, titleSuggestions } from '.';

let n = 0;
function hire(s: GameState, role: Role, over: Partial<Person> = {}): Person {
  const p: Person = {
    id: `t${++n}`,
    name: `Inès Moreau${n}`,
    role,
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 6, design: 2, sales: 4, management: 3 },
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 3000,
    energy: 100,
    morale: 60,
    task: null,
    desk: -1,
    hiredDay: s.clock.day,
    ...over,
  };
  s.people.push(p);
  return p;
}

describe('job titles', () => {
  it('a CTO is the head of the technical domain, seen from both sides', () => {
    const s = game();
    const dev = hire(s, 'developer');
    const other = hire(s, 'developer');
    expect(dispatch(s, { type: 'team/setTitle', personId: dev.id, title: 'CTO' }).ok).toBe(true);
    expect(s.org?.heads.tech).toBe(dev.id);
    expect(isLead(dev)).toBe(true);
    expect(titleOf(s, dev)).toBe('CTO');
    // named head from the other side: the title follows, the old CTO loses it without anything to clean
    dispatch(s, { type: 'team/setHead', domain: 'tech', personId: other.id });
    expect(titleOf(s, other)).toBe('CTO');
    expect(titleOf(s, dev)).toBeNull();
    // another title gives the domain back
    dispatch(s, { type: 'team/setTitle', personId: other.id, title: 'Lead dev' });
    expect(s.org?.heads.tech).toBeUndefined();
    expect(titleOf(s, other)).toBe('Lead dev');
  });

  it('« Head of… » makes a team lead, a plain title changes nothing', () => {
    const s = game();
    const designer = hire(s, 'designer');
    const dev = hire(s, 'developer');
    dispatch(s, { type: 'team/setTitle', personId: designer.id, title: 'Head of Design' });
    expect(isLead(designer)).toBe(true);
    expect(titleEffect('Responsable des ventes en ligne').lead).toBe(true);
    dispatch(s, { type: 'team/setTitle', personId: dev.id, title: 'Magicien du code' });
    expect(isLead(dev)).toBe(false);
    expect(s.org?.heads ?? {}).toEqual({});
    expect(titleOf(s, dev)).toBe('Magicien du code');
    expect(dispatch(s, { type: 'team/setTitle', personId: dev.id, title: 'x'.repeat(60) }).ok).toBe(false);
  });

  it('a prestigious title lifts the morale and brings a raise request', () => {
    const s = game();
    const dev = hire(s, 'developer');
    dispatch(s, { type: 'team/setTitle', personId: dev.id, title: 'CMO' });
    expect(dev.morale).toBe(68);
    expect(dev.raiseAsk?.salary).toBe(3300);
    expect(moraleFactors(s, DATA, dev).some((f) => f.label.startsWith('Attend'))).toBe(true);
    expect(prestigeOf(s, dev)).toBe(2);
    dispatch(s, { type: 'team/answerRaise', personId: dev.id, accept: false });
    expect(dev.raiseAsk).toBeUndefined();
    expect(dev.salary).toBe(3000);
    expect(dev.morale).toBe(62);
  });

  it('offers titles by role and seniority', () => {
    const s = game();
    const junior = hire(s, 'developer', { seniority: 'junior' });
    const senior = hire(s, 'developer', { seniority: 'senior' });
    expect(titleSuggestions(junior).some((t) => t.label === 'CTO')).toBe(false);
    expect(titleSuggestions(senior)[0].label).toBe('CTO');
    expect(titleSuggestions(s.people[0]).some((t) => t.label === 'CEO')).toBe(true);
  });
});

describe('named teams', () => {
  it('creates, renames, merges and dissolves a team, in step with the org chart', () => {
    const s = game();
    const lead = hire(s, 'developer');
    const a = hire(s, 'developer');
    const b = hire(s, 'designer');
    const other = hire(s, 'sales');
    const c = hire(s, 'sales');
    const id = run(s, { type: 'team/createTeam', leadId: lead.id, name: '  Équipe   Plateforme ', memberIds: [a.id, b.id, s.people[0].id] });
    const t = teamById(s, id)!;
    expect(t.name).toBe('Équipe Plateforme');
    expect(isLead(lead)).toBe(true);
    expect(teamMembers(s, t)[0]).toBe(lead);
    expect(teamMembers(s, t).map((x) => x.id).sort()).toEqual([lead.id, a.id, b.id, s.people[0].id].sort());
    expect(leadOf(s, a)).toBe(lead);
    // the founder joins without moving in the chart
    expect(s.people[0].reportsTo).toBeUndefined();
    run(s, { type: 'team/renameTeam', teamId: id, name: 'Socle' });
    expect(t.name).toBe('Socle');
    const sales = run(s, { type: 'team/createTeam', leadId: other.id, name: 'Ventes', memberIds: [c.id] });
    // moving someone under a team's lead in the org chart puts them in the team
    run(s, { type: 'team/setReportsTo', personId: b.id, leadId: other.id });
    expect(b.teamId).toBe(sales);
    run(s, { type: 'team/mergeTeams', fromId: sales, intoId: id });
    expect(teamById(s, sales)).toBeUndefined();
    expect(isLead(other)).toBe(false);
    expect(leadOf(s, c)).toBe(lead);
    expect(c.teamId).toBe(id);
    run(s, { type: 'team/dissolveTeam', teamId: id });
    expect(isLead(lead)).toBe(false);
    expect(a.teamId).toBeUndefined();
    expect(leadOf(s, a)?.founder).toBe(true);
    expect(dispatch(s, { type: 'team/createTeam', leadId: null, name: ' ', memberIds: [] }).ok).toBe(false);
  });

  it('a lead chosen inside their own team moves up instead of looping', () => {
    const s = game();
    const boss = hire(s, 'manager');
    const dev = hire(s, 'developer', { reportsTo: boss.id });
    run(s, { type: 'team/createTeam', leadId: dev.id, name: 'Infra', memberIds: [boss.id] });
    expect(leadOf(s, boss)).toBe(dev);
    expect(leadOf(s, dev)?.founder).toBe(true);
  });

  it('a team dedicated to a product works on it, lends people and hires for it', () => {
    const s = game();
    const p1 = run(s, { type: 'product/create', name: 'Troczone', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: ['listings', 'search'], revenueModel: 'ads' });
    const p2 = run(s, { type: 'product/create', name: 'Agora', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: ['listings', 'search'], revenueModel: 'ads' });
    const lead = hire(s, 'developer');
    const dev = hire(s, 'developer', { task: { kind: 'bugs', productId: p2 } });
    const sales = hire(s, 'sales', { task: { kind: 'sales' } });
    const id = run(s, { type: 'team/createTeam', leadId: lead.id, name: 'Équipe Troczone', memberIds: [dev.id, sales.id], productId: p1 });
    expect(productTeam(s, p1)?.id).toBe(id);
    // by craft: the developers on the board, the salesperson keeps selling
    expect(dev.task).toEqual({ kind: 'board', productId: p1 });
    expect(lead.task).toEqual({ kind: 'board', productId: p1 });
    expect(sales.task).toEqual({ kind: 'sales' });
    // lent to the other product for a while: still in the team
    run(s, { type: 'team/assign', personId: dev.id, task: { kind: 'board', productId: p2 } });
    expect(dev.teamId).toBe(id);
    // idle, they go back to their product
    run(s, { type: 'team/assign', personId: dev.id, task: null });
    simulateDays(s, 2);
    expect(dev.task).toEqual({ kind: 'board', productId: p1 });
    // a job post for the team: the hire joins it, on its product, under its lead
    const job = run(s, { type: 'team/postJob', role: 'developer', seniority: 'junior', techId: null, salaryMax: 3000, channel: DATA.jobChannels[0].id, teamId: id });
    expect(s.jobs.find((j) => j.id === job)?.teamId).toBe(id);
  });
});
