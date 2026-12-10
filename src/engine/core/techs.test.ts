import { describe, expect, it } from 'vitest';
import { DATA } from '../data';
import { newGame } from '../game';
import { SETUP } from '../systems/products/testkit';
import { techPeak, techStage } from './techs';
import type { Curve, GameState, TechDef } from './types';
import { dateToDay } from './util';

/** a game without this game's own variation: the curves as written */
function plainGame(): GameState {
  const s = newGame(SETUP);
  s.techs = {};
  return s;
}

function tech(curve: Curve): TechDef {
  return { id: 'x', name: 'X', category: 'lang', curve, uncertainty: 0, devSpeed: 1, capacity: 10, setupCost: 0, monthlyCost: 0, blurb: '' };
}

const july = (year: number) => dateToDay(year, 7, 1);

describe('technology stage', () => {
  it('shows a slow decline as declining, not trendy', () => {
    const s = plainGame();
    // -0.01 a year from 0.3 (about -4 % a year)
    expect(techStage(s, tech([[1995, 0.3], [2010, 0.15]]), july(2002))).toBe('declining');
    // the same from a medium share
    expect(techStage(s, tech([[1995, 0.2], [2010, 0.08]]), july(2002))).toBe('declining');
    // a big share eroding as slowly is still the standard
    expect(techStage(s, tech([[1995, 0.5], [2010, 0.38]]), july(2002))).toBe('dominant');
  });

  it('does not call a flat marginal technology emerging', () => {
    const s = plainGame();
    for (const v of [0.025, 0.04, 0.055]) expect(techStage(s, tech([[1990, v], [2010, v]]), july(2000)), String(v)).toBe('declining');
    // only a new one is emerging while it stays small
    expect(techStage(s, tech([[1999.4, 0], [1999.5, 0.04], [2010, 0.04]]), july(2000))).toBe('emerging');
    // and one that grows, even slowly
    expect(techStage(s, tech([[1995, 0.02], [2010, 0.08]]), july(2000))).toBe('emerging');
  });

  it('follows the life cycle: future, emerging, trendy, dominant, declining, obsolete', () => {
    const s = plainGame();
    const t = tech([[2001, 0], [2001.1, 0.03], [2003, 0.15], [2005, 0.5], [2009, 0.5], [2012, 0.2], [2015, 0.03], [2016, 0]]);
    expect(techStage(s, t, july(2000))).toBe('future');
    expect(techStage(s, t, july(2001))).toBe('emerging');
    expect(techStage(s, t, july(2003))).toBe('trendy');
    expect(techStage(s, t, dateToDay(2004, 1, 1))).toBe('trendy');
    expect(techStage(s, t, july(2005))).toBe('dominant');
    expect(techStage(s, t, july(2008))).toBe('dominant');
    expect(techStage(s, t, july(2011))).toBe('declining');
    expect(techStage(s, t, dateToDay(2014, 12, 1))).toBe('obsolete');
    expect(techStage(s, t, july(2018))).toBe('obsolete');
  });

  it('reads the past only', () => {
    const s = plainGame();
    const up = tech([[1998, 0.1], [2001, 0.3], [2004, 0.6]]);
    const down = tech([[1998, 0.1], [2001, 0.3], [2004, 0.01]]);
    for (const y of [1999, 2000, 2001]) expect(techStage(s, up, dateToDay(y, 1, 1))).toBe(techStage(s, down, dateToDay(y, 1, 1)));
    expect(techPeak(s, down, dateToDay(2003, 1, 1))).toBeCloseTo(0.3, 5);
    expect(techPeak(s, up, dateToDay(2000, 1, 1))).toBeCloseTo(0.1 + (0.2 * 2) / 3, 2);
  });

  it('reads the technologies of the game the way history went', () => {
    const s = plainGame();
    const stage = (id: string, year: number) => techStage(s, DATA.techs.find((t) => t.id === id)!, july(year));
    expect(stage('php4', 2000)).toBe('trendy');
    expect(stage('php4', 2002)).toBe('dominant');
    expect(stage('php4', 2008)).toBe('declining');
    expect(stage('perl', 2001)).toBe('declining');
    expect(stage('coldfusion', 2006)).toBe('obsolete');
    expect(stage('python', 2001)).toBe('emerging');
    expect(stage('rails', 2003)).toBe('future');
    expect(stage('mysql', 2002)).toBe('dominant');
    expect(stage('own-servers', 2009)).toBe('declining');
  });
});
