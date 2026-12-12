import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../core/ctx';
import type { GameState } from '../../core/types';
import { dateToDay, formatDate, formatDay } from '../../core/util';
import { DATA } from '../../data';
import { dispatch, newGame, simulateDays } from '../../game';
import { actNotices, monthSummary, todoList } from './index';

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
  seed: 7,
};

const game = (): GameState => newGame(setup, DATA);

describe('notices', () => {
  it('merges the repeats of a period into one notice, then starts a new one', () => {
    const s = game();
    const ctx = makeCtx(s, DATA);
    const before = s.notices.length;
    for (let i = 0; i < 3; i++) ctx.notify(`Serveur ${i} en panne.`, 'product', undefined, { key: 'failures', many: (n) => `${n} machines en panne ce mois-ci.` });
    expect(s.notices.length).toBe(before + 1);
    expect(s.notices[0].text).toBe('3 machines en panne ce mois-ci.');
    expect(s.notices[0].count).toBe(3);
    s.clock.day += 31;
    ctx.notify('Serveur 4 en panne.', 'product', undefined, { key: 'failures' });
    expect(s.notices.length).toBe(before + 2);
    expect(s.notices[0].text).toBe('Serveur 4 en panne.');
  });

  it('an action merged again comes back unread, news stay quiet', () => {
    const s = game();
    const ctx = makeCtx(s, DATA);
    ctx.notify('Il fait chaud.', 'product', undefined, { level: 'act', key: 'heat' });
    ctx.notify('Une info.', 'world', undefined, { key: 'info' });
    for (const n of s.notices) n.read = true;
    ctx.notify('Il fait encore chaud.', 'product', undefined, { level: 'act', key: 'heat' });
    ctx.notify('Une autre info.', 'world', undefined, { key: 'info' });
    expect(s.notices.find((n) => n.key === 'heat')!.read).toBe(false);
    expect(s.notices.find((n) => n.key === 'info')!.read).toBe(true);
    expect(actNotices(s).map((n) => n.key)).toEqual(['heat']);
  });

  it('folds small facts into the month’s summary instead of notices', () => {
    const s = game();
    const ctx = makeCtx(s, DATA);
    const before = s.notices.length;
    ctx.notify('Une nouvelle idée sur ton tableau', 'product', undefined, { fact: 'ideas' });
    ctx.notify('Campagne lancée', 'product', undefined, { fact: 'campaign' });
    ctx.notify('Campagne lancée', 'product', undefined, { fact: 'campaign' });
    expect(s.notices.length).toBe(before);
    expect(s.digest?.facts.campaign.n).toBe(2);
    monthSummary(s, ctx);
    const n = s.notices[0];
    expect(n.key).toBe('summary');
    expect(n.text.startsWith('Bilan de')).toBe(true);
    expect(n.lines?.some((l) => l.startsWith('Faits marquants') && l.includes('2 campagnes lancées') && l.includes('idée'))).toBe(true);
    expect(s.digest?.facts).toEqual({});
  });

  it('writes one readable summary a month: sales, users, team, things to do', () => {
    const s = game();
    const type = DATA.productTypes.find((t) => t.id === 'classifieds')!;
    dispatch(s, { type: 'product/create', name: 'Troczone', typeId: type.id, stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' }, featureIds: type.features.filter((f) => f.core).map((f) => f.id), revenueModel: 'ads' });
    simulateDays(s, 62);
    const summaries = s.notices.filter((n) => n.key === 'summary');
    expect(summaries.length).toBe(2);
    const lines = summaries[0].lines ?? [];
    expect(lines.some((l) => l.startsWith('Ventes'))).toBe(true);
    expect(lines.some((l) => l.startsWith('Équipe'))).toBe(true);
    // nobody gave the founder a task: it is in the things to do
    expect(lines.some((l) => l.startsWith('À faire') && l.includes('tâche'))).toBe(true);
  });

  it('lists what waits for the player from the state', () => {
    const s = game();
    expect(todoList(s, DATA).map((t) => t.key)).toContain('idle');
    s.people[0].task = { kind: 'rest' };
    expect(todoList(s, DATA).map((t) => t.key)).not.toContain('idle');
  });
});

describe('dates', () => {
  it('writes the first of the month « 1er »', () => {
    expect(formatDate(dateToDay(2000, 8, 1))).toBe('1er août 2000');
    expect(formatDay(dateToDay(2000, 8, 1))).toBe('Mar. 1er août 2000');
    expect(formatDate(dateToDay(2000, 8, 2))).toBe('2 août 2000');
  });
});
