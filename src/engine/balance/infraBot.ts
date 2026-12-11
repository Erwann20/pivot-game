// The balance bot's infrastructure: simple rules a careful player would follow. Stay on the hosting offer while it
// holds; at its limit, rent dedicated servers (careful players) or a colocation rack (fast players); buy a machine for
// the role that saturates, keep two machines on the web and database roles, add a cache when the database is loaded,
// replace old or broken machines; when a site is full, replace its oldest machines by a newer generation or upgrade
// them, then prepare the next tier (dedicated → colocation → datacenter) and move the product once it can take it.
import type { Command } from '../core/commands';
import type { InfraSite, MachineRole, UpgradeKind } from '../core/infraTypes';
import type { GameData, GameState, Product } from '../core/types';
import { dispatch } from '../game';
import {
  ageYears, COOLING_REACH, facilitiesOnSale, hostView, infraOf, LOAD_ROLES, machineDef, machinePower, machinesOnSale,
  OFFER_PLAN_CAP, placed, productDemand, siteDef, siteMetrics, siteOpen,
} from '../systems/infra';
import { UPGRADES } from '../data/machines';
import { monthlyCosts } from '../systems/finance';

/** load from which the bot buys one more machine of the role (a careful player waits a little longer) */
const BUY_AT = 0.72;
/** most purchases a day */
const MAX_BUYS = 8;
/** cash a fast player needs before building a datacenter, € */
const DC_CASH = 700000;
const TIER: Record<InfraSite['kind'], number> = { dedicated: 0, colo: 1, room: 2, dc: 3 };

const run = (s: GameState, cmd: Command, data: GameData) => dispatch(s, cmd, data);

function siteOfKind(s: GameState, kind: InfraSite['kind']): InfraSite | undefined {
  return infraOf(s).sites.find((x) => x.kind === kind);
}

/** opens a site of this kind when there is none, returns it */
function openSite(s: GameState, data: GameData, kind: InfraSite['kind']): InfraSite | undefined {
  if (!siteOfKind(s, kind)) run(s, { type: 'infra/openSite', kind }, data);
  return siteOfKind(s, kind);
}

/** free cells of a grid */
function freeCells(site: InfraSite): [number, number][] {
  const out: [number, number][] = [];
  for (let y = 0; y < site.rows; y++) for (let x = 0; x < site.cols; x++) if (!site.cells.some((c) => c.x === x && c.y === y)) out.push([x, y]);
  return out;
}

/** a new rack on a free cell (colocation: rented; room and datacenter: bought, near an air conditioner when possible) */
function addRack(s: GameState, data: GameData, site: InfraSite): boolean {
  const free = freeCells(site);
  if (!free.length) {
    if (site.kind === 'room' || site.kind === 'dc') run(s, { type: 'infra/expand', siteId: site.id }, data);
    return false;
  }
  const coolers = placed(site).filter((c) => c.kind === 'cooling');
  const near = (x: number, y: number) => coolers.some((c) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) <= COOLING_REACH);
  const cell = free.find(([x, y]) => near(x, y)) ?? free[0];
  const rack = facilitiesOnSale(s.clock.day, 'rack').sort((a, b) => (b.slots ?? 0) - (a.slots ?? 0))[0];
  return run(s, { type: 'infra/place', siteId: site.id, x: cell[0], y: cell[1], model: rack.id }, data).ok;
}

/** cash the bot keeps after a purchase: a month of costs (three for a careful player) */
const keep = (s: GameState, data: GameData, fast: boolean) => monthlyCosts(s, data) * (fast ? 1 : 3);

/** buys the newest machine of a role on a site, adding a rack when the racks are full */
function buy(s: GameState, data: GameData, site: InfraSite, role: MachineRole, fast: boolean, urgent = false): boolean {
  const model = machinesOnSale(s.clock.day, role)[0];
  if (!model) return false;
  // a saturated role costs customers every day: then a month of costs is enough of a cushion (less, and the salaries
  // of the month-end close may not be paid)
  const cushion = urgent ? monthlyCosts(s, data) : keep(s, data, fast);
  if (site.kind !== 'dedicated' && s.company.cash - model.price < cushion) return false;
  if (site.kind === 'dedicated' && s.company.cash < model.rent * 6) return false;
  let r = run(s, { type: 'infra/buy', siteId: site.id, model: model.id }, data);
  if (!r.ok && site.kind !== 'dedicated') {
    if (!addRack(s, data, site)) return false;
    r = run(s, { type: 'infra/buy', siteId: site.id, model: model.id }, data);
  }
  return r.ok;
}

/** a room or a datacenter: air conditioning near the hottest rack, a UPS, works when the power runs short */
function tend(s: GameState, data: GameData, site: InfraSite): void {
  if (site.kind !== 'room' && site.kind !== 'dc') return;
  const m = siteMetrics(s, site);
  const cells = placed(site);
  if (m.maxHeat > 0.85) {
    const hottest = cells.filter((c) => c.kind === 'rack').sort((a, b) => (m.rackHeat[b.id] ?? 0) - (m.rackHeat[a.id] ?? 0))[0];
    const free = freeCells(site).filter(([x, y]) => !hottest || Math.max(Math.abs(hottest.x - x), Math.abs(hottest.y - y)) <= COOLING_REACH);
    const cooler = facilitiesOnSale(s.clock.day, 'cooling').sort((a, b) => (b.kw ?? 0) - (a.kw ?? 0))[0];
    if (free.length && cooler) run(s, { type: 'infra/place', siteId: site.id, x: free[0][0], y: free[0][1], model: cooler.id }, data);
    else if (!free.length) run(s, { type: 'infra/expand', siteId: site.id }, data);
  }
  if (cells.filter((c) => c.kind === 'ups').length < 2 && m.used > 0) {
    const free = freeCells(site);
    const ups = facilitiesOnSale(s.clock.day, 'ups').sort((a, b) => (b.kw ?? 0) - (a.kw ?? 0))[0];
    if (free.length && ups && m.ups < m.draw) run(s, { type: 'infra/place', siteId: site.id, x: free.at(-1)![0], y: free.at(-1)![1], model: ups.id }, data);
  }
  if (Number.isFinite(m.capacity) && m.draw > m.capacity * 0.85) run(s, { type: 'infra/expand', siteId: site.id }, data);
}

/** the role to strengthen: the bottleneck, or, when the web servers carry the database or the storage, that role */
function weakRole(s: GameState, data: GameData, p: Product, fast: boolean): MachineRole | null {
  const v = hostView(s, data, p);
  if (!v) return null;
  // machines being installed, repaired or upgraded count as capacity to come
  const pending = { web: 0, db: 0, storage: 0, cache: 0, net: 0 } as Record<MachineRole, number>;
  for (const m of infraOf(s).machines) {
    if (m.siteId !== p.host || (!m.job && !m.broken) || (m.productId && m.productId !== p.id)) continue;
    const def = machineDef(m.model);
    if (def) pending[def.role] += def.power;
  }
  const role = (id: MachineRole) => v.roles.find((r) => r.role === id)!;
  let worst: MachineRole | null = null;
  let load = fast ? BUY_AT : BUY_AT + 0.08;
  for (const r of v.roles) {
    if (!LOAD_ROLES.includes(r.role) || r.demand <= 0) continue;
    const projected = r.demand / Math.max(1e-6, r.capacity + pending[r.role]);
    if (projected > load) { load = projected; worst = r.role; }
  }
  if (worst === 'web') {
    const onWeb = v.roles.find((r) => r.onWeb && r.role === 'db') ?? v.roles.find((r) => r.onWeb);
    if (onWeb) return pending[onWeb.role] > 0 ? null : onWeb.role;
  }
  if (worst) return worst;
  // redundancy once the product matters and the cash allows: two web servers, two database servers
  if (p.users >= 15000 && (fast || s.company.cash > 30000)) {
    if (role('web').machines + role('web').down < 2) return 'web';
    if (!role('db').onWeb && role('db').machines + role('db').down < 2) return 'db';
  }
  // a cache once the database works hard (from 2003)
  if (role('db').load > 0.5 && role('cache').machines + role('cache').down === 0 && machinesOnSale(s.clock.day, 'cache').length) return 'cache';
  return null;
}

/** a full site: replace the oldest machine of the role by a newer generation, else upgrade one */
function strengthen(s: GameState, data: GameData, site: InfraSite, role: MachineRole, fast: boolean): boolean {
  const infra = infraOf(s);
  const next = machinesOnSale(s.clock.day, role)[0];
  const mine = infra.machines.filter((x) => x.siteId === site.id && machineDef(x.model)?.role === role && !x.job && !x.broken);
  const old = next && mine.filter((x) => (machineDef(x.model)?.gen ?? 0) < next.gen).sort((a, b) => a.boughtDay - b.boughtDay)[0];
  if (old && s.company.cash - next.price > keep(s, data, fast)) return run(s, { type: 'infra/replace', machineId: old.id }, data).ok;
  const kind = (Object.keys(UPGRADES) as UpgradeKind[]).sort((a, b) => (UPGRADES[b].gain[role] ?? 0) - (UPGRADES[a].gain[role] ?? 0))[0];
  const m = mine.find((x) => (x.upgrades[kind] ?? 0) < 2 && !x.rented);
  return !!m && run(s, { type: 'infra/upgrade', machineId: m.id, kind }, data).ok;
}

/** the bot's infrastructure moves of the day; returns true when a developer should spend the day on the machines */
export function infraBotDay(s: GameState, data: GameData, fast: boolean): boolean {
  const p = s.products.find((x) => x.stage === 'live');
  if (!p) return false;
  const infra = infraOf(s);
  for (const site of infra.sites) tend(s, data, site);
  const moving = infra.moves.find((m) => m.productId === p.id);
  if (!p.host && !moving) {
    if (p.servers < OFFER_PLAN_CAP || p.load < 0.7) return false;
    // the offer is full: rent dedicated servers (careful) or a colocation rack (fast, with the cash for it)
    const kind = fast && s.company.cash > 25000 ? 'colo' : 'dedicated';
    const site = openSite(s, data, kind);
    if (!site) return false;
    const have = infra.machines.filter((m) => m.siteId === site.id).length;
    if (have === 0) for (const role of (fast ? ['web', 'web', 'db'] : ['web']) as MachineRole[]) buy(s, data, site, role, fast);
    if (infra.machines.some((m) => m.siteId === site.id)) run(s, { type: 'infra/host', productId: p.id, host: site.id }, data);
    return true;
  }
  if (moving) return true;
  if (p.host === 'cloud') return false;
  const site = infra.sites.find((x) => x.id === p.host);
  if (!site) return false;
  let full = false;
  for (let i = 0; i < MAX_BUYS; i++) {
    const role = weakRole(s, data, p, fast);
    if (!role) break;
    const urgent = (hostView(s, data, p)?.roles.find((r) => r.role === role)?.load ?? 0) > 0.95;
    if (buy(s, data, site, role, fast, urgent)) continue;
    const def = siteDef(site.kind);
    full = site.kind === 'dedicated'
      ? infra.machines.filter((m) => m.siteId === site.id).length >= (def.max ?? 0)
      : !freeCells(site).length && site.expansions >= (def.maxExpansions ?? 0) && site.worksDay === undefined;
    if (full && site.kind !== 'dedicated') strengthen(s, data, site, role, fast);
    break;
  }
  // the next tier: a colocation after the dedicated servers, a datacenter after a full colocation (fast players)
  const next: InfraSite['kind'] | null = site.kind === 'dedicated' ? 'colo' : site.kind === 'colo' && fast ? 'dc' : null;
  const target = next && siteOfKind(s, next);
  if (next && (target || (full && s.company.cash > (next === 'dc' ? DC_CASH : 20000)))) {
    const t = target ?? openSite(s, data, next);
    if (t) prepare(s, data, p, t, fast, p.load > 0.85);
  }
  // rented machines that sit idle are given back (the rent is the whole cost of a dedicated server)
  if (site.kind === 'dedicated' && !full) {
    const v = hostView(s, data, p);
    const keepTwo = p.users >= 15000 && (fast || s.company.cash > 30000);
    for (const r of v?.roles ?? []) {
      if (r.role === 'net' || r.onWeb || r.load > 0.3 || r.machines + r.down <= (keepTwo && (r.role === 'web' || r.role === 'db') ? 2 : 1)) continue;
      const idle = infra.machines.find((m) => m.siteId === site.id && machineDef(m.model)?.role === r.role && !m.job && !m.broken);
      if (idle) run(s, { type: 'infra/sell', machineId: idle.id }, data);
      break;
    }
  }
  // old or broken machines are replaced by a newer model when there is one
  for (const m of infra.machines.filter((x) => x.siteId === site.id)) {
    const def = machineDef(m.model);
    const nm = def && machinesOnSale(s.clock.day, def.role)[0];
    const old = ageYears(s.clock.day, m) >= 4.5 && !!nm && nm.gen > (def?.gen ?? 0);
    if ((old || (m.broken && !m.incident && !m.job)) && s.company.cash - (nm?.price ?? 0) > keep(s, data, fast)) run(s, { type: 'infra/replace', machineId: m.id }, data);
  }
  // the sites left behind after a move (a lower tier) are emptied and closed
  for (const other of infra.sites) {
    if (TIER[other.kind] >= TIER[site.kind] || s.products.some((x) => x.host === other.id) || infra.moves.some((x) => x.to === other.id)) continue;
    for (const m of infra.machines.filter((x) => x.siteId === other.id)) run(s, { type: 'infra/sell', machineId: m.id }, data);
    run(s, { type: 'infra/closeSite', siteId: other.id }, data);
  }
  const jobs = infra.machines.some((m) => m.job && !siteDef(infra.sites.find((x) => x.id === m.siteId)?.kind ?? 'dedicated').hostRepairs);
  return jobs || infra.care > 8 + infra.machines.length;
}

/** the role a site lacks to take the product (before a move), null when it can take it */
function lacking(s: GameState, data: GameData, p: Product, site: InfraSite): MachineRole | null {
  const machines = infraOf(s).machines.filter((m) => m.siteId === site.id);
  const cap = { web: 0, db: 0, storage: 0, cache: 0, net: 0 } as Record<MachineRole, number>;
  for (const m of machines) cap[machineDef(m.model)!.role] += machinePower(m);
  const bw = siteMetrics(s, site).bandwidth;
  cap.net += Number.isFinite(bw) ? bw : 1e9;
  const d = productDemand(s, data, p);
  // a real site gets a database server and a storage of its own before anything else
  if (cap.db <= 0) return 'db';
  if (cap.storage <= 0) return 'storage';
  let worst: MachineRole | null = null;
  let load = 0.95;
  for (const r of LOAD_ROLES) {
    const l = d[r] / Math.max(1e-6, cap[r]);
    if (d[r] > 0 && l > load) { load = l; worst = r; }
  }
  return worst;
}

/** buys what a site lacks to take the product; moves the product once it can */
function prepare(s: GameState, data: GameData, p: Product, site: InfraSite, fast: boolean, urgent: boolean): void {
  if (!siteOpen(s, site)) return;
  for (let i = 0; i < MAX_BUYS; i++) {
    const role = lacking(s, data, p, site);
    if (!role) {
      run(s, { type: 'infra/host', productId: p.id, host: site.id }, data);
      return;
    }
    if (!buy(s, data, site, role, fast, urgent)) return;
  }
}
