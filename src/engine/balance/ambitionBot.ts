// The automatic player's ambitions (systems/ambition): how far it wants to grow, the funds it raises, the countries it
// opens, the companies it buys, the stock market. Two temperaments:
// - aggressive: raises a round as soon as the funds listen (the hungry fund when there is one), opens countries, buys a
//   company in another market to become a group, goes public, sells some of its shares after the lock-up;
// - prudent: no fund before the scale-up, then one calm round to open a country; the specialist's course.
// Both turn down the buyout offers (they want to see how far they can go).
import type { Command } from '../core/commands';
import type { GameData, GameState, Role } from '../core/types';
import { dispatch } from '../game';
import { monthlyRevenue, runwayMonths } from '../systems/finance';
import { revenueGrowth } from '../systems/finance/selectors';
import {
  acquisitionPrice,
  acquisitionRefusal,
  ambitionOf,
  atLeast,
  countryCost,
  countryRefusal,
  ipoRefusal,
  nextStage,
  roundRange,
  roundRefusal,
  saleRefusal,
  STAGE_TEAM,
  strategyRefusal,
} from '../systems/ambition';

export type AmbitionTemper = 'prudent' | 'aggressive';

/** roles hired beyond the strategy's plan, in a loop, when the next stage asks for a bigger team */
export const GROWTH_ROLES: Role[] = ['developer', 'support', 'sales', 'marketing', 'developer', 'designer', 'support', 'developer', 'sales', 'manager'];

/** the team the bot aims for: the next stage's team plus a margin (at least `base`) */
export function ambitionTeam(s: GameState, base: number): number {
  const next = nextStage(ambitionOf(s).stage);
  return Math.max(base, next ? STAGE_TEAM[next] + 2 : base);
}

/** offices in order of size, and the bot moves up when its desks run out (the stage may refuse the bigger ones) */
const OFFICES = ['garage', 'small-office', 'floor', 'building', 'campus', 'tower'];

function run(s: GameState, cmd: Command, data: GameData, log?: string[]) {
  const r = dispatch(s, cmd, data);
  if (r.ok && log) log.push(cmd.type);
  return r;
}

/** one pass of ambitious decisions, once a day; `log` collects the decisions taken */
export function ambitionBotDay(s: GameState, data: GameData, temper: AmbitionTemper, log?: string[]): void {
  if (s.status !== 'playing') return;
  const a = ambitionOf(s);
  const revenue = monthlyRevenue(s);
  // offices: move up when the desks are nearly all taken
  const office = data.offices.find((o) => o.id === s.company.office);
  const idx = OFFICES.indexOf(s.company.office);
  if (office && s.people.length >= office.desks - 1 && idx >= 0 && idx < OFFICES.length - 1) {
    const next = data.offices.find((o) => o.id === OFFICES[idx + 1]);
    if (next && s.company.cash > next.moveCost * 3 + next.rent * 12 && runwayMonths(s, data) > 9) run(s, { type: 'team/moveOffice', officeId: next.id }, data);
  }
  // buyout offers: not now
  for (const o of a.buyouts) if (o.status === 'pending' && !o.forced) run(s, { type: 'finance/rejectBuyout', offerId: o.id }, data, log);
  // funds: aggressive at the startup stage, prudent once a scale-up (one round only)
  const rounds = a.board?.rounds ?? 0;
  const wantsRound = temper === 'aggressive' ? rounds < 3 && !a.board?.target && revenue >= 20000 : atLeast(a, 'scaleup') && rounds === 0;
  if (wantsRound && !roundRefusal(s, a)) {
    const [lo, hi] = roundRange(rounds);
    const amount = Math.round(Math.min(hi, Math.max(lo, revenue * (temper === 'aggressive' ? 24 : 12))) / 100000) * 100000;
    run(s, { type: 'finance/requestRound', amount }, data, log);
  }
  const sheets = a.sheets.filter((t) => t.status === 'pending');
  if (sheets.length) {
    // the hungry fund only while the revenue grows fast enough to triple in a year and a half
    const hungry = temper === 'aggressive' && revenueGrowth(s) >= 0.07;
    const pick = sheets.find((t) => t.style === (hungry ? 'hungry' : 'calm')) ?? sheets[0];
    run(s, { type: 'finance/acceptSheet', sheetId: pick.id }, data, log);
  }
  // course: the specialist for the prudent one, the diversified group for the aggressive one
  const course = temper === 'aggressive' ? 'diversify' : 'focus';
  if (a.strategy !== course && !strategyRefusal(s, a, course)) run(s, { type: 'finance/setStrategy', strategy: course }, data, log);
  // foreign countries: the biggest the company can afford with a year of local team in the bank
  if (atLeast(a, 'scaleup') && runwayMonths(s, data) > 12) {
    const options = data.countries.filter((c) => !countryRefusal(s, data, a, c.id)).map((c) => ({ c, cost: countryCost(s, data, c.id) }));
    const affordable = options.filter((o) => s.company.cash > o.cost.setup * 2 + o.cost.monthly * 12 && o.cost.monthly < revenue * 0.15);
    const best = affordable.sort((x, y) => y.cost.monthly - x.cost.monthly)[0];
    if (best && (temper === 'aggressive' || a.markets.length === 0)) run(s, { type: 'finance/openCountry', country: best.c.id }, data, log);
  }
  // acquisitions (aggressive): a company in another market, kept as a subsidiary, to become a group
  if (temper === 'aggressive' && atLeast(a, 'scaleup') && a.subsidiaries.length < 2) {
    const mine = new Set(s.products.filter((p) => p.stage === 'live').map((p) => p.typeId));
    const targets = s.competitors
      .filter((c) => c.alive && !mine.has(c.typeId) && c.users >= 20000 && !a.subsidiaries.some((x) => x.competitorId === c.id))
      .map((c) => ({ c, price: acquisitionPrice(s, data, c) }))
      .filter((x) => x.price < s.company.cash * 0.5 && !acquisitionRefusal(s, data, a, x.c, 'cash', 'keep'))
      .sort((x, y) => y.c.users - x.c.users);
    if (targets[0]) run(s, { type: 'finance/acquire', competitorId: targets[0].c.id, pay: 'cash', mode: 'keep' }, data, log);
  }
  // stock market (aggressive): as soon as the banks follow; then sells a tenth of its shares now and then
  if (temper === 'aggressive') {
    if (!a.ipo && !ipoRefusal(s, a)) run(s, { type: 'finance/ipo' }, data, log);
    if (a.ipo?.status === 'listed' && !saleRefusal(s, a, 0.1) && s.clock.day - (a.ipo.lastSaleDay ?? a.ipo.day) > 365) run(s, { type: 'finance/sellShares', fraction: 0.1 }, data, log);
  }
}
