// How the balancing bot answers the crises: a simple rule, like a careful player reading the card once.
// The answers of each crisis are listed from the most solid to the cheapest: the bot takes the first one it can pay
// without eating its cushion (two months of costs), avoiding the risky ones when it can; short of money, the cheapest. It never meets the investors of a
// good surprise (it raises money its own way, see bot.ts), except the garage's business angel when its cash runs short.
import type { GameData, GameState } from '../core/types';
import { dispatch } from '../game';
import { monthlyCosts, runwayMonths } from '../systems/finance';
import { openCrises } from '../systems/crises';

export function botCrises(s: GameState, data: GameData): void {
  for (const c of openCrises(s)) {
    const cushion = Math.max(0, s.company.cash - monthlyCosts(s, data) * 2);
    // the garage's business angel is met only when the cash runs short (the crash keeps the angels' networks shut)
    const angel = c.defId === 'g-angel' && runwayMonths(s, data) < 6;
    const options = c.responses.filter((r) => !(['investor', 'g-angel', 'g-bank'].includes(c.defId) && r.id === 'meet' && !angel));
    const affordable = options.filter((r) => r.cost <= cushion * 0.5);
    const pick = affordable.find((r) => !r.risky) ?? affordable[0] ?? [...options].sort((a, b) => a.cost - b.cost || Number(!!a.risky) - Number(!!b.risky))[0];
    if (pick) dispatch(s, { type: 'world/respond', crisisId: c.id, responseId: pick.id }, data);
  }
}

/** what the crises of a game gave, for the balance report */
export interface CrisisSummary {
  count: number;
  grave: number;
  good: number;
  expired: number;
  /** € in minus € out caused by the crises (direct, measured) */
  money: number;
  /** users won minus lost because of the crises (direct, measured) */
  users: number;
  /** crisis ids in order */
  ids: string[];
}

export function crisisSummary(s: GameState): CrisisSummary {
  const list = [...(s.crises?.list ?? [])].reverse();
  return {
    count: list.length,
    grave: list.filter((c) => c.severity === 'grave').length,
    good: list.filter((c) => c.tone === 'good').length,
    expired: list.filter((c) => c.status === 'expired').length,
    money: Math.round(list.reduce((a, c) => a + c.tally.money, 0)),
    users: Math.round(list.reduce((a, c) => a + c.tally.users, 0)),
    ids: list.map((c) => c.defId),
  };
}
