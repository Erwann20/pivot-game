// The roles on a live product: the queues that grow with the users (tickets, bugs, incidents, prospects), the
// campaigns of the marketing, the sales pipeline, the designer's finish, the advice when a queue overflows.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState, Person, Product, Role } from '../../core/types';
import { DATA } from '../../data';
import { dispatch, simulateDays } from '../../game';
import { applyWork } from '.';
import { churnRate } from '../market/model';
import { CAMPAIGN_DAYS, campaignsCredit, campaignsDay, channelBudget, openChannels, workCampaign } from './campaigns';
import { signChance } from './crafts';
import { contractRevenue, dealsDay, newLead, openLeads, workDeals } from './deals';
import { adviseQueues, answerTickets, ensureOps, opsDay, queues, satisfactionTarget, ticketRate, waitDays, workIncident } from './ops';
import { urgency } from './pilot';
import { designShare, productActor, qualityTarget } from './rules';
import { game, run } from './testkit';

const STACK = { lang: 'php4', db: 'mysql', hosting: 'own-servers' };

function launched(s: GameState, revenueModel = 'ads'): Product {
  const id = run(s, { type: 'product/create', name: 'Troczone', typeId: 'classifieds', stack: STACK, featureIds: ['listings', 'search'], revenueModel });
  const p = s.products.find((x) => x.id === id)!;
  const ctx = makeCtx(s, DATA);
  for (const f of p.features) for (let i = 0; i < 20; i++) applyWork(s, ctx, s.people[0], { kind: 'feature', productId: p.id, featureId: f.id }, { dev: 50, design: 50 });
  p.bugs = 0;
  run(s, { type: 'product/launch', productId: p.id });
  return p;
}

let n = 0;
function hire(s: GameState, role: Role, skills: Partial<Person['skills']> = {}): Person {
  const p: Person = {
    id: `r${++n}`,
    name: 'Inès Morel',
    role,
    seniority: 'confirmed',
    founder: false,
    look: s.people[0].look,
    skills: { dev: 1, design: 1, sales: 1, management: 1, ...skills },
    tech: { php4: 6, mysql: 6 },
    traits: [],
    salary: 2000,
    energy: 100,
    morale: 70,
    task: null,
    desk: -1,
    hiredDay: s.clock.day,
  };
  s.people.push(p);
  return p;
}

describe('the queues of a live product', () => {
  it('get more tickets as the users grow, and users leave when nobody answers', () => {
    const s = game();
    const p = launched(s);
    p.users = 1000;
    const small = ticketRate(p);
    p.users = 20000;
    const big = ticketRate(p);
    // sublinear, but a lot more
    expect(big).toBeGreaterThan(small * 10);
    expect(big).toBeLessThan(small * 20);

    const ctx = makeCtx(s, DATA);
    let lost = 0;
    for (let d = 0; d < 30; d++) lost += opsDay(s, ctx, p);
    expect(p.ops!.tickets).toBeGreaterThan(50);
    expect(waitDays(p)).toBeGreaterThan(5);
    expect(lost).toBeGreaterThan(30);
    expect(p.ops!.satisfaction).toBeLessThan(45);
    // unhappy users leave faster and talk less
    const actor = productActor(s, DATA, p);
    expect(churnRate(actor, 1)).toBeGreaterThan(churnRate({ ...actor, satisfaction: 80 }, 1) * 1.5);
  });

  it('a support person answers 1.6 times what the founder does', () => {
    const s = game();
    const p = launched(s);
    ensureOps(p).tickets = 1000;
    const support = hire(s, 'support', { sales: 6 });
    const a = answerTickets(s, s.people[0], p, 1);
    const b = answerTickets(s, support, p, 1);
    expect(b / a).toBeCloseTo(1.6, 5);
    // counted in the person's month
    expect(support.output?.v.tickets).toBeCloseTo(b, 5);
  });

  it('satisfaction follows the quality, the wait and the incidents', () => {
    const s = game();
    const p = launched(s);
    const o = ensureOps(p);
    p.quality = 70;
    o.tickets = 0;
    const calm = satisfactionTarget(p);
    o.tickets = 100;
    o.ticketsIn = 10;
    const waiting = satisfactionTarget(p);
    o.incidents = [4, 4];
    const broken = satisfactionTarget(p);
    expect(calm).toBeGreaterThan(70);
    expect(waiting).toBeLessThan(calm - 20);
    expect(broken).toBeLessThan(waiting - 10);
  });

  it('server incidents cut the service until a developer solves them', () => {
    const s = game();
    const p = launched(s);
    const ctx = makeCtx(s, DATA);
    p.users = 40000;
    p.load = 1;
    let days = 0;
    while (!p.ops?.incidents.length && days++ < 200) opsDay(s, ctx, p);
    expect(p.ops!.incidents.length).toBeGreaterThan(0);
    const dev = hire(s, 'developer', { dev: 6 });
    let hours = 0;
    while (p.ops!.incidents.length && hours++ < 10) workIncident(s, ctx, dev, p, 1.2);
    expect(p.ops!.incidents.length).toBe(0);
    expect(hours).toBeLessThanOrEqual(4);
    expect(dev.output?.v.incidents).toBeGreaterThanOrEqual(1);
  });

  it('shows four gauges, each with the role that fixes it', () => {
    const s = game();
    const p = launched(s);
    const q = queues(p, { count: 2, perDay: 0.1, value: 300 });
    expect(q.map((x) => [x.id, x.role])).toEqual([
      ['tickets', 'support'],
      ['bugs', 'developer'],
      ['incidents', 'developer'],
      ['leads', 'sales'],
    ]);
  });

  it('advises the role that fixes an overflowing queue every other month, with a link to hire it', () => {
    const s = game();
    const p = launched(s);
    const o = ensureOps(p);
    o.tickets = 300;
    o.ticketsIn = 20;
    const ctx = makeCtx(s, DATA);
    adviseQueues(s, ctx, p, 0);
    adviseQueues(s, ctx, p, 0);
    const notes = s.notices.filter((x) => x.text.includes('un support les traiterait'));
    expect(notes).toHaveLength(1);
    expect(notes[0].target).toEqual({ tab: 'equipe', id: 'hire:support' });
    simulateDays(s, 62);
    o.tickets = 300;
    o.ticketsIn = 20;
    adviseQueues(s, makeCtx(s, DATA), p, 0);
    expect(s.notices.filter((x) => x.text.includes('demandes attendent')).length).toBe(2);
  });

  it('loads an older save without the operations of its products', () => {
    const s = game();
    const p = launched(s);
    p.users = 3000;
    delete p.ops;
    delete p.campaigns;
    delete p.deals;
    delete p.redesign;
    simulateDays(s, 5);
    expect(s.status).toBe('playing');
    expect(p.ops).toBeDefined();
    expect(p.users).toBeGreaterThan(2500);
  });

  it('the product manager fixes the bugs first when the users report them faster than the team clears them', () => {
    const s = game();
    const p = launched(s);
    p.bugs = 12;
    ensureOps(p).bugsIn = 2;
    expect(urgency(p, 'bugs')).toBeGreaterThan(1);
    p.ops!.incidents = [4, 4];
    expect(urgency(p, 'perf')).toBeGreaterThan(1);
  });
});

describe('marketing campaigns', () => {
  it('need someone from marketing', () => {
    const s = game();
    const p = launched(s);
    const ch = openChannels(s, DATA)[0];
    const [lo] = channelBudget(s, DATA, ch);
    const r = dispatch(s, { type: 'product/launchCampaign', productId: p.id, channel: ch.id, budget: lo, days: 30 });
    expect(r.ok).toBe(false);
    expect(r.ok ? '' : r.reason).toMatch(/marketing/);
  });

  it('only use the channels of the era', () => {
    const s = game();
    const ids = openChannels(s, DATA).map((c) => c.id);
    expect(ids).toContain('directories');
    expect(ids).toContain('press');
    expect(ids).not.toContain('social');
    expect(ids).not.toContain('influencers');
    // every channel's usual duration can be chosen
    for (const c of DATA.campaignChannels ?? []) expect(CAMPAIGN_DAYS, c.id).toContain(c.days);
  });

  it('are prepared, run while steered, then end with a report', () => {
    const s = game();
    const p = launched(s);
    p.users = 2000;
    const m = hire(s, 'marketing', { sales: 6 });
    const ch = openChannels(s, DATA).find((c) => c.id === 'directories')!;
    const [lo] = channelBudget(s, DATA, ch);
    const id = run(s, { type: 'product/launchCampaign', productId: p.id, channel: ch.id, budget: lo, days: 14 });
    const c = p.campaigns!.find((x) => x.id === id)!;
    expect(c.status).toBe('prep');
    const ctx = makeCtx(s, DATA);
    for (let h = 0; h < 40 && c.status === 'prep'; h++) workCampaign(s, ctx, m, p, 1.2);
    expect(c.status).toBe('running');
    const cash = s.company.cash;
    const aware = p.ops!.awareness;
    for (let d = 0; d < 14 && c.status === 'running'; d++) {
      for (let h = 0; h < 4; h++) workCampaign(s, ctx, m, p, 1.2);
      const parts = campaignsDay(s, ctx, p);
      // the market lets through what the campaigns bring (see dailyFlow)
      campaignsCredit(s, ctx, p, parts, parts.reduce((a, x) => a + x.base, 0));
      s.clock.day += 1;
    }
    expect(c.status).toBe('done');
    expect(s.company.cash).toBeLessThan(cash - lo * 0.9);
    expect(p.ops!.awareness).toBeGreaterThan(aware);
    expect(c.users).toBeGreaterThan(0);
    // the campaign's report is a fact of the month's summary (systems/messages)
    const report = s.digest?.facts.campaignEnd?.last ?? '';
    expect(report.startsWith('Bilan de la campagne') && report.includes('par utilisateur')).toBe(true);
    expect(m.output?.v.campaignUsers).toBeGreaterThan(0);
  });
});

describe('the sales pipeline', () => {
  it('a salesperson signs far more often than the founder, the others rarely; business clients need a salesperson', () => {
    const sales = { role: 'sales' as const, skills: { dev: 1, design: 1, sales: 6, management: 1 } };
    const founder = { role: 'founder' as const, skills: { dev: 6, design: 3, sales: 4, management: 2 } };
    const dev = { role: 'developer' as const, skills: { dev: 6, design: 1, sales: 3, management: 1 } };
    expect(signChance(sales, 'advertiser', 20)).toBeGreaterThan(signChance(founder, 'advertiser', 20) * 1.3);
    expect(signChance(founder, 'advertiser', 20)).toBeGreaterThan(signChance(dev, 'advertiser', 20));
    expect(signChance(founder, 'business', 20)).toBeLessThan(signChance(sales, 'business', 20) * 0.4);
  });

  it('leads come with the audience and signed contracts pay every day', () => {
    const s = game();
    const p = launched(s);
    p.users = 30000;
    const ctx = makeCtx(s, DATA);
    const lead = newLead(s, ctx, p)!;
    expect(lead.value).toBeGreaterThan(0);
    (p.deals ??= []).push(lead);
    expect(openLeads(p)).toHaveLength(1);
    const seller = hire(s, 'sales', { sales: 10 });
    for (let h = 0; h < 200 && openLeads(p).length; h++) workDeals(s, ctx, seller, 2);
    const won = p.deals.filter((d) => d.status === 'won');
    // a strong salesperson signs most of the time; the seed decides here
    if (won.length) {
      expect(contractRevenue(p, s.clock.day)).toBe(won[0].value);
      const before = s.company.current.lines.revenue ?? 0;
      dealsDay(s, ctx, p);
      expect((s.company.current.lines.revenue ?? 0) - before).toBeGreaterThan(0);
      expect(seller.output?.v.deals).toBe(1);
    } else expect(p.deals[0].status).toBe('lost');
  });
});

describe('the designer', () => {
  it('polishes the features: more attractive, a higher quality than without', () => {
    const s = game();
    const p = launched(s);
    const before = qualityTarget(s, DATA, p);
    expect(designShare(p)).toBe(0);
    for (const f of p.features) f.byDesigner = f.total.design ?? 0;
    expect(designShare(p)).toBe(1);
    expect(qualityTarget(s, DATA, p)).toBeGreaterThan(before + 10);
  });

  it('does a visual redesign far faster than anyone else, which raises the conversion', () => {
    const s = game();
    const p = launched(s);
    const designer = hire(s, 'designer', { design: 6 });
    run(s, { type: 'product/planCard', productId: p.id, kind: 'design' });
    const ctx = makeCtx(s, DATA);
    const card = () => p.board!.cards.find((c) => c.kind === 'design');
    const id = card()!.id;
    let hours = 0;
    while (card() && hours++ < 300) applyWork(s, ctx, designer, { kind: 'card', productId: p.id, cardId: id }, { design: 1.2 });
    expect(p.redesign).toBe(1);
    expect(productActor(s, DATA, p).conversion).toBeCloseTo(1.08, 5);
    // the founder alone would take 2.5 times longer
    run(s, { type: 'product/planCard', productId: p.id, kind: 'design' });
    const id2 = card()!.id;
    let founderHours = 0;
    while (card() && founderHours++ < 1000) applyWork(s, ctx, s.people[0], { kind: 'card', productId: p.id, cardId: id2 }, { design: 1.2 });
    expect(founderHours).toBeGreaterThan(hours * 2.5);
  });
});
