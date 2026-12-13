// Job titles: what the player calls someone (« CTO », « Head of Design », « Lead dev », or anything he types). A title is
// the same thing as the organisation seen from the other side, never a second record of it:
// - a domain title (CTO, CPO, CMO, directeur commercial) makes the person head of that domain (heads.ts); and someone
//   named head of a domain shows that title. The heads stay the only truth: a stored domain title counts only while
//   the person heads the domain;
// - « Head of… », « Lead… », « Responsable… », « Chef… » make a team lead (org.ts);
// - any other title is a word on the badge, without effect.
// A more prestigious title lifts the morale a little and keeps it a little higher; a C-level title also brings a request
// for a raise (+10 %), which weighs on the morale until it is answered.
import type { Ctx } from '../../core/ctx';
import type { Domain, GameState, Person, Role, Seniority } from '../../core/types';
import { clamp, formatMoney } from '../../core/util';
import { DOMAINS, setHead } from './heads';
import { isLead, orgChanged, syncOrg, teamFor } from './org';
import { loadChanged } from './load';

/** 0 a word, 1 leads people, 2 heads a domain of the company */
export type Prestige = 0 | 1 | 2;

export interface TitleDef {
  label: string;
  domain?: Domain;
  lead?: boolean;
  prestige: Prestige;
  /** the roles it is offered to (all when absent) */
  roles?: Role[];
  /** offered from this seniority */
  from?: Seniority;
}

/** the title of each domain's head */
export const DOMAIN_TITLE: Record<Domain, string> = { tech: 'CTO', product: 'CPO', marketing: 'CMO', sales: 'Directeur commercial' };

/** the titles offered (free text is allowed too) */
export const TITLES: TitleDef[] = [
  { label: 'CTO', domain: 'tech', lead: true, prestige: 2, roles: ['developer', 'sysadmin', 'manager', 'product'], from: 'confirmed' },
  { label: 'CPO', domain: 'product', lead: true, prestige: 2, roles: ['product', 'designer', 'manager', 'developer'], from: 'confirmed' },
  { label: 'CMO', domain: 'marketing', lead: true, prestige: 2, roles: ['marketing', 'manager', 'sales'], from: 'confirmed' },
  { label: 'Directeur commercial', domain: 'sales', lead: true, prestige: 2, roles: ['sales', 'manager', 'marketing', 'support'], from: 'confirmed' },
  { label: 'Head of Engineering', lead: true, prestige: 1, roles: ['developer', 'sysadmin', 'manager'], from: 'confirmed' },
  { label: 'Head of Design', lead: true, prestige: 1, roles: ['designer'], from: 'confirmed' },
  { label: 'Head of Product', lead: true, prestige: 1, roles: ['product', 'manager'], from: 'confirmed' },
  { label: 'Head of Marketing', lead: true, prestige: 1, roles: ['marketing'], from: 'confirmed' },
  { label: 'Head of Sales', lead: true, prestige: 1, roles: ['sales'], from: 'confirmed' },
  { label: 'Head of Support', lead: true, prestige: 1, roles: ['support'], from: 'confirmed' },
  { label: 'Lead dev', lead: true, prestige: 1, roles: ['developer'], from: 'confirmed' },
  { label: 'Lead designer', lead: true, prestige: 1, roles: ['designer'], from: 'confirmed' },
  { label: 'Responsable infrastructure', lead: true, prestige: 1, roles: ['sysadmin'], from: 'confirmed' },
  { label: 'Chef de projet', lead: true, prestige: 1, roles: ['manager', 'product'] },
  { label: 'Office manager', prestige: 0, roles: ['manager', 'support'] },
  { label: 'Développeur full stack', prestige: 0, roles: ['developer'] },
  { label: 'Développeur back-end', prestige: 0, roles: ['developer'] },
  { label: 'Développeur front-end', prestige: 0, roles: ['developer'] },
  { label: 'Designer UX', prestige: 0, roles: ['designer'] },
  { label: 'Directeur artistique', prestige: 0, roles: ['designer'], from: 'senior' },
  { label: 'Product owner', prestige: 0, roles: ['product'] },
  { label: 'Growth hacker', prestige: 0, roles: ['marketing'] },
  { label: 'Community manager', prestige: 0, roles: ['marketing', 'support'] },
  { label: 'Account manager', prestige: 0, roles: ['sales'] },
  { label: 'Chargé de clientèle', prestige: 0, roles: ['support'] },
  { label: 'Ingénieur système', prestige: 0, roles: ['sysadmin'] },
  { label: 'CEO', prestige: 0, roles: ['founder'] },
  { label: 'Président', prestige: 0, roles: ['founder'] },
];

/** other ways to say a domain title */
const DOMAIN_WORDS: Record<Domain, string[]> = {
  tech: ['cto', 'directeur technique', 'directrice technique', 'vp engineering'],
  product: ['cpo', 'directeur produit', 'directrice produit', 'vp product'],
  marketing: ['cmo', 'directeur marketing', 'directrice marketing', 'vp marketing'],
  sales: ['directeur commercial', 'directrice commerciale', 'cso', 'vp sales', 'directeur des ventes', 'directrice des ventes'],
};

const LEAD_WORDS = /^(head of|lead|responsable|chef|cheffe|manager d|directeur|directrice)\b/;

/** the longest title the player can type */
export const TITLE_MAX = 40;
/** morale points per step of prestige gained, once; and kept while the title lasts */
export const TITLE_MORALE = 4;
export const TITLE_KEEP = 2;
/** the raise asked with a C-level title, and the morale it costs while it waits or when it is refused */
export const RAISE_ASK = 0.1;
export const RAISE_WAIT_MORALE = -5;
export const RAISE_REFUSED_MORALE = -6;

const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');
const SENIORITY_RANK: Record<Seniority, number> = { junior: 0, confirmed: 1, senior: 2 };

/** what a title does: the domain it heads, whether it leads people, its prestige */
export function titleEffect(title: string | null | undefined): { domain?: Domain; lead: boolean; prestige: Prestige } {
  if (!title) return { lead: false, prestige: 0 };
  const t = norm(title);
  for (const d of DOMAINS) if (DOMAIN_WORDS[d].includes(t)) return { domain: d, lead: true, prestige: 2 };
  const def = TITLES.find((x) => norm(x.label) === t);
  if (def) return { domain: def.domain, lead: !!def.lead, prestige: def.prestige };
  if (t === 'office manager') return { lead: false, prestige: 0 };
  return LEAD_WORDS.test(t) ? { lead: true, prestige: 1 } : { lead: false, prestige: 0 };
}

/** the title a person shows: theirs (a domain title only while they head that domain), else the title of the domain
 *  they head, else null (the role says it) */
export function titleOf(s: GameState, p: Person): string | null {
  const heads = s.org?.heads ?? {};
  const headed = DOMAINS.filter((d) => heads[d] === p.id);
  if (p.title) {
    const d = titleEffect(p.title).domain;
    if (!d || headed.includes(d)) return p.title;
  }
  return headed.length ? DOMAIN_TITLE[headed[0]] : null;
}

/** prestige of the title a person shows (a team lead without a title counts as one) */
export function prestigeOf(s: GameState, p: Person): Prestige {
  const t = titleOf(s, p);
  const e = titleEffect(t);
  if (e.domain) return 2;
  return !p.founder && (e.lead || (t === null && isLead(p))) ? 1 : e.prestige;
}

/** the titles offered to a person, by role and seniority, the most fitting first */
export function titleSuggestions(p: Pick<Person, 'role' | 'seniority' | 'founder'>): TitleDef[] {
  const role: Role = p.founder ? 'founder' : p.role;
  return TITLES.filter((t) => (t.roles ? t.roles.includes(role) : true) && (!t.from || p.founder || SENIORITY_RANK[p.seniority] >= SENIORITY_RANK[t.from])).sort((a, b) => b.prestige - a.prestige);
}

/** what a title would do to this person, in a sentence (the interface shows it before validating) */
export function titleConsequence(s: GameState, p: Person, title: string): string {
  const e = titleEffect(title);
  if (p.founder) return 'Un titre pour ta carte de visite : c’est toi qui décides de tout.';
  const parts: string[] = [];
  if (e.domain) {
    const now = s.org?.heads[e.domain];
    const other = now && now !== p.id ? s.people.find((x) => x.id === now) : undefined;
    parts.push(`devient responsable du domaine ${DOMAIN_NAME_LOW[e.domain]}${other ? ` à la place de ${other.name.split(' ')[0]}` : ''}`);
  }
  if (e.lead && !isLead(p)) parts.push('encadre une équipe');
  const gain = e.prestige - prestigeOf(s, p);
  if (gain > 0) parts.push(`moral +${TITLE_MORALE * gain}`);
  if (e.prestige === 2 && gain > 0 && p.salary > 0) parts.push(`demandera ${formatMoney(raiseFor(p))} par mois (+${Math.round(RAISE_ASK * 100)} %)`);
  return parts.length ? `${cap(parts.join(', '))}.` : 'Un titre seulement, sans effet sur l’organisation.';
}

const DOMAIN_NAME_LOW: Record<Domain, string> = { tech: 'technique', product: 'produit', marketing: 'marketing', sales: 'ventes' };
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function raiseFor(p: Person): number {
  return Math.round((p.salary * (1 + RAISE_ASK)) / 50) * 50;
}

/** gives a title (null: back to the role). Returns an error message, or null */
export function setTitle(s: GameState, ctx: Ctx, p: Person, raw: string | null): string | null {
  const title = raw?.trim().replace(/\s+/g, ' ') || null;
  if (title && title.length > TITLE_MAX) return `Un intitulé tient en ${TITLE_MAX} caractères.`;
  const before = prestigeOf(s, p);
  // the domain the person shows today (their title, or the head's title they carry)
  const was = titleEffect(titleOf(s, p)).domain;
  const e = titleEffect(title);
  if (p.founder) {
    p.title = title ?? undefined;
    return null;
  }
  p.title = title ?? undefined;
  // the domain of the old title goes back to the founder when the new one is another thing
  if (was && was !== e.domain && s.org?.heads[was] === p.id) setHead(s, was, null);
  if (e.domain) setHead(s, e.domain, p);
  if (e.lead && !isLead(p)) {
    teamFor(s, p);
    syncOrg(s);
  }
  orgChanged();
  loadChanged(s);
  const after = prestigeOf(s, p);
  const gain = after - before;
  if (gain > 0) p.morale = clamp(p.morale + TITLE_MORALE * gain, 0, 100);
  if (after === 2 && gain > 0 && p.salary > 0 && !p.raiseAsk) {
    p.raiseAsk = { salary: raiseFor(p), day: s.clock.day };
    ctx.notify(`${p.name.split(' ')[0]}, maintenant ${title}, demande une augmentation à ${formatMoney(p.raiseAsk.salary)} par mois`, 'team', { tab: 'equipe', id: `person:${p.id}` });
  }
  ctx.log(title ? `${p.name} devient ${title}` : `${p.name} n’a plus d’intitulé`, 'team');
  return null;
}

/** the raise asked with a title: granted (the salary moves) or refused (the morale drops) */
export function answerRaise(s: GameState, ctx: Ctx, p: Person, accept: boolean): string | null {
  const ask = p.raiseAsk;
  if (!ask) return `${p.name.split(' ')[0]} ne demande rien.`;
  p.raiseAsk = undefined;
  if (accept) {
    const before = p.salary;
    p.salary = ask.salary;
    p.morale = clamp(p.morale + clamp(((p.salary - before) / Math.max(1, before)) * 60, 0, 12), 0, 100);
    ctx.log(`Augmentation pour ${p.name} : ${formatMoney(p.salary)} par mois`, 'team');
  } else {
    p.morale = clamp(p.morale + RAISE_REFUSED_MORALE, 0, 100);
    ctx.log(`Augmentation refusée à ${p.name}`, 'team');
  }
  void s;
  return null;
}

/** what the title does to the morale every day (moraleFactors, mood.ts) */
export function titleMorale(s: GameState, p: Person): { label: string; value: number }[] {
  if (p.founder) return [];
  const out: { label: string; value: number }[] = [];
  const pr = prestigeOf(s, p);
  if (pr > 0 && titleOf(s, p)) out.push({ label: `Fier de son titre de ${titleOf(s, p)}`, value: TITLE_KEEP * pr });
  if (p.raiseAsk && p.salary < p.raiseAsk.salary) out.push({ label: 'Attend l’augmentation demandée avec son titre', value: RAISE_WAIT_MORALE });
  return out;
}
