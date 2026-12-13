// The serial entrepreneur: the companies the founder sold, what a good exit does for the next one (investors trust him
// more), and the non-compete clause that keeps him off the markets of a company he sold for a while.
// A leaf module (core imports only): the finance system (angels) and the products system (creation) read it.
import type { CareerState, NonCompete } from '../../core/ambitionTypes';
import type { GameState, Id } from '../../core/types';
import { clamp, formatDay } from '../../core/util';

/** days the buyer of a company keeps its former founder off its markets */
export const NON_COMPETE_DAYS = 730;
/** most the track record adds to the investors' interest and valuations (0.3 = +30 %) */
export const SERIAL_MAX = 0.3;

/** the career state, created when missing (older saves) */
export function careerOf(s: GameState): CareerState {
  return (s.career ??= { exits: [], nonCompete: [] });
}

/** the career to show (read only, defaults when absent) */
export function readCareer(s: GameState): CareerState {
  return s.career ?? { exits: [], nonCompete: [] };
}

/** what the track record adds to how angels and funds see the founder (0..SERIAL_MAX): each company sold counts, the
 *  bigger the price the more (250 k€: a little, 250 M€: the most); a sale imposed by the board counts half */
export function serialBonus(s: GameState): number {
  let b = 0;
  for (const x of readCareer(s).exits) {
    const size = clamp(Math.log10(Math.max(1, x.price) / 250_000) / 3, 0, 1);
    b += (0.04 + 0.12 * size) * (x.reason === 'ousted' ? 0.5 : 1);
  }
  return Math.min(SERIAL_MAX, b);
}

/** the non-compete clause that closes a market to the founder today, or undefined */
export function nonCompeteOn(s: GameState, typeId: Id): NonCompete | undefined {
  return readCareer(s).nonCompete.find((n) => n.untilDay > s.clock.day && n.typeIds.includes(typeId));
}

/** one sentence on a clause that closes a market */
export function nonCompeteText(market: string, n: NonCompete): string {
  return `Clause de non-concurrence : en vendant ${n.company}, tu as promis de ne pas revenir sur le marché « ${market} » avant le ${formatDay(n.untilDay)}.`;
}

/** the clauses still running today */
export function activeNonCompete(s: GameState): NonCompete[] {
  return readCareer(s).nonCompete.filter((n) => n.untilDay > s.clock.day);
}
