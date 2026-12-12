// The infrastructure catalogue: machines of each era (invented model names, no real brand), room equipment (racks,
// air conditioning, UPS), hosting tiers (sites), electricity and cloud prices. Read by systems/infra.
//
// Units: a machine's power is in « thousands of users of the year 2000 » for its role (a 2000 web server handles about
// 15 000 users of a PHP + MySQL site). Users ask more of the machines every year (heavier pages, photos, videos), see
// ERA_DEMAND in systems/infra/rules.ts. Prices in € of the year of the machine; watts of electrical draw (all of it
// becomes heat).
import type { FacilityKind, MachineRole, SiteKind } from '../core/infraTypes';
import type { Curve } from '../core/types';

export interface MachineDef {
  id: string;
  name: string;
  role: MachineRole;
  /** era (1 to 5) */
  gen: number;
  fromYear: number;
  /** no longer sold after this year (the machines already bought keep working) */
  toYear?: number;
  /** thousands of users (year-2000 demand) it handles in its role */
  power: number;
  /** purchase price, € */
  price: number;
  /** monthly rent on a dedicated site, € */
  rent: number;
  /** monthly fee on top of the purchase (network links: the bandwidth bought from an operator), € */
  fee?: number;
  watts: number;
  /** rack slots it takes (a rack has 8 or 12) */
  slots: number;
  blurb: string;
}

export interface FacilityDef {
  id: string;
  name: string;
  kind: FacilityKind;
  fromYear: number;
  toYear?: number;
  price: number;
  /** rack: slots for machines */
  slots?: number;
  /** cooling: heat removed, kW; ups: power it can carry through a cut, kW */
  kw?: number;
  /** electrical draw of the equipment itself (air conditioning eats power), watts */
  watts: number;
  blurb: string;
}

export interface SiteDef {
  kind: SiteKind;
  name: string;
  short: string;
  blurb: string;
  fromYear: number;
  /** one-off cost to open it (contract, works, building), € */
  openCost: number;
  /** days before it can be used (building works) */
  openDays: number;
  /** fixed monthly cost (site upkeep: guards, building), € */
  monthly: number;
  /** failure multiplier of the machines there (host's care, dust, power quality) */
  failure: number;
  /** multiplier on the products' server incidents */
  incidents: number;
  /** routine maintenance per machine and per month, work points */
  care: number;
  /** the host repairs the hardware itself (rented machines) */
  hostRepairs: boolean;
  /** electricity price multiplier (a datacenter buys in bulk); 0 = included in the rent */
  power: number;
  /** most machines (dedicated) or racks (colocation) */
  max?: number;
  /** what the expansion works cost per new cell, € */
  expandCost?: number;
  /** most expansions */
  maxExpansions?: number;
  /** bandwidth included, thousands of users (per rack on a colocation, per site elsewhere) */
  bandwidth: number;
  /** heat removed without any air conditioning, kW */
  passiveCooling: number;
  /** chance per day of a cut on the electrical grid (the UPS carries the machines through) */
  gridCuts: number;
}

/** model names of each era */
const SERIES = ['Tempo', 'Vega', 'Orion', 'Lyra', 'Nova'];
/** era: from, to (sale stops), power multiplier, price multiplier, power-draw multiplier */
const GENS: [number, number | undefined, number, number, number][] = [
  [2000, 2005, 1, 1, 1],
  [2003, 2010, 2.4, 1.05, 1.15],
  [2007, 2015, 6, 1.15, 1.25],
  [2012, 2021, 15, 1.25, 1.3],
  [2018, undefined, 35, 1.35, 1.35],
];
/** base machines of the first era (cache machines only from 2003: memory caches spread then) */
const BASE: Record<MachineRole, { name: string; power: number; price: number; rent: number; watts: number; slots: number; fee?: number; from?: number; blurb: string }> = {
  web: { name: 'Serveur web', power: 25, price: 2600, rent: 110, watts: 220, slots: 1, blurb: 'Il affiche les pages et fait tourner le code du produit.' },
  db: { name: 'Serveur de base', power: 40, price: 4800, rent: 160, watts: 380, slots: 2, blurb: 'Il garde les données : comptes, annonces, messages. Sans lui, le serveur web fait tout.' },
  storage: { name: 'Stockage', power: 70, price: 3600, rent: 120, watts: 300, slots: 2, blurb: 'Des disques pour les photos et les fichiers des utilisateurs. Sans lui, le serveur web les garde.' },
  cache: { name: 'Cache mémoire', power: 50, price: 2000, rent: 80, watts: 160, slots: 1, from: 2003, blurb: 'Garde en mémoire ce qu’on demande souvent : soulage la base et les serveurs web.' },
  net: { name: 'Lien réseau', power: 40, price: 900, rent: 0, fee: 120, watts: 60, slots: 1, blurb: 'Un routeur et un abonnement de bande passante chez un opérateur.' },
};
const ROLES: MachineRole[] = ['web', 'db', 'storage', 'cache', 'net'];

export const MACHINES: MachineDef[] = GENS.flatMap(([from, to, power, price, watts], i) =>
  ROLES.flatMap((role) => {
    const b = BASE[role];
    const fromYear = Math.max(from, b.from ?? 0);
    if (to !== undefined && fromYear >= to) return [];
    return [{
      id: `${role}-${i + 1}`,
      name: `${b.name} ${SERIES[i]}`,
      role,
      gen: i + 1,
      fromYear,
      toYear: to,
      power: b.power * power,
      price: Math.round((b.price * price) / 100) * 100,
      rent: Math.round((b.rent * price) / 10) * 10,
      fee: b.fee,
      watts: Math.round(b.watts * watts),
      slots: b.slots,
      blurb: b.blurb,
    }];
  }),
);

export const FACILITIES: FacilityDef[] = [
  { id: 'rack-1', name: 'Baie 42U', kind: 'rack', fromYear: 2000, price: 1200, slots: 8, watts: 0, blurb: 'Une armoire où l’on visse les serveurs les uns sur les autres.' },
  { id: 'rack-2', name: 'Baie haute densité', kind: 'rack', fromYear: 2010, price: 2400, slots: 12, watts: 0, blurb: 'Plus d’emplacements dans le même espace, mais plus de chaleur au même endroit.' },
  { id: 'cooling-1', name: 'Climatiseur mural', kind: 'cooling', fromYear: 2000, toYear: 2012, price: 3500, kw: 4, watts: 1300, blurb: 'Refroidit les baies à deux cases autour de lui. Il consomme lui-même beaucoup.' },
  { id: 'cooling-2', name: 'Armoire de climatisation', kind: 'cooling', fromYear: 2005, price: 9000, kw: 14, watts: 3600, blurb: 'Une grosse armoire de froid pour une vraie salle serveur.' },
  { id: 'cooling-3', name: 'Refroidissement en rangée', kind: 'cooling', fromYear: 2013, price: 18000, kw: 40, watts: 6000, blurb: 'Le froid soufflé au plus près des baies : bien plus efficace.' },
  { id: 'ups-1', name: 'Onduleur 5 kVA', kind: 'ups', fromYear: 2000, price: 2200, kw: 5, watts: 120, blurb: 'Des batteries qui tiennent les machines pendant une coupure et lissent les pointes.' },
  { id: 'ups-2', name: 'Onduleur 20 kVA', kind: 'ups', fromYear: 2005, price: 7000, kw: 20, watts: 300, blurb: 'Un onduleur de salle, pour plusieurs baies.' },
  { id: 'ups-3', name: 'Onduleur modulaire 80 kVA', kind: 'ups', fromYear: 2012, price: 22000, kw: 80, watts: 700, blurb: 'Des modules qu’on ajoute à mesure que la salle grandit.' },
];

export const SITES: SiteDef[] = [
  {
    kind: 'dedicated', name: 'Serveurs dédiés loués', short: 'Dédiés loués', fromYear: 2000,
    blurb: 'Tu loues des machines entières chez un hébergeur, au mois. Rien à acheter, le matériel est réparé par l’hébergeur. Simple, mais cher.',
    openCost: 300, openDays: 0, monthly: 0, failure: 0.6, incidents: 0.85, care: 0, hostRepairs: true, power: 0, max: 12, bandwidth: Infinity, passiveCooling: Infinity, gridCuts: 0,
  },
  {
    kind: 'colo', name: 'Baie chez un hébergeur', short: 'Baie louée', fromYear: 2000,
    blurb: 'Tu loues des baies dans le centre de données d’un hébergeur et tu y mets tes propres machines. Froid, courant et sécurité fournis ; le matériel est à toi, son entretien aussi.',
    openCost: 1500, openDays: 0, monthly: 0, failure: 0.8, incidents: 0.85, care: 1, hostRepairs: false, power: 0, max: 20, bandwidth: 10, passiveCooling: Infinity, gridCuts: 0,
  },
  {
    kind: 'room', name: 'Salle serveur dans tes locaux', short: 'Salle serveur', fromYear: 2000,
    blurb: 'Une pièce de tes locaux avec tes baies, ta climatisation et ton onduleur. Le moins cher par utilisateur, mais tout est à toi : la chaleur, le courant, les pannes.',
    openCost: 0, openDays: 7, monthly: 0, failure: 1.15, incidents: 1, care: 1.5, hostRepairs: false, power: 1, expandCost: 1500, maxExpansions: 2, bandwidth: 4, passiveCooling: 0, gridCuts: 0.004,
  },
  {
    kind: 'dc', name: 'Datacenter à toi', short: 'Datacenter', fromYear: 2000,
    blurb: 'Un bâtiment entier pour tes machines : énorme investissement et des mois de travaux, puis le coût par utilisateur le plus bas et l’électricité au prix de gros.',
    openCost: 250000, openDays: 90, monthly: 3000, failure: 0.75, incidents: 0.8, care: 1, hostRepairs: false, power: 0.7, expandCost: 6000, maxExpansions: 12, bandwidth: 0, passiveCooling: 0, gridCuts: 0.0015,
  },
];

/** server room size by office (OfficeDef id): grid, electrical power (kW), heat removed by the walls (kW), works to open it */
export const ROOM_BY_OFFICE: Record<string, { cols: number; rows: number; kw: number; passive: number; cost: number }> = {
  garage: { cols: 2, rows: 1, kw: 3, passive: 0.6, cost: 1500 },
  incubator: { cols: 2, rows: 2, kw: 4, passive: 0.6, cost: 3000 },
  'small-office': { cols: 3, rows: 2, kw: 7, passive: 0.8, cost: 5000 },
  floor: { cols: 4, rows: 3, kw: 16, passive: 1, cost: 9000 },
  building: { cols: 5, rows: 4, kw: 32, passive: 1.5, cost: 16000 },
};
/** the datacenter: grid and power */
export const DC_GRID = { cols: 8, rows: 4, kw: 220 };
/** colocation: the racks rented, € per month each, power included per rack (kW), price of each extra kW a month */
export const COLO_RACK = { rent: 400, kw: 3.5, extraKw: 160 };
/** electrical power added by each expansion (share of the base) */
export const EXPANSION_POWER = 0.4;
/** days of works for an expansion */
export const EXPANSION_DAYS = 10;

/** electricity, € per kWh, by year */
export const ELECTRICITY: Curve = [[2000, 0.085], [2008, 0.11], [2015, 0.15], [2022, 0.2], [2026, 0.21]];
/** the cloud: from this year (with the public cloud technology); a role costs this many times what the same power
 *  costs rented on dedicated servers of the day (bandwidth: the network links' fee) — elastic, but dear at scale */
export const CLOUD = {
  fromYear: 2006.7,
  markup: 2.2,
};

/** upgrades: share of the machine's price, work points of the intervention, power gained by role (per level) */
export const UPGRADES: Record<'ram' | 'disk' | 'cpu', { name: string; price: number; work: number; gain: Partial<Record<MachineRole, number>>; watts: number }> = {
  ram: { name: 'Mémoire', price: 0.12, work: 3, gain: { web: 0.15, db: 0.3, cache: 0.45, storage: 0.05, net: 0.05 }, watts: 0.03 },
  disk: { name: 'Disques', price: 0.18, work: 4, gain: { web: 0.05, db: 0.2, cache: 0, storage: 0.45, net: 0 }, watts: 0.05 },
  cpu: { name: 'Processeur', price: 0.3, work: 6, gain: { web: 0.35, db: 0.2, cache: 0.1, storage: 0.05, net: 0.25 }, watts: 0.15 },
};
/** upgrade levels per kind and machine */
export const MAX_UPGRADE = 2;

export const ROLE_NAMES: Record<MachineRole, string> = { web: 'Web', db: 'Base de données', storage: 'Stockage', cache: 'Cache', net: 'Bande passante' };
