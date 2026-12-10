import { describe, expect, it } from 'vitest';
import { newGame, simulateDays, START_DAY, step } from './game';
import { formatDay } from './core/util';

const setup = { founderName: 'Toi', companyName: 'Kelvia', look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' }, skills: { dev: 6, design: 3, sales: 4, management: 2 }, country: 'fr', region: 'ara', difficulty: 'normal' as const, investment: 25000, seed: 42 };

describe('engine skeleton', () => {
  it('starts on Monday 3 January 2000 with the founder alone', () => {
    const s = newGame(setup);
    expect(formatDay(s.clock.day)).toBe('Lun. 3 janv. 2000');
    expect(s.clock.day).toBe(START_DAY);
    expect(s.people).toHaveLength(1);
    expect(s.company.cash).toBe(25000);
    expect(s.founder.cash).toBe(15000);
  });

  it('runs 12 steps per day and closes months', () => {
    const s = newGame(setup);
    for (let i = 0; i < 12; i++) step(s);
    expect(s.clock.day).toBe(START_DAY + 1);
    simulateDays(s, 60);
    expect(s.company.months.length).toBe(2);
    expect(s.company.current.month).toBe(2);
  });

  it('is deterministic for a seed', () => {
    const a = newGame(setup);
    const b = newGame(setup);
    simulateDays(a, 400);
    simulateDays(b, 400);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
