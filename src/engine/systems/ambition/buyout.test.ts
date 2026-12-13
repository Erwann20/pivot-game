// Buying back one shareholder (payouts.ts): the price, the founder's share after, the cash cushion, the shares cancelled.
import { describe, expect, it } from 'vitest';
import { dispatch } from '../../game';
import { DATA } from '../../data';
import { FOUNDER_ID } from '../../core/util';
import { game } from '../products/testkit';
import { founderShare } from '../finance';
import { holderBuyout, readAmbition } from '.';

describe('buying back a shareholder', () => {
  it('buys half then all of an angel, keeps the cushion, refuses the public', () => {
    const s = game();
    const me = s.company.capTable.find((h) => h.id === FOUNDER_ID)!;
    s.company.capTable.push({ id: 'ang', name: 'Claire Dubois', kind: 'angel', shares: Math.round(me.shares / 4) });
    s.company.cash = 0;
    const poor = holderBuyout(s, DATA, readAmbition(s), 'ang', 1);
    expect(poor.refusal).toMatch(/Il manque/);
    s.company.cash = poor.cost + poor.cushion + 1000;
    const before = founderShare(s);
    expect(dispatch(s, { type: 'finance/buyOutHolder', holderId: 'ang', fraction: 0.5 }, DATA).ok).toBe(true);
    expect(founderShare(s)).toBeGreaterThan(before);
    expect(s.company.capTable.find((h) => h.id === 'ang')!.shares).toBe(Math.round(me.shares / 4) - Math.floor(Math.round(me.shares / 4) * 0.5));
    s.company.cash = 1e9;
    expect(dispatch(s, { type: 'finance/buyOutHolder', holderId: 'ang', fraction: 1 }, DATA).ok).toBe(true);
    expect(s.company.capTable.some((h) => h.id === 'ang')).toBe(false);
    expect(founderShare(s)).toBeCloseTo(1, 5);
    s.company.capTable.push({ id: 'pub', name: 'Bourse', kind: 'public', shares: 10 });
    expect(dispatch(s, { type: 'finance/buyOutHolder', holderId: 'pub', fraction: 1 }, DATA).ok).toBe(false);
  });
});
