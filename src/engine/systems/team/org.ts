// Organisation: the org chart. The founder sits at the top; anyone can become a team lead (a developer too) and take
// some people under them. A lead loses part of their own production time, and in return their people work a little
// faster, leave fewer bugs, learn faster, keep their morale and leave less often. Each lead can follow a limited number
// of people (more with management skill); beyond it, the team loses time coordinating. Without leads, everyone reports
// to the founder, whose span is short.
// A leaf module (core imports only): the products system and the founder's load read it.
import type { Domain, GameState, Id, Person, Product, Role, Skill, Task, Team } from '../../core/types';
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

/** the product the team of a person works for (their team or a team above it, dedicated to an open product) */
export function homeProductId(s: GameState, p: Person): Id | undefined {
  const teams = s.org?.teams ?? [];
  let t = p.teamId ? teams.find((x) => x.id === p.teamId) : undefined;
  for (let guard = 0; t && guard < 60; guard++) {
    if (t.productId && s.products.some((x) => x.id === t!.productId && x.stage !== 'closed')) return t.productId;
    t = t.parent ? teams.find((x) => x.id === t!.parent) : undefined;
  }
  return undefined;
}

/** room left under a lead (people beyond their span), arrivals to come included */
function room(s: GameState, lead: Person): number {
  return spanOf(lead) - teamOf(s, lead).length;
}

/** the best lead for a person: a lead with room, the one who leads people of the same role first; else the founder */
export function bestLeadFor(s: GameState, p: Person, exclude?: Person): Person | undefined {
  const founder = founderOf(s);
  // someone in a product's team stays with a lead of that product (their team sits in its team)
  const home = homeProductId(s, p);
  const leads = s.people.filter((l) => !l.founder && isLead(l) && l !== p && l !== exclude && !isAbove(s, p, l) && (!home || homeProductId(s, l) === home));
  const same = (l: Person) => (l.role === p.role ? 1 : 0) + (teamOf(s, l).some((x) => x.role === p.role) ? 1 : 0);
  const open = leads.filter((l) => room(s, l) > 0).sort((a, b) => same(b) - same(a) || room(s, b) - room(s, a));
  return open[0] ?? founder;
}

/** the order the chart shows people in, and the order « Placer les autres » keeps: oldest hires first */
export function orgOrder(a: Person, b: Person): number {
  return a.hiredDay - b.hiredDay || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

// ——— teams: the folders of the org chart ———
// The org chart is a tree of teams (org.teams), like folders: a team has a name, a lead (or none), members
// (Person.teamId), sub-teams (Team.parent) and maybe a product. It is the only truth: who reports to whom
// (Person.reportsTo) and who leads (Person.lead) are derived from it by syncOrg, after every change. A member reports to
// the lead of their team, or, while it has none, to the lead of the team above; a lead reports to the lead of the team
// above; someone in no team, and the leads of the top teams, report to the founder.
// A team dedicated to a product (Team.productId) works on it by default: its members go on its board (or its support,
// its campaigns, by craft), the idle ones go back to it every day, its hires start there.

export const TEAM_NAME_MAX = 32;

export function teamsOf(s: GameState): Team[] {
  return s.org?.teams ?? [];
}

function ensureTeams(s: GameState): Team[] {
  const o = (s.org ??= { heads: {}, decisions: [], marks: {} });
  return (o.teams ??= []);
}

export function teamById(s: GameState, id: Id | null | undefined): Team | undefined {
  return id ? teamsOf(s).find((t) => t.id === id) : undefined;
}

/** the team of a person (the one they lead, or the one they are in), undefined when none */
export function teamOfPerson(s: GameState, p: Person): Team | undefined {
  return teamById(s, p.teamId);
}

/** the people of a team, its lead first */
export function teamMembers(s: GameState, t: Team): Person[] {
  return s.people.filter((p) => p.teamId === t.id).sort((a, b) => Number(b.id === t.lead) - Number(a.id === t.lead) || orgOrder(a, b));
}

export function teamLead(s: GameState, t: Team): Person | undefined {
  return t.lead ? s.people.find((p) => p.id === t.lead) : undefined;
}

/** the team a person leads */
export function teamLedBy(s: GameState, p: Person): Team | undefined {
  return teamsOf(s).find((t) => t.lead === p.id);
}

/** the teams right under a team (null: the top teams) */
export function subTeams(s: GameState, parent: Team | null): Team[] {
  return teamsOf(s).filter((t) => (t.parent ?? null) === (parent?.id ?? null));
}

/** true when `t` is `inner` or one of the teams above it */
export function teamContains(s: GameState, t: Team, inner: Team): boolean {
  let x: Team | undefined = inner;
  for (let guard = 0; x && guard < 60; guard++) {
    if (x.id === t.id) return true;
    x = teamById(s, x.parent);
  }
  return false;
}

/** the product a team is dedicated to, while it is open */
export function teamProduct(s: GameState, t: Team | undefined): Product | undefined {
  const p = t?.productId ? s.products.find((x) => x.id === t.productId) : undefined;
  return p && p.stage !== 'closed' ? p : undefined;
}

/** the team dedicated to a product */
export function productTeam(s: GameState, productId: Id): Team | undefined {
  return teamsOf(s).find((t) => t.productId === productId);
}

/** what a member of a team dedicated to `product` does there by default, by craft (null: their craft is elsewhere) */
export function defaultTask(p: Person, product: Product): Task | null {
  if (p.founder) return null;
  if (p.role === 'developer' || p.role === 'designer') return { kind: 'board', productId: product.id };
  if (product.stage !== 'live') return null;
  if (p.role === 'support') return { kind: 'support', productId: product.id };
  if (p.role === 'marketing') return { kind: 'marketing', productId: product.id };
  return null;
}

const onProduct = (t: Task | null, productId: Id) => !!t && 'productId' in t && t.productId === productId;

/** puts the members of a dedicated team on their product (those already on it keep their task) */
function toProduct(s: GameState, t: Team, people: Person[]): void {
  const product = teamProduct(s, t);
  if (!product) return;
  for (const p of people) {
    if (onProduct(p.task, product.id)) continue;
    const task = defaultTask(p, product);
    if (task) p.task = task;
  }
}

function cleanName(name: string): string | { error: string } {
  const n = name.trim().replace(/\s+/g, ' ');
  if (!n) return { error: 'Donne un nom à l’équipe.' };
  if (n.length > TEAM_NAME_MAX) return { error: `Un nom d’équipe tient en ${TEAM_NAME_MAX} caractères.` };
  return n;
}

/** a free name for a new team: « Équipe 1 », « Équipe 2 »… */
export function autoTeamName(s: GameState): string {
  const used = new Set(teamsOf(s).map((t) => t.name));
  for (let i = 1; ; i++) if (!used.has(`Équipe ${i}`)) return `Équipe ${i}`;
}

function freeTeamId(s: GameState, base: string): Id {
  const used = new Set(teamsOf(s).map((t) => t.id));
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) if (!used.has(`${base}-${i}`)) return `${base}-${i}`;
}

const firstOf = (p: Person) => p.name.split(' ')[0];

/** the team a person leads, made when they lead none (« Équipe <prénom> », inside the team they were in) */
export function teamFor(s: GameState, lead: Person): Team {
  const had = teamLedBy(s, lead);
  if (had) return had;
  const name = teamsOf(s).some((t) => t.name === `Équipe ${firstOf(lead)}`) ? autoTeamName(s) : `Équipe ${firstOf(lead)}`;
  const parent = lead.founder ? undefined : teamOfPerson(s, lead);
  const t: Team = { id: freeTeamId(s, `team-${lead.id}`), name, lead: lead.id, ...(parent ? { parent: parent.id } : {}) };
  ensureTeams(s).push(t);
  if (!lead.founder) lead.teamId = t.id;
  return t;
}

/** older saves: the leads and their people become teams (once) */
function migrate(s: GameState): void {
  const o = s.org;
  if (o?.folders) return;
  ensureTeams(s);
  s.org!.folders = true;
  const raw = new Map(s.people.map((p) => [p.id, p.reportsTo]));
  const byId = new Map(s.people.map((p) => [p.id, p]));
  const oldLead = (p: Person) => !p.founder && (p.lead ?? p.role === 'manager');
  const reportsRaw = (l: Person) => s.people.filter((x) => raw.get(x.id) === l.id);
  // every old lead with people (or made lead by the player) gets a team
  for (const l of s.people) if (oldLead(l) && !teamLedBy(s, l) && (l.lead || reportsRaw(l).length)) teamFor(s, l);
  // a lead's team goes inside the team of the lead they reported to
  for (const t of teamsOf(s)) {
    const l = t.lead ? byId.get(t.lead) : undefined;
    const up = l ? byId.get(raw.get(l.id) ?? '') : undefined;
    const upTeam = up && !up.founder ? teamLedBy(s, up) : undefined;
    if (upTeam && upTeam !== t && !t.parent) t.parent = upTeam.id;
  }
  // the people with no team join the team of the lead they reported to
  for (const p of s.people) {
    if (p.founder || p.teamId) continue;
    const up = byId.get(raw.get(p.id) ?? '');
    const upTeam = up && !up.founder ? teamLedBy(s, up) : undefined;
    if (upTeam) p.teamId = upTeam.id;
  }
}

/** derives who reports to whom and who leads from the teams (see above); repairs what points to nothing */
export function syncOrg(s: GameState): void {
  const founder = founderOf(s);
  if (!founder) return;
  migrate(s);
  // a manager nobody decided about leads a team of their own (managers lead by default)
  for (const p of s.people) if (!p.founder && p.lead === undefined && p.role === 'manager' && !teamLedBy(s, p)) teamFor(s, p);
  const teams = ensureTeams(s);
  const byId = new Map(teams.map((t) => [t.id, t]));
  const people = new Map(s.people.map((p) => [p.id, p]));
  for (const t of teams) {
    if (t.lead && !people.has(t.lead)) t.lead = null;
    if (t.parent && (t.parent === t.id || !byId.has(t.parent))) delete t.parent;
  }
  // no loop in the tree
  for (const t of teams) {
    const seen = new Set([t.id]);
    let c: Team = t;
    while (c.parent) {
      if (seen.has(c.parent)) {
        delete c.parent;
        break;
      }
      seen.add(c.parent);
      c = byId.get(c.parent)!;
    }
  }
  // a person leads one team at most
  const ledBy = new Map<Id, Team>();
  for (const t of teams) {
    if (!t.lead) continue;
    if (ledBy.has(t.lead)) t.lead = null;
    else ledBy.set(t.lead, t);
  }
  founder.reportsTo = undefined;
  for (const p of s.people) if (p.teamId && !byId.has(p.teamId)) p.teamId = undefined;
  for (const [id, t] of ledBy) {
    const p = people.get(id)!;
    if (!p.founder) p.teamId = t.id;
  }
  const leadAt = (t: Team | undefined): Person => {
    for (let guard = 0; t && guard < 60; guard++) {
      if (t.lead) return people.get(t.lead)!;
      t = t.parent ? byId.get(t.parent) : undefined;
    }
    return founder;
  };
  for (const p of s.people) {
    if (p.founder) continue;
    const led = ledBy.get(p.id);
    const t = led ? (led.parent ? byId.get(led.parent) : undefined) : p.teamId ? byId.get(p.teamId) : undefined;
    p.reportsTo = leadAt(t).id;
    p.lead = !!led;
  }
  orgChanged();
}

/** places the people nobody placed yet (new hires, older saves): a hire for a team stays in it, a manager gets a team
 *  of their own, the others go to a team whose lead has room (same role first), else under the founder. Returns the
 *  people placed. */
export function placeNewcomers(s: GameState): Person[] {
  const founder = founderOf(s);
  if (!founder) return [];
  migrate(s);
  const placed: Person[] = [];
  const todo = s.people.filter((p) => !p.founder && !p.reportsTo).sort((a, b) => Number(b.role === 'manager') - Number(a.role === 'manager'));
  for (const p of todo) {
    if (!p.teamId && p.role === 'manager' && p.lead === undefined) teamFor(s, p);
    else if (!p.teamId) {
      syncOrg(s);
      const l = bestLeadFor(s, p);
      const t = l && !l.founder ? teamLedBy(s, l) : undefined;
      if (t) p.teamId = t.id;
    }
    syncOrg(s);
    placed.push(p);
  }
  syncOrg(s);
  return placed;
}

/** places the people the player has not placed well: the ones in no team and the ones beyond a lead's span go to a team
 *  whose lead has room (same role first). Everyone already in a team whose lead follows them well stays. Returns the
 *  people moved. */
export function arrange(s: GameState): Person[] {
  const founder = founderOf(s);
  if (!founder) return [];
  syncOrg(s);
  const todo: Person[] = [];
  for (const p of s.people) if (!p.founder && !isLead(p) && (leadOf(s, p) ?? founder) === founder) todo.push(p);
  for (const l of s.people) {
    if (l.founder || !isLead(l)) continue;
    const mine = reportsOf(s, l);
    const extra = mine.length - spanOf(l);
    if (extra > 0) todo.push(...mine.filter((x) => !isLead(x)).sort(orgOrder).slice(-extra));
  }
  const moved: Person[] = [];
  for (const p of todo.sort((a, b) => a.role.localeCompare(b.role) || orgOrder(a, b))) {
    const was = p.reportsTo;
    p.reportsTo = undefined;
    orgChanged();
    const l = bestLeadFor(s, p) ?? founder;
    p.reportsTo = l.id;
    orgChanged();
    if (l.id !== was) {
      p.teamId = l.founder ? undefined : teamLedBy(s, l)?.id;
      moved.push(p);
    }
  }
  syncOrg(s);
  return moved;
}

/** a lead leaves (or steps down): their team stays, without a lead; their people report to the lead above */
export function releaseTeam(s: GameState, lead: Person): Person[] {
  const moved = teamOf(s, lead).filter((x) => !x.founder);
  forgetLead(s, lead);
  syncOrg(s);
  return moved;
}

/** a named team: its lead, its members, the team it sits in, its product. Returns the team or an error */
export function createTeam(s: GameState, id: Id, name: string, lead: Person | null, members: Person[], productId?: Id | null, parentId?: Id | null): Team | string {
  const n = cleanName(name || autoTeamName(s));
  if (typeof n !== 'string') return n.error;
  if (productId && !s.products.some((p) => p.id === productId && p.stage !== 'closed')) return 'Ce produit n’existe plus.';
  if (parentId && !teamById(s, parentId)) return 'Cette équipe n’existe plus.';
  const parent = parentId ?? (lead && !lead.founder ? lead.teamId : undefined);
  const t: Team = { id, name: n, lead: null, ...(productId ? { productId } : {}), ...(parent ? { parent } : {}) };
  ensureTeams(s).push(t);
  if (lead) setTeamLead(s, t, lead);
  // the founder may be in a team without moving in the chart
  for (const m of members) if (m !== lead) {
    if (!m.founder) forgetLead(s, m);
    m.teamId = t.id;
  }
  syncOrg(s);
  toProduct(s, t, teamMembers(s, t));
  return t;
}

/** `p` leads `t` (null: nobody); the team they led before keeps going without them, the former lead stays a member */
export function setTeamLead(s: GameState, t: Team, p: Person | null): void {
  if (p) {
    const before = teamLedBy(s, p);
    if (before && before !== t) before.lead = null;
    if (!p.founder) p.teamId = t.id;
  }
  t.lead = p?.id ?? null;
  syncOrg(s);
  if (p) toProduct(s, t, [p]);
}

/** a team goes inside another (null: to the top). Returns an error, or null */
export function moveTeam(s: GameState, t: Team, parent: Team | null): string | null {
  if (parent && teamContains(s, t, parent)) return parent === t ? 'Une équipe ne va pas dans elle-même.' : `${parent.name} est dans ${t.name} : impossible.`;
  if (parent) t.parent = parent.id;
  else delete t.parent;
  syncOrg(s);
  return null;
}

export function renameTeam(t: Team, name: string): string | null {
  const n = cleanName(name);
  if (typeof n !== 'string') return n.error;
  t.name = n;
  return null;
}

/** dedicates a team to a product (null: to none); its members go to work on it */
export function setTeamProduct(s: GameState, t: Team, productId: Id | null): string | null {
  if (productId && !s.products.some((p) => p.id === productId && p.stage !== 'closed')) return 'Ce produit n’existe plus.';
  if (productId) {
    // one team per product: the team that had it gives it up
    for (const o of teamsOf(s)) if (o !== t && o.productId === productId) delete o.productId;
    t.productId = productId;
    toProduct(s, t, teamMembers(s, t));
  } else delete t.productId;
  return null;
}

/** a person joins a team (null: leaves their team, straight under the founder); a lead who changes team no longer
 *  leads the one they had. On a dedicated team they go to work on its product */
export function joinTeam(s: GameState, p: Person, t: Team | null): string | null {
  if (p.founder) return 'Tu es en haut de l’organigramme.';
  const led = teamLedBy(s, p);
  if (led && led === t) return null;
  if (led) led.lead = null;
  p.teamId = t?.id;
  syncOrg(s);
  if (t) toProduct(s, t, [p]);
  return null;
}

/** the team `from` joins `into`: its members, its sub-teams, its lead (who no longer leads) */
export function mergeTeams(s: GameState, from: Team, into: Team): string | null {
  if (from === into) return 'C’est la même équipe.';
  if (teamContains(s, from, into)) return `${into.name} est dans ${from.name} : déplace-la d’abord.`;
  for (const p of s.people) if (p.teamId === from.id) p.teamId = into.id;
  for (const t of teamsOf(s)) if (t.parent === from.id) t.parent = into.id;
  from.lead = null;
  ensureTeams(s).splice(ensureTeams(s).indexOf(from), 1);
  syncOrg(s);
  toProduct(s, into, teamMembers(s, into));
  return null;
}

/** the team is undone: its people and its sub-teams go to the team above (or under the founder) */
export function dissolveTeam(s: GameState, t: Team): Person[] {
  const moved = teamMembers(s, t);
  for (const p of moved) p.teamId = t.parent;
  for (const x of teamsOf(s)) if (x.parent === t.id) {
    if (t.parent) x.parent = t.parent;
    else delete x.parent;
  }
  t.lead = null;
  ensureTeams(s).splice(ensureTeams(s).indexOf(t), 1);
  syncOrg(s);
  return moved;
}

/** a lead leaves or steps down: the team they led stays, without a lead */
export function forgetLead(s: GameState, p: Person): void {
  for (const t of teamsOf(s)) if (t.lead === p.id) t.lead = null;
}

/** a clean org chart: no team, everyone straight under the founder (the heads of domain stay) */
export function resetOrg(s: GameState): void {
  syncOrg(s);
  ensureTeams(s);
  s.org!.teams = [];
  for (const p of s.people) p.teamId = undefined;
  syncOrg(s);
}

/** puts the teams and everyone's team back as they were (« Annuler ») */
export function restoreOrg(s: GameState, teams: Team[], placement: { id: Id; teamId?: Id }[]): void {
  ensureTeams(s);
  s.org!.teams = teams.map((t) => ({ ...t }));
  const at = new Map(placement.map((x) => [x.id, x.teamId]));
  for (const p of s.people) if (at.has(p.id)) p.teamId = at.get(p.id);
  syncOrg(s);
}

/** every day: the idle members of a dedicated team go back to their product */
export function teamsDay(s: GameState): void {
  for (const t of teamsOf(s)) {
    if (t.productId && !s.products.some((p) => p.id === t.productId)) delete t.productId;
    const product = teamProduct(s, t);
    if (!product) continue;
    for (const p of s.people) {
      if (p.teamId !== t.id || p.task || p.hiredDay > s.clock.day) continue;
      const task = defaultTask(p, product);
      if (task) p.task = task;
    }
  }
}
