// The infrastructure run for the player: the head of technology (or the best system administrator) buys, replaces,
// cools, repairs and moves up a tier on their own, within the reliability and the monthly envelope the player sets.
// They decide as well as their judgement allows (stewardJudgement): a poor manager reacts late, forgets the cooling,
// buys machines nobody needs. The player keeps the hand if they want (manual mode), or approves the big spending
// (datacenter, cloud). Instead of an alert for each machine, a report once a month.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type InfraCommand } from '../../core/commands';
import type { InfraDelegation, InfraProposal, InfraReport, InfraSite, MachineRole, Reliability, UpgradeKind } from '../../core/infraTypes';
import type { GameData, GameState, Person, Product } from '../../core/types';
import { formatMoney, formatMonth, formatNumber, monthIndex } from '../../core/util';
import { CLOUD, MAX_UPGRADE, UPGRADES } from '../../data/machines';
import { monthlyCosts, monthlyRevenue } from '../finance/selectors';
import { handleProductCommand } from '../products/commands';
import { serverSetupCost } from '../products/rules';
import { handleInfraCommand } from './commands';
import { delegationMode, infraManager, infraTeam, RELIABILITY_NAME, stewardJudgement, type InfraManager } from './delegation';
import {
  ageYears, cloudOpen, cloudPrice, COOLING_REACH, ensureInfra, facilitiesOnSale, facilityDef, hostView, infraMonthlyCost, infraOf, LOAD_ROLES, machineDef,
  machinePower, machinesOnSale, OFFER_PLAN_CAP, placed, productDemand, ROLES, siteDef, siteMetrics, siteOpen,
} from './rules';

/** what each level of reliability means for the manager */
export interface ReliabilityTuning {
  /** load of a role from which one more machine is bought */
  buyAt: number;
  /** heat of the hottest rack from which an air conditioner is added */
  coolAt: number;
  /** age (years) from which a machine is replaced by a newer generation */
  renewAt: number;
  /** users from which the web and database roles get a second machine (redundancy) */
  redundantFrom: number;
  /** UPS the manager keeps in a room or a datacenter */
  ups: number;
  /** months of costs kept in cash after a purchase (half a month for an urgent one) */
  cushion: number;
  /** envelope suggested: share of the monthly revenue, and its floor (€) */
  share: number;
  floor: number;
  /** rented machines that sit idle are given back */
  giveBack: boolean;
}

export const RELIABILITY: Record<Reliability, ReliabilityTuning> = {
  lean: { buyAt: 0.86, coolAt: 0.95, renewAt: 5.5, redundantFrom: Infinity, ups: 0, cushion: 2, share: 0.03, floor: 1000, giveBack: true },
  balanced: { buyAt: 0.72, coolAt: 0.82, renewAt: 4.5, redundantFrom: 15000, ups: 1, cushion: 1, share: 0.08, floor: 2000, giveBack: true },
  solid: { buyAt: 0.6, coolAt: 0.72, renewAt: 3.5, redundantFrom: 3000, ups: 2, cushion: 0.5, share: 0.1, floor: 4000, giveBack: false },
};

/** most purchases in one pass */
const MAX_BUYS = 10;
/** a proposal waits this many days for an answer; a refused one is not asked again for REFUSED_DAYS */
const PROPOSAL_DAYS = 45;
const REFUSED_DAYS = 180;
/** reports and decisions kept */
const MAX_REPORTS = 12;
const MAX_LOG = 24;
const TIER: Record<InfraSite['kind'], number> = { dedicated: 0, colo: 1, room: 2, dc: 3 };

const firstName = (p: { name: string }) => p.name.split(' ')[0];
const emptyMonth = (): InfraDelegation['month'] => ({ bought: 0, replaced: 0, upgraded: 0, equipment: 0, returned: 0, spent: 0, deferred: 0, waste: 0, downHours: 0, userHours: 0 });

/** the delegation settings, created with their defaults */
export function ensureDelegation(s: GameState, data: GameData): InfraDelegation {
  const infra = ensureInfra(s);
  if (!infra.delegation) {
    infra.delegation = { mode: 'approve', reliability: 'balanced', bank: 0, month: emptyMonth(), proposals: [], refused: {}, reports: [], log: [] };
    infra.delegation.bank = envelope(s, data, infra.delegation);
  }
  const d = infra.delegation;
  d.month ??= emptyMonth();
  d.proposals ??= [];
  d.refused ??= {};
  d.reports ??= [];
  d.log ??= [];
  return d;
}

/** the envelope a manager would ask for: a share of the revenue for the reliability chosen, € a month */
export function suggestedBudget(s: GameState, data: GameData, rel: Reliability): number {
  void data;
  const t = RELIABILITY[rel];
  return Math.round(Math.max(t.floor, monthlyRevenue(s) * t.share) / 500) * 500;
}

/** the envelope of the month: the player's, else the manager's estimate */
export function envelope(s: GameState, data: GameData, d: Pick<InfraDelegation, 'budget' | 'reliability'>): number {
  return d.budget ?? suggestedBudget(s, data, d.reliability);
}

/** days between two passes of the manager: the sharper, the more often */
function interval(j: number): number {
  return j >= 0.6 ? 1 : j >= 0.4 ? 2 : 3;
}

function note(s: GameState, d: InfraDelegation, text: string): void {
  d.log.unshift({ day: s.clock.day, text });
  if (d.log.length > MAX_LOG) d.log.length = MAX_LOG;
}

// ——— a pass of the manager ———

interface Pass {
  s: GameState;
  ctx: Ctx;
  data: GameData;
  d: InfraDelegation;
  t: ReliabilityTuning;
  j: number;
  who: Person;
  /** load from which a role gets one more machine (a poor manager waits longer) */
  buyAt: number;
  budget: number;
  costs: number;
  /** a purchase was put off in this pass (counted once) */
  deferred: boolean;
  /** the last purchase found no room for a rack (the site is full) */
  blocked?: boolean;
}

/** money spent by an action: what the infrastructure and server lines moved */
function spentBy(s: GameState, act: () => boolean): { ok: boolean; spent: number } {
  const lines = s.company.current.lines;
  const before = (lines.infra ?? 0) + (lines.servers ?? 0);
  const r = act();
  return { ok: r, spent: (lines.infra ?? 0) + (lines.servers ?? 0) - before };
}

/** room in the envelope and in the bank for a purchase (an urgent one may dip into next month's envelope) */
function affordable(x: Pass, cost: number, urgent: boolean): boolean {
  // the player's envelope holds even for an urgent purchase (one month ahead at most); the manager's own estimate
  // gives way when the products are down
  const floor = urgent ? (x.d.budget === undefined ? -Infinity : -x.budget) : 0;
  const cushion = x.costs * (urgent ? 0.5 : x.t.cushion);
  if (x.d.bank - cost >= floor && x.s.company.cash - cost >= cushion) return true;
  if (!x.deferred) {
    x.deferred = true;
    x.d.month.deferred += 1;
  }
  return false;
}

function book(x: Pass, spent: number): void {
  x.d.bank -= spent;
  x.d.month.spent += spent;
}

const inf = (x: Pass, cmd: InfraCommand) => handleInfraCommand(x.s, x.ctx, cmd);

function siteOfKind(s: GameState, kind: InfraSite['kind']): InfraSite | undefined {
  return infraOf(s).sites.find((x) => x.kind === kind);
}

function freeCells(site: InfraSite): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < site.rows; y++) for (let x = 0; x < site.cols; x++) if (!site.cells.some((c) => c.x === x && c.y === y)) out.push([x, y]);
  return out;
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** cold a new rack on this cell would get: each air conditioner within reach shares its power with the racks it
 *  already cools (an estimate, kW) */
function coldAt(site: InfraSite, cx: number, cy: number): number {
  const cells = placed(site);
  const racks = cells.filter((c) => c.kind === 'rack');
  return cells
    .filter((c) => c.kind === 'cooling' && dist(c, { x: cx, y: cy }) <= COOLING_REACH)
    .reduce((a, c) => a + (facilityDef(c.model)?.kw ?? 0) / (1 + racks.filter((r) => dist(r, c) <= COOLING_REACH).length), 0);
}

/** a rack on a free cell. Colocation: rented, the host cools it. Room and datacenter: bought, on a cell with enough
 *  cold for a full rack, an air conditioner placed next to it first when there is none (a manager who plans the room
 *  never fills it with racks nobody can cool) */
function addRack(x: Pass, site: InfraSite): boolean {
  const free = freeCells(site);
  const room = site.kind === 'room' || site.kind === 'dc';
  if (!free.length) {
    if (!room || !works(x, site)) x.blocked = true;
    return false;
  }
  const rack = facilitiesOnSale(x.s.clock.day, 'rack').sort((a, b) => (b.slots ?? 0) - (a.slots ?? 0))[0];
  if (!rack) return false;
  let cell: [number, number] | undefined = free[0];
  if (room) {
    // the heat of a full rack of the newest web servers, and the margin the reliability asks for
    const web = machinesOnSale(x.s.clock.day, 'web')[0];
    const need = ((rack.slots ?? 8) * (web?.watts ?? 250)) / 1000 / x.t.coolAt;
    cell = free.find(([cx, cy]) => coldAt(site, cx, cy) >= need);
    if (!cell) {
      // an air conditioner on a free cell that leaves room for racks around it
      const cooler = facilitiesOnSale(x.s.clock.day, 'cooling').sort((a, b) => (b.kw ?? 0) - (a.kw ?? 0))[0];
      const spot = cooler && free.map(([cx, cy]) => ({ cx, cy, around: free.filter(([ax, ay]) => (ax !== cx || ay !== cy) && dist({ x: ax, y: ay }, { x: cx, y: cy }) <= COOLING_REACH).length })).filter((f) => f.around > 0).sort((a, b) => b.around - a.around)[0];
      if (!spot || !affordable(x, cooler.price, true)) {
        if (!spot && !works(x, site)) x.blocked = true;
        return false;
      }
      const c = spentBy(x.s, () => inf(x, { type: 'infra/place', siteId: site.id, x: spot.cx, y: spot.cy, model: cooler.id }).ok);
      book(x, c.spent);
      if (!c.ok) return false;
      x.d.month.equipment += 1;
      const left = freeCells(site);
      cell = left.find(([cx, cy]) => coldAt(site, cx, cy) >= need) ?? left.find(([cx, cy]) => dist({ x: cx, y: cy }, { x: spot.cx, y: spot.cy }) <= COOLING_REACH);
      if (!cell) return false;
    }
  }
  if (site.kind !== 'colo' && !affordable(x, rack.price, true)) return false;
  const at = cell;
  const r = spentBy(x.s, () => inf(x, { type: 'infra/place', siteId: site.id, x: at[0], y: at[1], model: rack.id }).ok);
  book(x, r.spent);
  if (r.ok) x.d.month.equipment += 1;
  return r.ok;
}

/** expansion works of a room or a datacenter */
function works(x: Pass, site: InfraSite): boolean {
  const def = siteDef(site.kind);
  if (!def.expandCost || site.worksDay !== undefined || site.expansions >= (def.maxExpansions ?? 0)) return false;
  const cost = def.expandCost * site.cols;
  if (!affordable(x, cost, false)) return false;
  const r = spentBy(x.s, () => inf(x, { type: 'infra/expand', siteId: site.id }).ok);
  book(x, r.spent);
  if (r.ok) note(x.s, x.d, `lance des travaux d’agrandissement (${formatMoney(cost)})`);
  return r.ok;
}

/** buys (rents) the newest machine of a role on a site, adding a rack when the racks are full */
function buy(x: Pass, site: InfraSite, role: MachineRole, urgent: boolean): boolean {
  const model = machinesOnSale(x.s.clock.day, role)[0];
  if (!model) return false;
  const cost = site.kind === 'dedicated' ? model.rent : model.price;
  if (!affordable(x, cost, urgent)) return false;
  const attempt = () => inf(x, { type: 'infra/buy', siteId: site.id, model: model.id }).ok;
  let r = spentBy(x.s, attempt);
  if (!r.ok && site.kind !== 'dedicated' && addRack(x, site)) r = spentBy(x.s, attempt);
  // a rented machine costs its first month
  book(x, r.spent + (r.ok && site.kind === 'dedicated' ? model.rent : 0));
  if (!r.ok) return false;
  x.d.month.bought += 1;
  // a poor manager over-buys now and then
  if (x.ctx.rng.chance((1 - x.j) * 0.22) && x.d.bank > cost && x.s.company.cash - cost > x.costs) {
    const w = spentBy(x.s, attempt);
    if (w.ok) {
      book(x, w.spent + (site.kind === 'dedicated' ? model.rent : 0));
      x.d.month.bought += 1;
      x.d.month.waste += cost;
    }
  }
  return true;
}

/** a room or a datacenter: air conditioning near the hot racks, UPS, works when the power runs short */
function tend(x: Pass, site: InfraSite): void {
  if (site.kind !== 'room' && site.kind !== 'dc') return;
  // a poor manager forgets to look at the thermometer some days
  if (x.ctx.rng.chance((1 - x.j) * 0.3)) return;
  const coolAt = x.t.coolAt + (1 - x.j) * 0.2;
  for (let i = 0; i < 6; i++) {
    const m = siteMetrics(x.s, site);
    if (m.maxHeat <= coolAt) break;
    const cells = placed(site);
    const hottest = cells.filter((c) => c.kind === 'rack').sort((a, b) => (m.rackHeat[b.id] ?? 0) - (m.rackHeat[a.id] ?? 0))[0];
    const free = freeCells(site).filter(([cx, cy]) => !hottest || Math.max(Math.abs(hottest.x - cx), Math.abs(hottest.y - cy)) <= COOLING_REACH);
    const cooler = facilitiesOnSale(x.s.clock.day, 'cooling').sort((a, b) => (b.kw ?? 0) - (a.kw ?? 0))[0];
    if (!cooler) break;
    if (!free.length) {
      // no room next to the hot rack: a newer, stronger air conditioner in place of an old one, else works
      const weak = hottest && cells.find((c) => c.kind === 'cooling' && dist(c, hottest) <= COOLING_REACH && (facilityDef(c.model)?.kw ?? 0) < (cooler.kw ?? 0));
      if (!weak || !affordable(x, cooler.price, m.maxHeat > 1)) {
        works(x, site);
        break;
      }
      const r = spentBy(x.s, () => inf(x, { type: 'infra/removeCell', siteId: site.id, cellId: weak.id }).ok && inf(x, { type: 'infra/place', siteId: site.id, x: weak.x, y: weak.y, model: cooler.id }).ok);
      book(x, r.spent);
      if (!r.ok) break;
      x.d.month.equipment += 1;
      continue;
    }
    if (!affordable(x, cooler.price, m.maxHeat > 1)) break;
    const r = spentBy(x.s, () => inf(x, { type: 'infra/place', siteId: site.id, x: free[0][0], y: free[0][1], model: cooler.id }).ok);
    book(x, r.spent);
    if (!r.ok) break;
    x.d.month.equipment += 1;
  }
  const m = siteMetrics(x.s, site);
  const cells = placed(site);
  if (cells.filter((c) => c.kind === 'ups').length < x.t.ups && m.used > 0 && m.ups < m.draw) {
    const free = freeCells(site);
    const ups = facilitiesOnSale(x.s.clock.day, 'ups').sort((a, b) => (b.kw ?? 0) - (a.kw ?? 0))[0];
    if (free.length && ups && affordable(x, ups.price, false)) {
      const r = spentBy(x.s, () => inf(x, { type: 'infra/place', siteId: site.id, x: free.at(-1)![0], y: free.at(-1)![1], model: ups.id }).ok);
      book(x, r.spent);
      if (r.ok) x.d.month.equipment += 1;
    }
  }
  if (Number.isFinite(m.capacity) && m.draw > m.capacity * 0.85) works(x, site);
}

/** the role of a product to strengthen: the bottleneck, the role the web servers carry, redundancy, a cache */
function weakRole(x: Pass, p: Product): { role: MachineRole; urgent: boolean } | null {
  const v = hostView(x.s, x.data, p);
  if (!v) return null;
  // machines being installed, repaired or upgraded count as capacity to come
  const pending = { web: 0, db: 0, storage: 0, cache: 0, net: 0 } as Record<MachineRole, number>;
  for (const m of infraOf(x.s).machines) {
    if (m.siteId !== p.host || (!m.job && !m.broken) || (m.productId && m.productId !== p.id)) continue;
    const def = machineDef(m.model);
    if (def) pending[def.role] += def.power;
  }
  const role = (id: MachineRole) => v.roles.find((r) => r.role === id)!;
  let worst: MachineRole | null = null;
  let load = x.buyAt;
  for (const r of v.roles) {
    if (!LOAD_ROLES.includes(r.role) || r.demand <= 0) continue;
    const projected = r.demand / Math.max(1e-6, r.capacity + pending[r.role]);
    if (projected > load) {
      load = projected;
      worst = r.role;
    }
  }
  const urgent = load > 0.95;
  if (worst === 'web') {
    const onWeb = v.roles.find((r) => r.onWeb && r.role === 'db') ?? v.roles.find((r) => r.onWeb);
    if (onWeb) return pending[onWeb.role] > 0 ? null : { role: onWeb.role, urgent };
  }
  if (worst) return { role: worst, urgent };
  if (p.users >= x.t.redundantFrom) {
    if (role('web').machines + role('web').down < 2) return { role: 'web', urgent: false };
    if (!role('db').onWeb && role('db').machines + role('db').down < 2) return { role: 'db', urgent: false };
  }
  if (role('db').load > 0.5 && role('cache').machines + role('cache').down === 0 && machinesOnSale(x.s.clock.day, 'cache').length) return { role: 'cache', urgent: false };
  return null;
}

/** a site close to full: time to prepare the next tier (works and contracts take a while) */
function nearlyFull(s: GameState, site: InfraSite): boolean {
  const def = siteDef(site.kind);
  const machines = infraOf(s).machines.filter((m) => m.siteId === site.id).length;
  if (site.kind === 'dedicated') return machines >= (def.max ?? 0) - 2;
  if (site.kind === 'colo') return placed(site).filter((c) => c.kind === 'rack').length >= (def.max ?? 20) * 0.8;
  return false;
}

/** a full site */
function isFull(s: GameState, site: InfraSite): boolean {
  const def = siteDef(site.kind);
  if (site.kind === 'dedicated') return infraOf(s).machines.filter((m) => m.siteId === site.id).length >= (def.max ?? 0);
  if (site.kind === 'colo') return !freeCells(site).length && infraOf(s).machines.filter((m) => m.siteId === site.id).length > 0;
  return !freeCells(site).length && site.expansions >= (def.maxExpansions ?? 0) && site.worksDay === undefined;
}

/** a full site: replace the oldest machine of the role by a newer generation, else upgrade one */
function strengthen(x: Pass, site: InfraSite, role: MachineRole): boolean {
  const infra = infraOf(x.s);
  const next = machinesOnSale(x.s.clock.day, role)[0];
  const mine = infra.machines.filter((m) => m.siteId === site.id && machineDef(m.model)?.role === role && !m.job && !m.broken);
  const old = next && mine.filter((m) => (machineDef(m.model)?.gen ?? 0) < next.gen).sort((a, b) => a.boughtDay - b.boughtDay)[0];
  if (old && affordable(x, next.price, true)) {
    const r = spentBy(x.s, () => inf(x, { type: 'infra/replace', machineId: old.id }).ok);
    book(x, r.spent);
    if (r.ok) x.d.month.replaced += 1;
    return r.ok;
  }
  // the upgrade that helps the role most, on the first machine that can still take it
  const kinds = (Object.keys(UPGRADES) as UpgradeKind[]).filter((k) => (UPGRADES[k].gain[role] ?? 0) >= 0.1).sort((a, b) => (UPGRADES[b].gain[role] ?? 0) - (UPGRADES[a].gain[role] ?? 0));
  let kind: UpgradeKind | undefined;
  let m: (typeof mine)[number] | undefined;
  for (const k of kinds) {
    m = mine.find((y) => (y.upgrades[k] ?? 0) < MAX_UPGRADE && !y.rented);
    if (m) {
      kind = k;
      break;
    }
  }
  if (!m || !kind) return false;
  const def = machineDef(m.model);
  if (!def || !affordable(x, def.price * UPGRADES[kind].price, true)) return false;
  const r = spentBy(x.s, () => inf(x, { type: 'infra/upgrade', machineId: m.id, kind }).ok);
  book(x, r.spent);
  if (r.ok) x.d.month.upgraded += 1;
  return r.ok;
}

/** demand of the products of a site (and of those about to come), by role */
function siteDemand(x: Pass, site: InfraSite, extra: Product[]): Record<MachineRole, number> {
  const out = { web: 0, db: 0, storage: 0, cache: 0, net: 0 } as Record<MachineRole, number>;
  const list = x.s.products.filter((p) => p.stage === 'live' && (p.host === site.id || extra.includes(p) || infraOf(x.s).moves.some((m) => m.productId === p.id && m.to === site.id)));
  for (const p of list) {
    const d = productDemand(x.s, x.data, p);
    for (const r of ROLES) out[r] += d[r];
  }
  return out;
}

/** the role a site lacks to take a product (before a move), null when it can take it */
function lacking(x: Pass, site: InfraSite, p: Product): MachineRole | null {
  const machines = infraOf(x.s).machines.filter((m) => m.siteId === site.id);
  const cap = { web: 0, db: 0, storage: 0, cache: 0, net: 0 } as Record<MachineRole, number>;
  for (const m of machines) cap[machineDef(m.model)!.role] += machinePower(m);
  const bw = siteMetrics(x.s, site).bandwidth;
  cap.net += Number.isFinite(bw) ? bw : 1e9;
  const d = siteDemand(x, site, [p]);
  if (site.kind !== 'dedicated') {
    // a real site gets a database server and a storage of its own before anything else
    if (cap.db <= 0) return 'db';
    if (cap.storage <= 0) return 'storage';
  }
  // without a machine of their own, the database and the storage run on the web servers
  for (const r of ['db', 'storage'] as MachineRole[]) {
    if (cap[r] > 0) continue;
    d.web += d[r];
    d[r] = 0;
  }
  let worst: MachineRole | null = null;
  let load = Math.min(0.9, x.buyAt + 0.1);
  for (const r of LOAD_ROLES) {
    const l = d[r] / Math.max(1e-6, cap[r]);
    if (d[r] > 0 && l > load) {
      load = l;
      worst = r;
    }
  }
  return worst;
}

/** buys what a site lacks to take a product; moves the product once it can */
function prepare(x: Pass, site: InfraSite, p: Product): void {
  if (!siteOpen(x.s, site) || infraOf(x.s).moves.some((m) => m.productId === p.id)) return;
  for (let i = 0; i < MAX_BUYS; i++) {
    const role = lacking(x, site, p);
    if (!role) {
      if (inf(x, { type: 'infra/host', productId: p.id, host: site.id }).ok) note(x.s, x.d, `prépare le déménagement de ${p.name} vers ${siteDef(site.kind).name.toLowerCase()}`);
      return;
    }
    if (!buy(x, site, role, p.load > 0.95)) return;
  }
}

/** opens a site of this kind when there is none (the one-off cost comes from the envelope, but never blocks an urgent need) */
function openSite(x: Pass, kind: InfraSite['kind']): InfraSite | undefined {
  const have = siteOfKind(x.s, kind);
  if (have) return have;
  const cost = siteDef(kind).openCost;
  if (kind !== 'dc' && !affordable(x, cost, true)) return undefined;
  const r = spentBy(x.s, () => inf(x, { type: 'infra/openSite', kind }).ok);
  if (kind !== 'dc') book(x, r.spent);
  if (!r.ok) return undefined;
  note(x.s, x.d, kind === 'dc' ? `lance la construction du datacenter (${formatMoney(cost)})` : `ouvre ${siteDef(kind).name.toLowerCase()}`);
  return siteOfKind(x.s, kind);
}

/** the site the products gravitate to: the highest tier */
function mainSite(s: GameState): InfraSite | undefined {
  return [...infraOf(s).sites].sort((a, b) => TIER[b.kind] - TIER[a.kind])[0];
}

/** asks the player before a big spending (approve mode); true when the proposal was made or still waits */
function propose(x: Pass, kind: InfraProposal['kind'], p?: Product): boolean {
  const key = kind === 'cloud' ? `cloud:${p?.id}` : kind;
  if (x.d.proposals.some((q) => q.kind === kind && q.productId === p?.id)) return true;
  if (x.d.refused[key] !== undefined && x.s.clock.day - x.d.refused[key] < REFUSED_DAYS) return false;
  const cost = kind === 'dc' ? siteDef('dc').openCost : 0;
  const monthly = kind === 'dc' ? siteDef('dc').monthly : p ? cloudMonthly(x.s, x.data, p) : 0;
  const text = kind === 'dc'
    ? `Ta baie louée est pleine. ${firstName(x.who)} propose de construire ton datacenter : ${formatMoney(cost)} et 90 jours de travaux, puis le coût par utilisateur le plus bas.`
    : `Tes machines ne suffisent plus pour ${p!.name}. ${firstName(x.who)} propose de le passer sur le cloud : rien à acheter, environ ${formatMoney(monthly)} par mois à l’usage.`;
  x.d.proposals.push({ id: x.ctx.id('ip'), kind, productId: p?.id, cost, monthly, day: x.s.clock.day, text });
  x.ctx.notify(`${text} Ta décision est attendue dans Infrastructure.`, 'product', { tab: 'produits', id: 'infra:delegation' });
  return true;
}

/** what a product would cost a month on the cloud today, € */
export function cloudMonthly(s: GameState, data: GameData, p: Product): number {
  const d = productDemand(s, data, p);
  return Math.round(ROLES.reduce((a, r) => a + d[r] * cloudPrice(r, s.clock.day), 0) / 100) * 100;
}

/** the next tier when the main site is full: a colocation after the dedicated servers; then a datacenter, or the cloud */
function nextTier(x: Pass, site: InfraSite, full: boolean, mode: 'approve' | 'auto'): void {
  const s = x.s;
  if (site.kind === 'dedicated') {
    const colo = siteOfKind(s, 'colo');
    if (colo || full) {
      const t = colo ?? openSite(x, 'colo');
      if (t) for (const p of s.products.filter((y) => y.host === site.id && y.stage === 'live')) prepare(x, t, p);
    }
    return;
  }
  if (site.kind === 'dc') {
    if (!full) return;
    // a full datacenter: a product to the cloud once it exists, else the smallest one to a colocation next door
    if (cloudOpen(s.clock.day) && x.d.reliability !== 'lean') toCloud(x, site, mode);
    else overflow(x, site);
    return;
  }
  if (site.kind !== 'colo' && site.kind !== 'room') return;
  const dc = siteOfKind(s, 'dc');
  if (dc) {
    for (const p of s.products.filter((y) => y.host === site.id && y.stage === 'live')) prepare(x, dc, p);
    return;
  }
  if (!full) return;
  const cost = siteDef('dc').openCost;
  if (mode === 'auto') {
    if (s.company.cash > Math.max(700000, cost * 2.8)) openSite(x, 'dc');
    else if (cloudOpen(s.clock.day) && x.d.reliability !== 'lean') toCloud(x, site, mode);
    return;
  }
  if (s.company.cash > cost * 1.6 && propose(x, 'dc')) return;
  if (cloudOpen(s.clock.day) && x.d.reliability !== 'lean') toCloud(x, site, mode);
}

/** a full datacenter before the cloud: the smallest of its products moves to a colocation (one product there at a time) */
function overflow(x: Pass, site: InfraSite): void {
  const hosted = x.s.products.filter((p) => p.host === site.id && p.stage === 'live').sort((a, b) => a.users - b.users);
  const colo = siteOfKind(x.s, 'colo');
  const moving = infraOf(x.s).moves.find((m) => colo && m.to === colo.id);
  const there = colo && x.s.products.some((p) => p.host === colo.id);
  if (hosted.length < 2 || there) return;
  const p = moving ? x.s.products.find((y) => y.id === moving.productId) : hosted[0];
  if (!p || p.load < x.buyAt) return;
  const t = colo ?? openSite(x, 'colo');
  if (t) prepare(x, t, p);
}

/** a full site: the biggest product that is not alone there goes to the cloud (asked first in approve mode) */
function toCloud(x: Pass, site: InfraSite, mode: 'approve' | 'auto'): void {
  const hosted = x.s.products.filter((p) => p.host === site.id && p.stage === 'live').sort((a, b) => b.users - a.users);
  const p = hosted.length > 1 ? hosted[1] : hosted[0];
  if (!p || p.load < x.buyAt || infraOf(x.s).moves.some((m) => m.productId === p.id)) return;
  if (mode === 'approve') {
    propose(x, 'cloud', p);
    return;
  }
  if (x.s.company.cash < cloudMonthly(x.s, x.data, p) * 3) return;
  if (inf(x, { type: 'infra/host', productId: p.id, host: 'cloud' }).ok) note(x.s, x.d, `passe ${p.name} sur le cloud`);
}

function pass(s: GameState, ctx: Ctx, d: InfraDelegation, m: InfraManager, mode: 'approve' | 'auto'): void {
  const data = ctx.data;
  const j = stewardJudgement(s, m);
  const t = RELIABILITY[d.reliability];
  const x: Pass = { s, ctx, data, d, t, j, who: m.person, buyAt: t.buyAt + (1 - j) * 0.18, budget: envelope(s, data, d), costs: monthlyCosts(s, data), deferred: false };
  const infra = infraOf(s);
  const moving = (p: Product) => infra.moves.some((mv) => mv.productId === p.id);
  const live = s.products.filter((p) => p.stage === 'live');

  // 1. products on their hosting offer: one more plan, or a home on the company's machines once the offer is full
  const homeless: Product[] = [];
  for (const p of live) {
    if (p.host || moving(p)) continue;
    if (p.load > x.buyAt && p.servers < OFFER_PLAN_CAP) {
      if (!affordable(x, serverSetupCost(data, p), p.load > 0.95)) continue;
      const r = spentBy(s, () => handleProductCommand(s, ctx, { type: 'product/addServer', productId: p.id }).ok);
      book(x, r.spent);
      if (r.ok) {
        d.month.bought += 1;
        note(s, d, `ajoute un serveur à l’offre de ${p.name}`);
      }
    } else if (p.servers >= OFFER_PLAN_CAP && p.load > x.buyAt - 0.05) homeless.push(p);
  }
  if (homeless.length) {
    let home = mainSite(s);
    if (!home) {
      // a colocation needs its own machines bought at once: rented dedicated servers first when the envelope is short
      const kind = d.bank >= 15000 && ((d.reliability === 'solid' && s.company.cash > 25000) || s.company.cash > 80000) ? 'colo' : 'dedicated';
      home = openSite(x, kind);
    }
    if (home) for (const p of homeless) prepare(x, home, p);
  }

  // 2. the rooms: cooling, UPS, power
  for (const site of infra.sites) tend(x, site);

  // 3. the products on the company's machines: the role that saturates, redundancy, a cache
  let fullSite: InfraSite | null = null;
  for (const p of live) {
    if (!p.host || p.host === 'cloud' || moving(p)) continue;
    const site = infra.sites.find((y) => y.id === p.host);
    if (!site || !siteOpen(s, site)) continue;
    for (let i = 0; i < MAX_BUYS; i++) {
      const need = weakRole(x, p);
      if (!need) break;
      x.blocked = false;
      if (buy(x, site, need.role, need.urgent)) continue;
      if (x.blocked || isFull(s, site)) {
        fullSite = site;
        // no room left for a machine: a newer generation in place of an old one, or an upgrade
        if (site.kind !== 'dedicated' && strengthen(x, site, need.role)) continue;
      }
      break;
    }
  }
  tendAll(x);

  // 4. the next tier
  const main = mainSite(s);
  if (main && siteOpen(s, main)) nextTier(x, main, fullSite === main || isFull(s, main) || nearlyFull(s, main), mode);
  // products left on a lower tier follow to the main site once it is open (not into a full datacenter)
  if (main && siteOpen(s, main) && !(main.kind === 'dc' && isFull(s, main))) {
    for (const p of live) {
      const at = infra.sites.find((y) => y.id === p.host);
      if (at && TIER[at.kind] < TIER[main.kind] && !moving(p)) prepare(x, main, p);
    }
  }

  // 5. rented machines that sit idle are given back
  if (t.giveBack) {
    for (const site of infra.sites.filter((y) => y.kind === 'dedicated')) {
      if (isFull(s, site)) continue;
      for (const p of live.filter((y) => y.host === site.id)) {
        const v = hostView(s, data, p);
        for (const r of v?.roles ?? []) {
          if (r.role === 'net' || r.onWeb || r.load > 0.3 || r.machines + r.down <= (p.users >= t.redundantFrom && (r.role === 'web' || r.role === 'db') ? 2 : 1)) continue;
          const idle = infra.machines.find((y) => y.siteId === site.id && machineDef(y.model)?.role === r.role && !y.job && !y.broken);
          if (idle && inf(x, { type: 'infra/sell', machineId: idle.id }).ok) d.month.returned += 1;
          break;
        }
      }
    }
  }

  // 6. old machines (and broken ones nobody repairs) are replaced by a newer model
  for (const mc of [...infra.machines]) {
    const def = machineDef(mc.model);
    const nm = def && machinesOnSale(s.clock.day, def.role)[0];
    const renew = x.t.renewAt + (1 - j) * 1.5;
    const old = ageYears(s.clock.day, mc) >= renew && !!nm && nm.gen > (def?.gen ?? 0);
    if (!old && !(mc.broken && !mc.incident && !mc.job)) continue;
    if (!affordable(x, mc.rented ? 0 : nm?.price ?? 0, false)) break;
    const r = spentBy(s, () => inf(x, { type: 'infra/replace', machineId: mc.id }).ok);
    book(x, r.spent);
    if (r.ok) d.month.replaced += 1;
  }

  // 7. the sites left behind after a move are emptied and closed
  if (main) {
    for (const other of [...infra.sites]) {
      if (other === main || TIER[other.kind] >= TIER[main.kind] || s.products.some((y) => y.host === other.id) || infra.moves.some((y) => y.to === other.id)) continue;
      for (const mc of infra.machines.filter((y) => y.siteId === other.id)) if (inf(x, { type: 'infra/sell', machineId: mc.id }).ok) d.month.returned += 1;
      if (inf(x, { type: 'infra/closeSite', siteId: other.id }).ok) note(s, d, `ferme ${siteDef(other.kind).name.toLowerCase()}, vidé après le déménagement`);
    }
  }
}

/** a second look at the rooms after the purchases (new machines heat up) */
function tendAll(x: Pass): void {
  for (const site of infraOf(x.s).sites) {
    const m = siteMetrics(x.s, site);
    if (m.maxHeat > x.t.coolAt + (1 - x.j) * 0.2) tend(x, site);
  }
}

/** the manager's day: idle system administrators back on the machines, the proposals that expire, the uptime of the
 *  day, and every one to three days (judgement) a pass on the infrastructure */
export function stewardDay(s: GameState, ctx: Ctx): void {
  if (s.status !== 'playing') return;
  const mode = delegationMode(s);
  const m = infraManager(s);
  if (mode === 'manual' || !m) return;
  if (!s.products.some((p) => p.stage === 'live') && !s.infra?.machines.length) return;
  const d = ensureDelegation(s, ctx.data);
  // proposals that expired, or that make no sense any more
  d.proposals = d.proposals.filter((q) => s.clock.day - q.day < PROPOSAL_DAYS && (q.kind !== 'dc' || !siteOfKind(s, 'dc')) && (q.kind !== 'cloud' || s.products.some((p) => p.id === q.productId && p.stage === 'live' && p.host !== 'cloud')));
  // the system administrators are on the machines when they have nothing else to do
  for (const p of s.people) {
    if (p.founder || p.role !== 'sysadmin' || p.task || p.hiredDay > s.clock.day) continue;
    p.task = { kind: 'infra' };
    note(s, d, `met ${firstName(p)} sur l’infrastructure`);
  }
  for (const p of s.products) {
    if (p.stage !== 'live') continue;
    d.month.userHours += p.users;
    d.month.downHours += p.users * (p.downtime ?? 0);
  }
  if (m.person.task?.kind === 'rest') return;
  const j = stewardJudgement(s, m);
  if (d.lastPass !== undefined && s.clock.day - d.lastPass < interval(j)) return;
  d.lastPass = s.clock.day;
  pass(s, ctx, d, m, mode);
}

/** the month's report (one notice instead of an alert per machine), then a new envelope; called before the
 *  infrastructure's month counters are reset */
export function stewardMonth(s: GameState, ctx: Ctx): void {
  const d = s.infra?.delegation;
  const m = infraManager(s);
  const active = delegationMode(s) !== 'manual' && !!m;
  if (!d) {
    if (active && s.products.some((p) => p.stage === 'live')) ensureDelegation(s, ctx.data);
    return;
  }
  const budget = envelope(s, ctx.data, d);
  const im = s.infra?.month ?? { failures: 0, cuts: 0, hot: 0 };
  const outage = s.products.reduce((a, p) => a + (p.ops?.month?.outage ?? 0), 0);
  const report: InfraReport = {
    month: monthIndex(s.clock.day) - 1,
    manager: active ? m!.person.name : null,
    failures: im.failures,
    cuts: im.cuts,
    hot: im.hot,
    bought: d.month.bought,
    replaced: d.month.replaced,
    upgraded: d.month.upgraded,
    equipment: d.month.equipment,
    returned: d.month.returned,
    spent: Math.round(d.month.spent),
    budget,
    deferred: d.month.deferred,
    waste: Math.round(d.month.waste),
    outage: Math.round(outage),
    uptime: d.month.userHours > 0 ? 1 - d.month.downHours / d.month.userHours : 1,
    bill: Math.round(infraMonthlyCost(s, ctx.data)),
  };
  if (active) {
    d.reports.unshift(report);
    if (d.reports.length > MAX_REPORTS) d.reports.length = MAX_REPORTS;
    if (s.products.some((p) => p.stage === 'live')) ctx.notify(reportText(report), 'product', { tab: 'produits', id: 'infra:delegation' });
  }
  d.month = emptyMonth();
  // the envelope: what is not spent carries over, up to three months
  d.bank = Math.min(3 * budget, Math.max(-budget, d.bank) + budget);
}

const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n > 1 ? many : one}`;

/** « Rapport de l’infrastructure, mars 2004 (Sophie) : … » */
export function reportText(r: InfraReport): string {
  const parts: string[] = [];
  parts.push(r.failures ? plural(r.failures, 'panne de machine', 'pannes de machines') : 'aucune panne de machine');
  const work = r.bought + r.replaced + r.upgraded;
  if (work) parts.push(`${plural(work, 'machine achetée ou renouvelée', 'machines achetées ou renouvelées')}`);
  parts.push(`${formatMoney(r.spent)} dépensés sur ${formatMoney(r.budget)}`);
  parts.push(`disponibilité ${(Math.floor(r.uptime * 1000) / 10).toLocaleString('fr-FR')} %`);
  let text = `Rapport de l’infrastructure, ${formatMonth(r.month)}${r.manager ? ` (${r.manager.split(' ')[0]})` : ''} : ${parts.join(', ')}.`;
  if (r.outage >= 100) text += ` ${plural(r.outage, 'utilisateur perdu', 'utilisateurs perdus')} à cause des pannes.`;
  if (r.deferred >= 2) text += ` Enveloppe trop juste : ${plural(r.deferred, 'achat repoussé', 'achats repoussés')}.`;
  return text;
}

// ——— the player's settings and answers ———

export function handleDelegation(s: GameState, ctx: Ctx, cmd: Extract<InfraCommand, { type: 'infra/delegate' | 'infra/proposal' }>): CommandResult {
  const d = ensureDelegation(s, ctx.data);
  if (cmd.type === 'infra/delegate') {
    if (cmd.mode !== undefined && !['manual', 'approve', 'auto'].includes(cmd.mode)) return fail('Ce mode n’existe pas.');
    if (cmd.reliability !== undefined && !(cmd.reliability in RELIABILITY)) return fail('Ce niveau de fiabilité n’existe pas.');
    if (cmd.budget !== undefined && cmd.budget !== null && (!Number.isFinite(cmd.budget) || cmd.budget < 0)) return fail('Donne une enveloppe positive.');
    if (cmd.mode && cmd.mode !== 'manual' && !infraManager(s)) return fail('Personne ne peut gérer l’infrastructure à ta place : nomme un responsable technique ou embauche un administrateur système.');
    if (cmd.mode) d.mode = cmd.mode;
    if (cmd.reliability) d.reliability = cmd.reliability;
    if (cmd.budget !== undefined) d.budget = cmd.budget === null ? undefined : Math.round(cmd.budget);
    if (cmd.reliability) note(s, d, `passe en fiabilité « ${RELIABILITY_NAME[cmd.reliability].toLowerCase()} »`);
    return ok();
  }
  const q = d.proposals.find((x) => x.id === cmd.proposalId);
  if (!q) return fail('Cette proposition n’est plus d’actualité.');
  d.proposals = d.proposals.filter((x) => x !== q);
  if (!cmd.accept) {
    d.refused[q.kind === 'cloud' ? `cloud:${q.productId}` : q.kind] = s.clock.day;
    note(s, d, q.kind === 'dc' ? 'garde la baie louée : tu as refusé le datacenter' : 'garde le produit sur tes machines : tu as refusé le cloud');
    return ok(q.id);
  }
  const r = q.kind === 'dc'
    ? handleInfraCommand(s, ctx, { type: 'infra/openSite', kind: 'dc' })
    : handleInfraCommand(s, ctx, { type: 'infra/host', productId: q.productId!, host: 'cloud' });
  if (!r.ok) {
    d.proposals.push(q);
    return r;
  }
  note(s, d, q.kind === 'dc' ? 'lance la construction du datacenter, avec ton accord' : `passe ${s.products.find((p) => p.id === q.productId)?.name ?? 'le produit'} sur le cloud, avec ton accord`);
  return ok(q.id);
}

/** what the manager would do better or worse, for the screen: judgement, team on the machines, envelope */
export function stewardView(s: GameState, data: GameData) {
  const m = infraManager(s);
  const d = s.infra?.delegation;
  const rel = d?.reliability ?? 'balanced';
  return {
    manager: m,
    judgement: stewardJudgement(s, m),
    team: infraTeam(s),
    mode: delegationMode(s),
    reliability: rel,
    budget: d ? envelope(s, data, d) : suggestedBudget(s, data, rel),
    custom: d?.budget !== undefined,
    suggested: suggestedBudget(s, data, rel),
    bank: d?.bank ?? 0,
    month: d?.month ?? emptyMonth(),
    proposals: d?.proposals ?? [],
    reports: d?.reports ?? [],
    log: d?.log ?? [],
    cloudYear: Math.floor(CLOUD.fromYear),
  };
}
