// The player's infrastructure commands: open a tier, arrange a room, buy, sell, replace, upgrade and assign machines,
// move a product. Purchases are booked on the `infra` line at once (resales come off it); rents, electricity, bandwidth
// and the cloud are billed with the servers at the month close (see monthlyServerCost).
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type InfraCommand } from '../../core/commands';
import type { InfraSite, Machine } from '../../core/infraTypes';
import type { GameState } from '../../core/types';
import { formatMoney, yearOf } from '../../core/util';
import { DC_GRID, EXPANSION_DAYS, MAX_UPGRADE, ROOM_BY_OFFICE, UPGRADES } from '../../data/machines';
import {
  cloudOpen, ensureInfra, facilityDef, INSTALL_WORK, machineDef, machinesOnSale, MOVE_WORK, rackSlots, rackUsed, resaleValue,
  RESALE, RESALE_YEARS, siteDef, upgradePrice, facilitiesOnSale, placed,
} from './rules';
import { finishMove, machineName, refreshInfra } from './life';
import { handleDelegation } from './steward';

const ALREADY: Record<InfraSite['kind'], string> = {
  dedicated: 'Tu as déjà un contrat de serveurs dédiés : loues-y une machine de plus.',
  colo: 'Tu as déjà un contrat de baie : loues-y une baie de plus.',
  room: 'Tu as déjà une salle serveur : agrandis-la.',
  dc: 'Tu as déjà un datacenter : agrandis-le.',
};

/** a colocation cage: racks in rows of this many */
const COLO_COLS = 5;

const cash = (s: GameState, cost: number, what: string): string | null =>
  cost > s.company.cash ? `Il faut ${formatMoney(cost)} de trésorerie pour ${what}.` : null;

export function handleInfraCommand(s: GameState, ctx: Ctx, cmd: InfraCommand): CommandResult {
  const r = run(s, ctx, cmd);
  if (r.ok) refreshInfra(s, ctx.data);
  return r;
}

function run(s: GameState, ctx: Ctx, cmd: InfraCommand): CommandResult {
  const infra = ensureInfra(s);
  const day = s.clock.day;
  const siteOf = (id: string): InfraSite | string => infra.sites.find((x) => x.id === id) ?? 'Ce site n’existe plus.';
  const machineOf = (id: string): Machine | string => infra.machines.find((x) => x.id === id) ?? 'Cette machine n’existe plus.';

  switch (cmd.type) {
    case 'infra/openSite': {
      const def = siteDef(cmd.kind);
      if (!def) return fail('Ce palier d’hébergement n’existe pas.');
      if (yearOf(day) < def.fromYear) return fail(`${def.name} : pas avant ${def.fromYear}.`);
      if (infra.sites.some((x) => x.kind === cmd.kind)) return fail(ALREADY[cmd.kind]);
      const room = ROOM_BY_OFFICE[s.company.office] ?? ROOM_BY_OFFICE.garage;
      const cost = cmd.kind === 'room' ? room.cost : def.openCost;
      const short = cash(s, cost, cmd.kind === 'room' ? 'les travaux de la salle' : cmd.kind === 'dc' ? 'construire le datacenter' : 'ouvrir le contrat');
      if (short) return fail(short);
      const site: InfraSite = {
        id: ctx.id('site'),
        kind: cmd.kind,
        cols: cmd.kind === 'room' ? room.cols : cmd.kind === 'dc' ? DC_GRID.cols : cmd.kind === 'colo' ? COLO_COLS : 0,
        rows: cmd.kind === 'room' ? room.rows : cmd.kind === 'dc' ? DC_GRID.rows : cmd.kind === 'colo' ? Math.ceil((def.max ?? 8) / COLO_COLS) : 0,
        cells: [],
        openedDay: day + def.openDays,
        office: cmd.kind === 'room' ? s.company.office : undefined,
        expansions: 0,
      };
      if (cost > 0) ctx.book('infra', cost);
      // a colocation contract starts with one rack
      if (cmd.kind === 'colo') site.cells.push({ id: ctx.id('cell'), x: 0, y: 0, kind: 'rack', model: facilitiesOnSale(day, 'rack')[0].id, boughtDay: day, rented: true });
      infra.sites.push(site);
      ctx.log(`Infrastructure : ${def.name.toLowerCase()}${cost ? ` (${formatMoney(cost)})` : ''}`, 'product');
      return ok(site.id);
    }

    case 'infra/closeSite': {
      const site = siteOf(cmd.siteId);
      if (typeof site === 'string') return fail(site);
      if (infra.machines.some((m) => m.siteId === site.id)) return fail('Vends ou rends d’abord les machines de ce site.');
      if (s.products.some((p) => p.stage !== 'closed' && p.host === site.id) || infra.moves.some((m) => m.to === site.id)) return fail('Des produits tournent encore ici : déménage-les d’abord.');
      const back = site.cells.reduce((a, c) => a + (c.rented ? 0 : facilityResale(day, c.model, c.boughtDay)), 0);
      if (back > 0) ctx.book('infra', -back);
      infra.sites = infra.sites.filter((x) => x.id !== site.id);
      ctx.log(`Infrastructure : fermeture (${siteDef(site.kind).name.toLowerCase()})`, 'product');
      return ok(site.id);
    }

    case 'infra/expand': {
      const site = siteOf(cmd.siteId);
      if (typeof site === 'string') return fail(site);
      const def = siteDef(site.kind);
      if (!def.expandCost) return fail(site.kind === 'colo' ? 'Loue simplement une baie de plus.' : 'L’hébergeur gère ses salles : rien à agrandir.');
      if (site.worksDay !== undefined) return fail('Des travaux sont déjà en cours.');
      if (site.expansions >= (def.maxExpansions ?? 0)) return fail('Impossible d’agrandir encore : les murs ne bougent plus. Il faudra des locaux plus grands ou un datacenter.');
      const cost = def.expandCost * site.cols;
      const short = cash(s, cost, 'les travaux');
      if (short) return fail(short);
      ctx.book('infra', cost);
      site.worksDay = day + EXPANSION_DAYS;
      ctx.log(`Travaux d’agrandissement (${formatMoney(cost)})`, 'product');
      return ok(site.id);
    }

    case 'infra/place': {
      const site = siteOf(cmd.siteId);
      if (typeof site === 'string') return fail(site);
      const f = facilityDef(cmd.model);
      if (!f || !facilitiesOnSale(day).some((x) => x.id === f.id)) return fail('Cet équipement n’est plus vendu.');
      if (site.kind === 'dedicated') return fail('Chez l’hébergeur des serveurs dédiés, il n’y a rien à installer.');
      if (site.kind === 'colo' && f.kind !== 'rack') return fail('L’hébergeur fournit la climatisation et les onduleurs.');
      const bad = cellRefusal(site, cmd.x, cmd.y);
      if (bad) return fail(bad);
      const rented = site.kind === 'colo';
      if (!rented) {
        const short = cash(s, f.price, `acheter ${f.name.toLowerCase()}`);
        if (short) return fail(short);
        ctx.book('infra', f.price);
      }
      const id = ctx.id('cell');
      site.cells.push({ id, x: cmd.x, y: cmd.y, kind: f.kind, model: f.id, boughtDay: day, rented: rented || undefined });
      ctx.log(`${rented ? 'Location' : 'Achat'} : ${f.name}`, 'product');
      return ok(id);
    }

    case 'infra/moveCell': {
      const site = siteOf(cmd.siteId);
      if (typeof site === 'string') return fail(site);
      const cell = site.cells.find((c) => c.id === cmd.cellId);
      if (!cell) return fail('Cet équipement n’est plus là.');
      const bad = cellRefusal(site, cmd.x, cmd.y);
      if (bad) return fail(bad);
      cell.x = cmd.x;
      cell.y = cmd.y;
      // the machines of a moved rack are unplugged for a while
      if (cell.kind === 'rack') for (const m of infra.machines) if (m.rackId === cell.id && !m.broken) m.job ??= { kind: 'install', left: 1 };
      return ok(cell.id);
    }

    case 'infra/removeCell': {
      const site = siteOf(cmd.siteId);
      if (typeof site === 'string') return fail(site);
      const cell = site.cells.find((c) => c.id === cmd.cellId);
      if (!cell) return fail('Cet équipement n’est plus là.');
      if (cell.kind === 'rack' && infra.machines.some((m) => m.rackId === cell.id)) return fail('Retire d’abord les machines de cette baie.');
      if (site.kind === 'colo' && placed(site).filter((c) => c.kind === 'rack').length <= 1) return fail('Garde au moins une baie, ou ferme le contrat.');
      const back = cell.rented ? 0 : facilityResale(day, cell.model, cell.boughtDay);
      if (back > 0) ctx.book('infra', -back);
      site.cells = site.cells.filter((c) => c.id !== cell.id);
      return ok(cell.id);
    }

    case 'infra/buy': {
      const site = siteOf(cmd.siteId);
      if (typeof site === 'string') return fail(site);
      const def = machineDef(cmd.model);
      if (!def || !machinesOnSale(day).some((x) => x.id === def.id)) return fail('Ce modèle n’est plus vendu.');
      if (cmd.productId && !s.products.some((p) => p.id === cmd.productId && p.stage !== 'closed')) return fail('Ce produit n’existe plus.');
      const sdef = siteDef(site.kind);
      let rackId: string | null = null;
      if (site.kind === 'dedicated') {
        if (infra.machines.filter((m) => m.siteId === site.id).length >= (sdef.max ?? 0)) return fail(`L’hébergeur ne loue pas plus de ${sdef.max} machines par client : passe à une baie ou à ta propre salle.`);
        if (def.role === 'net') return fail('La bande passante est comprise dans la location des serveurs dédiés.');
      } else {
        const racks = placed(site).filter((c) => c.kind === 'rack');
        const fits = (id: string) => {
          const r = racks.find((c) => c.id === id);
          return !!r && rackSlots(r) - rackUsed(infra, r.id) >= def.slots;
        };
        if (cmd.rackId) {
          if (!racks.some((c) => c.id === cmd.rackId)) return fail('Cette baie n’existe pas.');
          if (!fits(cmd.rackId)) return fail('Plus assez de place dans cette baie.');
          rackId = cmd.rackId;
        } else {
          rackId = racks.find((r) => fits(r.id))?.id ?? null;
          if (!rackId) return fail(racks.length ? 'Tes baies sont pleines : ajoute une baie.' : 'Installe d’abord une baie.');
        }
        const short = cash(s, def.price, `acheter ${def.name}`);
        if (short) return fail(short);
        ctx.book('infra', def.price);
      }
      const m: Machine = {
        id: ctx.id('m'),
        model: def.id,
        siteId: site.id,
        rackId,
        productId: cmd.productId ?? null,
        boughtDay: day,
        rented: site.kind === 'dedicated',
        upgrades: {},
        job: { kind: 'install', left: INSTALL_WORK },
      };
      infra.machines.push(m);
      ctx.log(`${m.rented ? 'Location' : 'Achat'} : ${def.name}`, 'product');
      return ok(m.id);
    }

    case 'infra/sell': {
      const m = machineOf(cmd.machineId);
      if (typeof m === 'string') return fail(m);
      const back = resaleValue(day, m);
      if (back > 0) ctx.book('infra', -back);
      infra.machines = infra.machines.filter((x) => x.id !== m.id);
      ctx.log(`${m.rented ? 'Rendu' : `Vendu${back ? ` pour ${formatMoney(back)}` : ''}`} : ${machineName(m)}`, 'product');
      return ok(m.id);
    }

    case 'infra/replace': {
      const m = machineOf(cmd.machineId);
      if (typeof m === 'string') return fail(m);
      const old = machineDef(m.model);
      if (!old) return fail('Modèle inconnu.');
      const next = machinesOnSale(day, old.role)[0];
      if (!next || (next.gen <= old.gen && !m.broken)) return fail('Il n’y a pas encore de modèle plus récent.');
      if (m.rackId) {
        const site = infra.sites.find((x) => x.id === m.siteId);
        const rack = site?.cells.find((c) => c.id === m.rackId);
        if (rack && rackSlots(rack) - rackUsed(infra, rack.id) + old.slots < next.slots) return fail('Le nouveau modèle ne tient pas dans cette baie.');
      }
      const back = resaleValue(day, m);
      const cost = m.rented ? 0 : next.price;
      const short = cash(s, cost - back, `remplacer ${old.name}`);
      if (short) return fail(short);
      if (cost - back !== 0) ctx.book('infra', cost - back);
      Object.assign(m, { model: next.id, boughtDay: day, upgrades: {}, broken: undefined, incident: undefined, job: { kind: 'install', left: INSTALL_WORK } });
      ctx.log(`${old.name} remplacé par ${next.name}`, 'product');
      return ok(m.id);
    }

    case 'infra/upgrade': {
      const m = machineOf(cmd.machineId);
      if (typeof m === 'string') return fail(m);
      const u = UPGRADES[cmd.kind];
      if (!u) return fail('Amélioration inconnue.');
      if (m.rented) return fail('L’hébergeur n’améliore pas ses machines louées : remplace-la par un modèle plus récent.');
      if (m.broken || m.job) return fail('Une intervention est déjà en cours sur cette machine.');
      if ((m.upgrades[cmd.kind] ?? 0) >= MAX_UPGRADE) return fail(`${u.name} : déjà au maximum.`);
      const cost = upgradePrice(m, cmd.kind);
      const short = cash(s, cost, 'cette amélioration');
      if (short) return fail(short);
      ctx.book('infra', cost);
      m.job = { kind: cmd.kind, left: u.work };
      return ok(m.id);
    }

    case 'infra/assign': {
      const m = machineOf(cmd.machineId);
      if (typeof m === 'string') return fail(m);
      if (cmd.productId) {
        const p = s.products.find((x) => x.id === cmd.productId);
        if (!p || p.stage === 'closed') return fail('Ce produit n’existe plus.');
        if (p.host !== m.siteId && !infra.moves.some((x) => x.productId === p.id && x.to === m.siteId)) return fail(`${p.name} ne tourne pas sur ce site.`);
      }
      m.productId = cmd.productId;
      return ok(m.id);
    }

    case 'infra/delegate':
    case 'infra/proposal':
      return handleDelegation(s, ctx, cmd);

    case 'infra/host': {
      const p = s.products.find((x) => x.id === cmd.productId);
      if (!p || p.stage === 'closed') return fail('Ce produit n’existe plus.');
      const to = cmd.host;
      if (to === 'cloud') {
        if (!cloudOpen(day)) return fail('Le cloud à la demande n’existe pas encore.');
      } else if (to !== null && !infra.sites.some((x) => x.id === to)) return fail('Ce site n’existe pas.');
      if ((p.host ?? null) === to) {
        infra.moves = infra.moves.filter((x) => x.productId !== p.id);
        return fail(`${p.name} y tourne déjà.`);
      }
      infra.moves = infra.moves.filter((x) => x.productId !== p.id);
      // nothing to move before the launch
      if (p.stage !== 'live') {
        finishMove(s, ctx, p.id, to);
        return ok(p.id);
      }
      infra.moves.push({ productId: p.id, to, left: to === 'cloud' ? MOVE_WORK * 0.7 : MOVE_WORK });
      ctx.log(`${p.name} : déménagement préparé`, 'product');
      return ok(p.id);
    }
  }
}

/** why a cell can't take an equipment, null if it can */
function cellRefusal(site: InfraSite, x: number, y: number): string | null {
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= site.cols || y >= site.rows) return 'Cette case est hors de la salle.';
  if (site.cells.some((c) => c.x === x && c.y === y)) return 'Cette case est déjà occupée.';
  return null;
}

/** what a room equipment resells for */
function facilityResale(day: number, model: string, bought: number): number {
  const f = facilityDef(model);
  if (!f) return 0;
  return Math.round(f.price * RESALE * Math.max(0, 1 - (day - bought) / 365 / RESALE_YEARS));
}
