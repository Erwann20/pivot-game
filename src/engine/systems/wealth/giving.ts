// Philanthropy: gifts to good causes and the founder's foundation. Rules:
// - reputation grows with the gift compared with the fortune (diminishing returns), less for gifts close together
//   (every gift of the last 90 days divides the effect), more through a foundation; it may go beyond the reputation
//   the founder reaches by leading his company (up to 100);
// - a foundation needs a first endowment of 250 000 € (of 2000); while it has money it keeps acting (a little
//   reputation each month, 5 % of the endowment spent a year);
// - what is given leaves the fortune for good; the total given is shown next to the player in the ranking.
import type { Ctx } from '../../core/ctx';
import type { GameData, GameState } from '../../core/types';
import type { CauseId, Gift, WealthState } from '../../core/wealthTypes';
import { formatMoney } from '../../core/util';
import { fortune } from '../finance/selectors';
import { CAUSES, eraPrice, FOUNDATION_MIN, GIFT_MIN } from './data';

export const FOUNDATION_BONUS = 1.3;
/** gifts of the last days that reduce the effect of a new one */
export const GIFT_WINDOW = 90;

/** reputation points a gift would bring today */
export function giftReputation(s: GameState, data: GameData, w: WealthState, amount: number, kind: Gift['kind']): number {
  const day = s.clock.day;
  if (!(amount > 0)) return 0;
  const scale = Math.max(eraPrice(20000, day), Math.max(0, fortune(s, data)) * 0.002);
  const recent = w.gifts.filter((g) => day - g.day < GIFT_WINDOW).length;
  const pts = 6 * Math.log10(1 + amount / scale) * (kind === 'foundation' ? FOUNDATION_BONUS : 1) * Math.pow(0.6, recent);
  return Math.max(0, Math.min(pts, 100 - s.founder.reputation));
}

function record(s: GameState, ctx: Ctx, w: WealthState, amount: number, cause: CauseId, kind: Gift['kind']): number {
  const gain = giftReputation(s, ctx.data, w, amount, kind);
  s.founder.cash -= amount;
  s.founder.reputation = Math.min(100, s.founder.reputation + gain);
  w.given += amount;
  w.gifts.unshift({ day: s.clock.day, amount, cause, kind });
  if (w.gifts.length > 60) w.gifts.length = 60;
  return gain;
}

export function give(s: GameState, ctx: Ctx, w: WealthState, cause: CauseId, amount: number): string | null {
  const c = CAUSES.find((x) => x.id === cause);
  const day = s.clock.day;
  if (!c) return 'Choisis une cause.';
  const min = eraPrice(GIFT_MIN, day);
  if (!(amount >= min) || !Number.isFinite(amount)) return `Un don commence à ${formatMoney(min)}.`;
  if (amount > s.founder.cash) return `Tu n’as que ${formatMoney(s.founder.cash)} d’argent perso.`;
  const gain = record(s, ctx, w, Math.round(amount), cause, 'gift');
  ctx.log(`Don de ${formatMoney(amount)} : ${c.name.toLowerCase()} (réputation +${gain.toFixed(1).replace('.', ',')})`, 'money');
  if (amount >= eraPrice(50000, day)) ctx.news({ title: `${s.founder.name} donne ${formatMoney(amount)} pour ${c.news}`, body: `Le fondateur de ${s.company.name} fait un don remarqué.`, effect: 'Ta réputation monte.', tag: 'company' });
  return null;
}

export function giveFoundation(s: GameState, ctx: Ctx, w: WealthState, amount: number): string | null {
  const day = s.clock.day;
  const min = eraPrice(w.foundation ? GIFT_MIN : FOUNDATION_MIN, day);
  if (!(amount >= min) || !Number.isFinite(amount)) return w.foundation ? `Un versement commence à ${formatMoney(min)}.` : `Il faut au moins ${formatMoney(min)} pour créer ta fondation.`;
  if (amount > s.founder.cash) return `Tu n’as que ${formatMoney(s.founder.cash)} d’argent perso.`;
  const first = !w.foundation;
  w.foundation ??= { name: `Fondation ${s.founder.name}`, day, endowment: 0 };
  w.foundation.endowment += Math.round(amount);
  const gain = record(s, ctx, w, Math.round(amount), 'education', 'foundation');
  ctx.log(`${formatMoney(amount)} pour la ${w.foundation.name} (réputation +${gain.toFixed(1).replace('.', ',')})`, 'money');
  if (first) ctx.news({ title: `${s.founder.name} crée sa fondation`, body: `La ${w.foundation.name} est dotée de ${formatMoney(amount)} pour soutenir l’éducation, la recherche et les jeunes entrepreneurs.`, effect: 'Ta réputation monte, et ta fondation l’entretient tant qu’elle a des fonds.', tag: 'company' });
  return null;
}

/** the 1st of the month: the foundation spends a little and keeps the founder's name in the news */
export function foundationMonth(s: GameState, w: WealthState): void {
  const f = w.foundation;
  if (!f || f.endowment < 1) return;
  f.endowment = Math.round(f.endowment * (1 - 0.05 / 12));
  s.founder.reputation = Math.min(100, s.founder.reputation + 0.15);
}
