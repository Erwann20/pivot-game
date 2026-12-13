// Way of life: home, car, pleasures, trips. Rules:
// - the default flat costs nothing more (the game's balance without spending is unchanged);
// - a better home, a car or a pleasure costs every month (taken from the personal money on the 1st); what is bought is
//   counted in the fortune (the home follows real estate prices, the car loses value, a pleasure gains or loses value
//   each year and is sold back with fees);
// - effects on the founder: energy recovered each night (home, some pleasures), morale (home, car, pleasures, a recent
//   trip), status that slowly raises the reputation. Pleasures add up with diminishing returns and a cap, so owning
//   everything is not much stronger than the best villa;
// - overdoing it is criticised: a way of life above 8 % of the fortune a year, or a flashy one while the company is
//   short of cash, costs reputation (and the team's morale in the second case), with a news item once a year;
// - a founder who cannot pay sells his car, then his pleasures, then leaves his home for the default flat.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState, Person } from '../../core/types';
import type { OwnedLuxury, WealthState } from '../../core/wealthTypes';
import { clamp, formatMoney, yearOf } from '../../core/util';
import { fortune, runwayMonths } from '../finance/selectors';
import { DEFAULT_HOME, eraPrice, lifestyleDef, type LifestyleDef } from './data';
import { assetTrend } from './value';

/** share of the price of a home lost in fees when buying, and when selling */
export const HOME_BUY_FEE = 0.07;
export const HOME_SELL_FEE = 0.03;
/** a yearly way of life above this share of the fortune is criticised */
export const EXCESS_SHARE = 0.08;
/** days a trip's morale lasts */
export const TRIP_GLOW_DAYS = 45;
/** share of a pleasure's value lost in fees when selling it back (dealers, auction houses) */
export const LUXURY_SELL_FEE = 0.1;
/** caps of what the pleasures add together: status, morale, energy each night */
export const LUXURY_CAP = { status: 12, morale: 8, energy: 0.6 };

/** the best value counts fully, the others for a share of theirs, the whole capped */
function stacked(values: number[], rest: number, cap: number): number {
  if (!values.length) return 0;
  const v = [...values].sort((a, b) => b - a);
  return Math.min(cap, v[0] + rest * v.slice(1).reduce((a, x) => a + x, 0));
}

/** the definitions of the pleasures owned */
function ownedLuxuries(w: WealthState): LifestyleDef[] {
  return (w.luxuries ?? []).map((x) => lifestyleDef(x.id)).filter((d): d is LifestyleDef => !!d);
}

/** what the pleasures owned add: status, morale and energy each night (diminishing returns, capped) */
export function luxuryEffects(w: WealthState): { status: number; morale: number; energy: number } {
  const defs = ownedLuxuries(w);
  return {
    status: stacked(defs.map((d) => d.status), 0.25, LUXURY_CAP.status),
    morale: stacked(defs.map((d) => d.morale), 0.3, LUXURY_CAP.morale),
    energy: Math.min(LUXURY_CAP.energy, defs.reduce((a, d) => a + d.energy, 0)),
  };
}

export function founderOf(s: GameState): Person | undefined {
  return s.people.find((p) => p.founder);
}

/** the definitions available in this era */
export function lifestyleOpen(def: LifestyleDef, day: number): boolean {
  const y = yearOf(day);
  return y >= def.fromYear && (def.toYear === undefined || y < def.toYear);
}

/** monthly cost of the home, the car and the pleasures today, € */
export function lifestyleCost(w: WealthState, day: number): number {
  const luxury = ownedLuxuries(w).reduce((a, d) => a + eraPrice(d.monthly, day), 0);
  return eraPrice(lifestyleDef(w.home)?.monthly ?? 0, day) + eraPrice(lifestyleDef(w.car)?.monthly ?? 0, day) + luxury;
}

/** how recent the last trip is: 1 the day it was taken, 0 after its glow */
function tripGlow(w: WealthState, day: number): { def: LifestyleDef; k: number } | null {
  const def = lifestyleDef(w.trip?.id);
  if (!def || !w.trip) return null;
  const k = Math.max(0, 1 - (day - w.trip.day) / TRIP_GLOW_DAYS);
  return k > 0 ? { def, k } : null;
}

/** social status of the founder: home, car, pleasures and a recent trip */
export function lifestyleStatus(w: WealthState, day: number): number {
  const trip = lifestyleDef(w.trip?.id);
  const recent = trip && w.trip && day - w.trip.day < 180 ? trip.status : 0;
  return (lifestyleDef(w.home)?.status ?? 0) + (lifestyleDef(w.car)?.status ?? 0) + luxuryEffects(w).status + recent;
}

/** morale points of the way of life (negative when the founder can no longer pay for it) */
export function moraleOf(s: GameState, w: WealthState): number {
  const day = s.clock.day;
  let v = (lifestyleDef(w.home)?.morale ?? 0) + (lifestyleDef(w.car)?.morale ?? 0) + luxuryEffects(w).morale;
  const glow = tripGlow(w, day);
  if (glow) v += glow.def.morale * glow.k;
  const cost = lifestyleCost(w, day);
  if (cost > 0 && s.founder.cash < 2 * cost) v -= 6;
  return clamp(v, -10, 18);
}

export function energyOf(w: WealthState): number {
  return (lifestyleDef(w.home)?.energy ?? 0) + luxuryEffects(w).energy;
}

/** why the way of life is criticised today, or null */
export function criticism(s: GameState, data: GameData, w: WealthState): 'excess' | 'flashy' | null {
  const day = s.clock.day;
  const status = lifestyleStatus(w, day);
  const cost = lifestyleCost(w, day);
  if (status >= 8 && s.status === 'playing' && s.people.length > 1 && (s.company.cash < 0 || runwayMonths(s, data) < 2)) return 'flashy';
  if (status >= 4 && cost * 12 > EXCESS_SHARE * Math.max(1, fortune(s, data))) return 'excess';
  return null;
}

/** sells the home bought (back to the default flat); returns the € received */
function sellHome(w: WealthState): number {
  const got = Math.round(w.homeValue * (1 - HOME_SELL_FEE));
  w.homeValue = 0;
  w.home = DEFAULT_HOME;
  return got;
}

function sellCar(w: WealthState): number {
  const got = Math.round(w.carValue);
  w.carValue = 0;
  w.car = null;
  return got;
}

/** sells a pleasure owned; returns the € received */
function sellOne(w: WealthState, item: OwnedLuxury): number {
  w.luxuries = w.luxuries.filter((x) => x !== item);
  return Math.round(item.value * (1 - LUXURY_SELL_FEE));
}

/** cash needed to move to this home (price and fees, minus the sale of the current home) */
export function homeMoveCost(w: WealthState, def: LifestyleDef, day: number): number {
  const price = eraPrice(def.price, day) * (1 + HOME_BUY_FEE);
  return Math.round(price - w.homeValue * (1 - HOME_SELL_FEE));
}

export function setHome(s: GameState, ctx: Ctx, w: WealthState, id: string): string | null {
  const def = lifestyleDef(id);
  const day = s.clock.day;
  if (!def || def.kind !== 'home') return 'Ce logement n’existe pas.';
  if (!lifestyleOpen(def, day)) return `${def.name} : pas avant ${def.fromYear}.`;
  if (w.home === id) return 'Tu y habites déjà.';
  const need = homeMoveCost(w, def, day);
  if (need > s.founder.cash) return `Il te faut ${formatMoney(need)} d’argent perso pour ce logement (tu as ${formatMoney(s.founder.cash)}).`;
  const sold = w.homeValue > 0 ? sellHome(w) : 0;
  const price = eraPrice(def.price, day);
  s.founder.cash += sold - Math.round(price * (1 + HOME_BUY_FEE));
  w.home = id;
  w.homeValue = price;
  ctx.log(price > 0 ? `Tu achètes : ${def.name.toLowerCase()} (${formatMoney(price)})` : `Tu emménages : ${def.name.toLowerCase()}`, 'money');
  return null;
}

export function setCar(s: GameState, ctx: Ctx, w: WealthState, id: string | null): string | null {
  const day = s.clock.day;
  if (id === null) {
    if (!w.car) return 'Tu n’as pas de voiture.';
    const name = lifestyleDef(w.car)?.name ?? 'Ta voiture';
    const got = sellCar(w);
    s.founder.cash += got;
    ctx.log(`${name} revendue ${formatMoney(got)}`, 'money');
    return null;
  }
  const def = lifestyleDef(id);
  if (!def || def.kind !== 'car') return 'Cette voiture n’existe pas.';
  if (!lifestyleOpen(def, day)) return `${def.name} : pas avant ${def.fromYear}.`;
  if (w.car === id) return 'Tu la conduis déjà.';
  const price = eraPrice(def.price, day);
  if (price > s.founder.cash + w.carValue) return `Il te faut ${formatMoney(price)} (revente de ta voiture comprise, tu as ${formatMoney(s.founder.cash + w.carValue)}).`;
  s.founder.cash += sellCar(w) - price;
  w.car = id;
  w.carValue = price;
  ctx.log(`Tu achètes : ${def.name.toLowerCase()} (${formatMoney(price)})`, 'money');
  return null;
}

export function buyLuxury(s: GameState, ctx: Ctx, w: WealthState, id: string): string | null {
  const def = lifestyleDef(id);
  const day = s.clock.day;
  if (!def || def.kind !== 'luxury') return 'Cet objet n’existe pas.';
  if (!lifestyleOpen(def, day)) return def.toYear !== undefined && yearOf(day) >= def.toYear ? `${def.name} : plus en vente.` : `${def.name} : pas avant ${def.fromYear}.`;
  if (w.luxuries.some((x) => x.id === id)) return 'Tu l’as déjà.';
  const price = eraPrice(def.price, day);
  if (price > s.founder.cash) return `Il te faut ${formatMoney(price)} d’argent perso (tu as ${formatMoney(s.founder.cash)}).`;
  s.founder.cash -= price;
  w.luxuries.push({ id, value: price, day });
  ctx.log(`Tu t’offres : ${def.name.toLowerCase()} (${formatMoney(price)})`, 'money');
  return null;
}

export function sellLuxury(s: GameState, ctx: Ctx, w: WealthState, id: string): string | null {
  const item = w.luxuries.find((x) => x.id === id);
  if (!item) return 'Tu ne l’as pas.';
  const got = sellOne(w, item);
  s.founder.cash += got;
  ctx.log(`${lifestyleDef(id)?.name ?? 'Objet'} revendu ${formatMoney(got)}`, 'money');
  return null;
}

/** share of a trip's effect: full once its cooldown has passed since the last trip */
export function tripStrength(w: WealthState, def: LifestyleDef, day: number): number {
  if (!w.trip) return 1;
  return clamp((day - w.trip.day) / (def.cooldown ?? 30), 0.2, 1);
}

export function takeTrip(s: GameState, ctx: Ctx, w: WealthState, id: string): string | null {
  const def = lifestyleDef(id);
  const day = s.clock.day;
  if (!def || def.kind !== 'trip') return 'Ce voyage n’existe pas.';
  if (!lifestyleOpen(def, day)) return `${def.name} : pas avant ${def.fromYear}.`;
  if (w.trip && day - w.trip.day < 7) return 'Tu rentres à peine : attends au moins une semaine.';
  const price = eraPrice(def.price, day);
  if (price > s.founder.cash) return `Ce voyage coûte ${formatMoney(price)} : tu as ${formatMoney(s.founder.cash)}.`;
  const k = tripStrength(w, def, day);
  s.founder.cash -= price;
  w.month.spent += price;
  w.trip = { id, day };
  const f = founderOf(s);
  if (f) {
    f.energy = clamp(f.energy + def.energy * k, 0, 100);
    f.morale = clamp(f.morale + def.morale * k * 0.5, 0, 100);
  }
  ctx.log(`${def.name} (${formatMoney(price)})`, 'money');
  return null;
}

/** the 1st of the month: the way of life is paid, the car loses value, the home follows the prices, status and criticism */
export function lifestyleMonth(s: GameState, ctx: Ctx, w: WealthState): void {
  const day = s.clock.day;
  // values: the car depreciates, the home follows real estate prices
  const car = lifestyleDef(w.car);
  if (car && w.carValue > 0) w.carValue = Math.max(0, w.carValue * (1 - (car.depreciation ?? 0.15) / 12));
  for (const x of w.luxuries) x.value = Math.max(0, x.value * (1 - (lifestyleDef(x.id)?.depreciation ?? 0) / 12));
  if (w.homeValue > 0) {
    const before = assetTrend(w, 'realestate', day - 30);
    if (before > 0) w.homeValue *= assetTrend(w, 'realestate', day) / before;
  }
  // paying for it
  let cost = lifestyleCost(w, day);
  if (cost > 0 && s.founder.cash < cost) {
    const lost: string[] = [];
    if (w.car && s.founder.cash < cost) {
      lost.push(`ta voiture (${formatMoney(w.carValue)})`);
      s.founder.cash += sellCar(w);
    }
    // then the pleasures, the dearest to keep first
    const dear = [...w.luxuries].sort((a, b) => (lifestyleDef(b.id)?.monthly ?? 0) - (lifestyleDef(a.id)?.monthly ?? 0));
    for (const x of dear) {
      if (s.founder.cash >= lifestyleCost(w, day)) break;
      lost.push(`${lifestyleDef(x.id)?.name.toLowerCase() ?? 'un objet'} (${formatMoney(x.value * (1 - LUXURY_SELL_FEE))})`);
      s.founder.cash += sellOne(w, x);
    }
    cost = lifestyleCost(w, day);
    if (w.home !== DEFAULT_HOME && s.founder.cash < cost) {
      lost.push(w.homeValue > 0 ? `ton logement (${formatMoney(w.homeValue * (1 - HOME_SELL_FEE))})` : 'ton logement en location');
      s.founder.cash += sellHome(w);
    }
    cost = lifestyleCost(w, day);
    if (lost.length) {
      ctx.notify(`Ton argent perso ne suffit plus à ton train de vie : tu vends ${lost.join(' et ')}.`, 'money', { tab: 'moi', id: 'lifestyle' });
      ctx.log(`Train de vie réduit faute d’argent : ${lost.join(', ')}`, 'money');
    }
  }
  if (cost > 0) {
    const paid = Math.min(cost, Math.max(0, s.founder.cash));
    s.founder.cash -= paid;
    w.month.spent += paid;
  }
  // status raises the reputation slowly; criticism lowers it
  const why = criticism(s, ctx.data, w);
  const status = lifestyleStatus(w, day);
  if (why) {
    s.founder.reputation = Math.max(0, s.founder.reputation - 1.5);
    const key = `critic:${why}`;
    if (day - (w.marks[key] ?? -9999) > 365) {
      w.marks[key] = day;
      const name = s.founder.name;
      if (why === 'flashy') {
        for (const p of s.people) if (!p.founder) p.morale = clamp(p.morale - 4, 0, 100);
        ctx.news({ title: `Le train de vie de ${name} passe mal chez ${s.company.name}`, body: `Pendant que ${s.company.name} compte ses sous, son fondateur s’affiche dans le luxe. Des salariés s’en plaignent.`, effect: 'Ta réputation baisse et ton équipe perd le moral.', tag: 'company' });
        ctx.notify('Ton train de vie choque pendant que la société manque d’argent : réputation et moral de l’équipe en baisse.', 'money', { tab: 'moi', id: 'lifestyle' });
      } else {
        ctx.news({ title: `${name}, des dépenses qui font jaser`, body: `Les dépenses personnelles de ${name} dépassent ce que sa fortune permet, selon un magazine économique.`, effect: 'Ta réputation baisse tant que ton train de vie dépasse tes moyens.', tag: 'company' });
        ctx.notify('Ton train de vie dépasse tes moyens et on en parle : ta réputation baisse chaque mois.', 'money', { tab: 'moi', id: 'lifestyle' });
      }
    }
  } else if (status > 0) {
    const cap = Math.min(90, 35 + status * 1.6);
    if (s.founder.reputation < cap) s.founder.reputation = Math.min(cap, s.founder.reputation + status * 0.08);
  }
}
