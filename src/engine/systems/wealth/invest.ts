// Investments of the personal money. Rules:
// - savings account: price 1, interest at the era's rate added every month;
// - stocks: the era's index (crashes of 2000-2002, 2008-2009, 2020, 2022), dividends of 2 % a year reinvested;
// - rental real estate: price curve of the era (the 2008 dip), 7 % fees to buy, 3 % to sell, rents of 2.8 % a year
//   net paid to the personal money every month;
// - crypto from 2009: this game's own curve, drawn once (booms ×3 to ×8, busts down to 15-35 %, dates that vary),
//   and while prices fall, now and then a platform closes with part of the holdings.
// Each month the price of a class held moves around its trend (mean-reverting noise drawn with ctx.rng); a class nobody
// holds draws nothing (its noise fades back to the trend).
import type { Ctx } from '../../core/ctx';
import type { Curve, GameState } from '../../core/types';
import type { AssetId, Holding, WealthState } from '../../core/wealthTypes';
import { clamp, curveAt, formatMoney, yearOf, type Rng } from '../../core/util';
import { assetDef, ASSETS, eraPrice, SAVINGS_RATE } from './data';
import { assetOpen, assetPrice, assetTrend, holdingOf, holdingValue } from './value';

/** draws this game's crypto curve (natural log of the price by year, 1 at the start of 2009) */
export function drawCryptoCurve(rng: Rng): Curve {
  const pts: Curve = [[2009, 0]];
  let lp = 0;
  let t = 2010 + rng.range(0, 0.6);
  lp += Math.log(rng.range(1.5, 4));
  pts.push([t, lp]);
  while (t < 2031) {
    const len = rng.range(3, 4.5);
    const peak = t + len * rng.range(0.55, 0.75);
    lp += Math.log(rng.range(3, 8));
    pts.push([round2(peak), round2(lp)]);
    t += len;
    lp += Math.log(rng.range(0.15, 0.35));
    pts.push([round2(t), round2(lp)]);
  }
  return pts;
}

const round2 = (v: number) => Math.round(v * 1000) / 1000;

/** smallest amount for a class today */
export function assetMin(asset: AssetId, day: number): number {
  return eraPrice(assetDef(asset).min, day);
}

export function savingsRate(day: number): number {
  return curveAt(SAVINGS_RATE, yearOf(day));
}

function holding(w: WealthState, asset: AssetId): Holding {
  let h = holdingOf(w, asset);
  if (!h) {
    h = { asset, units: 0, invested: 0 };
    w.holdings.push(h);
  }
  return h;
}

export function invest(s: GameState, ctx: Ctx, w: WealthState, asset: AssetId, amount: number): string | null {
  const def = ASSETS.find((a) => a.id === asset);
  const day = s.clock.day;
  if (!def) return 'Ce placement n’existe pas.';
  if (!assetOpen(w, asset, day)) return `${def.name} : pas avant ${def.fromYear}.`;
  if (!(amount > 0) || !Number.isFinite(amount)) return 'Indique un montant.';
  const min = assetMin(asset, day);
  if (amount < min) return `${def.name} : au moins ${formatMoney(min)}.`;
  if (amount > s.founder.cash) return `Tu n’as que ${formatMoney(s.founder.cash)} d’argent perso.`;
  const h = holding(w, asset);
  h.units += (amount * (1 - def.buyFee)) / assetPrice(w, asset, day);
  h.invested += amount;
  s.founder.cash -= amount;
  ctx.log(`${formatMoney(amount)} placés : ${def.name.toLowerCase()}`, 'money');
  return null;
}

/** takes `amount` € of value out of a class (fees deducted from what comes back) */
export function divest(s: GameState, ctx: Ctx, w: WealthState, asset: AssetId, amount: number): string | null {
  const def = ASSETS.find((a) => a.id === asset);
  const h = holdingOf(w, asset);
  const day = s.clock.day;
  if (!def || !h || h.units <= 0) return 'Tu n’as rien placé ici.';
  if (!(amount > 0) || !Number.isFinite(amount)) return 'Indique un montant.';
  const value = holdingValue(w, h, day);
  const take = Math.min(amount, value);
  const share = value > 0 ? take / value : 1;
  h.units *= 1 - share;
  h.invested *= 1 - share;
  if (h.units * assetPrice(w, asset, day) < 1) {
    h.units = 0;
    h.invested = 0;
  }
  const got = Math.round(take * (1 - def.sellFee));
  s.founder.cash += got;
  w.holdings = w.holdings.filter((x) => x.units > 0);
  ctx.log(`${formatMoney(got)} retirés : ${def.name.toLowerCase()}`, 'money');
  return null;
}

/** the 1st of the month: prices move, interest, dividends and rents, crypto platforms that close */
export function investMonth(s: GameState, ctx: Ctx, w: WealthState): void {
  const day = s.clock.day;
  for (const def of ASSETS) {
    if (def.id === 'savings') continue;
    const held = (holdingOf(w, def.id)?.units ?? 0) > 0;
    const n = w.noise[def.id] ?? 0;
    w.noise[def.id] = held ? round4(clamp(n * def.keep + ctx.rng.gauss() * def.vol, -0.5, 0.8)) : round4(n * def.keep);
  }
  for (const h of w.holdings) {
    const def = assetDef(h.asset);
    if (h.asset === 'savings') {
      const gain = h.units * (savingsRate(day) / 12);
      h.units += gain;
      w.month.income += gain;
    } else if (h.asset === 'stocks') {
      h.units *= 1 + def.yieldRate / 12;
    } else if (h.asset === 'realestate') {
      const rent = Math.round(holdingValue(w, h, day) * (def.yieldRate / 12));
      s.founder.cash += rent;
      w.month.income += rent;
    } else if (h.asset === 'crypto' && h.units > 0) {
      const falling = assetTrend(w, 'crypto', day) < assetTrend(w, 'crypto', day - 60) * 0.85;
      if (falling && ctx.rng.chance(0.03)) {
        const lost = holdingValue(w, h, day) * 0.4;
        h.units *= 0.6;
        h.invested *= 0.6;
        ctx.notify(`Une plateforme de cryptomonnaies ferme ses portes : tu perds ${formatMoney(lost)}.`, 'money', { tab: 'moi', id: 'invest' });
        ctx.log(`Faillite d’une plateforme de cryptomonnaies : ${formatMoney(lost)} perdus`, 'money');
      }
    }
  }
}

const round4 = (v: number) => Math.round(v * 10000) / 10000;
