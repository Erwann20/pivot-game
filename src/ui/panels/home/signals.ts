// What the home dashboard says at a glance: what goes well, what goes badly, and what to do now, each with the screen
// (or the command) that answers it. Also why a product's revenue moves (used by the product sheet). Read only.
import type { Command } from '../../../engine/core/commands';
import type { GameState, Product } from '../../../engine/core/types';
import { formatMoney, formatMonth, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { openCrises } from '../../../engine/systems/crises';
import { ledgerResult, ledgerRevenue, runwayMonths } from '../../../engine/systems/finance';
import { infraOf } from '../../../engine/systems/infra';
import { adMarket, moneyEffects } from '../../../engine/systems/monetization';
import { isBrick, thirdParty } from '../../../engine/systems/platforms/rules';
import { waitDays } from '../../../engine/systems/products';
import { founderLoad } from '../../../engine/systems/team';
import type { UiTab } from '../../../game/routes';
import { coreReady, monthlyRevenue, shortName, workersOn } from '../common/derive';
import { pct, plural } from '../common/labels';

export interface Link {
  tab: UiTab;
  sub: string | null;
}

export interface Signal {
  id: string;
  text: string;
  detail?: string;
  link?: Link;
}

export interface Todo {
  id: string;
  title: string;
  detail?: string;
  /** button label */
  action: string;
  link?: Link;
  command?: Command;
  /** 0 (urgent) .. 3 */
  rank: number;
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const signedPct = (r: number) => `${r >= 0 ? '+' : '−'}${pct(Math.abs(Math.round(r * 100)))}`;

/** live consumer products (the services that serve them are counted apart) */
export function liveProducts(g: GameState): Product[] {
  return g.products.filter((p) => p.stage === 'live' && !isBrick(p));
}

/** change between the last two closed months of a product (null before two months) */
function productTrend(p: Product): { users: number; revenue: number; arpu: number } | null {
  const h = p.history;
  if (h.length < 2) return null;
  const a = h[h.length - 2];
  const b = h[h.length - 1];
  const ratio = (x: number, y: number) => (x > 0 ? y / x - 1 : 0);
  const arpuA = a.users > 0 ? a.revenue / a.users : 0;
  const arpuB = b.users > 0 ? b.revenue / b.users : 0;
  return { users: ratio(a.users, b.users), revenue: ratio(a.revenue, b.revenue), arpu: ratio(arpuA, arpuB) };
}

export interface RevenueCause {
  text: string;
  link?: Link;
}

export interface RevenueWhy {
  /** one sentence: how much it moved, and whether users or the value of each user did it */
  summary: string;
  tone: 'ok' | 'warn' | 'flat';
  causes: RevenueCause[];
}

/** why a product's revenue moved last month: fewer (or more) users, or each user worth less (or more), with the causes
 *  the game can see (satisfaction, overloaded servers, quality, bugs, support waiting, advertising market and annoyance,
 *  outside providers' prices, rivals) */
export function revenueWhy(g: GameState, p: Product): RevenueWhy | null {
  if (p.stage !== 'live') return null;
  const t = productTrend(p);
  if (!t) return { summary: 'Il faut deux fins de mois pour comparer.', tone: 'flat', causes: [] };
  const causes: RevenueCause[] = [];
  const sat = p.ops?.satisfaction ?? 70;
  const fiche: Link = { tab: 'produits', sub: p.id };
  if (t.users < -0.01 || t.revenue < -0.02) {
    if (p.load > 1) causes.push({ text: `Serveurs saturés (charge ${pct(Math.round(p.load * 100))}) : le site rame, des utilisateurs partent.`, link: { tab: 'produits', sub: `infra:product:${p.id}` } });
    if (sat < 50) causes.push({ text: `Satisfaction de ${Math.round(sat)} sur 100 : les mécontents partent et le disent.`, link: fiche });
    if (waitDays(p) >= 3) causes.push({ text: `${formatNumber(Math.round(waitDays(p)))} jours d’attente au support.`, link: fiche });
    if (p.bugs >= 15) causes.push({ text: `${formatNumber(p.bugs)} bugs ouverts font baisser la qualité perçue.`, link: { tab: 'produits', sub: `${p.id}:board` } });
    const q = p.history.length >= 2 ? p.history[p.history.length - 1].quality - p.history[p.history.length - 2].quality : 0;
    if (q <= -3) causes.push({ text: `La qualité a perdu ${Math.round(-q)} points en un mois.`, link: { tab: 'produits', sub: `${p.id}:board` } });
  }
  if (t.arpu < -0.02 || t.revenue < -0.02) {
    if (p.revenueModel === 'ads') {
      const m = adMarket(g, DATA);
      if (m.climate < 0.97) causes.push({ text: `Le marché de la publicité recule : ${m.text.charAt(0).toLowerCase()}${m.text.slice(1)}` });
      const fx = moneyEffects(g, DATA, p);
      if (fx.ads && fx.ads.annoy >= 50) causes.push({ text: `Trop de publicité (agacement ${Math.round(fx.ads.annoy)} sur 100) : les utilisateurs fuient.`, link: { tab: 'produits', sub: `${p.id}:money` } });
      const net = thirdParty(g, 'ads');
      if (fx.ads?.sales === 'network' && net.markup > 1.05) causes.push({ text: `${net.name ?? 'Le réseau publicitaire'} prend ${signedPct(net.markup - 1)} de commission en plus : un service maison de publicité garderait cet argent.`, link: { tab: 'produits', sub: 'ecosystem' } });
    }
  }
  const rival = g.competitors
    .filter((c) => c.alive && c.typeId === p.typeId && c.lastMove && c.lastMoveDay !== undefined && g.clock.day - c.lastMoveDay < 60)
    .sort((a, b) => b.users - a.users)[0];
  if (rival && (t.users < 0 || t.revenue < 0)) causes.push({ text: `${rival.name} : ${rival.lastMove!.charAt(0).toLowerCase()}${rival.lastMove!.slice(1)}`, link: { tab: 'marche', sub: `competitor:${rival.id}` } });
  const usersPart = t.users >= 0 ? `${signedPct(t.users)} d’utilisateurs` : `${signedPct(t.users)} d’utilisateurs`;
  const arpuPart = `${signedPct(t.arpu)} de revenu par utilisateur`;
  const tone = t.revenue <= -0.02 ? 'warn' : t.revenue >= 0.02 ? 'ok' : 'flat';
  const main = Math.abs(t.users) >= Math.abs(t.arpu) ? 'surtout le nombre d’utilisateurs' : 'surtout ce que rapporte chaque utilisateur';
  const summary = tone === 'flat' ? `Revenus stables le mois dernier (${usersPart}, ${arpuPart}).` : `Revenus ${signedPct(t.revenue)} le mois dernier : ${main} (${usersPart}, ${arpuPart}).`;
  if (tone === 'warn' && !causes.length) causes.push({ text: 'Aucune cause nette : regarde la concurrence et le bouche-à-oreille.', link: { tab: 'marche', sub: null } });
  return { summary, tone, causes };
}

export interface Diagnosis {
  good: Signal[];
  bad: Signal[];
  todo: Todo[];
}

/** what the dashboard shows */
export function diagnose(g: GameState): Diagnosis {
  const good: Signal[] = [];
  const bad: Signal[] = [];
  const todo: Todo[] = [];
  const day = g.clock.day;
  const months = g.company.months;
  const last = months[months.length - 1];
  const prev = months[months.length - 2];

  // money
  const runway = runwayMonths(g, DATA);
  if (g.company.cash < 0) bad.push({ id: 'cash', text: `Trésorerie négative : ${formatMoney(g.company.cash)}`, detail: 'Deux fins de mois de suite dans le rouge, c’est la faillite.', link: { tab: 'finances', sub: 'funding' } });
  else if (runway < 6) bad.push({ id: 'runway', text: `Plus que ${runway < 1 ? 'quelques semaines' : `${Math.floor(runway)} mois`} de trésorerie`, detail: 'Coupe des coûts, vends plus ou trouve de l’argent.', link: { tab: 'finances', sub: null } });
  else if (runway >= 12) good.push({ id: 'runway', text: `Trésorerie solide : ${formatMoney(g.company.cash)}`, detail: runway > 99 ? 'Tes revenus couvrent tes dépenses.' : `De quoi tenir ${Math.floor(runway)} mois.`, link: { tab: 'finances', sub: null } });
  if (last) {
    const r = ledgerResult(last);
    if (r > 0) good.push({ id: 'result', text: `${cap(formatMonth(last.month))} dans le vert : ${formatMoney(r, { sign: true })}`, link: { tab: 'finances', sub: null } });
    else if (r < 0 && g.products.some((p) => p.stage === 'live')) bad.push({ id: 'result', text: `${cap(formatMonth(last.month))} dans le rouge : ${formatMoney(r, { sign: true })}`, link: { tab: 'finances', sub: null } });
    if (prev) {
      const a = ledgerRevenue(prev);
      const b = ledgerRevenue(last);
      if (a > 500 && b < a * 0.95) {
        const worst = liveProducts(g)
          .map((p) => ({ p, t: productTrend(p) }))
          .filter((x) => x.t)
          .sort((x, y) => x.t!.revenue - y.t!.revenue)[0];
        const why = worst ? revenueWhy(g, worst.p) : null;
        bad.push({ id: 'revenue', text: `Revenus en baisse : ${signedPct(b / a - 1)} sur un mois`, detail: why?.causes[0]?.text ?? why?.summary, link: worst ? { tab: 'produits', sub: worst.p.id } : { tab: 'finances', sub: null } });
      } else if (a > 500 && b > a * 1.05) good.push({ id: 'revenue', text: `Revenus en hausse : ${signedPct(b / a - 1)} sur un mois`, detail: `${formatMoney(b)} le mois dernier.`, link: { tab: 'finances', sub: null } });
    }
  }

  // products
  for (const p of liveProducts(g)) {
    const t = productTrend(p);
    const fiche: Link = { tab: 'produits', sub: p.id };
    if (p.load > 1) {
      bad.push({ id: `load-${p.id}`, text: `${p.name} sature ses serveurs (${pct(Math.round(p.load * 100))})`, detail: 'Le site rame, des utilisateurs partent, les pannes arrivent.', link: { tab: 'produits', sub: `infra:product:${p.id}` } });
      todo.push({ id: `load-${p.id}`, title: `Ajoute de la capacité à ${p.name}`, detail: `Charge ${pct(Math.round(p.load * 100))}`, action: 'Hébergement', link: { tab: 'produits', sub: `infra:product:${p.id}` }, rank: 0 });
    }
    if (t && t.users <= -0.02) bad.push({ id: `users-${p.id}`, text: `${p.name} perd des utilisateurs (${signedPct(t.users)})`, detail: revenueWhy(g, p)?.causes[0]?.text, link: fiche });
    else if (t && t.users >= 0.08) good.push({ id: `users-${p.id}`, text: `${p.name} gagne des utilisateurs (${signedPct(t.users)})`, detail: `${formatNumber(p.users)} aujourd’hui.`, link: fiche });
    const sat = p.ops?.satisfaction ?? 70;
    if (sat < 45) bad.push({ id: `sat-${p.id}`, text: `Utilisateurs mécontents sur ${p.name} (${Math.round(sat)} sur 100)`, detail: 'Bugs, pannes, attente au support ou trop de publicité.', link: fiche });
    else if (sat >= 70) good.push({ id: `sat-${p.id}`, text: `Utilisateurs ravis sur ${p.name}`, detail: 'Ils en parlent autour d’eux.', link: fiche });
    if (waitDays(p) >= 4) todo.push({ id: `support-${p.id}`, title: `Le support de ${p.name} déborde`, detail: `${formatNumber(Math.round(waitDays(p)))} jours d’attente`, action: 'Voir', link: fiche, rank: 1 });
  }
  for (const p of g.products) {
    if (p.stage !== 'building') continue;
    if (coreReady(p)) todo.push({ id: `launch-${p.id}`, title: `${p.name} est prêt à sortir`, detail: 'Ses fonctionnalités indispensables sont en ligne.', action: `Lancer ${p.name}`, command: { type: 'product/launch', productId: p.id }, rank: 0 });
    else if (!workersOn(g, p.id).length) todo.push({ id: `idle-${p.id}`, title: `Personne ne construit ${p.name}`, detail: 'Affecte quelqu’un à son tableau.', action: 'Affecter', link: { tab: 'produits', sub: p.id }, rank: 1 });
  }
  const broken = infraOf(g).machines.filter((m) => m.broken).length;
  if (broken) bad.push({ id: 'broken', text: plural(broken, 'machine en panne', 'machines en panne'), link: { tab: 'produits', sub: 'infra' } });

  // team
  const here = g.people.filter((p) => p.hiredDay <= day);
  const idle = here.filter((p) => !p.task);
  if (idle.length) todo.push({ id: 'idle', title: idle.length === 1 ? `${idle[0].founder ? 'Tu es' : `${shortName(idle[0])} est`} sans tâche` : `${idle.length} personnes sans tâche`, detail: 'Elles sont payées à attendre.', action: 'Leur donner une tâche', link: { tab: 'equipe', sub: 'filtre:idle' }, rank: 0 });
  const tired = here.filter((p) => p.energy < 25 && p.task?.kind !== 'rest');
  if (tired.length) bad.push({ id: 'tired', text: tired.length === 1 ? `${tired[0].founder ? 'Tu es' : `${shortName(tired[0])} est`} à bout` : `${tired.length} personnes à bout`, detail: 'Un peu de repos, sinon elles produisent beaucoup moins.', link: { tab: 'equipe', sub: 'filtre:watch' } });
  const sad = here.filter((p) => !p.founder && p.morale < 30);
  if (sad.length) bad.push({ id: 'morale', text: sad.length === 1 ? `${shortName(sad[0])} pense à partir` : `${sad.length} personnes pensent à partir`, detail: 'Moral sous 30 : salaire, encadrement ou fatigue.', link: { tab: 'equipe', sub: 'filtre:watch' } });
  const load = founderLoad(g);
  if (load.total >= 0.75) bad.push({ id: 'load', text: `Tu es débordé (${pct(Math.round(load.total * 100))} de tes journées)`, detail: 'Délègue : recrute le bon métier ou nomme des responsables.', link: { tab: 'equipe', sub: 'org' } });
  if (here.length >= 3 && !idle.length && !tired.length && !sad.length) good.push({ id: 'team', text: `Équipe au complet : ${plural(here.length, 'personne', 'personnes')} au travail`, link: { tab: 'equipe', sub: null } });
  for (const c of g.candidates) {
    if (c.interviewDay === day && !c.interviewed) todo.push({ id: `cand-${c.id}`, title: `Entretien avec ${c.name} aujourd’hui`, action: 'Voir le candidat', link: { tab: 'equipe', sub: `candidate:${c.id}` }, rank: 2 });
    else if (c.interviewed && c.expiresDay - day <= 5) todo.push({ id: `cand-${c.id}`, title: `${c.name} attend ta réponse`, detail: `Encore ${plural(Math.max(0, c.expiresDay - day), 'jour', 'jours')}`, action: 'Voir le candidat', link: { tab: 'equipe', sub: `candidate:${c.id}` }, rank: 2 });
  }

  // decisions
  for (const c of openCrises(g).slice(0, 3)) todo.push({ id: `crisis-${c.id}`, title: c.title, detail: `À décider ${c.deadline - day <= 0 ? 'aujourd’hui' : `d’ici ${plural(c.deadline - day, 'jour', 'jours')}`}`, action: 'Décider', link: { tab: 'actus', sub: `crise:${c.id}` }, rank: c.tone === 'good' ? 1 : 0 });
  for (const o of g.company.offers.filter((x) => x.status === 'pending')) todo.push({ id: `offer-${o.id}`, title: `Offre de ${o.investor} : ${formatMoney(o.amount)}`, detail: `Expire dans ${plural(Math.max(0, o.expiresDay - day), 'jour', 'jours')}`, action: 'Étudier', link: { tab: 'finances', sub: `offer:${o.id}` }, rank: 1 });
  if (!g.products.length) todo.push({ id: 'first', title: 'Crée ton premier produit', detail: 'Choisis un type de site, sa technique et ses fonctionnalités de départ.', action: 'Créer', link: { tab: 'produits', sub: 'new' }, rank: 0 });

  todo.sort((a, b) => a.rank - b.rank);
  return { good, bad, todo };
}

/** revenue of the company last month and the month before (for the figures at the top) */
export function companyRevenue(g: GameState): { now: number; before: number | null } {
  const m = g.company.months;
  const now = m.length ? ledgerRevenue(m[m.length - 1]) : liveProducts(g).reduce((a, p) => a + monthlyRevenue(p), 0);
  return { now, before: m.length >= 2 ? ledgerRevenue(m[m.length - 2]) : null };
}
