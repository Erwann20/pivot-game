// Shapes of the infrastructure (systems/infra): where the products run, the machines, the server rooms.
// Kept apart from types.ts so the infrastructure stays one block; GameState.infra and Product.host point here.
import type { Id } from './types';

/** what a machine does for the products: web or application server, database, storage, cache, network link */
export type MachineRole = 'web' | 'db' | 'storage' | 'cache' | 'net';
/** what stands on a cell of a room: a rack (machines go inside), an air conditioner, a UPS */
export type FacilityKind = 'rack' | 'cooling' | 'ups';
/** hosting tiers above the shared hosting: rented dedicated servers, a rack rented in a host's datacenter, a server room
 *  in the office, the company's own datacenter (the cloud has no site: see Product.host) */
export type SiteKind = 'dedicated' | 'colo' | 'room' | 'dc';
/** upgrades of a machine: memory, disks, processor */
export type UpgradeKind = 'ram' | 'disk' | 'cpu';

/** an intervention on a machine (installation, upgrade, repair): the machine is out of service until it is done */
export interface MachineJob {
  kind: 'install' | 'repair' | UpgradeKind;
  /** maintenance work points left (developers, system administrators, or the host's technician) */
  left: number;
}

export interface Machine {
  id: Id;
  /** MachineDef id (data/machines.ts) */
  model: Id;
  siteId: Id;
  /** the rack (SiteCell id) it stands in; null on a dedicated site (the host's racks) */
  rackId: Id | null;
  /** the product it serves only, null = shared by every product of the site (automatic split) */
  productId: Id | null;
  boughtDay: number;
  /** rented by the month (dedicated servers) instead of bought */
  rented: boolean;
  /** upgrade levels done (0 to MAX_UPGRADE each) */
  upgrades: Partial<Record<UpgradeKind, number>>;
  /** out of order since a failure, waiting for a repair */
  broken?: boolean;
  /** the failure cut a product off: the repair happens when its server incidents are solved */
  incident?: boolean;
  job?: MachineJob;
}

/** something standing on a cell of a room's grid */
export interface SiteCell {
  id: Id;
  x: number;
  y: number;
  kind: FacilityKind;
  /** FacilityDef id */
  model: Id;
  boughtDay: number;
  /** rented with the site (a colocation rack) */
  rented?: boolean;
}

export interface InfraSite {
  id: Id;
  kind: SiteKind;
  /** grid size (columns × rows); dedicated sites have no grid */
  cols: number;
  rows: number;
  cells: SiteCell[];
  /** first day it can be used (the works of a room or a datacenter take some days) */
  openedDay: number;
  /** room: the office it was built in (it follows the company when it moves) */
  office?: Id;
  /** expansions done (works), each adds a row and some electrical power */
  expansions: number;
  /** expansion works under way: the new row is ready on this day */
  worksDay?: number;
  /** hottest rack, heat / cooling (above 1: failures climb) — refreshed every hour */
  heat?: number;
  /** electrical draw / capacity — refreshed every hour */
  power?: number;
}

/** a product moving to another host: work points left (developers, system administrators) */
export interface InfraMove {
  productId: Id;
  /** site id, 'cloud', or null for its hosting offer */
  to: Id | null;
  left: number;
}

export interface InfraState {
  sites: InfraSite[];
  machines: Machine[];
  /** product moves under way */
  moves: InfraMove[];
  /** routine maintenance due, work points (grows each day with the machines, falls with the work on « Infrastructure ») */
  care: number;
  /** running month: failures, power cuts, overheating hours */
  month?: { failures: number; cuts: number; hot: number };
  /** memory of the notices already sent (key -> day) */
  alerts?: Record<string, number>;
}

/** the product's state on its host, refreshed every hour by the infra system (absent on the hosting offers) */
export interface HostState {
  /** demand / capacity of the bottleneck role (what Product.load shows) */
  load: number;
  /** multiplier on the chance of a server incident (reliability of the tier, redundancy) */
  risk: number;
}
