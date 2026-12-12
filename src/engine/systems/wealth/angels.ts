// Business angel: fictional start-ups ask for the founder's money. Rules:
// - pitches come once the founder has some personal money (30 000 € of 2000), up to 3 at a time, for 3 to 6 weeks;
// - each start-up has a hidden quality (better deals with a better reputation); the player sees two rough signals;
// - every 8 to 20 months a stake meets an event: it fails (most often, more for a weak team and in a cold climate),
//   it raises again (its value moves with a markup, the stake is diluted) or it is sold (rarely, now and then for a
//   lot): the founder's share of the sale goes to his personal money;
// - a living stake counts in the fortune at its last round's valuation.
import type { Ctx } from '../../core/ctx';
import type { GameState } from '../../core/types';
import type { AngelPitch, AngelStake, WealthState } from '../../core/wealthTypes';
import { clamp, formatMoney, yearOf } from '../../core/util';
import { worldFactor } from '../world';
import { eraPrice, PITCH_LINES, SECTORS, STARTUP_PREFIX, STARTUP_SUFFIX } from './data';

/** personal money from which start-ups come knocking, € of 2000 */
export const PITCH_FROM = 30000;
export const MAX_PITCHES = 3;
/** reputation for each investment (the network grows) */
export const ANGEL_REPUTATION = 0.5;

function sectorsOf(day: number): string[] {
  const y = yearOf(day);
  return SECTORS.filter((x) => y >= x.from && y < x.to).flatMap((x) => x.names);
}

/** a new start-up asking for money */
export function newPitch(s: GameState, ctx: Ctx, w: WealthState): AngelPitch {
  const { rng } = ctx;
  const day = s.clock.day;
  const used = new Set([...w.pitches.map((p) => p.name), ...w.angels.map((a) => a.name)]);
  let name = '';
  for (let i = 0; i < 12 && (!name || used.has(name)); i++) name = rng.pick(STARTUP_PREFIX) + rng.pick(STARTUP_SUFFIX);
  const quality = clamp(rng.next() * 0.85 + (s.founder.reputation / 100) * 0.15 + rng.gauss() * 0.04, 0, 1);
  const signal = () => clamp(Math.round(1 + 4 * (0.65 * quality + 0.35 * rng.next())), 1, 5);
  const climate = worldFactor('investors', day);
  const preMoney = Math.max(eraPrice(150000, day), Math.round((eraPrice(rng.range(300000, 2500000), day) * clamp(climate, 0.4, 1.8) * (0.6 + 0.8 * quality)) / 10000) * 10000);
  const ask = Math.max(eraPrice(10000, day), Math.round((preMoney * rng.range(0.04, 0.12)) / 5000) * 5000);
  return {
    id: ctx.id('ap'),
    name,
    sector: rng.pick(sectorsOf(day)),
    pitch: rng.pick(PITCH_LINES),
    ask,
    preMoney,
    quality,
    team: signal(),
    traction: signal(),
    day,
    expiresDay: day + rng.int(20, 45),
  };
}

/** the 1st of the month: pitches that expire, a new one now and then */
export function pitchesMonth(s: GameState, ctx: Ctx, w: WealthState): void {
  const day = s.clock.day;
  w.pitches = w.pitches.filter((p) => p.expiresDay >= day);
  if (w.pitches.length < MAX_PITCHES && s.founder.cash >= eraPrice(PITCH_FROM, day) && ctx.rng.chance(0.55)) {
    const p = newPitch(s, ctx, w);
    w.pitches.push(p);
    if (!w.marks.pitch || day - w.marks.pitch > 90) {
      w.marks.pitch = day;
      ctx.notify(`${p.name} (${p.sector}) cherche ${formatMoney(p.ask)} : tu peux investir à titre personnel.`, 'money', { tab: 'moi', id: 'angels' });
    }
  }
}

export function investPitch(s: GameState, ctx: Ctx, w: WealthState, pitchId: string): string | null {
  const p = w.pitches.find((x) => x.id === pitchId);
  const day = s.clock.day;
  if (!p || p.expiresDay < day) return 'Cette start-up a trouvé ailleurs ou n’existe plus.';
  if (p.ask > s.founder.cash) return `${p.name} cherche ${formatMoney(p.ask)} : tu as ${formatMoney(s.founder.cash)}.`;
  s.founder.cash -= p.ask;
  const stake: AngelStake = {
    id: p.id,
    name: p.name,
    sector: p.sector,
    invested: p.ask,
    stake: p.ask / (p.preMoney + p.ask),
    value: p.preMoney + p.ask,
    status: 'alive',
    quality: p.quality,
    day,
    nextDay: day + ctx.rng.int(240, 600),
    rounds: 0,
  };
  w.angels.unshift(stake);
  w.pitches = w.pitches.filter((x) => x.id !== p.id);
  s.founder.reputation = Math.min(100, s.founder.reputation + ANGEL_REPUTATION);
  ctx.log(`Tu investis ${formatMoney(p.ask)} dans ${p.name} (${p.sector})`, 'money');
  return null;
}

export function passPitch(_s: GameState, _ctx: Ctx, w: WealthState, pitchId: string): string | null {
  if (!w.pitches.some((x) => x.id === pitchId)) return 'Cette start-up n’existe plus.';
  w.pitches = w.pitches.filter((x) => x.id !== pitchId);
  return null;
}

/** an event in a start-up's life: failure, a new round, or a sale */
export function stakeEvent(s: GameState, ctx: Ctx, w: WealthState, a: AngelStake): void {
  const { rng } = ctx;
  const day = s.clock.day;
  const q = a.quality;
  const climate = clamp(worldFactor('investors', day), 0.3, 1.8);
  const failP = clamp((0.4 - 0.3 * q + 0.03 * a.rounds) * (1.35 - 0.35 * climate), 0.05, 0.75);
  const saleP = a.rounds >= 5 ? 1 - failP : a.rounds >= 1 ? 0.05 + 0.1 * q + 0.04 * a.rounds : 0.02;
  const r = rng.next();
  const target = { tab: 'moi' as const, id: `angel:${a.id}` };
  if (r < failP) {
    a.status = 'failed';
    a.endDay = day;
    ctx.notify(`${a.name} met la clé sous la porte : tes ${formatMoney(a.invested)} sont perdus.`, 'money', target);
    ctx.log(`Faillite de ${a.name} : ${formatMoney(a.invested)} perdus`, 'money');
    return;
  }
  if (r < failP + saleP) {
    let multiple = rng.range(0.4, 1.6) * (1 + q);
    if (q > 0.75 && rng.chance(0.2)) multiple *= rng.range(3, 10);
    const price = a.value * multiple;
    const payout = Math.round(a.stake * price);
    a.status = 'exited';
    a.endDay = day;
    a.payout = payout;
    s.founder.cash += payout;
    w.month.income += payout;
    ctx.notify(`${a.name} est rachetée pour ${formatMoney(price)} : tu touches ${formatMoney(payout)} (mis : ${formatMoney(a.invested)}).`, 'money', target);
    ctx.log(`Vente de ${a.name} : tu touches ${formatMoney(payout)} pour ${formatMoney(a.invested)} investis`, 'money');
    if (payout >= 5 * a.invested) ctx.news({ title: `${a.name} rachetée, ses premiers investisseurs empochent la mise`, body: `La jeune pousse spécialisée dans ${a.sector} est rachetée pour ${formatMoney(price)}. ${s.founder.name} avait misé tôt.`, effect: 'Ton flair d’investisseur se remarque.', tag: 'company' });
    return;
  }
  const markup = rng.range(0.5, 1.3) + q * rng.range(0.3, 1.2) * clamp(climate, 0.6, 1.4);
  a.value = Math.round(a.value * markup);
  a.stake = a.stake / (1 + rng.range(0.15, 0.3));
  a.rounds++;
  a.nextDay = day + rng.int(240, 600);
  const up = markup >= 1;
  ctx.notify(`${a.name} lève de nouveau, valorisée ${formatMoney(a.value)} : ta part vaut ${formatMoney(a.stake * a.value)}${up ? '' : ', en baisse'}.`, 'money', target);
}

export function angelsDay(s: GameState, ctx: Ctx, w: WealthState): void {
  for (const a of w.angels) if (a.status === 'alive' && a.nextDay <= s.clock.day) stakeEvent(s, ctx, w, a);
}
