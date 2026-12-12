// Small helpers shared by every system: seeded random numbers, calendar, curves, money.
import type { Curve, GameState } from './types';

// ——— random (mulberry32; the generator state lives in GameState.rng so a saved game replays the same) ———

export interface Rng {
  /** 0 <= x < 1 */
  next(): number;
  /** integer in [min, max] */
  int(min: number, max: number): number;
  /** float in [min, max) */
  range(min: number, max: number): number;
  chance(p: number): boolean;
  pick<T>(list: readonly T[]): T;
  /** roughly normal, mean 0, deviation 1 */
  gauss(): number;
}

export function makeRng(state: GameState): Rng {
  const next = () => {
    state.rng = (state.rng + 0x6d2b79f5) | 0;
    let t = state.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    range: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
    pick: (list) => list[Math.floor(next() * list.length)],
    gauss: () => (next() + next() + next() + next() - 2) * 1.7320508,
  };
}

// ——— calendar (day 0 = Saturday 1 January 2000) ———

const MS_DAY = 86400000;
const EPOCH = Date.UTC(2000, 0, 1);

export function dayToDate(day: number): Date {
  return new Date(EPOCH + day * MS_DAY);
}

export function dateToDay(year: number, month1: number, date: number): number {
  return Math.round((Date.UTC(year, month1 - 1, date) - EPOCH) / MS_DAY);
}

/** 0 = Sunday ... 6 = Saturday */
export function weekday(day: number): number {
  return dayToDate(day).getUTCDay();
}

export function isWeekend(day: number): boolean {
  const w = weekday(day);
  return w === 0 || w === 6;
}

/** months since January 2000 */
export function monthIndex(day: number): number {
  const d = dayToDate(day);
  return (d.getUTCFullYear() - 2000) * 12 + d.getUTCMonth();
}

export function isFirstOfMonth(day: number): boolean {
  return dayToDate(day).getUTCDate() === 1;
}

/** fractional year, 2000.0 = 1 January 2000 */
export function yearOf(day: number): number {
  const d = dayToDate(day);
  const y = d.getUTCFullYear();
  const start = Date.UTC(y, 0, 1);
  return y + (d.getTime() - start) / (Date.UTC(y + 1, 0, 1) - start);
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const DAYS_SHORT = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];

/** day of the month as written in French: « 1er », « 2 », « 31 » */
export function dayOfMonth(n: number): string {
  return n === 1 ? '1er' : String(n);
}

/** « Lun. 22 mai 2000 », « Mar. 1er août 2000 » */
export function formatDay(day: number): string {
  const d = dayToDate(day);
  return `${DAYS_SHORT[d.getUTCDay()]} ${dayOfMonth(d.getUTCDate())} ${MONTHS_SHORT[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « 22 mai 2000 » */
export function formatDate(day: number): string {
  const d = dayToDate(day);
  return `${dayOfMonth(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** « mai 2000 » from a month index */
export function formatMonth(month: number, short = false): string {
  const m = ((month % 12) + 12) % 12;
  return `${(short ? MONTHS_SHORT : MONTHS)[m]} ${2000 + Math.floor(month / 12)}`;
}

/** « 14 h 30 » */
export function formatHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
}

/** true during work hours (9 h to 18 h on weekdays) */
export function isWorkHour(s: GameState): boolean {
  return !isWeekend(s.clock.day) && s.clock.hour >= 9 && s.clock.hour < 18;
}

/** id of the founder in GameState.people and in the cap table */
export const FOUNDER_ID = 'founder';

/** « en France », « au Maroc », « aux États-Unis », « à Singapour » */
export function inCountry(c: { id: string; name: string }): string {
  if (['sg'].includes(c.id)) return `à ${c.name}`;
  if (['us', 'nl', 'ae'].includes(c.id)) return `aux ${c.name}`;
  if (['ca', 'ma', 'sn', 'br', 'mx', 'jp', 'pt', 'lu', 'gb'].includes(c.id)) return `au ${c.name}`;
  return `en ${c.name}`;
}

// ——— numbers ———

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** value of a piecewise-linear curve at x (flat beyond the ends) */
export function curveAt(curve: Curve, x: number): number {
  if (!curve.length) return 0;
  if (x <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i];
    if (x <= x1) {
      const [x0, y0] = curve[i - 1];
      return lerp(y0, y1, (x - x0) / (x1 - x0));
    }
  }
  return curve[curve.length - 1][1];
}

const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/** « 18 400 € », « 2,4 M€ », « −2 600 € » */
export function formatMoney(v: number, opts: { sign?: boolean } = {}): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : opts.sign && v > 0 ? '+' : '';
  let s: string;
  if (a >= 1e9) s = `${(a / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Md€`;
  else if (a >= 1e6) s = `${(a / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M€`;
  else s = `${nf.format(Math.round(a))} €`;
  return sign + s.replace(/ | /g, ' ');
}

/** « 12 400 » */
export function formatNumber(v: number): string {
  return nf.format(Math.round(v)).replace(/ | /g, ' ');
}
