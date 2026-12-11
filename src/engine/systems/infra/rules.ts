// Rules of the infrastructure, read by the simulation, the commands, the finance (monthly bill) and the interface:
// what each machine gives, the heat and the power of a room, how the machines are shared between the products, the
// load of each role, what it all costs, and the chance of a failure.
import type { InfraSite, InfraState, Machine, MachineRole, SiteCell, UpgradeKind } from '../../core/infraTypes';
import type { GameData, GameState, Product } from '../../core/types';
import { clamp, curveAt, yearOf } from '../../core/util';
import {
  CLOUD, COLO_RACK, DC_GRID, ELECTRICITY, EXPANSION_POWER, FACILITIES, MACHINES, ROOM_BY_OFFICE, SITES, UPGRADES,
  type FacilityDef, type MachineDef, type SiteDef,
} from '../../data/machines';
import { stackFactor } from '../products/rules';
import { platformEffects } from '../platforms/effects';

export const ROLES: MachineRole[] = ['web', 'db', 'storage', 'cache', 'net'];
/** roles whose load counts for the product (the cache only relieves the others) */
export const LOAD_ROLES: MachineRole[] = ['web', 'db', 'storage', 'net'];
/** what a user asks of each role, compared with the web servers */
export const ROLE_WEIGHT: Record<MachineRole, number> = { web: 1, db: 0.55, storage: 0.3, cache: 0, net: 1 };
/** the cache absorbs up to this share of the database's and the web servers' work */
export const CACHE_DB = 0.5;
export const CACHE_WEB = 0.2;

/** plans a hosting offer (shared hosting and the other offers chosen at creation) goes up to: beyond, the product moves
 *  to the company's infrastructure */
export const OFFER_PLAN_CAP = 4;
/** chance of a hardware failure per machine and per day, before age, heat, load, care and site */
export const BASE_FAILURE = 0.0008;
/** work points to repair a machine, to move a product, an installation */
export const REPAIR_WORK = 5;
export const MOVE_WORK = 6;
export const INSTALL_WORK = 2;
/** an outside technician steps in when nobody of the team works on the infrastructure: points per work hour, € a point */
export const TECH_RATE = 0.15;
export const TECH_FEE = 60;
/** the host of the dedicated servers works on its own machines: points per hour, day and night */
export const HOST_RATE = 1;
/** machines resell for this share of their price, less with age (nothing after RESALE_YEARS) */
export const RESALE = 0.6;
export const RESALE_YEARS = 5;
/** hours a site's products are down after a power cut without UPS */
export const CUT_HOURS = 3;
/** distance (cells) an air conditioner reaches */
export const COOLING_REACH = 2;
/** hours of a month, for the electricity */
const HOURS_MONTH = 730;
/** cloud: load the elastic capacity keeps */
export const CLOUD_LOAD = 0.55;
export const CLOUD_RISK = 0.6;
/** redundancy (two healthy machines on the web and database roles) cuts the server incidents */
export const REDUNDANT_RISK = 0.6;

// ——— catalogue ———

export function machineDef(id: string): MachineDef | undefined {
  return MACHINES.find((m) => m.id === id);
}
export function facilityDef(id: string): FacilityDef | undefined {
  return FACILITIES.find((f) => f.id === id);
}
export function siteDef(kind: InfraSite['kind']): SiteDef {
  return SITES.find((x) => x.kind === kind)!;
}

/** machines on sale this year, by role (newest first) */
export function machinesOnSale(day: number, role?: MachineRole): MachineDef[] {
  const y = yearOf(day);
  return MACHINES.filter((m) => m.fromYear <= y && (m.toYear === undefined || y < m.toYear) && (!role || m.role === role)).sort((a, b) => b.gen - a.gen);
}
export function facilitiesOnSale(day: number, kind?: SiteCell['kind']): FacilityDef[] {
  const y = yearOf(day);
  return FACILITIES.filter((f) => f.fromYear <= y && (f.toYear === undefined || y < f.toYear) && (!kind || f.kind === kind));
}

/** the infrastructure of a game (empty for older saves); read only */
const EMPTY: InfraState = { sites: [], machines: [], moves: [], care: 0 };
export function infraOf(s: GameState): InfraState {
  return s.infra ?? EMPTY;
}
/** the infrastructure, created on first use */
export function ensureInfra(s: GameState): InfraState {
  s.infra ??= { sites: [], machines: [], moves: [], care: 0 };
  s.infra.moves ??= [];
  return s.infra;
}

// ——— machines ———

/** power of a machine in its role with its upgrades, thousands of users of the year 2000 */
export function machinePower(m: Machine): number {
  const def = machineDef(m.model);
  if (!def) return 0;
  let k = 1;
  for (const u of Object.keys(m.upgrades) as UpgradeKind[]) k *= 1 + (UPGRADES[u].gain[def.role] ?? 0) * (m.upgrades[u] ?? 0);
  return def.power * k;
}

export function machineWatts(m: Machine): number {
  const def = machineDef(m.model);
  if (!def) return 0;
  let k = 1;
  for (const u of Object.keys(m.upgrades) as UpgradeKind[]) k += UPGRADES[u].watts * (m.upgrades[u] ?? 0);
  return def.watts * k;
}

/** working (not broken, no intervention under way) */
export function inService(m: Machine): boolean {
  return !m.broken && !m.job;
}

export function ageYears(day: number, m: Machine): number {
  return Math.max(0, (day - m.boughtDay) / 365);
}

/** what the machine resells for today, € (rented machines: nothing) */
export function resaleValue(day: number, m: Machine): number {
  const def = machineDef(m.model);
  if (!def || m.rented) return 0;
  const up = (Object.keys(m.upgrades) as UpgradeKind[]).reduce((a, u) => a + UPGRADES[u].price * def.price * (m.upgrades[u] ?? 0), 0);
  return Math.round((def.price + up) * RESALE * clamp(1 - ageYears(day, m) / RESALE_YEARS, 0, 1) * (m.broken ? 0.5 : 1));
}

/** price of an upgrade, € */
export function upgradePrice(m: Machine, kind: UpgradeKind): number {
  const def = machineDef(m.model);
  return def ? Math.round((def.price * UPGRADES[kind].price) / 10) * 10 : 0;
}

// ——— sites: grid, power, heat ———

export function siteName(site: InfraSite): string {
  return siteDef(site.kind).name;
}

/** rack slots used by the machines of a rack */
export function rackUsed(infra: InfraState, rackId: string): number {
  return infra.machines.reduce((a, m) => (m.rackId === rackId ? a + (machineDef(m.model)?.slots ?? 1) : a), 0);
}
export function rackSlots(cell: SiteCell): number {
  return facilityDef(cell.model)?.slots ?? 0;
}

/** cells placed on the grid (not waiting in boxes after a move to a smaller office) */
export function placed(site: InfraSite): SiteCell[] {
  return site.cells.filter((c) => c.x >= 0);
}

/** electrical power of a site, kW (Infinity when the host provides it) */
export function powerCapacity(s: GameState, site: InfraSite): number {
  if (site.kind === 'dedicated' || site.kind === 'colo') return Infinity;
  const base = site.kind === 'dc' ? DC_GRID.kw : (ROOM_BY_OFFICE[site.office ?? s.company.office] ?? ROOM_BY_OFFICE.garage).kw;
  return base * (1 + EXPANSION_POWER * site.expansions);
}

/** heat removed by the walls of a room, kW */
export function passiveCooling(s: GameState, site: InfraSite): number {
  if (site.kind === 'dedicated' || site.kind === 'colo') return Infinity;
  if (site.kind === 'dc') return 0;
  return (ROOM_BY_OFFICE[site.office ?? s.company.office] ?? ROOM_BY_OFFICE.garage).passive;
}

export interface SiteMetrics {
  /** electrical draw, kW (machines in service, air conditioning, UPS) */
  draw: number;
  /** kW the site can draw (Infinity: the host's problem) */
  capacity: number;
  /** kW the UPS carry */
  ups: number;
  /** kW of heat the machines make, and the cooling available */
  heat: number;
  cooling: number;
  /** heat / cooling of each rack (cell id), 0 when cooled by the host */
  rackHeat: Record<string, number>;
  /** the hottest rack */
  maxHeat: number;
  /** bandwidth included with the site (thousands of users) */
  bandwidth: number;
  /** rack slots used / available */
  used: number;
  slots: number;
}

/** power, heat and room of a site as they are now */
export function siteMetrics(s: GameState, site: InfraSite): SiteMetrics {
  const infra = infraOf(s);
  const def = siteDef(site.kind);
  const cells = placed(site);
  const racks = cells.filter((c) => c.kind === 'rack');
  const machines = infra.machines.filter((m) => m.siteId === site.id);
  const heatOf: Record<string, number> = {};
  let draw = 0;
  for (const m of machines) {
    if (!inService(m)) continue;
    const kw = machineWatts(m) / 1000;
    draw += kw;
    if (m.rackId) heatOf[m.rackId] = (heatOf[m.rackId] ?? 0) + kw;
  }
  const heat = draw;
  let ups = 0;
  let cooling = 0;
  for (const c of cells) {
    const f = facilityDef(c.model);
    if (!f) continue;
    draw += f.watts / 1000;
    if (c.kind === 'ups') ups += f.kw ?? 0;
    if (c.kind === 'cooling') cooling += f.kw ?? 0;
  }
  const passive = passiveCooling(s, site);
  const rackHeat: Record<string, number> = {};
  let maxHeat = 0;
  if (Number.isFinite(passive)) {
    // each air conditioner shares its cold between the racks it reaches, as they need it; the walls cool everything a little
    const cool: Record<string, number> = {};
    const totalHeat = racks.reduce((a, r) => a + (heatOf[r.id] ?? 0), 0);
    for (const r of racks) cool[r.id] = totalHeat > 0 ? (passive * (heatOf[r.id] ?? 0)) / totalHeat : passive / Math.max(1, racks.length);
    for (const c of cells) {
      if (c.kind !== 'cooling') continue;
      const reach = racks.filter((r) => Math.max(Math.abs(r.x - c.x), Math.abs(r.y - c.y)) <= COOLING_REACH);
      const need = reach.reduce((a, r) => a + (heatOf[r.id] ?? 0), 0);
      const kw = facilityDef(c.model)?.kw ?? 0;
      for (const r of reach) cool[r.id] += need > 0 ? (kw * (heatOf[r.id] ?? 0)) / need : kw / reach.length;
    }
    for (const r of racks) {
      const h = heatOf[r.id] ?? 0;
      rackHeat[r.id] = h <= 0 ? 0 : cool[r.id] > 0 ? h / cool[r.id] : 9;
      maxHeat = Math.max(maxHeat, rackHeat[r.id]);
    }
    cooling += passive;
  } else {
    cooling = Infinity;
  }
  const net = def.bandwidth;
  const bandwidth = site.kind === 'colo' ? racks.length * net : net;
  const slots = site.kind === 'dedicated' ? def.max ?? 0 : racks.reduce((a, r) => a + rackSlots(r), 0);
  const used = site.kind === 'dedicated' ? machines.length : machines.reduce((a, m) => a + (m.rackId ? machineDef(m.model)?.slots ?? 1 : 0), 0);
  return { draw, capacity: powerCapacity(s, site), ups, heat, cooling, rackHeat, maxHeat, bandwidth, used, slots };
}

/** a machine in a rack this hot works slower (it throttles) */
export function throttle(heat: number): number {
  return heat > 1.2 ? Math.max(0.5, 1 - (heat - 1.2)) : 1;
}

/** the site can be used (a room or a datacenter opens when its works are over: openedDay) */
export function siteOpen(s: GameState, site: InfraSite): boolean {
  return s.clock.day >= site.openedDay;
}

// ——— products on the machines ———

/** what a user of the year asks of each role, compared with the year 2000 */
export function eraDemand(role: MachineRole, day: number): number {
  const y = Math.max(0, yearOf(day) - 2000);
  return role === 'storage' || role === 'net' ? 1 + 0.3 * y : 1 + 0.15 * y;
}

/** raw demand of a product on each role, thousands of users of the year 2000 */
export function productDemand(s: GameState, data: GameData, p: Product): Record<MachineRole, number> {
  const units = p.stage === 'live' ? p.users / 1000 / Math.max(0.05, stackFactor(data, p)) : 0;
  const out = {} as Record<MachineRole, number>;
  for (const r of ROLES) out[r] = units * ROLE_WEIGHT[r] * eraDemand(r, s.clock.day);
  return out;
}

export interface RoleLoad {
  role: MachineRole;
  /** demand after the fallbacks (no database server: the web servers do it) and the cache */
  demand: number;
  capacity: number;
  /** demand / capacity (9.99 when nothing serves it) */
  load: number;
  /** healthy machines serving it */
  machines: number;
  /** machines of the role serving it that are broken or under intervention */
  down: number;
  /** the role is done by the web servers (no machine of its own) */
  onWeb?: boolean;
}

export interface HostView {
  productId: string;
  /** site id or 'cloud' */
  host: string;
  roles: RoleLoad[];
  load: number;
  /** the bottleneck role (null when nothing is asked) */
  bottleneck: MachineRole | null;
  /** two healthy machines on the web and database roles */
  redundant: boolean;
  risk: number;
  /** cloud: what this product costs a month at its current use, € */
  cloudCost?: number;
}

const loadOf = (demand: number, cap: number) => (demand <= 0 ? 0 : cap <= 0 ? 9.99 : Math.min(9.99, demand / cap));

/** products running on a site */
export function hostedOn(s: GameState, siteId: string): Product[] {
  return s.products.filter((p) => p.stage !== 'closed' && p.host === siteId);
}

/** how the machines of a site serve its products: each product's own machines, then the shared ones split by need */
export function siteAllocation(s: GameState, data: GameData, site: InfraSite, metrics = siteMetrics(s, site)): { views: HostView[]; usage: Record<string, number> } {
  const infra = infraOf(s);
  const products = hostedOn(s, site.id);
  const machines = infra.machines.filter((m) => m.siteId === site.id);
  const def = siteDef(site.kind);
  const open = siteOpen(s, site);
  const powerOf = (m: Machine) => (inService(m) && open ? machinePower(m) * throttle(m.rackId ? metrics.rackHeat[m.rackId] ?? 0 : 0) : 0);
  // does the product have machines of this role at all (healthy or not)?
  // (a machine still being installed does not count yet: the web servers keep the work until it is ready)
  const has = (p: Product, role: MachineRole) => machines.some((m) => machineDef(m.model)?.role === role && m.job?.kind !== 'install' && (m.productId === p.id || m.productId === null));
  const demand = new Map<string, Record<MachineRole, number>>();
  const onWeb = new Map<string, Set<MachineRole>>();
  for (const p of products) {
    const d = productDemand(s, data, p);
    const moved = new Set<MachineRole>();
    for (const r of ['db', 'storage'] as MachineRole[]) {
      if (!has(p, r)) {
        d.web += d[r];
        d[r] = 0;
        moved.add(r);
      }
    }
    demand.set(p.id, d);
    onWeb.set(p.id, moved);
  }
  const usage: Record<string, number> = {};
  const caps = new Map<string, Record<MachineRole, number>>();
  const counts = new Map<string, Record<MachineRole, [number, number]>>();
  for (const p of products) {
    caps.set(p.id, { web: 0, db: 0, storage: 0, cache: 0, net: 0 });
    counts.set(p.id, { web: [0, 0], db: [0, 0], storage: [0, 0], cache: [0, 0], net: [0, 0] });
  }
  const split = (role: MachineRole, need: (p: Product) => number) => {
    const own = machines.filter((m) => m.productId !== null && machineDef(m.model)?.role === role);
    const pool = machines.filter((m) => m.productId === null && machineDef(m.model)?.role === role);
    let poolCap = pool.reduce((a, m) => a + powerOf(m), 0);
    if (role === 'net' && open) poolCap += Number.isFinite(metrics.bandwidth) ? metrics.bandwidth : 0;
    const unlimited = role === 'net' && !Number.isFinite(metrics.bandwidth);
    const residual = new Map<string, number>();
    for (const p of products) {
      const mine = own.filter((m) => m.productId === p.id);
      const cap = mine.reduce((a, m) => a + powerOf(m), 0);
      caps.get(p.id)![role] = unlimited ? Infinity : cap;
      const c = counts.get(p.id)![role];
      for (const m of mine) c[inService(m) ? 0 : 1]++;
      residual.set(p.id, Math.max(0, need(p) - cap));
    }
    const total = [...residual.values()].reduce((a, v) => a + v, 0);
    let used = 0;
    for (const p of products) {
      const share = total > 0 ? (poolCap * residual.get(p.id)!) / total : poolCap / Math.max(1, products.length);
      if (!unlimited) caps.get(p.id)![role] += share;
      used += Math.min(share, residual.get(p.id)!);
      const c = counts.get(p.id)![role];
      for (const m of pool) c[inService(m) ? 0 : 1]++;
      if (role === 'net' && (unlimited || (Number.isFinite(metrics.bandwidth) && metrics.bandwidth > 0))) c[0]++;
    }
    // machine usage: own machines at their product's load, shared ones at the pool's
    for (const m of own) {
      const p = products.find((x) => x.id === m.productId);
      const cap = p ? caps.get(p.id)![role] : 0;
      usage[m.id] = p ? loadOf(need(p), cap) : 0;
    }
    for (const m of pool) usage[m.id] = poolCap > 0 ? Math.min(9.99, used / poolCap) : 0;
  };
  // the cache first: it takes work off the database and the web servers
  split('cache', (p) => demand.get(p.id)!.db * CACHE_DB / 0.7);
  for (const p of products) {
    const d = demand.get(p.id)!;
    const c = caps.get(p.id)!.cache;
    if (c > 0) {
      d.db -= Math.min(d.db * CACHE_DB, c * 0.7);
      d.web -= Math.min(d.web * CACHE_WEB, c * 0.3);
    }
  }
  for (const role of LOAD_ROLES) split(role, (p) => demand.get(p.id)![role]);
  const views = products.map((p): HostView => {
    const d = demand.get(p.id)!;
    const cap = caps.get(p.id)!;
    const cnt = counts.get(p.id)!;
    const roles = ROLES.map((role): RoleLoad => ({
      role,
      demand: role === 'cache' ? 0 : d[role],
      capacity: cap[role],
      load: role === 'cache' ? 0 : loadOf(d[role], cap[role]),
      machines: cnt[role][0],
      down: cnt[role][1],
      onWeb: onWeb.get(p.id)!.has(role) || undefined,
    }));
    let bottleneck: MachineRole | null = null;
    let load = 0;
    for (const r of roles) if (r.demand > 0 && r.load >= load) { load = r.load; bottleneck = r.role; }
    const webOk = roles[0].machines >= 2;
    const dbRole = roles[1];
    const redundant = webOk && (dbRole.onWeb ? true : dbRole.machines >= 2);
    return { productId: p.id, host: site.id, roles, load, bottleneck, redundant, risk: def.incidents * (redundant ? REDUNDANT_RISK : 1) };
  });
  return { views, usage };
}

/** the cloud price of a role this day, € per 1 000 users of 2000 a month: the markup on what the same power costs on
 *  the newest dedicated servers (it falls with each generation of machines) */
export function cloudPrice(role: MachineRole, day: number): number {
  const m = machinesOnSale(day, role)[0] ?? MACHINES.filter((x) => x.role === role).at(-1);
  if (!m || role === 'cache') return 0;
  return ((role === 'net' ? m.fee ?? 0 : m.rent) / m.power) * CLOUD.markup;
}

export function cloudOpen(day: number): boolean {
  return yearOf(day) >= CLOUD.fromYear;
}

/** a product on the cloud: always enough machines (elastic), billed for what it uses */
export function cloudView(s: GameState, data: GameData, p: Product): HostView {
  const d = productDemand(s, data, p);
  const roles = ROLES.map((role): RoleLoad => ({ role, demand: role === 'cache' ? 0 : d[role], capacity: role === 'cache' ? 0 : d[role] / CLOUD_LOAD, load: role === 'cache' || d[role] <= 0 ? 0 : CLOUD_LOAD, machines: 2, down: 0 }));
  const cost = ROLES.reduce((a, r) => a + d[r] * cloudPrice(r, s.clock.day), 0) * platformEffects(s, data, p).serverCost;
  return { productId: p.id, host: 'cloud', roles, load: p.users > 0 ? CLOUD_LOAD : 0, bottleneck: p.users > 0 ? 'web' : null, redundant: true, risk: CLOUD_RISK, cloudCost: cost };
}

/** the load of a product on its host, by role (null on a hosting offer) */
export function hostView(s: GameState, data: GameData, p: Product): HostView | null {
  if (!p.host) return null;
  if (p.host === 'cloud') return cloudView(s, data, p);
  const site = infraOf(s).sites.find((x) => x.id === p.host);
  if (!site) return null;
  return siteAllocation(s, data, site).views.find((v) => v.productId === p.id) ?? null;
}

// ——— money ———

export function electricityPrice(day: number): number {
  return curveAt(ELECTRICITY, yearOf(day));
}

export interface SiteBill {
  /** rented machines (dedicated) or racks (colocation) */
  rent: number;
  /** electricity (rooms, datacenter) or extra power (colocation) */
  power: number;
  /** bandwidth contracts of the network links */
  fees: number;
  /** upkeep of the building (datacenter) */
  fixed: number;
  total: number;
}

/** what a site costs a month at its current state, before the platform effects, € */
export function siteBill(s: GameState, site: InfraSite, metrics = siteMetrics(s, site)): SiteBill {
  const infra = infraOf(s);
  const def = siteDef(site.kind);
  const machines = infra.machines.filter((m) => m.siteId === site.id);
  const fees = machines.reduce((a, m) => a + (machineDef(m.model)?.fee ?? 0), 0);
  let rent = 0;
  let power = 0;
  if (site.kind === 'dedicated') rent = machines.reduce((a, m) => a + (m.rented ? machineDef(m.model)?.rent ?? 0 : 0), 0);
  if (site.kind === 'colo') {
    const racks = placed(site).filter((c) => c.kind === 'rack').length;
    rent = racks * COLO_RACK.rent;
    power = Math.max(0, metrics.draw - racks * COLO_RACK.kw) * COLO_RACK.extraKw;
  }
  if (site.kind === 'room' || site.kind === 'dc') power = metrics.draw * HOURS_MONTH * electricityPrice(s.clock.day) * def.power;
  const fixed = siteOpen(s, site) ? def.monthly : 0;
  return { rent, power, fees, fixed, total: rent + power + fees + fixed };
}

/** platform effects (own cloud, CDN) on a site: the average of its products' multipliers, weighted by their users */
export function siteCostFactor(s: GameState, data: GameData, siteId: string): number {
  const products = hostedOn(s, siteId);
  const users = products.reduce((a, p) => a + p.users, 0);
  if (!products.length) return 1;
  if (users <= 0) return products.reduce((a, p) => a + platformEffects(s, data, p).serverCost, 0) / products.length;
  return products.reduce((a, p) => a + platformEffects(s, data, p).serverCost * p.users, 0) / users;
}

/** the monthly bill of the whole infrastructure (sites and cloud), platform effects applied, € */
export function infraMonthlyCost(s: GameState, data: GameData): number {
  const infra = infraOf(s);
  let total = 0;
  for (const site of infra.sites) total += siteBill(s, site).total * siteCostFactor(s, data, site.id);
  for (const p of s.products) if (p.stage !== 'closed' && p.host === 'cloud') total += cloudView(s, data, p).cloudCost ?? 0;
  return total;
}

// ——— failures ———

export interface FailureOdds {
  /** chance per day */
  chance: number;
  age: number;
  heat: number;
  load: number;
  care: number;
}

/** routine maintenance backlog multiplier: maintenance nobody does lets the machines wear */
export function careFactor(infra: InfraState): number {
  const n = infra.machines.length;
  return 1 + Math.min(2, infra.care / Math.max(4, n * 2));
}

/** the chance that a machine fails today, and why */
export function failureOdds(s: GameState, m: Machine, heat: number, usage: number): FailureOdds {
  const infra = infraOf(s);
  const site = infra.sites.find((x) => x.id === m.siteId);
  const def = site ? siteDef(site.kind) : undefined;
  const age = 1 + Math.pow(ageYears(s.clock.day, m) / 3, 2);
  const hot = heat <= 0.9 ? 1 : 1 + 10 * Math.pow(heat - 0.9, 1.5);
  const busy = 1 + 1.5 * Math.max(0, Math.min(3, usage) - 0.9);
  const care = def?.hostRepairs ? 1 : careFactor(infra);
  return { chance: clamp(BASE_FAILURE * (def?.failure ?? 1) * age * hot * busy * care, 0, 0.5), age, heat: hot, load: busy, care };
}

/** routine maintenance a site asks each month, work points */
export function careDue(s: GameState, site: InfraSite): number {
  const def = siteDef(site.kind);
  const n = infraOf(s).machines.filter((m) => m.siteId === site.id).length;
  return def.care * n + (site.kind === 'room' || site.kind === 'dc' ? 0.3 * placed(site).filter((c) => c.kind !== 'rack').length : 0);
}

// ——— hosting offers ———

/** plans the product's hosting offer can go up to */
export function offerPlanCap(p: Product): number {
  return p.host ? 0 : OFFER_PLAN_CAP;
}
