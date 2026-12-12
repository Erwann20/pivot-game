// Recruiting: job posts, generated candidates, interviews, hiring.
import type { Ctx } from '../../core/ctx';
import type { Candidate, GameData, GameState, Id, JobPost, Person, Role, Seniority, Skill, SkillMap } from '../../core/types';
import { SKILLS } from '../../core/types';
import { clamp, formatDate, formatDay, formatMoney, isWeekend } from '../../core/util';
import { techPopularity } from '../../core/techs';
import { worldFactor } from '../world';
import { randomLook } from './looks';
import { marketSalary, roundSalary, traitMul } from './rules';
import { decorAttraction } from '../identity/decor';

/** days a job post stays open */
export const JOB_DAYS = 30;
/** recruiting points that take one day off the channel's delay (down to half of it) */
export const EFFORT_PER_DAY = 5;
/** recruiting points that bring one more candidate (up to MAX_EXTRA) */
export const EFFORT_PER_CANDIDATE = 12;
export const MAX_EXTRA = 4;

const CENTER: Record<Seniority, number> = { junior: 4, confirmed: 6, senior: 8 };
const SENIORITIES: Seniority[] = ['junior', 'confirmed', 'senior'];

export const ROLE_NAMES: Record<Role, string> = {
  founder: 'fondateur',
  developer: 'développeur',
  designer: 'designer',
  sales: 'commercial',
  marketing: 'marketing',
  support: 'support',
  manager: 'manager',
  product: 'chef de produit',
  sysadmin: 'administrateur système',
};

/** first weekday on or after a day */
export function weekdayOnOrAfter(day: number): number {
  let d = day;
  while (isWeekend(d)) d++;
  return d;
}

/** the next working day after a day */
export function nextWorkday(day: number): number {
  return weekdayOnOrAfter(day + 1);
}

function mainSkill(data: GameData, role: Role): Skill {
  return data.roles.find((r) => r.id === role)?.mainSkill ?? 'dev';
}

/** extra levels of secondary skills by role (the main skill is drawn from the seniority) */
const AFFINITY: Partial<Record<Role, Partial<SkillMap>>> = {
  designer: { dev: 1 },
  marketing: { design: 1 },
  support: { dev: 1 },
  manager: { sales: 2, dev: 1 },
  product: { design: 2, sales: 1, dev: 1 },
  sales: { management: 1 },
  sysadmin: { sales: 1 },
};

/** day the first candidates of a post arrive: the channel's delay, shortened by recruiting effort (at most by half) */
export function firstBatchDay(data: GameData, job: JobPost): number {
  const ch = data.jobChannels.find((c) => c.id === job.channel);
  const delay = ch?.days ?? 7;
  return job.createdDay + Math.max(Math.ceil(delay / 2), delay - Math.floor((job.effort ?? 0) / EFFORT_PER_DAY));
}

/** quality bias -1..1 of the candidates of a post: channel, recruiting effort, salary offered against the market */
export function jobQuality(s: GameState, data: GameData, job: JobPost): number {
  const ch = data.jobChannels.find((c) => c.id === job.channel);
  const market = marketSalary(s, data, job.role, job.seniority);
  const pay = market > 0 ? clamp((job.salaryMax / market - 1) * 1.5, -0.5, 0.3) : 0;
  return clamp((ch?.quality ?? 0) + Math.min(0.4, (job.effort ?? 0) / 50) + pay, -1, 1);
}

/** names typical of the player's country when the content has them, otherwise the default lists */
export function namesOf(s: GameState, data: GameData): { first: string[]; last: string[] } {
  const country = data.countries.find((c) => c.id === s.country);
  return country?.names?.first.length && country.names.last.length ? country.names : data.names;
}

/** tension of the tech job market (the world's `talent` climate, 1 = normal; above 1, candidates are scarcer and dearer) */
export function talentClimate(s: GameState): number {
  return worldFactor('talent', s.clock.day);
}

/** salary multiplier of the job market: half of the tension goes into what candidates ask (+10 % in early 2000) */
export function talentPay(s: GameState): number {
  return 1 + (talentClimate(s) - 1) * 0.5;
}

function uniqueName(s: GameState, ctx: Ctx): string {
  const taken = new Set([...s.people.map((p) => p.name), ...s.candidates.map((c) => c.name)]);
  const { first, last } = namesOf(s, ctx.data);
  let name = `${ctx.rng.pick(first)} ${ctx.rng.pick(last)}`;
  for (let i = 0; i < 10 && taken.has(name); i++) name = `${ctx.rng.pick(first)} ${ctx.rng.pick(last)}`;
  return name;
}

/** a new candidate for a post (or a spontaneous one when job is a bare role and seniority) */
export function generateCandidate(s: GameState, ctx: Ctx, job: Pick<JobPost, 'role' | 'seniority' | 'techId'> & { id?: Id }, quality: number): Candidate {
  const { data, rng } = ctx;
  const today = s.clock.day;
  // seniority: the one asked, sometimes a neighbour
  let sen = job.seniority;
  if (rng.chance(0.2)) {
    const i = SENIORITIES.indexOf(sen);
    sen = SENIORITIES[clamp(i + (i === 0 ? 1 : i === 2 ? -1 : rng.chance(0.5) ? 1 : -1), 0, 2)];
  }
  const center = CENTER[sen];
  const main = mainSkill(data, job.role);
  const skills = { dev: 0, design: 0, sales: 0, management: 0 } as SkillMap;
  skills[main] = clamp(Math.round(center + quality * 1.5 + rng.gauss()), 1, 10);
  for (const k of SKILLS) {
    if (k === main) continue;
    const aff = (AFFINITY[job.role]?.[k] ?? 0) + (k === 'management' ? SENIORITIES.indexOf(sen) : 0);
    skills[k] = clamp(rng.int(0, 3) + aff, 0, Math.max(0, skills[main] - 1));
  }
  // technologies: the one asked, plus one or two popular ones of the era for technical profiles
  const tech: Record<Id, number> = {};
  const technical = job.role === 'developer' || job.role === 'designer' || job.role === 'support';
  if (job.techId) tech[job.techId] = clamp(Math.round(center - (technical ? 1 : 3) + quality * 1.5 + rng.gauss()), 1, 10);
  if (technical) {
    const popular = data.techs.filter((t) => t.category !== 'hosting' && t.id !== job.techId && techPopularity(s, t) >= 0.1);
    const n = job.role === 'developer' ? rng.int(1, 2) : rng.int(0, 1);
    for (let i = 0; i < n && popular.length; i++) {
      const t = popular.splice(rng.int(0, popular.length - 1), 1)[0];
      tech[t.id] = rng.int(1, Math.max(1, center - 1));
    }
  }
  // traits: none, one or two
  const traits: Id[] = [];
  const r = rng.next();
  const nTraits = r < 0.45 ? 1 : r < 0.6 ? 2 : 0;
  const pool = data.traits.map((t) => t.id);
  for (let i = 0; i < nTraits && pool.length; i++) traits.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]);
  // salary asked: role grid x country and region indexes x era, job market tension, traits, actual level
  const ask = roundSalary(marketSalary(s, data, job.role, sen) * talentPay(s) * traitMul(data, { traits }, 'salaryAsk') * (1 + (skills[main] - center) * 0.05) * rng.range(0.94, 1.08));
  // what the player sees before the interview: a rough estimate (finer with a good channel)
  const amp = quality >= 0.4 ? 1 : 2;
  const shown = { ...skills };
  for (const k of SKILLS) shown[k] = clamp(skills[k] + rng.int(-amp, amp), 0, 10);
  const notice = sen === 'junior' ? rng.int(2, 10) : sen === 'confirmed' ? rng.int(5, 20) : rng.int(10, 30);
  return {
    id: ctx.id('c'),
    name: uniqueName(s, ctx),
    role: job.role,
    seniority: sen,
    look: randomLook(rng, job.role, sen),
    skills,
    shown,
    tech,
    traits,
    ask,
    availableDay: weekdayOnOrAfter(today + notice),
    expiresDay: today + rng.int(10, 20),
    jobId: job.id ?? null,
    interviewed: false,
    interviewDay: null,
  };
}

/** the candidate whose interview happens this hour, if any: interviews of a day start at 10 h, one per hour */
export function interviewHour(s: GameState): Candidate | null {
  const today = s.candidates.filter((c) => c.interviewDay === s.clock.day);
  for (let k = 0; k < today.length; k++) {
    const hour = 9 + ((1 + k) % 9);
    if (hour === s.clock.hour && !today[k].interviewed) return today[k];
  }
  return null;
}

/** from this headcount on, hiring is routine: the candidates wait in « À faire » (systems/messages), the feed only
 *  counts them in the month's summary */
const HIRING_ROUTINE = 8;

export function revealCandidate(s: GameState, ctx: Ctx, c: Candidate): void {
  c.interviewed = true;
  c.shown = { ...c.skills };
  // the interview itself is already a fact of the month (team system)
  if (s.people.length >= HIRING_ROUTINE) return;
  ctx.notify(`Entretien avec ${c.name} terminé : ses vraies compétences sont connues`, 'team', { tab: 'equipe', id: `candidate:${c.id}` }, { level: 'act', key: 'interviewed', many: (n) => `${n} entretiens terminés ce mois-ci : leurs vraies compétences sont connues, à toi de choisir` });
}

/** the candidates waiting for an interview, by role: « 5 candidatures à examiner (développeur, support) » */
function applicationsText(s: GameState): string {
  const fresh = s.candidates.filter((c) => !c.interviewed);
  const roles = [...new Set(fresh.map((c) => ROLE_NAMES[c.role].toLowerCase()))];
  return `${fresh.length} candidatures à examiner${roles.length ? ` (${roles.join(', ')})` : ''}`;
}

/** probability 0..1 that a candidate accepts a monthly salary */
export function acceptChance(s: GameState, c: Candidate, salary: number): number {
  const ratio = salary / c.ask;
  if (ratio >= 1) return 1;
  // identity system (decor.ts): a well furnished office helps convince
  const p = 0.5 + (ratio - 0.9) * 4.5 + (c.interviewed ? 0.05 : 0) + (s.founder.reputation - 30) / 400 + decorAttraction(s);
  return clamp(p, 0.02, 0.98);
}

/** end of day: candidates of the posts, expiries */
export function recruitingDay(s: GameState, ctx: Ctx): void {
  const today = s.clock.day;
  const { data } = ctx;
  for (const job of s.jobs) {
    if (today > job.endsDay || today < firstBatchDay(data, job)) continue;
    const roleName = ROLE_NAMES[job.role];
    const got = job.received ?? 0;
    const target = (job.planned ?? 0) + Math.min(MAX_EXTRA, Math.floor((job.effort ?? 0) / EFFORT_PER_CANDIDATE));
    if (target <= got) continue;
    const q = jobQuality(s, data, job);
    const fresh: Candidate[] = [];
    for (let i = got; i < target; i++) fresh.push(generateCandidate(s, ctx, job, q));
    s.candidates.push(...fresh);
    job.received = target;
    // one notice a month for every job post: the new candidates of the next days are added to it
    const opts = s.people.length >= HIRING_ROUTINE ? { fact: 'applications' } : { level: 'act' as const, key: 'applications', many: () => applicationsText(s) };
    if (fresh.length === 1) ctx.notify(`Nouvelle candidature : ${fresh[0].name}, ${roleName}`, 'team', { tab: 'equipe', id: `candidate:${fresh[0].id}` }, opts);
    else ctx.notify(`${fresh.length} candidatures pour le poste de ${roleName}`, 'team', { tab: 'equipe' }, opts);
  }
  const ended = s.jobs.filter((j) => j.endsDay < today);
  for (const j of ended) {
    if (j.received) ctx.log(`Fin de l’annonce pour un poste de ${ROLE_NAMES[j.role]}`, 'team');
    else ctx.notify(`Aucune candidature pour le poste de ${ROLE_NAMES[j.role]} : le salaire proposé était peut-être trop bas`, 'team', { tab: 'equipe', id: 'hire' }, { level: 'act' });
  }
  s.jobs = s.jobs.filter((j) => j.endsDay >= today);
  // candidates who wait too long take another job (not before a planned interview)
  const gone = s.candidates.filter((c) => c.expiresDay < today && (c.interviewDay === null || c.interviewDay < today));
  for (const c of gone) if (c.interviewed) ctx.notify(`${c.name} a accepté un autre poste`, 'team', { tab: 'equipe' });
  s.candidates = s.candidates.filter((c) => !gone.includes(c));
  // interviews of the day that could not fit in the hours (more than nine)
  for (const c of s.candidates) if (c.interviewDay === today && !c.interviewed) revealCandidate(s, ctx, c);
}

export function newJob(s: GameState, ctx: Ctx, cmd: { role: Role; seniority: Seniority; techId: Id | null; salaryMax: number; channel: Id; teamId?: Id }): JobPost {
  const ch = ctx.data.jobChannels.find((c) => c.id === cmd.channel)!;
  const market = marketSalary(s, ctx.data, cmd.role, cmd.seniority);
  let planned = ctx.rng.int(ch.candidates[0], ch.candidates[1]);
  // a tight job market brings fewer candidates, a slack one more (at least one when the channel brings any)
  planned = Math.max(Math.min(1, planned), Math.round(planned / talentClimate(s)));
  if (market > 0 && cmd.salaryMax < market * 0.85) planned = Math.floor(planned / 2);
  return {
    id: ctx.id('j'),
    role: cmd.role,
    seniority: cmd.seniority,
    techId: cmd.techId,
    salaryMax: cmd.salaryMax,
    channel: cmd.channel,
    createdDay: s.clock.day,
    endsDay: s.clock.day + JOB_DAYS,
    effort: 0,
    planned,
    received: 0,
    ...(cmd.teamId && s.org?.teams?.some((t) => t.id === cmd.teamId) ? { teamId: cmd.teamId } : {}),
  };
}

/** turns an accepted candidate into a person; arrives on the first working day from its availability */
export function personFromCandidate(s: GameState, ctx: Ctx, c: Candidate, salary: number, desk: number): Person {
  const market = marketSalary(s, ctx.data, c.role, c.seniority);
  return {
    id: ctx.id('p'),
    name: c.name,
    role: c.role,
    seniority: c.seniority,
    founder: false,
    look: c.look,
    skills: { ...c.skills },
    tech: { ...c.tech },
    traits: [...c.traits],
    salary,
    energy: 100,
    morale: clamp(Math.round(72 + (market > 0 ? (salary / market - 1) * 50 : 0)), 45, 95),
    task: null,
    desk,
    hiredDay: weekdayOnOrAfter(Math.max(c.availableDay, s.clock.day)),
    training: {},
  };
}

export function hireText(p: Person, today: number): string {
  return p.hiredDay <= today ? `${p.name} rejoint l’équipe aujourd’hui` : `${p.name} accepte ton offre : arrivée le ${formatDay(p.hiredDay)}`;
}

export function refusalText(c: Candidate, salary: number): string {
  return `${c.name} refuse ton offre à ${formatMoney(salary)} par mois (demandait ${formatMoney(c.ask)}) et retire sa candidature.`;
}

export function interviewText(c: Candidate): string {
  return `Entretien avec ${c.name} prévu le ${formatDate(c.interviewDay ?? 0)}`;
}
