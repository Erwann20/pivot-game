// What the automatic player does with a company that makes money (ambition/projects.ts and payouts.ts): once a month
// it keeps nine months of costs aside, then spends the rest like a player who reads the « Grands projets » screen.
// - aggressive: television when its products still grow, every technology bet as soon as it opens, the patent bank,
//   lobbying once the regulators may look, the sponsoring and the headquarters when the cash overflows, buybacks;
// - prudent: the technology bets once they are safer (a year after they open), the patent bank, a television campaign
//   when the cash is large, dividends twice a year.
// Both place what is left, and take it back when the cash runs low.
import type { Command } from '../core/commands';
import type { GameData, GameState } from '../core/types';
import { dayToDate, yearOf } from '../core/util';
import { dispatch } from '../game';
import { monthlyCosts } from '../systems/finance';
import { ambitionOf, antitrustRisk, otherShares, payoutRefusal, projectsView, spareCash, treasuryOf } from '../systems/ambition';

export type CorporateTemper = 'prudent' | 'aggressive';

function run(s: GameState, cmd: Command, data: GameData, log?: string[]) {
  const r = dispatch(s, cmd, data);
  if (r.ok && log) log.push(cmd.type === 'finance/startProject' ? `projet:${cmd.projectId}` : cmd.type === 'finance/payout' ? `${cmd.kind}` : cmd.type);
  return r;
}

/** once a month (on the 2nd): projects, payouts and placed money; `log` collects what was done */
export function corporateBotDay(s: GameState, data: GameData, temper: CorporateTemper, log?: string[]): void {
  // the early game (2000-2002) is measured as it was: the company's money is managed from 2003 on
  if (s.status !== 'playing' || dayToDate(s.clock.day).getUTCDate() !== 2 || yearOf(s.clock.day) < 2003) return;
  const a = ambitionOf(s);
  const costs = monthlyCosts(s, data);
  const t = treasuryOf(a);
  // short of cash: the placed money comes back first
  if (s.company.cash < costs * 4 && t.placed > 0 && !t.pending) run(s, { type: 'finance/withdrawCash', amount: Math.min(t.placed, costs * 6) }, data, log);
  const free = () => s.company.cash - costs * 9;
  const y = yearOf(s.clock.day);
  const growing = s.products.some((p) => p.stage === 'live' && (p.gain ?? 0) > p.users * 0.0005);
  const views = projectsView(s, data, a).filter((v) => !v.reason);
  const want = (id: string): boolean => {
    const v = views.find((x) => x.def.id === id);
    if (!v) return false;
    const need = v.cost * 1.5 + v.monthly * 12;
    if (free() < need) return false;
    const def = v.def;
    if (def.kind === 'bet') return temper === 'aggressive' || y >= (def.from ?? 0) + 1;
    if (id === 'patents') return temper === 'aggressive' || (s.crises?.list ?? []).some((c) => c.defId === 'patent');
    if (id === 'brand-tv') return temper === 'aggressive' ? s.products.some((p) => p.stage === 'live' && (p.gain ?? 0) > 0) : growing && free() > need * 3;
    if (id === 'lobby') return temper === 'aggressive' && !!antitrustRisk(s);
    if (id === 'brand-sport' || id === 'brand-superbowl') return temper === 'aggressive' && growing && free() > need * 3;
    if (id === 'hq') return free() > need * 2.5;
    if (id === 'lab') return temper === 'aggressive' && free() > need * 2;
    return false;
  };
  for (const v of views) if (want(v.def.id)) run(s, { type: 'finance/startProject', projectId: v.def.id }, data, log);
  // money to the shareholders
  const spare = spareCash(s, data);
  if (temper === 'prudent' && spare > costs * 6) {
    const amount = Math.round(spare * 0.3);
    if (!payoutRefusal(s, data, a, 'dividend', amount)) run(s, { type: 'finance/payout', kind: 'dividend', amount }, data, log);
  }
  if (temper === 'aggressive' && otherShares(s) > 0 && spare > costs * 12 && dayToDate(s.clock.day).getUTCMonth() === 0) {
    const amount = Math.round(spare * 0.2);
    if (!payoutRefusal(s, data, a, 'buyback', amount)) run(s, { type: 'finance/payout', kind: 'buyback', amount }, data, log);
  }
  // what is left beyond a year of costs is placed
  const extra = s.company.cash - costs * 12;
  if (extra > Math.max(100_000, costs * 3)) run(s, { type: 'finance/placeCash', amount: Math.round(extra * 0.7) }, data, log);
}
