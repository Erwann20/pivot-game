// Organisation: the org chart. The founder sits at the top; anyone can become a team lead (a developer too) and take
// some people under them. A lead loses part of their own production time, and in return their people work a little
// faster, leave fewer bugs, learn faster, keep their morale and leave less often. Each lead can follow a limited number
// of people (more with management skill); beyond it, the team loses time coordinating. Without leads, everyone reports
// to the founder, whose span is short.
// A leaf module (core imports only): the products system and the founder's load read it.
import type { Domain, GameState, Id, Person, Role, Skill } from '../../core/types';
import { clamp } from '../../core/util';

// ——— tuning ———

/** people a lead follows well: base + management x SPAN_PER_SKILL (the founder has one more, it is his company) */
export const SPAN_BASE = 2;
export const SPAN_PER_SKILL = 0.6;
export const SPAN_MAX = 10;
/** quality of a lead 0..1 from management: QUALITY_BASE + management x QUALITY_PER_SKILL */
const QUALITY_BASE = 0.15;
const QUALITY_PER_SKILL = 0.085;
/** effects of a lead at quality 1 who follows everyone well */
export const LEAD_SPEED = 0.08;
export const LEAD_BUGS = 0.25;
export const LEAD_LEARNING = 0.8;
export const LEAD_KEEP = 0.5;
/** the founder leads with this share of a lead's effect (his attention goes everywhere) */
export const FOUNDER_LEAD = 0.6;
/** productivity lost per person beyond the lead's span, and the floor */
export const OVER_LOSS = 0.035;
export const OVER_FLOOR = 0.7;
/** a lead's own production time spent per person led: LEAD_TIME - management x LEAD_TIME_SKILL (at least LEAD_TIME_MIN) */
const LEAD_TIME = 0.09;
const LEAD_TIME_SKILL = 0.005;
const LEAD_TIME_MIN = 0.04;
/** production time a head of domain spends deciding in their domain */
export const HEAD_TIME = 0.12;

// ——— who is who ———

export function founderOf(s: GameState): Person | undefined {
  return s.people.find((p) => p.founder);
}

/** true for the founder and for anyone who leads a team (the hired managers by default) */
export function isLead(p: Person): boolean {
  return p.founder || (p.lead ?? p.role === 'manager');
}

const arrived = (s: GameState, p: Person) => p.hiredDay <= s.clock.day;

/** people a lead can follow well */
export function spanOf(p: Pick<Person, 'founder' | 'skills'>): number {
  return Math.min(SPAN_MAX, SPAN_BASE + (p.founder ? 1 : 0) + Math.round(SPAN_PER_SKILL * p.skills.management));
}

/** how well a lead leads, 0.2..1 (management skill) */
export function leadQuality(p: Pick<Person, 'skills'>): number {
  return clamp(QUALITY_BASE + QUALITY_PER_SKILL * p.skills.management, 0.2, 1);
}

interface OrgView {
  /** person id -> their lead (absent for the founder) */
  lead: Map<Id, Person>;
  /** lead id -> people in the office reporting to them */
  reports: Map<Id, Person[]>;
  /** lead id -> everyone reporting to them, arrivals to come included */
  all: Map<Id, Person[]>;
}

/** bumped by every change of the org chart (the cached view is rebuilt) */
let version = 0;
export function orgChanged(): void {
  version++;
}
const cache = new WeakMap<GameState, { key: string; view: OrgView }>();

function resolveLead(s: GameState, p: Person, founder: Person | undefined): Person | undefined {
  if (p.founder) return undefined;
  const l = p.reportsTo ? s.people.find((x) => x.id === p.reportsTo) : undefined;
  return l && l !== p && isLead(l) ? l : founder;
}

/** the org chart of today (cached for the hour) */
function view(s: GameState): OrgView {
  const key = `${s.clock.day}|${s.clock.hour}|${s.people.length}|${s.seq}|${version}`;
  const hit = cache.get(s);
  if (hit && hit.key === key) return hit.view;
  const founder = founderOf(s);
  const v: OrgView = { lead: new Map(), reports: new Map(), all: new Map() };
  for (const p of s.people) {
    const l = resolveLead(s, p, founder);
    if (!l) continue;
    v.lead.set(p.id, l);
    v.all.set(l.id, [...(v.all.get(l.id) ?? []), p]);
    if (arrived(s, p)) v.reports.set(l.id, [...(v.reports.get(l.id) ?? []), p]);
  }
  cache.set(s, { key, view: v });
  return v;
}

/** the lead a person reports to (the founder when nobody else), undefined for the founder */
export function leadOf(s: GameState, p: Person): Person | undefined {
  return view(s).lead.get(p.id);
}

/** people in the office who report to this lead */
export function reportsOf(s: GameState, lead: Person): Person[] {
  return view(s).reports.get(lead.id) ?? [];
}

/** everyone who reports to this lead, those who have not arrived yet included */
export function teamOf(s: GameState, lead: Person): Person[] {
  return view(s).all.get(lead.id) ?? [];
}

/** the leads of the company, the founder first */
export function leadsOf(s: GameState): Person[] {
  return s.people.filter(isLead).sort((a, b) => Number(b.founder) - Number(a.founder));
}

/** true when `above` is `p` or one of the leads above `p` */
export function isAbove(s: GameState, above: Person, p: Person): boolean {
  let x: Person | undefined = p;
  for (let guard = 0; x && guard < 60; guard++) {
    if (x.id === above.id) return true;
    x = leadOf(s, x);
  }
  return false;
}

// ——— effects ———

export interface LeadEffect {
  lead: Person | undefined;
  /** people in the office under the same lead, and how many the lead follows well */
  crowd: number;
  span: number;
  /** 0..1: quality of the lead x share of the team followed well (0 when the lead is not there yet) */
  k: number;
  /** people beyond the span */
  over: number;
  /** multipliers on the person: production speed, bugs left, learning; on the chance to resign */
  speed: number;
  bugs: number;
  learning: number;
  keep: number;
  /** morale points (negative when the lead has too many people) */
  morale: number;
}

const NEUTRAL: LeadEffect = { lead: undefined, crowd: 0, span: 0, k: 0, over: 0, speed: 1, bugs: 1, learning: 1, keep: 1, morale: 0 };

/** what a person's lead brings them (neutral for the founder) */
export function leadEffect(s: GameState, p: Person): LeadEffect {
  if (p.founder) return NEUTRAL;
  const lead = leadOf(s, p);
  if (!lead) return NEUTRAL;
  return teamEffect(s, lead, reportsOf(s, lead).length);
}

/** what a lead brings each of their people when they lead `crowd` people (also used to show what a move would do) */
export function teamEffect(s: GameState, lead: Person, crowd: number): LeadEffect {
  const span = spanOf(lead);
  const cover = crowd > 0 ? Math.min(1, span / crowd) : 1;
  // the founder's attention goes to everything else as well: he leads less than a lead of the same skill
  const k = arrived(s, lead) ? leadQuality(lead) * cover * (lead.founder ? FOUNDER_LEAD : 1) : 0;
  const over = Math.max(0, crowd - span);
  return {
    lead,
    crowd,
    span,
    k,
    over,
    speed: (1 + LEAD_SPEED * k) * Math.max(OVER_FLOOR, 1 - OVER_LOSS * over),
    bugs: 1 - LEAD_BUGS * k,
    learning: 1 + LEAD_LEARNING * k,
    // only a real lead hears a departure coming (not a founder spread thin)
    keep: k >= 0.25 ? 1 - LEAD_KEEP * k : 1,
    morale: over > 0 ? -Math.min(12, 2 * over) : Math.max(0, Math.round(6 * k - 1)),
  };
}

/** share of a lead's own production time that goes to their people, for `crowd` people */
export function leadTime(p: Pick<Person, 'skills'>, crowd: number): number {
  return Math.min(0.9, crowd * Math.max(LEAD_TIME_MIN, LEAD_TIME - LEAD_TIME_SKILL * p.skills.management));
}

/** domains a person heads */
export function headedBy(s: GameState, p: Person): Domain[] {
  const heads = s.org?.heads ?? {};
  return (Object.keys(heads) as Domain[]).filter((d) => heads[d] === p.id);
}

/** share of a (non-founder) person's work hours spent leading their people and deciding as head of a domain */
export function orgShare(s: GameState, p: Person): number {
  if (p.founder) return 0;
  const lead = isLead(p) ? leadTime(p, reportsOf(s, p).length) : 0;
  return Math.min(0.9, lead + HEAD_TIME * headedBy(s, p).length);
}

/** productivity of the people the founder leads directly: beyond his span, coordination eats time */
export function coordinationFactor(s: GameState): number {
  const f = founderOf(s);
  if (!f) return 1;
  return Math.max(OVER_FLOOR, 1 - OVER_LOSS * Math.max(0, reportsOf(s, f).length - spanOf(f)));
}

// ——— placing people ———

/** the role's main skill (coaching makes it grow) */
export const MAIN_SKILL: Record<Role, Skill> = {
  founder: 'management',
  developer: 'dev',
  designer: 'design',
  marketing: 'sales',
  sales: 'sales',
  support: 'sales',
  manager: 'management',
  product: 'management',
  sysadmin: 'dev',
};

/** room left under a lead (people beyond their span), arrivals to come included */
function room(s: GameState, lead: Person): number {
  return spanOf(lead) - teamOf(s, lead).length;
}

/** the best lead for a person: a lead with room, the one who leads people of the same role first; else the founder */
export function bestLeadFor(s: GameState, p: Person, exclude?: Person): Person | undefined {
  const founder = founderOf(s);
  const leads = s.people.filter((l) => !l.founder && isLead(l) && l !== p && l !== exclude && !isAbove(s, p, l));
  const same = (l: Person) => (l.role === p.role ? 1 : 0) + (teamOf(s, l).some((x) => x.role === p.role) ? 1 : 0);
  const open = leads.filter((l) => room(s, l) > 0).sort((a, b) => same(b) - same(a) || room(s, b) - room(s, a));
  return open[0] ?? founder;
}

/** places the people nobody placed yet (new hires, older saves): leads under the founder, others under a lead with
 *  room, else under the founder. Returns the people placed. */
export function placeNewcomers(s: GameState): Person[] {
  const founder = founderOf(s);
  if (!founder) return [];
  founder.reportsTo = undefined;
  const placed: Person[] = [];
  // leads first (so their people can join them)
  const todo = s.people.filter((p) => !p.founder && (!p.reportsTo || !s.people.some((x) => x.id === p.reportsTo))).sort((a, b) => Number(isLead(b)) - Number(isLead(a)));
  for (const p of todo) {
    const l = isLead(p) ? founder : bestLeadFor(s, p);
    p.reportsTo = (l ?? founder).id;
    orgChanged();
    placed.push(p);
  }
  return placed;
}

/** spreads every non-lead among the leads with room (same role first), the founder takes the rest */
export function arrange(s: GameState): void {
  const founder = founderOf(s);
  if (!founder) return;
  for (const p of s.people) if (!p.founder && !isLead(p)) p.reportsTo = founder.id;
  for (const p of s.people) if (!p.founder && isLead(p) && (!p.reportsTo || !s.people.some((x) => x.id === p.reportsTo))) p.reportsTo = founder.id;
  orgChanged();
  const order = s.people.filter((p) => !p.founder && !isLead(p)).sort((a, b) => a.role.localeCompare(b.role));
  for (const p of order) {
    p.reportsTo = undefined;
    orgChanged();
    p.reportsTo = (bestLeadFor(s, p) ?? founder).id;
    orgChanged();
  }
}

/** a lead leaves (or steps down): their people go to the lead above them */
export function releaseTeam(s: GameState, lead: Person): Person[] {
  const up = leadOf(s, lead) ?? founderOf(s);
  const moved = teamOf(s, lead);
  for (const p of moved) p.reportsTo = up?.id;
  orgChanged();
  return moved;
}
