// Life of the infrastructure hour by hour and day by day: the load of each product on its machines (Product.hostState,
// read by the products system for the outages and the incidents), heat and power of the rooms, failures, power cuts,
// interventions, product moves, routine maintenance, the server room following the company when it moves.
import type { Ctx } from '../../core/ctx';
import type { InfraSite, InfraState, Machine } from '../../core/infraTypes';
import type { GameData, GameState, Person, Product } from '../../core/types';
import { formatNumber, isWorkHour } from '../../core/util';
import { ROOM_BY_OFFICE, ROLE_NAMES, UPGRADES } from '../../data/machines';
import { ensureOps, INCIDENT_WORK } from '../products/ops';
import { usersPerServer } from '../products/rules';
import { recordOutput } from '../team/output';
import { infraDelegated, infraTeam } from './delegation';
import {
  careDue, cloudView, CUT_HOURS, failureOdds, HOST_RATE, hostedOn, infraOf, machineDef, OFFER_PLAN_CAP, REPAIR_WORK, siteAllocation, siteDef, siteMetrics, siteOpen, TECH_FEE, TECH_RATE, type HostView, type SiteMetrics,
} from './rules';

/** most routine maintenance that piles up, work points */
const CARE_CAP = 400;
/** days between two warnings of the same kind on the same site (a hot room, a line at its limit, a role that saturates):
 *  a problem left as it is comes back every other month, not every week */
const NOTICE_COOLDOWN = 60;

const target = (sub = 'infra') => ({ tab: 'produits' as const, id: sub });

/** « ta salle serveur », « ton datacenter »: the site with its possessive (the short names have different genders) */
export function yourSite(kind: InfraSite['kind']): string {
  switch (kind) {
    case 'dedicated':
      return 'tes serveurs dédiés';
    case 'colo':
      return 'ta baie louée';
    case 'dc':
      return 'ton datacenter';
    default:
      return 'ta salle serveur';
  }
}

/** « les serveurs web saturent », « la bande passante sature »: a machine role that saturates, agreed in number */
const SATURATES: Record<string, string> = {
  web: 'les serveurs web saturent',
  db: 'la base de données sature',
  storage: 'le stockage sature',
  cache: 'le cache sature',
  net: 'la bande passante sature',
};

/** an alert about the machines: when a manager runs the infrastructure (delegation.ts) it goes to the journal and to
 *  the monthly report instead of the bell */
function infraNotify(s: GameState, ctx: Ctx, ...args: Parameters<Ctx['notify']>): void {
  if (infraDelegated(s)) ctx.log(args[0], 'product');
  else ctx.notify(...args);
}

/** once per NOTICE_COOLDOWN days for a key */
function once(s: GameState, infra: InfraState, key: string): boolean {
  const alerts = (infra.alerts ??= {});
  if (alerts[key] !== undefined && s.clock.day - alerts[key] < NOTICE_COOLDOWN) return false;
  alerts[key] = s.clock.day;
  return true;
}

function monthOf(infra: InfraState) {
  return (infra.month ??= { failures: 0, cuts: 0, hot: 0 });
}

// ——— the state of each product on its host ———

export interface InfraSnapshot {
  metrics: Map<string, SiteMetrics>;
  views: Map<string, HostView>;
  usage: Record<string, number>;
}

/** computes the load of every hosted product and the heat and power of every site, and writes them on the state
 *  (Product.hostState, InfraSite.heat and power) */
export function refreshInfra(s: GameState, data: GameData): InfraSnapshot {
  const out: InfraSnapshot = { metrics: new Map(), views: new Map(), usage: {} };
  const infra = s.infra;
  for (const p of s.products) {
    if (p.stage === 'closed' && p.host) leaveHost(s, p);
    if (!p.host) {
      if (p.hostState) delete p.hostState;
      continue;
    }
    if (p.host !== 'cloud' && !infra?.sites.some((x) => x.id === p.host)) {
      delete p.host;
      delete p.hostState;
    }
  }
  if (infra) {
    for (const site of infra.sites) {
      const metrics = siteMetrics(s, site);
      out.metrics.set(site.id, metrics);
      site.heat = metrics.maxHeat;
      site.power = Number.isFinite(metrics.capacity) && metrics.capacity > 0 ? metrics.draw / metrics.capacity : 0;
      const alloc = siteAllocation(s, data, site, metrics);
      Object.assign(out.usage, alloc.usage);
      for (const v of alloc.views) out.views.set(v.productId, v);
    }
  }
  for (const p of s.products) {
    if (!p.host) continue;
    const v = p.host === 'cloud' ? cloudView(s, data, p) : out.views.get(p.id);
    if (!v) continue;
    out.views.set(p.id, v);
    p.hostState = { load: v.load, risk: v.risk };
    if (p.stage === 'live') p.load = v.load;
  }
  return out;
}

/** a product leaves its host (closed, or moved): its own machines go back to the shared ones */
function leaveHost(s: GameState, p: Product): void {
  const infra = s.infra;
  if (infra) for (const m of infra.machines) if (m.productId === p.id) m.productId = null;
  if (p.stage === 'closed') {
    delete p.host;
    delete p.hostState;
    if (infra) infra.moves = infra.moves.filter((x) => x.productId !== p.id);
  }
}

// ——— hour ———

export function infraHour(s: GameState, ctx: Ctx): void {
  if (!s.infra && !s.products.some((p) => p.host || p.hostState)) return;
  const snap = refreshInfra(s, ctx.data);
  const infra = s.infra;
  if (!infra) return;
  // machines whose failure cut a product off: repaired once its server incidents are solved
  for (const m of infra.machines) {
    if (!m.broken || !m.incident) continue;
    const served = servedBy(s, m);
    if (!served.some((p) => p.stage === 'live' && (p.ops?.incidents.length ?? 0) > 0)) {
      m.broken = false;
      m.incident = undefined;
      ctx.log(`${machineName(m)} réparé`, 'product');
    }
  }
  // overheating hours
  for (const site of infra.sites) if ((snap.metrics.get(site.id)?.maxHeat ?? 0) > 1) monthOf(infra).hot += 1;
  // the host of the dedicated servers works day and night; elsewhere an outside technician comes when nobody of the
  // team looks after the infrastructure (slow, and paid by the hour)
  const team = s.people.some((p) => p.task?.kind === 'infra' && p.hiredDay <= s.clock.day);
  for (const site of infra.sites) {
    const def = siteDef(site.kind);
    if (def.hostRepairs) {
      spendOnJobs(s, ctx, infra, HOST_RATE, null, site.id, false);
    } else if (!team && isWorkHour(s)) {
      spendOnJobs(s, ctx, infra, TECH_RATE, null, site.id, true);
    }
  }
  if (!team && isWorkHour(s)) spendOnMoves(s, ctx, infra, TECH_RATE, null);
  // a manager whose team can't keep up calls outside technicians, paid from the envelope (delegation)
  const extra = team && isWorkHour(s) ? contractors(s) : 0;
  if (extra > 0) {
    const before = s.company.current.lines.infra ?? 0;
    let left = TECH_RATE * extra;
    for (const site of infra.sites) if (!siteDef(site.kind).hostRepairs) left = spendOnJobs(s, ctx, infra, left, null, site.id, true);
    if (left > 0 && infra.care > 0) {
      const used = Math.min(infra.care, left);
      infra.care -= used;
      ctx.book('infra', used * TECH_FEE);
    }
    const d = infra.delegation;
    if (d) {
      const paid = (s.company.current.lines.infra ?? 0) - before;
      d.bank -= paid;
      d.month.spent += paid;
    }
  }
}

/** outside technicians the manager of the infrastructure calls when the work waiting is more than the team can do in
 *  about a week (0 when the player runs it, or when the envelope is empty) */
function contractors(s: GameState): number {
  const d = s.infra?.delegation;
  if (!infraDelegated(s) || !d || (d.budget !== undefined && d.bank <= 0)) return 0;
  const b = infraBacklog(s);
  const waiting = b.jobs + b.care;
  const week = infraTeam(s) * 45;
  return waiting > week + 20 ? Math.min(8, Math.ceil((waiting - week) / 40)) : 0;
}

// ——— work on the infrastructure ———

/** one hour on the « Infrastructure » task: repairs first, then installations and upgrades, product moves, routine
 *  maintenance. points: development points of the hour */
export function infraWork(s: GameState, ctx: Ctx, person: Person, points: number): void {
  const infra = s.infra;
  if (!infra || points <= 0) return;
  let left = points * (person.role === 'sysadmin' ? 1.6 : person.founder ? 0.8 : person.role === 'developer' ? 1 : 0.5);
  left = spendOnJobs(s, ctx, infra, left, person, null, false);
  left = spendOnMoves(s, ctx, infra, left, person);
  if (left > 0 && infra.care > 0) {
    const used = Math.min(infra.care, left);
    infra.care -= used;
  }
}

/** the work waiting on the infrastructure, points (interventions, moves, routine maintenance) */
export function infraBacklog(s: GameState): { jobs: number; moves: number; care: number } {
  const infra = infraOf(s);
  return {
    jobs: infra.machines.reduce((a, m) => a + (m.job?.left ?? 0), 0),
    moves: infra.moves.reduce((a, m) => a + m.left, 0),
    care: infra.care,
  };
}

const JOB_ORDER = { repair: 0, install: 1, ram: 2, disk: 2, cpu: 2 } as const;

/** spends points on the machines' interventions (one site, or all); returns what is left */
function spendOnJobs(s: GameState, ctx: Ctx, infra: InfraState, points: number, person: Person | null, siteId: string | null, paid: boolean): number {
  const jobs = infra.machines.filter((m) => m.job && (!siteId || m.siteId === siteId)).sort((a, b) => JOB_ORDER[a.job!.kind] - JOB_ORDER[b.job!.kind]);
  let left = points;
  for (const m of jobs) {
    if (left <= 0) break;
    const job = m.job!;
    const used = Math.min(job.left, left);
    job.left -= used;
    left -= used;
    if (paid) ctx.book('infra', used * TECH_FEE);
    if (job.left > 0.01) continue;
    finishJob(s, ctx, m, person);
  }
  return left;
}

function finishJob(s: GameState, ctx: Ctx, m: Machine, person: Person | null): void {
  const job = m.job!;
  m.job = undefined;
  if (job.kind === 'repair') {
    m.broken = false;
    m.incident = undefined;
    if (person) recordOutput(s, person, 'incidents', 1);
    ctx.log(`${machineName(m)} réparé${person ? ` par ${person.name}` : ''}`, 'product');
  } else if (job.kind === 'install') {
    ctx.log(`${machineName(m)} en service`, 'product');
  } else {
    m.upgrades[job.kind] = (m.upgrades[job.kind] ?? 0) + 1;
    ctx.log(`${machineName(m)} : ${UPGRADES[job.kind].name.toLowerCase()} améliorés`.replace('Mémoire', 'mémoire'), 'product');
  }
}

function spendOnMoves(s: GameState, ctx: Ctx, infra: InfraState, points: number, _person: Person | null): number {
  let left = points;
  for (const mv of [...infra.moves]) {
    if (left <= 0) break;
    const used = Math.min(mv.left, left);
    mv.left -= used;
    left -= used;
    if (mv.left <= 0.01) finishMove(s, ctx, mv.productId, mv.to);
  }
  return left;
}

/** a product arrives on its new host */
export function finishMove(s: GameState, ctx: Ctx, productId: string, to: string | null): void {
  const infra = s.infra;
  if (infra) infra.moves = infra.moves.filter((x) => x.productId !== productId);
  const p = s.products.find((x) => x.id === productId);
  if (!p || p.stage === 'closed') return;
  leaveHost(s, p);
  if (to === null) {
    delete p.host;
    delete p.hostState;
    const per = usersPerServer(ctx.data, p);
    p.servers = Math.max(1, Math.min(OFFER_PLAN_CAP, per > 0 ? Math.ceil(p.users / (per * 0.8)) : 1));
  } else {
    p.host = to;
    p.servers = 0;
  }
  refreshInfra(s, ctx.data);
  const where = to === null ? 'son offre d’hébergement' : to === 'cloud' ? 'le cloud' : siteDef(infra?.sites.find((x) => x.id === to)?.kind ?? 'room').name.toLowerCase();
  if (infraDelegated(s)) ctx.log(`${p.name} déménage sur ${where}`, 'product');
  else {
    ctx.notify(`${p.name} tourne maintenant sur ${where}.`, 'product', target(`infra:product:${p.id}`));
    ctx.log(`${p.name} déménage sur ${where}`, 'product');
  }
}

// ——— day ———

export function infraDay(s: GameState, ctx: Ctx): void {
  const infra = s.infra;
  if (!infra) return;
  const data = ctx.data;
  followOffice(s, ctx, infra);
  for (const site of infra.sites) {
    // expansion works done
    if (site.worksDay !== undefined && s.clock.day >= site.worksDay) {
      site.worksDay = undefined;
      site.rows += 1;
      site.expansions += 1;
      infraNotify(s, ctx, `Les travaux de ${yourSite(site.kind)} sont finis : une rangée de plus et du courant en plus.`, 'product', target(`infra:site:${site.id}`));
    }
    if (site.openedDay === s.clock.day && site.kind !== 'dedicated' && site.kind !== 'colo') {
      infraNotify(s, ctx, `${siteDef(site.kind).name} : les travaux sont finis, tu peux y installer tes machines.`, 'product', target(`infra:site:${site.id}`), { level: 'act' });
    }
  }
  const snap = refreshInfra(s, data);
  // routine maintenance piles up with the machines
  infra.care = Math.min(CARE_CAP, infra.care + infra.sites.reduce((a, site) => a + careDue(s, site), 0) / 30);
  // power: cuts on the grid and overloaded lines
  for (const site of infra.sites) powerDay(s, ctx, infra, site, snap.metrics.get(site.id)!);
  // hardware failures
  for (const m of [...infra.machines]) {
    if (m.broken || m.job) continue;
    const heat = m.rackId ? snap.metrics.get(m.siteId)?.rackHeat[m.rackId] ?? 0 : 0;
    const odds = failureOdds(s, m, heat, snap.usage[m.id] ?? 0);
    if (ctx.rng.chance(odds.chance)) breakMachine(s, ctx, m, odds.heat > 2 ? 'heat' : odds.age > 2 ? 'age' : 'wear');
  }
  warnings(s, ctx, infra, snap);
}

export function infraMonth(s: GameState, _ctx: Ctx): void {
  if (s.infra) s.infra.month = undefined;
}

/** products a machine serves (its own product, or every product of its site) */
export function servedBy(s: GameState, m: Machine): Product[] {
  const hosted = hostedOn(s, m.siteId);
  return m.productId ? hosted.filter((p) => p.id === m.productId) : hosted;
}

export function machineName(m: Machine): string {
  return machineDef(m.model)?.name ?? 'Machine';
}

/** a hardware failure: the machine stops; if it leaves a product without any machine of its role, the product is cut
 *  off and a server incident opens (developers and system administrators drop everything); else it waits for a repair */
export function breakMachine(s: GameState, ctx: Ctx, m: Machine, why: 'heat' | 'age' | 'wear' | 'power'): void {
  const infra = s.infra!;
  const site = infra.sites.find((x) => x.id === m.siteId);
  if (!site) return;
  const def = siteDef(site.kind);
  m.broken = true;
  monthOf(infra).failures += 1;
  const role = machineDef(m.model)?.role ?? 'web';
  const views = siteAllocation(s, ctx.data, site).views;
  const cut = servedBy(s, m).filter((p) => {
    const v = views.find((x) => x.productId === p.id);
    const r = v?.roles.find((x) => x.role === role);
    return p.stage === 'live' && !!r && r.demand > 0 && r.capacity <= 0;
  });
  const cause = why === 'heat' ? ' (surchauffe)' : why === 'age' ? ' (usure)' : why === 'power' ? ' (coupure de courant)' : '';
  if (def.hostRepairs) {
    m.job = { kind: 'repair', left: REPAIR_WORK };
    if (cut.length) infraNotify(s, ctx, `${machineName(m)} est en panne chez l’hébergeur${cause} : ${cut.map((p) => p.name).join(', ')} coupé le temps de la réparation.`, 'product', target(`infra:site:${site.id}`), { key: 'failures', many: (n) => `${n} machines en panne ce mois-ci, la dernière chez l’hébergeur, la dernière${cause} a coupé ${cut.map((p) => p.name).join(', ')} le temps de la réparation.` });
    else ctx.log(`${machineName(m)} en panne chez l’hébergeur, réparation en cours`, 'product');
    return;
  }
  if (cut.length) {
    m.incident = true;
    for (const p of cut) {
      const o = ensureOps(p);
      o.incidents.push(INCIDENT_WORK);
      o.incidentsRecent += 1;
      if (o.month) o.month.incidents += 1;
    }
    infraNotify(s, ctx, `${machineName(m)} est en panne${cause} : ${cut.map((p) => p.name).join(', ')} ne répond plus. Un développeur ou un administrateur système doit intervenir ; une deuxième machine pour ce rôle aurait évité la coupure.`, 'product', target(`infra:product:${cut[0].id}`), { level: 'act', key: `cut:${site.id}`, every: 14, many: (n) => `${n} pannes ont coupé ${cut.map((p) => p.name).join(', ')} ces derniers jours, la dernière : ${machineName(m)}${cause}. Une deuxième machine par rôle éviterait les coupures.` });
    ctx.log(`Panne de ${machineName(m)}${cause}, ${cut.map((p) => p.name).join(', ')} coupé`, 'product');
  } else {
    m.job = { kind: 'repair', left: REPAIR_WORK };
    // one notice a month: « 3 machines en panne ce mois-ci »; with a system administrator to repair them, a line of
    // the month's summary
    const staffed = s.people.some((x) => x.role === 'sysadmin');
    infraNotify(s, ctx, `${machineName(m)} est en panne${cause}. Les autres machines prennent le relais en attendant la réparation.`, 'product', target(`infra:site:${site.id}`), staffed ? { fact: 'machine' } : { key: 'failures', many: (n) => `${n} machines en panne ce mois-ci, la dernière dans ${yourSite(site.kind)} : ${machineName(m)}${cause}. Les autres prennent le relais pendant les réparations.` });
  }
}

/** cuts on the electrical grid (the UPS carry the machines through) and overloaded lines (the breaker trips) */
function powerDay(s: GameState, ctx: Ctx, infra: InfraState, site: InfraSite, metrics: SiteMetrics): void {
  if (!siteOpen(s, site) || !Number.isFinite(metrics.capacity)) return;
  const def = siteDef(site.kind);
  const over = metrics.draw > metrics.capacity;
  const trip = over ? (metrics.ups <= 0 ? 0.35 : metrics.draw > metrics.capacity * 1.25 ? 0.2 : 0.02) : 0;
  const tripped = trip > 0 && ctx.rng.chance(trip);
  const cut = !tripped && def.gridCuts > 0 && ctx.rng.chance(def.gridCuts) && metrics.ups < metrics.draw;
  if (!tripped && !cut) return;
  monthOf(infra).cuts += 1;
  const products = hostedOn(s, site.id).filter((p) => p.stage === 'live');
  for (const p of products) p.outageHours = (p.outageHours ?? 0) + CUT_HOURS;
  // a hard stop is bad for old disks
  for (const m of infra.machines) if (m.siteId === site.id && !m.broken && !m.job && ctx.rng.chance(0.02)) breakMachine(s, ctx, m, 'power');
  const names = products.map((p) => p.name).join(', ');
  if (tripped) {
    infraNotify(s, ctx, `Le disjoncteur de ${yourSite(site.kind)} a sauté : ${formatNumber(Math.round(metrics.draw * 10) / 10)} kW tirés pour ${formatNumber(Math.round(metrics.capacity * 10) / 10)} kW possibles.${names ? ` ${names} coupé quelques heures.` : ''} ${metrics.ups > 0 ? 'Retire des machines ou fais des travaux.' : 'Un onduleur lisserait les pointes ; des travaux ajouteraient du courant.'}`, 'product', target(`infra:site:${site.id}`), { level: 'act', key: `trip:${site.id}` });
  } else {
    infraNotify(s, ctx, `Coupure de courant dans le quartier : tout s’arrête dans ${yourSite(site.kind)}${names ? `, ${names} coupé quelques heures` : ''}. ${metrics.ups > 0 ? 'Ton onduleur est trop petit pour tout tenir.' : 'Un onduleur aurait tenu les machines.'}`, 'product', target(`infra:site:${site.id}`), { key: `grid:${site.id}`, many: (n) => `${n} coupures de courant ce mois-ci : ${metrics.ups > 0 ? 'ton onduleur est trop petit pour tout tenir' : 'un onduleur aurait tenu les machines'}.` });
  }
  ctx.log(`Coupure de courant : ${yourSite(site.kind)}`, 'product');
}

/** the server room follows the company when it moves to other offices (same equipment, the new room's size) */
function followOffice(s: GameState, ctx: Ctx, infra: InfraState): void {
  for (const site of infra.sites) {
    if (site.kind !== 'room' || site.office === s.company.office) continue;
    const base = ROOM_BY_OFFICE[s.company.office] ?? ROOM_BY_OFFICE.garage;
    const max = siteDef('room').maxExpansions ?? 0;
    site.office = s.company.office;
    site.expansions = Math.min(site.expansions, max);
    site.worksDay = undefined;
    site.cols = base.cols;
    site.rows = base.rows + site.expansions;
    // the equipment is put back in the same order; what does not fit waits in boxes
    const cells = [...site.cells].sort((a, b) => (a.x < 0 ? 1e6 : a.y * 100 + a.x) - (b.x < 0 ? 1e6 : b.y * 100 + b.x));
    let i = 0;
    let boxed = 0;
    for (const c of cells) {
      if (i < site.cols * site.rows) {
        c.x = i % site.cols;
        c.y = Math.floor(i / site.cols);
        i++;
      } else {
        c.x = -1;
        c.y = -1;
        boxed++;
      }
    }
    for (const m of infra.machines) if (m.siteId === site.id && !m.broken) m.job ??= { kind: 'install', left: 1 };
    ctx.notify(boxed
      ? `Ta salle serveur a déménagé avec toi, mais ${boxed} élément${boxed > 1 ? 's' : ''} n’ont pas trouvé de place : ils attendent dans des cartons.`
      : 'Ta salle serveur a déménagé avec toi : il faut rebrancher les machines.', 'product', target(`infra:site:${site.id}`));
  }
}

/** warnings once a week: a hot room, a line close to its limit, a role close to saturation */
function warnings(s: GameState, ctx: Ctx, infra: InfraState, snap: InfraSnapshot): void {
  // a manager runs the machines: they react, the player gets the monthly report
  if (infraDelegated(s)) return;
  for (const site of infra.sites) {
    const m = snap.metrics.get(site.id)!;
    const name = yourSite(site.kind);
    if (m.maxHeat > 1 && once(s, infra, `heat:${site.id}`)) {
      ctx.notify(`Il fait trop chaud dans ${name} : les machines tombent plus souvent en panne. Ajoute une climatisation près des baies chaudes.`, 'product', target(`infra:site:${site.id}`), { level: 'act', key: `heat:${site.id}` });
    }
    if (Number.isFinite(m.capacity) && m.draw > m.capacity * 0.9 && once(s, infra, `power:${site.id}`)) {
      ctx.notify(`${name.charAt(0).toUpperCase()}${name.slice(1)} tire ${Math.round((m.draw / m.capacity) * 100)} % du courant disponible : au-delà, le disjoncteur saute.${m.ups > 0 ? '' : ' Un onduleur protégerait tes machines.'}`, 'product', target(`infra:site:${site.id}`), { level: 'act', key: `power:${site.id}` });
    }
  }
  for (const p of s.products) {
    if (p.stage !== 'live' || !p.host || p.host === 'cloud') continue;
    const v = snap.views.get(p.id);
    if (!v?.bottleneck || v.load < 0.85) continue;
    const role = v.roles.find((r) => r.role === v.bottleneck)!;
    if (!once(s, infra, `load:${p.id}`)) continue;
    const what = role.onWeb ? SATURATES.web : SATURATES[v.bottleneck] ?? `${ROLE_NAMES[v.bottleneck].toLowerCase()} sature`;
    ctx.notify(`${p.name} : ${what} (${Math.round(v.load * 100)} %). Ajoute une machine de ce rôle avant les pannes.`, 'product', target(`infra:product:${p.id}`), { level: 'act', key: `load:${p.id}` });
  }
}
