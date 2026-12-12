// The founder's load: everything that asks for his attention when nobody else handles it. Alone, he launches a first
// product; then the users, the support, the servers, the prospects, the products and the people who report to him eat
// his days, his own production shrinks and he wears out. Each hire takes one of these queues off his hands, a lead takes
// people off his span, a head of domain takes decisions off his desk: recruiting and delegating is the way to grow.
// A leaf module (core and org only): the products system and the interface read it.
import type { GameState, Role } from '../../core/types';
import { founderOf, reportsOf } from './org';
import { infraDelegated } from '../infra/delegation';

export type LoadKey = 'admin' | 'team' | 'products' | 'users' | 'servers' | 'deals' | 'campaigns';

export interface LoadItem {
  key: LoadKey;
  /** share of his work day, 0.1 = 10 % */
  share: number;
  /** what takes his time, in French: « Répondre à 12 000 utilisateurs » */
  label: string;
  /** who would take it off his hands, in French, null when nobody can */
  relief: string | null;
  /** the role to hire for it (link of the advice) */
  hire?: Role;
}

export interface FounderLoad {
  items: LoadItem[];
  /** sum of the items: 1 = his whole day */
  total: number;
  /** share of his work hours left for his own work (0.15..0.9) */
  production: number;
}

// ——— tuning ———

/** running the company: bank, accounts, partners (always his) */
export const FOUNDER_ADMIN = 0.07;
/** each person who reports to him directly (management 0; less with management skill) */
const PER_REPORT = 0.078;
const PER_REPORT_SKILL = 0.0036;
/** each live product nobody pilots, each product being built */
const PER_PRODUCT = 0.02;
const PER_BUILDING = 0.03;
/** the users: USERS_K x log2(1 + users / USERS_SCALE); a support answers in his place */
const USERS_K = 0.045;
const USERS_SCALE = 3500;
/** what remains of the users' (or the deals') load while he answers them himself (support task, sales task) */
const DOING_IT = 0.35;
/** servers: each open incident (capped), and MACHINES_K x log2(1 + machines / MACHINES_SCALE) for his own machines */
const PER_INCIDENT = 0.05;
const INCIDENTS_MAX = 0.3;
const MACHINES_K = 0.04;
const MACHINES_SCALE = 2;
/** deals: each open prospect, each running contract; capped */
const PER_LEAD = 0.008;
const PER_CONTRACT = 0.005;
const DEALS_MAX = 0.25;
/** marketing: each campaign, the basic advertising budget */
const PER_CAMPAIGN = 0.04;
const BASIC_ADS = 0.01;
/** the most of his day that can go to everything else */
export const LOAD_CAP = 0.85;

const has = (s: GameState, role: Role) => s.people.filter((p) => p.role === role && p.hiredDay <= s.clock.day).length;
const pct = (v: number) => `${Math.round(v * 100)} %`;
const plural = (n: number, one: string, many: string) => `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

const cache = new WeakMap<GameState, { key: string; load: FounderLoad }>();

/** the founder's load today (cached for the hour) */
export function founderLoad(s: GameState): FounderLoad {
  const key = `${s.clock.day}|${s.clock.hour}|${s.people.length}|${s.products.length}|${s.seq}|${founderOf(s)?.task?.kind ?? ''}`;
  const hit = cache.get(s);
  if (hit && hit.key === key) return hit.load;
  const load = computeLoad(s);
  cache.set(s, { key, load });
  return load;
}

/** clears the cached load (after a change of the org chart or of a head) */
export function loadChanged(s: GameState): void {
  cache.delete(s);
}

function computeLoad(s: GameState): FounderLoad {
  const f = founderOf(s);
  const items: LoadItem[] = [];
  const add = (item: LoadItem) => {
    if (item.share >= 0.005) items.push(item);
  };
  add({ key: 'admin', share: FOUNDER_ADMIN, label: 'Faire tourner la société : banque, comptes, partenaires', relief: null });
  const heads = s.org?.heads ?? {};
  const head = (d: keyof typeof heads) => {
    const id = heads[d];
    return !!id && s.people.some((p) => p.id === id && p.hiredDay <= s.clock.day);
  };

  // the people who report to him
  if (f) {
    const n = reportsOf(s, f).length;
    if (n) add({ key: 'team', share: n * Math.max(0.03, PER_REPORT - PER_REPORT_SKILL * f.skills.management), label: `Encadrer ${plural(n, 'personne', 'personnes')} en direct`, relief: 'Un manager ou un responsable d’équipe en prend une partie sous lui.', hire: 'manager' });
  }

  // the products: deciding what to build, unless a product manager or the head of product pilots it
  const live = s.products.filter((p) => p.stage === 'live');
  const building = s.products.filter((p) => p.stage === 'building').length;
  const unpiloted = live.filter((p) => !(p.board?.auto && (p.board.managerId || head('product')))).length;
  const prod = unpiloted * PER_PRODUCT + building * PER_BUILDING;
  if (prod > 0) add({ key: 'products', share: prod, label: `Décider des priorités de ${plural(unpiloted + building, 'produit', 'produits')}`, relief: 'Un chef de produit ou un responsable produit pilote le tableau à ta place.', hire: 'product' });

  // the users: questions, complaints, partners; a support answers in his place
  const users = live.reduce((a, p) => a + p.users, 0);
  if (users > 0) {
    const supports = has(s, 'support');
    // the rest of the team answers a few messages too
    const others = s.people.filter((p) => !p.founder && p.role !== 'support' && p.hiredDay <= s.clock.day).length;
    const self = f?.task?.kind === 'support' ? DOING_IT : 1;
    const share = ((USERS_K * Math.log2(1 + users / USERS_SCALE)) / (1 + 2 * supports + 0.5 * Math.min(4, others))) * self;
    add({ key: 'users', share, label: `Répondre à ${plural(Math.round(users), 'utilisateur', 'utilisateurs')}`, relief: supports ? 'Un support de plus en prend encore.' : 'Un support répond à ta place.', hire: 'support' });
  }

  // servers: incidents and machines; a system administrator, else the developers, take them
  const incidents = live.reduce((a, p) => a + (p.ops?.incidents.length ?? 0), 0);
  const machines = s.infra?.machines.length ?? 0;
  if (incidents || machines) {
    const admins = has(s, 'sysadmin');
    const k = admins ? 0.2 / admins : has(s, 'developer') ? 0.5 : 1;
    const raw = Math.min(INCIDENTS_MAX, incidents * PER_INCIDENT) + MACHINES_K * Math.log2(1 + machines / MACHINES_SCALE);
    // a manager runs the infrastructure (delegation): the founder reads a report once a month
    const delegated = infraDelegated(s);
    add({ key: 'servers', share: raw * k * (delegated ? 0.35 : head('tech') ? 0.7 : 1), label: `Veiller sur les serveurs${incidents ? ` (${plural(incidents, 'incident', 'incidents')})` : ''}`, relief: delegated ? 'Ton responsable gère l’infrastructure et t’envoie un rapport chaque mois.' : 'Un responsable technique ou un administrateur système peut gérer l’infrastructure à ta place.', hire: has(s, 'developer') ? 'sysadmin' : 'developer' });
  }

  // deals: prospects to answer, contracts to follow; a salesperson takes them
  let leads = 0;
  let contracts = 0;
  for (const p of live) for (const d of p.deals ?? []) {
    if (d.status === 'lead') leads++;
    else if (d.status === 'won') contracts++;
  }
  if (leads || contracts) {
    const k = (has(s, 'sales') ? 0.2 : 1) * (f?.task?.kind === 'sales' ? DOING_IT : 1);
    add({ key: 'deals', share: Math.min(DEALS_MAX, leads * PER_LEAD + contracts * PER_CONTRACT) * k * (head('sales') ? 0.7 : 1), label: `Suivre ${leads ? plural(leads, 'prospect', 'prospects') : ''}${leads && contracts ? ' et ' : ''}${contracts ? plural(contracts, 'contrat', 'contrats') : ''}`, relief: 'Un commercial suit les prospects et les contrats.', hire: 'sales' });
  }

  // marketing: campaigns, basic advertising
  const campaigns = live.reduce((a, p) => a + (p.campaigns ?? []).filter((c) => c.status === 'prep' || c.status === 'running').length, 0);
  const basic = live.filter((p) => p.marketing > 0).length;
  if (campaigns || basic) {
    const k = has(s, 'marketing') ? 0.25 : 1;
    add({ key: 'campaigns', share: (campaigns * PER_CAMPAIGN + basic * BASIC_ADS) * k * (head('marketing') ? 0.5 : 1), label: campaigns ? `Suivre ${plural(campaigns, 'campagne', 'campagnes')}` : 'Acheter la publicité', relief: 'Quelqu’un du marketing s’en occupe.', hire: 'marketing' });
  }

  items.sort((a, b) => b.share - a.share);
  const total = items.reduce((a, x) => a + x.share, 0);
  return { items, total, production: 1 - Math.min(LOAD_CAP, total) };
}

/** extra energy the founder spends per hour of work when his days overflow (1 = none) */
export function founderStrain(s: GameState): number {
  return 1 + Math.max(0, founderLoad(s).total - 0.5) * 0.9;
}

/** extra bugs the founder leaves when he codes in a hurry between everything else (1 = none) */
export function founderRush(s: GameState): number {
  return 1 + Math.max(0, founderLoad(s).total - 0.65) * 1.2;
}

/** « 78 % » */
export function loadText(v: number): string {
  return pct(v);
}
