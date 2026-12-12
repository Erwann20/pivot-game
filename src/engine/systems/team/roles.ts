// Roles: what each job brings, said in plain words. What a person did this month, the monthly report by role, and what
// a new hire would change today (shown on the job post), from the state of the company.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState, OutputKey, Role, TeamReport } from '../../core/types';
import { formatMoney, formatMonth, formatNumber, monthIndex } from '../../core/util';
import {
  CRAFTS,
  DEAL_KINDS,
  dealsOutlook,
  designShare,
  DESIGN_QUALITY,
  hasRole,
  openLeads,
  pipelineValue,
  REDESIGN_CONVERSION,
  TICKETS_PER_POINT,
  waitDays,
} from '../products';
import { MANAGER_SPAN, staff } from './rules';
import { coordinationFactor, founderOf, isLead, reportsOf, spanOf } from './org';
import { lastMonthOutput, rollOutputs } from './output';
import { sysadminOutlook } from '../infra/advice';

/** what a role does, what it unlocks and what happens without it (job post, person sheet) */
export const ROLE_INFO: Record<Role, { does: string; without: string }> = {
  founder: { does: 'Fait un peu de tout. En grandissant, son temps vaut plus à diriger : investisseurs, partenaires, presse, recrutements.', without: '' },
  developer: { does: 'Construit les fonctionnalités, corrige les bugs, règle les incidents serveur en priorité, laisse un code qui tient.', without: 'Le fondateur code seul et pressé : la dette monte vite, les bugs s’accumulent et chaque panne lui prend sa journée.' },
  designer: { does: 'Donne aux fonctionnalités leur finition (plus attractives) et fait les refontes visuelles qui améliorent la conversion.', without: 'La qualité plafonne nettement et les nouveaux visiteurs restent moins.' },
  marketing: { does: 'Prépare et pilote les campagnes (référencement, presse, partenariats, salons, bannières…) et construit la notoriété.', without: 'Seul un budget de publicité basique est possible, avec un mauvais rendement.' },
  sales: { does: 'Traite les prospects et signe des contrats : annonceurs, partenaires, clients entreprises, grands comptes.', without: 'La publicité se vend au prix automatique et les clients entreprises ne signent presque pas.' },
  support: { does: 'Répond aux demandes des utilisateurs, deux fois plus vite que les autres : la satisfaction et la fidélité tiennent.', without: 'Au-delà de quelques milliers d’utilisateurs, les demandes s’entassent et les départs s’envolent.' },
  manager: { does: `Encadre ${MANAGER_SPAN.junior} à ${MANAGER_SPAN.senior} personnes selon son expérience : elles vont plus vite, font moins d’erreurs, progressent et partent moins. Tu choisis qui est sous lui dans l’organigramme.`, without: 'Tout le monde te remonte directement : au-delà de quelques personnes, la productivité et le moral baissent, et ton temps part à encadrer. N’importe qui peut aussi devenir responsable d’équipe.' },
  product: { does: 'Pilote le tableau produit de 1 à 3 produits : trie les idées, ordonne les priorités, tient compte des bugs et des incidents.', without: 'Tu ordonnes toi-même les cartes de chaque tableau.' },
  sysadmin: { does: 'Entretient les machines : installations, améliorations, réparations, déménagements de produits ; règle les incidents serveur de tous les produits, plus vite qu’un développeur.', without: 'Tes développeurs entretiennent les machines entre deux fonctionnalités, ou un technicien extérieur vient, lentement et contre paiement.' },
};

/** short French lines describing what a person (or a role) did in a month */
export function describeOutput(v: Partial<Record<OutputKey, number>>): string[] {
  const n = (k: OutputKey) => v[k] ?? 0;
  const out: string[] = [];
  const count = (x: number, one: string, many: string) => `${formatNumber(x)} ${Math.round(x) > 1 ? many : one}`;
  if (n('features') >= 1) out.push(count(n('features'), 'fonctionnalité livrée', 'fonctionnalités livrées'));
  if (n('cards') >= 1) out.push(count(n('cards'), 'carte terminée', 'cartes terminées'));
  if (n('designed') >= 1) out.push(count(n('designed'), 'refonte visuelle', 'refontes visuelles'));
  if (n('bugs') >= 1) out.push(count(n('bugs'), 'bug corrigé', 'bugs corrigés'));
  if (n('incidents') >= 1) out.push(count(n('incidents'), 'incident réglé', 'incidents réglés'));
  if (n('tickets') >= 1) out.push(count(n('tickets'), 'demande traitée', 'demandes traitées'));
  if (n('campaignUsers') >= 1) out.push(`${count(n('campaignUsers'), 'utilisateur gagné', 'utilisateurs gagnés')}${n('campaigns') >= 1 ? ` (${count(n('campaigns'), 'campagne', 'campagnes')})` : ''}`);
  if (n('deals') >= 1) out.push(`${count(n('deals'), 'contrat signé', 'contrats signés')}, ${formatMoney(n('dealValue'))} par mois`);
  if (n('managed') >= 1) out.push(`encadre ${count(n('managed'), 'personne', 'personnes')}`);
  if (n('reputation') >= 0.5) out.push(`réputation +${formatNumber(n('reputation'))}`);
  if (!out.length && n('devPts') + n('designPts') >= 1) out.push(`${formatNumber(n('devPts') + n('designPts'))} heures de travail sur les produits`);
  return out;
}

const ROLE_ORDER: Role[] = ['founder', 'developer', 'designer', 'support', 'marketing', 'sales', 'manager', 'product', 'sysadmin'];
export const ROLE_PLURAL: Record<Role, string> = {
  founder: 'Toi',
  developer: 'Développeurs',
  designer: 'Designers',
  marketing: 'Marketing',
  sales: 'Commerciaux',
  support: 'Support',
  manager: 'Managers',
  product: 'Chefs de produit',
  sysadmin: 'Administrateurs système',
};

/** the leads' output of the month: people they lead (set before the report) */
function noteManagers(s: GameState): void {
  const managers = staff(s).filter((p) => isLead(p));
  for (const m of managers) {
    const n = reportsOf(s, m).length;
    if (!n) continue;
    const prev = monthIndex(s.clock.day) - 1;
    let rec = m.output?.month === prev ? m.output : m.lastOutput?.month === prev ? m.lastOutput : undefined;
    if (!rec) {
      rec = { month: prev, v: {} };
      // an older record rolls over; one of the running month stays where it is
      if (!m.output || m.output.month < prev) {
        if (m.output) m.lastOutput = m.output;
        m.output = rec;
      } else m.lastOutput = rec;
    }
    rec.v.managed = Math.max(rec.v.managed ?? 0, n);
  }
}

/** the monthly report by role (first day of the month, before outputs roll over) */
export function teamMonth(s: GameState, ctx: Ctx): void {
  noteManagers(s);
  rollOutputs(s);
  const month = monthIndex(s.clock.day) - 1;
  const lines: TeamReport['lines'] = [];
  for (const role of ROLE_ORDER) {
    const people = s.people.filter((p) => p.role === role && p.hiredDay <= s.clock.day);
    if (!people.length) continue;
    const sum: Partial<Record<OutputKey, number>> = {};
    for (const p of people) for (const [k, v] of Object.entries(lastMonthOutput(s, p))) sum[k as OutputKey] = (sum[k as OutputKey] ?? 0) + (v ?? 0);
    const text = describeOutput(sum).join(', ');
    lines.push({ role, people: people.length, text: text || 'rien de mesurable ce mois-ci' });
  }
  s.teamReport = { month, lines };
  const useful = lines.filter((l) => l.text !== 'rien de mesurable ce mois-ci');
  if (useful.length && s.products.some((p) => p.stage === 'live')) {
    const shown = useful.slice(0, 3).map((l) => `${ROLE_PLURAL[l.role]} : ${l.text}`).join(' · ');
    // a line of the month's summary (systems/messages), not a notice of its own
    ctx.notify(`L’équipe en ${formatMonth(month)} : ${shown}${useful.length > 3 ? '…' : ''}`, 'team', { tab: 'equipe' }, { fact: 'teamReport' });
  }
}

/** what hiring someone for this role would change today, in plain words (with figures from the company's state) */
export function hireOutlook(s: GameState, data: GameData, role: Role): string[] {
  const live = s.products.filter((p) => p.stage === 'live');
  const main = [...live].sort((a, b) => b.users - a.users)[0];
  const out: string[] = [];
  const have = hasRole(s, role);
  switch (role) {
    case 'support': {
      const waiting = live.reduce((a, p) => a + (p.ops?.tickets ?? 0), 0);
      const perDay = live.reduce((a, p) => a + (p.ops?.ticketsIn ?? 0), 0);
      // a confirmed support: sales about 6, craft 1.6, 9 hours
      const rate = (6 / 5) * TICKETS_PER_POINT * (CRAFTS.tickets.mul.support ?? 1) * 9;
      if (!live.length) out.push('Utile une fois un produit en ligne : il répondra aux utilisateurs.');
      else if (waiting >= 1) {
        const net = rate - perDay;
        const days = net > 0 ? Math.ceil(waiting / net) : Infinity;
        out.push(`${formatNumber(waiting)} demandes en attente, ${formatNumber(perDay)} de plus par jour : un support en traite environ ${formatNumber(rate)} par jour${Number.isFinite(days) ? ` et viderait la file en ${days <= 7 ? `${days} jour${days > 1 ? 's' : ''}` : `${Math.ceil(days / 7)} semaines`}` : ''}.`);
      } else out.push(`${formatNumber(perDay)} demandes par jour aujourd’hui ; un support en traite environ ${formatNumber(rate)}.`);
      if (main && waitDays(main) >= 3) out.push(`Les utilisateurs de ${main.name} attendent ${formatNumber(waitDays(main))} jours une réponse : certains partent.`);
      break;
    }
    case 'developer': {
      const bugs = live.reduce((a, p) => a + p.bugs, 0);
      const inc = live.reduce((a, p) => a + (p.ops?.incidents.length ?? 0), 0);
      const debt = main ? Math.round(main.debt) : 0;
      if (bugs >= 1 || inc) out.push(`${formatNumber(bugs)} bugs ouverts${inc ? ` et ${inc} incident${inc > 1 ? 's' : ''} en cours` : ''} : un développeur corrige environ ${formatNumber((6 / 5) * 9 / 3 * 5)} bugs par semaine et prend les pannes à ta place.`);
      if (debt >= 15) out.push(`Dette technique de ${main!.name} à ${debt} sur 100 : un développeur la fait moins monter que toi.`);
      if (!out.length) out.push('Des fonctionnalités plus vite, et quelqu’un pour les pannes quand les utilisateurs arrivent.');
      break;
    }
    case 'designer': {
      if (main) {
        const share = designShare(main);
        out.push(`Qualité de ${main.name} : ${Math.round(main.quality)} sur 100. Le design fait par un designer vaut jusqu’à ${DESIGN_QUALITY} points (${Math.round(share * DESIGN_QUALITY)} aujourd’hui).`);
        out.push(`Une refonte visuelle : +${Math.round(REDESIGN_CONVERSION * 100)} % de nouveaux utilisateurs par niveau.`);
      } else out.push('Des fonctionnalités mieux finies dès le lancement, donc plus attractives.');
      break;
    }
    case 'marketing': {
      const aw = main?.ops?.awareness ?? 0;
      out.push('Débloque les campagnes : référencement, presse, partenariats, salons, bannières, chacune avec son bilan.');
      if (main) out.push(`Notoriété de ${main.name} : ${Math.round(aw)} sur 100. Une campagne bien pilotée fait venir environ 1,7 fois plus d’utilisateurs que la publicité basique.`);
      break;
    }
    case 'sales': {
      const leads = live.reduce((a, p) => a + openLeads(p).length, 0);
      const value = live.reduce((a, p) => a + pipelineValue(p), 0);
      if (leads) out.push(`${leads} prospect${leads > 1 ? 's' : ''} en attente, jusqu’à ${formatMoney(value)} par mois en jeu : un commercial en signe environ 7 sur 10, toi moins de la moitié.`);
      if (main) {
        const o = dealsOutlook(s, data, main);
        const kind = main.revenueModel === 'ads' ? DEAL_KINDS.advertiser.plural : `${DEAL_KINDS.partner.plural} et ${DEAL_KINDS.business.plural}`;
        if (o.perMonth >= 0.5) out.push(`${main.name} attire environ ${formatNumber(o.perMonth)} prospects par mois (${kind}), chacun vers ${formatMoney(o.value)} par mois.`);
        else out.push(`Les prospects arrivent à partir d’environ 1 500 utilisateurs.`);
      } else out.push('Utile une fois un produit en ligne avec une audience.');
      break;
    }
    case 'manager': {
      const f = founderOf(s);
      const n = f ? reportsOf(s, f).length : 0;
      const span = f ? spanOf(f) : 4;
      const loss = Math.round((1 - coordinationFactor(s)) * 100);
      if (n > span) out.push(`${n} personnes te remontent en direct pour ${span} que tu suis bien : leur productivité −${loss} %, moral en baisse. Un manager confirmé en encadre ${MANAGER_SPAN.confirmed}.`);
      else out.push(`${n} personne${n > 1 ? 's' : ''} te remonte${n > 1 ? 'nt' : ''} en direct, tu en suis bien ${span}. Un manager devient utile au-delà, ou pour faire progresser l’équipe.`);
      out.push('Tu peux aussi nommer responsable d’équipe quelqu’un que tu as déjà, dans l’organigramme.');
      break;
    }
    case 'product':
      out.push('Pilote le tableau en automatique : idées, priorités, bugs et incidents d’abord quand ça presse.');
      break;
    case 'sysadmin':
      out.push(...sysadminOutlook(s));
      break;
    case 'founder':
      break;
  }
  if (have && role !== 'developer' && role !== 'manager') out.push('Tu as déjà quelqu’un à ce poste : un deuxième double la capacité.');
  return out;
}
