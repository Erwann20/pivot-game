// The « moi » screens of the personal money render with an empty wealth and with a filled one.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../../engine/core/ctx';
import { dateToDay } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { dispatch, newGame, simulateDays } from '../../../engine/game';
import { newPitch } from '../../../engine/systems/wealth/angels';
import { wealthOf } from '../../../engine/systems/wealth';
import { MeScreens } from '../MePanel';

const setup = {
  founderName: 'Toi',
  companyName: 'Kelvia',
  look: { skin: '#E9B48A', hair: '#5A3A22', hairKind: 'short' as const, outfit: 'hoodie' as const, top: '#3F6FE0', pants: '#3B3F5C', shoes: '#F4F1EA' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 },
  country: 'fr',
  region: 'ara',
  difficulty: 'normal' as const,
  investment: 25000,
  seed: 3,
};

const SUBS = [null, 'lifestyle', 'lifestyle:jet', 'lifestyle:nothing', 'invest', 'angels', 'company', 'giving', 'angel:nothing'];

describe('wealth screens', () => {
  it('render for a new game', () => {
    const g = newGame(setup);
    for (const sub of SUBS) expect(renderToStaticMarkup(<MeScreens g={g} sub={sub} />).length).toBeGreaterThan(100);
  });

  it('render with homes, investments, stakes, a loan and gifts', () => {
    const g = newGame(setup);
    g.clock.day = dateToDay(2013, 3, 5);
    g.founder.cash = 5_000_000;
    simulateDays(g, 2);
    for (const cmd of [
      { type: 'wealth/setHome', homeId: 'loft' },
      { type: 'wealth/setCar', carId: 'electric' },
      { type: 'wealth/trip', tripId: 'sun' },
      { type: 'wealth/buyLuxury', itemId: 'phone' },
      { type: 'wealth/buyLuxury', itemId: 'sailboat' },
      { type: 'wealth/invest', asset: 'stocks', amount: 200_000 },
      { type: 'wealth/invest', asset: 'crypto', amount: 20_000 },
      { type: 'wealth/lend', amount: 50_000 },
      { type: 'wealth/give', cause: 'climate', amount: 100_000 },
      { type: 'wealth/foundation', amount: 400_000 },
    ] as const) expect(dispatch(g, cmd).ok, cmd.type).toBe(true);
    const w = wealthOf(g);
    const ctx = makeCtx(g, DATA);
    w.pitches.push(newPitch(g, ctx, w), newPitch(g, ctx, w));
    expect(dispatch(g, { type: 'wealth/angel', pitchId: w.pitches[0].id }).ok).toBe(true);
    const subs = [...SUBS, `angel:${w.pitches[0].id}`, `angel:${w.angels[0].id}`];
    for (const sub of subs) {
      const html = renderToStaticMarkup(<MeScreens g={g} sub={sub} />);
      expect(html.length, String(sub)).toBeGreaterThan(100);
    }
    expect(renderToStaticMarkup(<MeScreens g={g} sub={null} />)).toContain('Placements');
    expect(renderToStaticMarkup(<MeScreens g={g} sub={null} />)).toContain('Tes plaisirs');
  });

  it('the showroom shows what is owned, what is missing and what is still to come', () => {
    const g = newGame(setup);
    g.founder.cash = 300_000;
    const html = renderToStaticMarkup(<MeScreens g={g} sub="lifestyle:helicopter" />);
    expect(html).toContain('Il te manque');
    expect(html).toContain('Disponible en 2016');
    expect(html).toContain('Te l’offrir');
    expect(renderToStaticMarkup(<MeScreens g={g} sub={null} />)).toContain('Ton prochain rêve');
  });
});
