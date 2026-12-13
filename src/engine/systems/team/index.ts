// Team: work output, energy, morale, recruiting (job posts, candidates, interviews), salaries, office.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type CommandResult, type TeamCommand } from '../../core/commands';
import type { GameData, GameState, Person, Task } from '../../core/types';
import { clamp, formatDay, formatMoney, isWeekend } from '../../core/util';
import { techPopularity } from '../../core/techs';
import { payLeaver } from '../finance/close';
import { localCostIndex } from '../finance/selectors';
import { leaveOrg, moodDay } from './mood';
import {
  acceptChance,
  interviewText,
  newJob,
  nextWorkday,
  personFromCandidate,
  recruitingDay,
  refusalText,
  hireText,
  ROLE_NAMES,
} from './recruiting';
import { freeDesks, hasArrived, officeOf } from './rules';
import { featureOf, firstName, productOf, workHour } from './work';
import { teamMonth } from './roles';
import { arrange, createTeam, defaultTask, dissolveTeam, isAbove, isLead, joinTeam, mergeTeams, moveTeam, placeNewcomers, releaseTeam, renameTeam, resetOrg, restoreOrg, setTeamLead, setTeamProduct, syncOrg, teamById, teamFor, teamLedBy, teamProduct, teamsDay } from './org';
import { answerRaise, setTitle } from './titles';
import { DOMAIN_NAME, DOMAINS, ensureOrg, headsDay, setHead } from './heads';
import { loadChanged } from './load';
import { spreadTeam } from '../products/portfolio';
import { orgDay, orgMonth } from './orgLife';

export { freeDesks, officeOf } from './rules';
export {
  founderManagementShare,
  hasArrived,
  marketSalary,
  presentPeople,
  staff,
  unmanagedCount,
} from './rules';
export { energyFactor, hourlyPoints, masteryFactor, moraleFactor, personFactor, stackSpeed, EXHAUSTED, TRAINING_COST_PER_HOUR } from './work';
export { acceptChance, firstBatchDay, generateCandidate, namesOf, nextWorkday, ROLE_NAMES, talentClimate, talentPay } from './recruiting';
export { moraleFactors, moraleTarget, RESIGN_MORALE, type MoraleFactor } from './mood';
export { DOMAIN_TITLE, prestigeOf, titleConsequence, titleEffect, titleOf, titleSuggestions, TITLE_MAX, TITLES, type TitleDef } from './titles';
export { describeOutput, hireOutlook, ROLE_INFO, ROLE_PLURAL } from './roles';
export { lastMonthOutput, thisMonthOutput } from './output';
export { coordinationFactor, FOUNDER_SPAN, MANAGER_SPAN, managedCount } from './rules';
export { incidentFor, LEAD_AWARENESS, LEAD_REPUTATION } from './work';
export { randomLook } from './looks';
export {
  bestLeadFor,
  headedBy,
  isAbove,
  isLead,
  leadEffect,
  leadOf,
  leadQuality,
  leadsOf,
  leadTime,
  orgOrder,
  orgShare,
  reportsOf,
  spanOf,
  teamEffect,
  teamOf,
  teamsOf,
  teamById,
  teamOfPerson,
  teamMembers,
  teamLead,
  teamLedBy,
  teamProduct,
  productTeam,
  subTeams,
  teamContains,
  autoTeamName,
  defaultTask,
  TEAM_NAME_MAX,
  HEAD_TIME,
  LEAD_BUGS,
  LEAD_LEARNING,
  LEAD_SPEED,
  MAIN_SKILL,
  OVER_LOSS,
  type LeadEffect,
} from './org';
export { founderLoad, founderRush, founderStrain, loadText, LOAD_CAP, type FounderLoad, type LoadItem, type LoadKey } from './load';
export { DEFAULT_MARKETING_BUDGET, DOMAIN_DOES, DOMAIN_NAME, DOMAINS, headJudgement, headOf } from './heads';
export { loadCulprits, loadRelief, LOAD_LEVELS } from './orgLife';
export { availableShare } from './work';

/** how well the founder knows the languages and databases of the time at the start: around his development level
 *  for the most popular of each category, less for the others (popularity relative to the leader), give or take one */
function founderTech(s: GameState, ctx: Ctx, f: Person): void {
  for (const cat of ['lang', 'db'] as const) {
    const techs = ctx.data.techs.filter((t) => t.category === cat).map((t) => ({ t, pop: techPopularity(s, t) }));
    const top = Math.max(0.01, ...techs.map((x) => x.pop));
    for (const { t, pop } of techs) {
      if (pop < 0.05) continue;
      const v = clamp(Math.round(f.skills.dev * (0.4 + (0.6 * pop) / top) + ctx.rng.int(-1, 1)), 0, 10);
      if (v > 0) f.tech[t.id] = v;
    }
  }
}

export const teamSystem: System = {
  id: 'team',
  start(s, ctx) {
    const f = s.people.find((p) => p.founder);
    if (!f) return;
    f.energy = 100;
    f.morale = 85;
    f.training ??= {};
    founderTech(s, ctx, f);
  },
  hour(s, ctx) {
    if (s.clock.hour === 8 && !isWeekend(s.clock.day)) {
      const arrivals = s.people.filter((p) => !p.founder && p.hiredDay === s.clock.day);
      for (const p of arrivals) ctx.notify(`${p.name} arrive aujourd’hui`, 'team', { tab: 'equipe', id: `person:${p.id}` }, { key: 'arrivals', many: (n) => `${n} arrivées dans l’équipe ce mois-ci, dont ${p.name} aujourd’hui` });
      // the candidates stand in the office on the day of their interview: counted in the month's summary, no notice
      for (const c of s.candidates) if (c.interviewDay === s.clock.day) ctx.notify(`Entretien avec ${c.name}`, 'team', { tab: 'bureau' }, { fact: 'interview' });
    }
    workHour(s, ctx);
  },
  day(s, ctx) {
    recruitingDay(s, ctx);
    moodDay(s, ctx);
    // organisation: newcomers placed, the heads' decisions, the founder's load (org.ts, heads.ts, orgLife.ts)
    orgDay(s, ctx);
    teamsDay(s);
    headsDay(s, ctx);
  },
  month(s, ctx) {
    orgMonth(s, ctx);
    teamMonth(s, ctx);
  },
};

const ORG_COMMANDS = ['team/setLead', 'team/setReportsTo', 'team/arrangeOrg', 'team/setHead', 'team/setMarketingBudget', 'team/spread', 'team/setTitle', 'team/answerRaise', 'team/createTeam', 'team/renameTeam', 'team/setTeamProduct', 'team/joinTeam', 'team/mergeTeams', 'team/dissolveTeam', 'team/setTeamLead', 'team/moveTeam', 'team/restoreOrg', 'team/resetOrg'] as const;
type OrgCommand = Extract<TeamCommand, { type: (typeof ORG_COMMANDS)[number] }>;
const isOrgCommand = (cmd: TeamCommand): cmd is OrgCommand => (ORG_COMMANDS as readonly string[]).includes(cmd.type);

function validTask(s: GameState, data: GameData, task: Task): string | null {
  if ('productId' in task) {
    const product = productOf(s, task);
    if (!product || product.stage === 'closed') return 'Ce produit n’existe plus.';
    if (task.kind === 'feature') {
      const f = featureOf(product, task);
      if (!f) return 'Cette fonctionnalité n’est pas prévue dans le produit.';
      if (f.status === 'live') return 'Cette fonctionnalité est déjà terminée.';
    }
    if (task.kind === 'card' && !product.board?.cards.some((c) => c.id === task.cardId)) return 'Cette carte n’est plus sur le tableau.';
  }
  if (task.kind === 'training' && !data.techs.some((t) => t.id === task.techId)) return 'Technologie inconnue.';
  return null;
}

export function handleTeamCommand(s: GameState, ctx: Ctx, cmd: TeamCommand): CommandResult {
  const { data } = ctx;
  const today = s.clock.day;
  if (isOrgCommand(cmd)) return orgCommand(s, ctx, cmd);
  switch (cmd.type) {
    case 'team/assign': {
      const p = s.people.find((x) => x.id === cmd.personId);
      if (!p) return fail('Personne introuvable.');
      if (cmd.task) {
        const bad = validTask(s, data, cmd.task);
        if (bad) return fail(bad);
        if (cmd.task.kind === 'training' && (p.tech[cmd.task.techId] ?? 0) >= 10) return fail(`${firstName(p)} maîtrise déjà parfaitement cette technologie.`);
        if (cmd.task.kind === 'pm' && p.role !== 'product') return fail('Le pilotage des produits est le travail d’un chef de produit.');
        if (cmd.task.kind === 'lead' && !p.founder) return fail('Diriger la société, c’est ton rôle de fondateur.');
      }
      p.task = cmd.task ? { ...cmd.task } : null;
      return ok(p.id);
    }

    case 'team/postJob': {
      const role = data.roles.find((r) => r.id === cmd.role);
      if (!role || cmd.role === 'founder') return fail('Ce poste n’existe pas.');
      if (!['junior', 'confirmed', 'senior'].includes(cmd.seniority)) return fail('Séniorité inconnue.');
      const ch = data.jobChannels.find((c) => c.id === cmd.channel);
      if (!ch) return fail('Ce canal de recrutement n’existe pas.');
      if (cmd.techId && !data.techs.some((t) => t.id === cmd.techId)) return fail('Technologie inconnue.');
      if (!(cmd.salaryMax > 0) || !Number.isFinite(cmd.salaryMax)) return fail('Indique un salaire maximum.');
      if (ch.cost > 0 && s.company.cash < ch.cost) return fail(`Pas assez de trésorerie pour ${ch.name.toLowerCase()} (${formatMoney(ch.cost)}).`);
      const job = newJob(s, ctx, cmd);
      s.jobs.push(job);
      if (ch.cost > 0) ctx.book('recruiting', ch.cost);
      ctx.log(`Annonce publiée pour un poste de ${ROLE_NAMES[cmd.role]} (${ch.name.toLowerCase()})`, 'team');
      return ok(job.id);
    }

    case 'team/cancelJob': {
      if (!s.jobs.some((j) => j.id === cmd.jobId)) return fail('Cette annonce n’existe plus.');
      s.jobs = s.jobs.filter((j) => j.id !== cmd.jobId);
      return ok(cmd.jobId);
    }

    case 'team/interview': {
      const c = s.candidates.find((x) => x.id === cmd.candidateId);
      if (!c) return fail('Ce candidat n’est plus disponible.');
      if (c.interviewed) return fail(`Tu as déjà fait passer l’entretien à ${firstName(c)}.`);
      if (c.interviewDay !== null) return fail(`L’entretien avec ${firstName(c)} est déjà prévu le ${formatDay(c.interviewDay)}.`);
      c.interviewDay = nextWorkday(today);
      c.expiresDay = Math.max(c.expiresDay, c.interviewDay + 3);
      ctx.log(interviewText(c), 'team');
      return ok(c.id);
    }

    case 'team/hire': {
      const c = s.candidates.find((x) => x.id === cmd.candidateId);
      if (!c) return fail('Ce candidat n’est plus disponible.');
      if (!(cmd.salary > 0) || !Number.isFinite(cmd.salary)) return fail('Indique un salaire.');
      const desks = freeDesks(s, data);
      if (!desks.length) return fail(`Aucun poste libre dans ${officeOf(s, data).name.toLowerCase()} : déménage dans un bureau plus grand pour recruter.`);
      if (!ctx.rng.chance(acceptChance(s, c, cmd.salary))) {
        s.candidates = s.candidates.filter((x) => x.id !== c.id);
        ctx.log(`${c.name} a refusé l’offre`, 'team');
        return fail(refusalText(c, cmd.salary));
      }
      const p = personFromCandidate(s, ctx, c, Math.round(cmd.salary), desks[0]);
      // hired for a named team (the post said so): in that team, on its product
      const forTeam = teamById(s, s.jobs.find((j) => j.id === c.jobId)?.teamId);
      if (forTeam) {
        p.teamId = forTeam.id;
        const prod = teamProduct(s, forTeam);
        const task = prod ? defaultTask(p, prod) : null;
        if (task && !p.task) p.task = task;
      }
      s.people.push(p);
      // a place in the org chart: under a lead with room (the same craft first), else under the founder
      placeNewcomers(s);
      s.candidates = s.candidates.filter((x) => x.id !== c.id);
      ctx.notify(hireText(p, today), 'team', { tab: 'equipe', id: `person:${p.id}` });
      ctx.log(`Embauche de ${p.name}, ${ROLE_NAMES[p.role]}, ${formatMoney(p.salary)} par mois`, 'team');
      return ok(p.id);
    }

    case 'team/reject': {
      const c = s.candidates.find((x) => x.id === cmd.candidateId);
      if (!c) return fail('Ce candidat n’est plus disponible.');
      s.candidates = s.candidates.filter((x) => x.id !== c.id);
      return ok(c.id);
    }

    case 'team/setSalary': {
      const p = s.people.find((x) => x.id === cmd.personId);
      if (!p) return fail('Personne introuvable.');
      if (!(cmd.salary >= 0) || !Number.isFinite(cmd.salary)) return fail('Salaire invalide.');
      if (!p.founder && cmd.salary <= 0) return fail('Un salarié doit être payé.');
      const before = p.salary;
      p.salary = Math.round(cmd.salary);
      if (p.raiseAsk && p.salary >= p.raiseAsk.salary) p.raiseAsk = undefined;
      if (!p.founder && before > 0) {
        const change = (p.salary - before) / before;
        p.morale = clamp(p.morale + clamp(change * 60, -20, 12), 0, 100);
        if (change !== 0) ctx.log(`${change > 0 ? 'Augmentation' : 'Baisse de salaire'} pour ${p.name} : ${formatMoney(p.salary)} par mois`, 'team');
      } else if (p.founder) ctx.log(`Ton salaire passe à ${formatMoney(p.salary)} par mois`, 'money');
      return ok(p.id);
    }

    case 'team/fire': {
      const p = s.people.find((x) => x.id === cmd.personId);
      if (!p) return fail('Personne introuvable.');
      if (p.founder) return fail('Tu ne peux pas te licencier toi-même.');
      const arrived = hasArrived(s, p);
      const severance = arrived ? severancePay(p, today) : 0;
      payLeaver(s, ctx, p);
      if (severance > 0) ctx.book('other', severance);
      leaveOrg(s, p);
      s.people = s.people.filter((x) => x.id !== p.id);
      syncOrg(s);
      if (arrived) for (const o of s.people) if (!o.founder) o.morale = clamp(o.morale - 8, 0, 100);
      ctx.log(`Licenciement de ${p.name}${severance > 0 ? `, indemnité de ${formatMoney(severance)}` : ''}`, 'team');
      return ok(p.id);
    }

    case 'team/moveOffice': {
      const office = data.offices.find((o) => o.id === cmd.officeId);
      if (!office) return fail('Ce bureau n’existe pas.');
      if (office.id === s.company.office) return fail(`Tu es déjà dans ce bureau.`);
      if (s.people.length > office.desks) return fail(`Trop de monde pour ${office.name.toLowerCase()} : ${s.people.length} personnes pour ${office.desks} postes.`);
      const cost = Math.round(office.moveCost * localCostIndex(s, data, 'rent'));
      if (cost > 0 && s.company.cash < cost) return fail(`Pas assez de trésorerie pour déménager (${formatMoney(cost)}).`);
      const better = office.comfort > officeOf(s, data).comfort;
      if (cost > 0) ctx.book('other', cost);
      s.company.office = office.id;
      const order = [...s.people].sort((a, b) => (a.founder ? -1 : b.founder ? 1 : a.desk - b.desk));
      order.forEach((p, i) => (p.desk = i));
      if (better) for (const p of s.people) p.morale = clamp(p.morale + 4, 0, 100);
      ctx.log(`Déménagement : ${office.name}${cost > 0 ? ` (${formatMoney(cost)})` : ''}`, 'milestone');
      return ok(office.id);
    }
  }
}

export { leaveOrg } from './mood';

function orgCommand(s: GameState, ctx: Ctx, cmd: OrgCommand): CommandResult {
  const person = (id: string | null) => (id ? s.people.find((x) => x.id === id) : undefined);
  switch (cmd.type) {
    case 'team/setLead': {
      const p = person(cmd.personId);
      if (!p) return fail('Personne introuvable.');
      if (p.founder) return fail('Tu es déjà en haut de l’organigramme.');
      if (cmd.on === isLead(p)) return ok(p.id);
      if (cmd.on) {
        // a team of their own, inside the team they were in
        teamFor(s, p);
        syncOrg(s);
        p.morale = clamp(p.morale + 5, 0, 100);
        ctx.log(`${p.name} devient responsable d’équipe`, 'team');
      } else {
        const moved = releaseTeam(s, p);
        ctx.log(`${p.name} n’encadre plus personne${moved.length ? ` : ${moved.length} personne${moved.length > 1 ? 's' : ''} remonte${moved.length > 1 ? 'nt' : ''} d’un cran` : ''}`, 'team');
      }
      loadChanged(s);
      return ok(p.id);
    }
    case 'team/setReportsTo': {
      const p = person(cmd.personId);
      const lead = person(cmd.leadId);
      if (!p || !lead) return fail('Personne introuvable.');
      if (p.founder) return fail('Tu es en haut de l’organigramme : tu ne remontes à personne.');
      if (p === lead) return fail('Personne ne s’encadre soi-même.');
      if (!isLead(lead)) return fail(`${firstName(lead)} n’encadre personne : nomme-le d’abord responsable d’équipe.`);
      if (isAbove(s, p, lead)) return fail(`${firstName(lead)} est dans l’équipe de ${firstName(p)} : impossible de placer ${firstName(p)} sous lui.`);
      const target = lead.founder ? null : teamFor(s, lead);
      const led = teamLedBy(s, p);
      // a lead moves with their team; anyone else joins the lead's team
      const err = led ? moveTeam(s, led, target) : joinTeam(s, p, target);
      if (err) return fail(err);
      loadChanged(s);
      ctx.log(`${p.name} passe ${lead.founder ? 'directement sous toi' : `dans l’équipe de ${lead.name}`}`, 'team');
      return ok(p.id);
    }
    case 'team/setTeamLead': {
      const t = teamById(s, cmd.teamId);
      if (!t) return fail('Cette équipe n’existe plus.');
      const p = cmd.personId ? person(cmd.personId) : null;
      if (cmd.personId && !p) return fail('Personne introuvable.');
      if (p?.founder) return fail('Tu es déjà au-dessus de toutes les équipes.');
      if (p && t.lead === p.id) return ok(t.id);
      // a lead of a team above this one would sit inside their own team: the team of the newcomer goes on without them
      setTeamLead(s, t, p ?? null);
      loadChanged(s);
      if (p) ctx.log(`${p.name} mène ${t.name}`, 'team');
      return ok(t.id);
    }
    case 'team/moveTeam': {
      const t = teamById(s, cmd.teamId);
      const into = cmd.parentId ? teamById(s, cmd.parentId) : null;
      if (!t || (cmd.parentId && !into)) return fail('Cette équipe n’existe plus.');
      const err = moveTeam(s, t, into ?? null);
      if (err) return fail(err);
      loadChanged(s);
      return ok(t.id);
    }
    case 'team/resetOrg':
      resetOrg(s);
      loadChanged(s);
      ctx.log('Organigramme remis à zéro : tout le monde remonte directement à toi', 'team');
      return ok('org');
    case 'team/restoreOrg':
      restoreOrg(s, cmd.teams, cmd.placement);
      loadChanged(s);
      return ok('org');
    case 'team/arrangeOrg': {
      const moved = arrange(s);
      loadChanged(s);
      if (moved.length) ctx.log(`Organigramme réparti : ${moved.length} personne${moved.length > 1 ? 's' : ''} change${moved.length > 1 ? 'nt' : ''} de responsable`, 'team');
      return ok('org');
    }
    case 'team/setHead': {
      if (!DOMAINS.includes(cmd.domain)) return fail('Ce domaine n’existe pas.');
      if (cmd.personId === null) {
        setHead(s, cmd.domain, null);
        ctx.log(`Domaine ${DOMAIN_NAME[cmd.domain].toLowerCase()} : tu reprends les décisions`, 'team');
        return ok(cmd.domain);
      }
      const p = person(cmd.personId);
      if (!p) return fail('Personne introuvable.');
      if (p.founder) return fail('Sans responsable, c’est toi qui décides : choisis quelqu’un de ton équipe.');
      setHead(s, cmd.domain, p);
      ctx.log(`${p.name} devient responsable ${DOMAIN_LABEL[cmd.domain]}`, 'team');
      return ok(cmd.domain);
    }
    case 'team/setMarketingBudget': {
      if (!(cmd.amount >= 0) || !Number.isFinite(cmd.amount)) return fail('Indique un montant.');
      ensureOrg(s).marketingBudget = Math.round(cmd.amount);
      return ok('org');
    }
    case 'team/setTitle': {
      const p = person(cmd.personId);
      if (!p) return fail('Personne introuvable.');
      const err = setTitle(s, ctx, p, cmd.title);
      return err ? fail(err) : ok(p.id);
    }
    case 'team/answerRaise': {
      const p = person(cmd.personId);
      if (!p) return fail('Personne introuvable.');
      const err = answerRaise(s, ctx, p, cmd.accept);
      return err ? fail(err) : ok(p.id);
    }
    case 'team/createTeam': {
      const lead = cmd.leadId ? person(cmd.leadId) : null;
      if (cmd.leadId && !lead) return fail('Ce responsable n’est plus dans la société.');
      const members = cmd.memberIds.map((id) => person(id)).filter((x): x is Person => !!x);
      const t = createTeam(s, ctx.id('team'), cmd.name, lead ?? null, members, cmd.productId, cmd.parentId);
      if (typeof t === 'string') return fail(t);
      loadChanged(s);
      ctx.log(`Nouvelle équipe : ${t.name}${lead ? `, menée par ${lead.founder ? 'toi' : lead.name}` : ''}`, 'team');
      return ok(t.id);
    }
    case 'team/renameTeam': {
      const t = teamById(s, cmd.teamId);
      if (!t) return fail('Cette équipe n’existe plus.');
      const err = renameTeam(t, cmd.name);
      return err ? fail(err) : ok(t.id);
    }
    case 'team/setTeamProduct': {
      const t = teamById(s, cmd.teamId);
      if (!t) return fail('Cette équipe n’existe plus.');
      const err = setTeamProduct(s, t, cmd.productId);
      if (err) return fail(err);
      loadChanged(s);
      const prod = teamProduct(s, t);
      ctx.log(prod ? `${t.name} se consacre à ${prod.name}` : `${t.name} n’a plus de produit attitré`, 'team');
      return ok(t.id);
    }
    case 'team/joinTeam': {
      const p = person(cmd.personId);
      if (!p) return fail('Personne introuvable.');
      const t = cmd.teamId ? teamById(s, cmd.teamId) : null;
      if (cmd.teamId && !t) return fail('Cette équipe n’existe plus.');
      const err = joinTeam(s, p, t ?? null);
      if (err) return fail(err);
      loadChanged(s);
      return ok(p.id);
    }
    case 'team/mergeTeams': {
      const from = teamById(s, cmd.fromId);
      const into = teamById(s, cmd.intoId);
      if (!from || !into) return fail('Cette équipe n’existe plus.');
      const err = mergeTeams(s, from, into);
      if (err) return fail(err);
      loadChanged(s);
      ctx.log(`${from.name} rejoint ${into.name}`, 'team');
      return ok(into.id);
    }
    case 'team/dissolveTeam': {
      const t = teamById(s, cmd.teamId);
      if (!t) return fail('Cette équipe n’existe plus.');
      dissolveTeam(s, t);
      loadChanged(s);
      ctx.log(`Équipe dissoute : ${t.name}`, 'team');
      return ok(t.id);
    }
    case 'team/spread': {
      // the portfolio: developers, designers, supports and marketers among the products, by their course
      const moved = spreadTeam(s);
      syncOrg(s);
      loadChanged(s);
      if (moved.length) ctx.log(`Équipe répartie entre les produits : ${moved.length} ${moved.length > 1 ? 'personnes changent' : 'personne change'} de produit`, 'team');
      return ok(String(moved.length));
    }
  }
}

const DOMAIN_LABEL = { tech: 'technique', product: 'produit', marketing: 'marketing', sales: 'des ventes' } as const;

/** severance when firing: one month of salary, plus a quarter of a month per full year in the company */
export function severancePay(p: Person, today: number): number {
  const years = Math.floor(Math.max(0, today - p.hiredDay) / 365);
  return Math.round(p.salary * (1 + years * 0.25));
}
