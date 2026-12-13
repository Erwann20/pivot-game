// The actions of a person, shared by the team list (task menu, « ⋯ » menu, several people at once) and the other
// screens: the usual tasks in one click (a product's board, bugs, support, campaigns, sales, recruiting, rest), the
// organisation (team lead, head of a domain, place in the chart), the sheet, parting ways.
import type { GameState, Person, Product, Task, Team } from '../../../engine/core/types';
import { infraOf } from '../../../engine/systems/infra';
import { boardCards, cardWork, openLeads, remainingOf, waitDays } from '../../../engine/systems/products';
import { DOMAIN_NAME, DOMAIN_TITLE, DOMAINS, defaultTask, founderLoad, headedBy, isLead, reportsOf, ROLE_PLURAL, spanOf, teamLead, teamLedBy, teamMembers, teamOfPerson, teamProduct, teamsOf, titleOf } from '../../../engine/systems/team';
import { infraBacklog } from '../../../engine/systems/infra';
import { store } from '../../../game/store';
import { confirmDialog, toast, type MenuGroup, type MenuItem } from '../../kit';
import { HOURS_PER_DAY, sameTask, shortName, sumWork, taskLabel, taskProgress } from '../common/derive';
import { formatCount, pct, plural } from '../common/labels';
import { openCreateTeam, openRenameTeam, openTitle } from './TeamDialogs';

/** products people can work on (not closed), consumer products first */
export function workProducts(g: GameState): Product[] {
  return g.products.filter((p) => p.stage !== 'closed');
}

/** the usual tasks, by product then for the company; `who` is the person (a single row) or null (several people) */
export function taskOptions(g: GameState, who: Person | null): { title: string; items: { task: Task; label: string; detail?: string }[] }[] {
  const out: { title: string; items: { task: Task; label: string; detail?: string }[] }[] = [];
  for (const p of workProducts(g)) {
    const items: { task: Task; label: string; detail?: string }[] = [];
    const open = boardCards(p).length;
    items.push({ task: { kind: 'board', productId: p.id }, label: `Tableau de ${p.name}`, detail: open ? plural(open, 'carte à faire', 'cartes à faire') : 'Rien à faire : corrigera les bugs' });
    items.push({ task: { kind: 'bugs', productId: p.id }, label: `Bugs de ${p.name}`, detail: plural(p.bugs, 'bug ouvert', 'bugs ouverts') });
    if (p.stage === 'live') {
      const w = waitDays(p);
      items.push({ task: { kind: 'support', productId: p.id }, label: `Support de ${p.name}`, detail: w >= 1 ? `${formatCount(Math.round(w))} jours d’attente` : 'Réponses le jour même' });
      items.push({ task: { kind: 'marketing', productId: p.id }, label: `Campagnes de ${p.name}`, detail: who && who.role !== 'marketing' ? 'Sans métier : bien moins efficaces' : undefined });
    }
    out.push({ title: p.name, items });
  }
  const company: { task: Task; label: string; detail?: string }[] = [];
  const leads = g.products.reduce((a, p) => a + (p.stage === 'live' ? openLeads(p).length : 0), 0);
  company.push({ task: { kind: 'sales' }, label: 'Vente : prospects et contrats', detail: leads ? plural(leads, 'prospect en attente', 'prospects en attente') : undefined });
  if (!who || who.founder) company.push({ task: { kind: 'lead' }, label: 'Diriger la société', detail: who ? undefined : 'Toi seulement' });
  company.push({ task: { kind: 'recruiting' }, label: 'Recrutement' });
  if (!who || who.role === 'product') company.push({ task: { kind: 'pm' }, label: 'Pilotage des produits', detail: who ? undefined : 'Chefs de produit seulement' });
  if (infraOf(g).machines.length || infraOf(g).moves.length || who?.role === 'sysadmin') company.push({ task: { kind: 'infra' }, label: 'Infrastructure : machines' });
  out.push({ title: 'Société', items: company });
  out.push({ title: 'Pause', items: [{ task: { kind: 'rest' }, label: 'Se reposer' }] });
  return out;
}

/** the tasks a person most likely needs next, for one-touch buttons (office card): their trade's tasks, their team's
 *  product first, not the task they already have */
const TRADE: Record<Person['role'], Task['kind'][]> = {
  founder: ['board', 'lead'],
  developer: ['board', 'bugs'],
  designer: ['board'],
  sysadmin: ['infra', 'bugs'],
  support: ['support'],
  marketing: ['marketing'],
  sales: ['sales', 'support'],
  product: ['pm', 'board'],
  manager: ['recruiting', 'lead'],
};
export function likelyTasks(g: GameState, p: Person, n = 3): { task: Task; label: string }[] {
  const home = teamProduct(g, teamOfPerson(g, p))?.id;
  const kinds = TRADE[p.role] ?? ['board'];
  const all = taskOptions(g, p).flatMap((grp) => grp.items);
  const rank = (t: Task) => {
    const k = kinds.indexOf(t.kind);
    const own = 'productId' in t && t.productId === home ? 0 : 1;
    return (k < 0 ? 9 : k) * 2 + own;
  };
  return all
    .filter((o) => kinds.includes(o.task.kind) && !sameTask(p.task, o.task))
    .sort((a, b) => rank(a.task) - rank(b.task))
    .slice(0, n)
    .map((o) => ({ task: o.task, label: o.label }));
}

/** gives the same task to several people; says how it went, with « Annuler » (everyone back to their task) */
export function assignAll(people: Person[], task: Task): void {
  let done = 0;
  const refused: string[] = [];
  const before: { id: string; task: Task | null }[] = [];
  for (const p of people) {
    const was = p.task;
    const r = store.dispatch({ type: 'team/assign', personId: p.id, task });
    if (r.ok) {
      done++;
      before.push({ id: p.id, task: was });
    } else refused.push(`${shortName(p)} : ${r.reason}`);
  }
  const g = store.get().game;
  const label = g ? taskLabel(g, task) : 'la tâche';
  const undo = before.length ? () => before.forEach((b) => store.dispatch({ type: 'team/assign', personId: b.id, task: b.task })) : undefined;
  if (refused.length) toast(`${done ? `${plural(done, 'personne', 'personnes')} sur « ${label} ». ` : ''}${refused[0]}${refused.length > 1 ? ` (et ${refused.length - 1} autre${refused.length > 2 ? 's' : ''})` : ''}`, 'bad', undo);
  else toast(people.length === 1 ? `${shortName(people[0]) === 'Toi' ? 'Tu passes' : `${shortName(people[0])} passe`} sur « ${label} ».` : `${plural(done, 'personne passe', 'personnes passent')} sur « ${label} ».`, 'ok', undo);
}

const SENIORITY_RANK: Record<Person['seniority'], number> = { junior: 0, confirmed: 1, senior: 2 };

/** a name for a new team of these people: their product, their role, or their lead */
function teamName(g: GameState, people: Person[], lead: Person | undefined): string {
  const prods = new Set(people.map((p) => taskProduct(g, p.task)?.id ?? ''));
  const prod = prods.size === 1 ? g.products.find((x) => prods.has(x.id)) : undefined;
  const roles = new Set(people.map((p) => p.role));
  const base = prod ? `Équipe ${prod.name}` : roles.size === 1 ? `Équipe ${ROLE_PLURAL[people[0].role].toLowerCase()}` : `Équipe ${lead ? shortName(lead) : 'nouvelle'}`;
  const taken = new Set(teamsOf(g).map((t) => t.name.toLowerCase()));
  if (!taken.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base} ${i}`.toLowerCase())) return `${base} ${i}`;
}

/** makes a team of these people at once: a proposed name, the lead among them (one who already leads, else the most
 *  senior), the product they share; « Annuler » dissolves it (rename it from its « ⋯ » menu) */
export function createTeamNow(g: GameState, people: Person[], onDone?: () => void): void {
  const list = people.filter((p) => !p.founder);
  if (!list.length) return toast('Choisis au moins une personne de l’équipe (pas toi).', 'bad');
  const lead = list.find((p) => isLead(p) && !teamLedBy(g, p)) ?? [...list].sort((a, b) => SENIORITY_RANK[b.seniority] - SENIORITY_RANK[a.seniority] || a.hiredDay - b.hiredDay)[0];
  const prods = new Set(list.map((p) => taskProduct(g, p.task)?.id ?? ''));
  const productId = prods.size === 1 && !prods.has('') ? [...prods][0] : null;
  const name = teamName(g, list, lead);
  const r = store.dispatch({ type: 'team/createTeam', name, leadId: lead?.id ?? null, memberIds: list.filter((p) => p !== lead).map((p) => p.id), productId });
  if (!r.ok) return toast(r.reason, 'bad');
  onDone?.();
  toast(`${name} est créée${lead ? `, menée par ${shortName(lead)}` : ''}.`, 'ok', () => store.dispatch({ type: 'team/dissolveTeam', teamId: r.id! }));
}

/** the task menu of one person (or of several: `people.length > 1`) */
export function taskMenu(g: GameState, people: Person[]): MenuGroup[] {
  const one = people.length === 1 ? people[0] : null;
  const groups: MenuGroup[] = taskOptions(g, one).map((grp) => ({
    title: grp.title,
    items: grp.items.map(
      (o): MenuItem => ({
        label: o.label,
        detail: o.detail,
        on: one ? sameTask(one.task, o.task) : people.every((p) => sameTask(p.task, o.task)),
        onSelect: () => assignAll(people, o.task),
      }),
    ),
  }));
  if (one) groups.push({ items: [{ label: 'Une fonctionnalité précise, une formation…', detail: 'Toutes les tâches possibles', onSelect: () => store.open('equipe', `task:${one.id}`) }] });
  return groups;
}

const runCmd = (cmd: Parameters<typeof store.dispatch>[0], ok: string) => {
  const r = store.dispatch(cmd);
  toast(r.ok ? ok : r.reason, r.ok ? 'ok' : 'bad');
};

/** the « ⋯ » menu of a person: sheet, job title, team (join, lend to another product), organisation, parting ways */
export function personMenu(g: GameState, p: Person): MenuGroup[] {
  const run = runCmd;
  const name = shortName(p);
  const lead = isLead(p);
  const heads = headedBy(g, p);
  const title = titleOf(g, p);
  const team = teamOfPerson(g, p);
  const own = teamProduct(g, team);
  const groups: MenuGroup[] = [
    {
      items: [
        { label: 'Voir la fiche', icon: 'equipe', onSelect: () => store.open('equipe', `person:${p.id}`) },
        { label: 'Intitulé de poste…', detail: title ?? 'CTO, Head of Design, Lead dev…', onSelect: () => openTitle(p.id) },
        { label: 'Placer dans l’organigramme', icon: 'management', onSelect: () => store.open('equipe', `org:${p.id}`) },
      ],
    },
  ];
  // the teams: join one, leave, lend to another product for a while
  const teams = teamsOf(g).filter((t) => t.id !== p.teamId);
  const teamItems: MenuItem[] = teams.slice(0, 6).map((t) => ({ label: `Rejoindre ${t.name}`, detail: teamProduct(g, t) ? `Sur ${teamProduct(g, t)!.name}` : undefined, onSelect: () => run({ type: 'team/joinTeam', personId: p.id, teamId: t.id }, `${name} rejoint ${t.name}.`) }));
  if (!teamLedBy(g, p)) teamItems.push({ label: `Créer une équipe menée par ${name}…`, onSelect: () => openCreateTeam({ memberIds: [p.id], leadId: p.founder ? null : p.id }) });
  if (team && !teamLedBy(g, p)) teamItems.push({ label: `Quitter ${team.name}`, onSelect: () => run({ type: 'team/joinTeam', personId: p.id, teamId: null }, `${name} quitte ${team.name}.`) });
  if (own && !p.founder) {
    const lend = workProducts(g).filter((x) => x.id !== own.id).slice(0, 4);
    for (const x of lend) {
      const task = defaultTask(p, x) ?? { kind: 'board', productId: x.id };
      teamItems.push({ label: `Prêter à ${x.name}`, detail: `Reste dans ${team!.name}, revient quand tu veux`, onSelect: () => assignAll([p], task) });
    }
    const home = defaultTask(p, own);
    if (home && !sameTask(p.task, home) && !('productId' in (p.task ?? {}) && (p.task as { productId: string }).productId === own.id)) teamItems.push({ label: `Revenir sur ${own.name}`, onSelect: () => assignAll([p], home) });
  }
  groups.push({ title: team ? `Équipe : ${team.name}` : 'Équipe', items: teamItems });
  if (!p.founder) {
    groups.push({
      title: 'Organisation',
      items: [
        lead
          ? { label: 'Retirer son rôle de responsable d’équipe', detail: reportsOf(g, p).length ? `Ses ${reportsOf(g, p).length} personnes remontent à son responsable` : undefined, onSelect: () => run({ type: 'team/setLead', personId: p.id, on: false }, `${name} n’encadre plus personne.`) }
          : { label: 'Nommer responsable d’équipe', detail: `Pourra suivre ${spanOf(p)} personnes`, onSelect: () => run({ type: 'team/setLead', personId: p.id, on: true }, `${name} devient responsable d’équipe : place-lui des personnes dans l’organigramme.`) },
        ...DOMAINS.map(
          (d): MenuItem => ({
            label: heads.includes(d) ? `Retirer : ${DOMAIN_TITLE[d]} (${DOMAIN_NAME[d].toLowerCase()})` : `Nommer ${DOMAIN_TITLE[d]}`,
            on: heads.includes(d),
            detail: heads.includes(d) ? undefined : `Décide à ta place : ${DOMAIN_NAME[d].toLowerCase()}`,
            onSelect: () =>
              heads.includes(d)
                ? run({ type: 'team/setHead', domain: d, personId: null }, `Tu reprends le domaine ${DOMAIN_NAME[d].toLowerCase()}.`)
                : run({ type: 'team/setTitle', personId: p.id, title: DOMAIN_TITLE[d] }, `${name} devient ${DOMAIN_TITLE[d]}.`),
          }),
        ),
      ],
    });
    groups.push({
      items: [
        {
          label: `Se séparer de ${name}`,
          danger: true,
          onSelect: async () => {
            const yes = await confirmDialog({ title: `Te séparer de ${name} ?`, body: 'Son poste se libère et tu paies des indemnités. Le moral de l’équipe peut en pâtir.', ok: `Se séparer de ${name}` });
            if (yes) run({ type: 'team/fire', personId: p.id }, `${name} quitte la société.`);
          },
        },
      ],
    });
  }
  return groups;
}

/** the « ⋯ » menu of a team: rename, its product, recruit for it, merge, dissolve */
export function teamMenu(g: GameState, t: Team): MenuGroup[] {
  const run = runCmd;
  const prod = teamProduct(g, t);
  const others = teamsOf(g).filter((x) => x.id !== t.id);
  return [
    {
      items: [
        { label: 'Renommer…', onSelect: () => openRenameTeam(t.id) },
        { label: 'Recruter pour l’équipe', detail: prod ? `La recrue commence sur ${prod.name}` : undefined, onSelect: () => store.open('equipe', `hire:team:${t.id}`) },
        ...(teamLead(g, t) ? [] : [{ label: 'Choisir un responsable', detail: 'Ouvre l’organigramme', onSelect: () => store.open('equipe', 'org') }]),
      ],
    },
    {
      title: 'Produit attitré',
      items: [
        ...workProducts(g).map((x): MenuItem => ({ label: x.name, on: prod?.id === x.id, onSelect: () => run({ type: 'team/setTeamProduct', teamId: t.id, productId: x.id }, `${t.name} se consacre à ${x.name}.`) })),
        ...(prod ? [{ label: 'Aucun produit', onSelect: () => run({ type: 'team/setTeamProduct', teamId: t.id, productId: null }, `${t.name} n’a plus de produit attitré.`) }] : []),
      ],
    },
    ...(others.length ? [{ title: 'Fusionner avec', items: others.map((x): MenuItem => ({ label: x.name, detail: `${t.name} rejoint ${x.name}`, onSelect: () => run({ type: 'team/mergeTeams', fromId: t.id, intoId: x.id }, `${t.name} rejoint ${x.name}.`) })) }] : []),
    {
      items: [
        {
          label: 'Dissoudre l’équipe',
          danger: true,
          onSelect: async () => {
            const yes = await confirmDialog({ title: `Dissoudre ${t.name} ?`, body: 'Ses membres gardent leur tâche et remontent au responsable au-dessus. Personne ne part.', ok: 'Dissoudre' });
            if (yes) run({ type: 'team/dissolveTeam', teamId: t.id }, `${t.name} est dissoute.`);
          },
        },
      ],
    },
  ];
}

/** the task menu of a whole team */
export function teamTaskMenu(g: GameState, t: Team): MenuGroup[] {
  return taskMenu(g, teamMembers(g, t).filter((p) => !p.founder));
}

export interface Workload {
  text: string;
  tone?: 'ok' | 'warn' | 'bad';
  /** 0..1 when it can be drawn as a bar */
  ratio?: number;
}

/** how loaded a person is, in a few words: the founder's day, a lead's team, the work waiting where they are */
export function workload(g: GameState, p: Person): Workload {
  if (p.hiredDay > g.clock.day) return { text: 'Arrive bientôt' };
  if (p.founder) {
    const l = founderLoad(g).total;
    return { text: `${pct(Math.round(l * 100))} pris`, tone: l >= 0.75 ? 'bad' : l >= 0.5 ? 'warn' : 'ok', ratio: Math.min(1, l) };
  }
  if (isLead(p)) {
    const n = reportsOf(g, p).length;
    const span = spanOf(p);
    return { text: `Encadre ${n} sur ${span}`, tone: n > span ? 'bad' : undefined, ratio: Math.min(1, n / Math.max(1, span)) };
  }
  const t = p.task;
  if (!t) return { text: 'Rien à faire', tone: 'warn', ratio: 0 };
  const prod = 'productId' in t ? g.products.find((x) => x.id === t.productId) : undefined;
  switch (t.kind) {
    case 'board': {
      if (!prod) return { text: '—' };
      const on = g.people.filter((x) => x.task?.kind === 'board' && x.task.productId === prod.id).length || 1;
      const cards = boardCards(prod);
      if (!cards.length) return { text: 'Tableau vide', tone: 'warn', ratio: 0 };
      const hours = cards.reduce((a, c) => a + sumWork(remainingOf(cardWork(prod, c))), 0);
      const days = hours / HOURS_PER_DAY / on;
      return days < 1 ? { text: 'Moins d’un jour', ratio: 0.05 } : { text: `≈ ${formatCount(Math.round(days))} j de travail`, ratio: Math.min(1, days / 40) };
    }
    case 'support': {
      const w = prod ? waitDays(prod) : 0;
      return { text: w >= 1 ? `${formatCount(Math.round(w))} j d’attente` : 'File à jour', tone: w >= 4 ? 'bad' : w >= 2 ? 'warn' : 'ok', ratio: Math.min(1, w / 7) };
    }
    case 'bugs':
      return { text: plural(prod?.bugs ?? 0, 'bug ouvert', 'bugs ouverts'), tone: (prod?.bugs ?? 0) >= 15 ? 'warn' : undefined, ratio: Math.min(1, (prod?.bugs ?? 0) / 40) };
    case 'sales': {
      const n = g.products.reduce((a, x) => a + (x.stage === 'live' ? openLeads(x).length : 0), 0);
      return { text: plural(n, 'prospect', 'prospects'), ratio: Math.min(1, n / 8) };
    }
    case 'infra': {
      const b = infraBacklog(g);
      const h = Math.round(b.jobs + b.moves + b.care);
      return { text: `${formatCount(h)} h en attente`, tone: h > 60 ? 'warn' : undefined, ratio: Math.min(1, h / 120) };
    }
    case 'feature': {
      const prog = taskProgress(g, t);
      return { text: prog === null ? '—' : `${pct(Math.round(prog))} fait`, ratio: prog === null ? undefined : prog / 100 };
    }
    case 'rest':
      return { text: 'Récupère' };
    case 'training':
      return { text: 'Apprend' };
    default:
      return { text: '—' };
  }
}

/** the product a task is about, if any */
export function taskProduct(g: GameState, t: Task | null): Product | undefined {
  return t && 'productId' in t ? g.products.find((p) => p.id === t.productId) : undefined;
}

