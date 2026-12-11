// The « Crises » screens render with open, answered and expired crises, and with none.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeCtx } from '../../../engine/core/ctx';
import { DATA } from '../../../engine/data';
import { dispatch } from '../../../engine/game';
import { crisisDef, expireCrises, openCrisis } from '../../../engine/systems/crises';
import { demoGame, emptyGame } from '../demo/demoState';
import { NewsView } from '../NewsPanel';
import { CrisesView } from './CrisesView';

function gameWithCrises() {
  const g = demoGame();
  g.company.cash = 2_000_000;
  const ctx = makeCtx(g, DATA);
  const opened = ['buzz', 'trend', 'rave', 'award'].map((id) => openCrisis(g, ctx, crisisDef(id)!)).filter((c) => !!c);
  // the first answered, the second left to its deadline, the others open
  dispatch(g, { type: 'world/respond', crisisId: opened[0].id, responseId: opened[0].responses[0].id }, DATA);
  g.clock.day = opened[1].deadline;
  expireCrises(g, ctx);
  return { g, opened };
}

describe('crises screens', () => {
  it('render the open crises, the journal and one crisis, without holes', () => {
    const { g, opened } = gameWithCrises();
    expect(opened.length).toBeGreaterThanOrEqual(2);
    for (const sub of ['crises', ...opened.map((c) => `crise:${c.id}`), 'crise:nothing']) {
      const html = renderToStaticMarkup(<CrisesView g={g} sub={sub} />);
      expect(html, sub).not.toMatch(/NaN|undefined|Infinity/);
    }
    const home = renderToStaticMarkup(<CrisesView g={g} sub="crises" />);
    expect(home).toContain('Journal des crises');
    expect(home).toContain('Ta décision');
    expect(home).toContain('Sans réponse');
    const detail = renderToStaticMarkup(<CrisesView g={g} sub={`crise:${opened[0].id}`} />);
    expect(detail).toContain('Ce que ta décision a donné');
  });

  it('says when nothing waits, and the news still render with a slot on top', () => {
    const g = emptyGame();
    expect(renderToStaticMarkup(<CrisesView g={g} sub="crises" />)).toContain('Rien ne t’attend');
    expect(renderToStaticMarkup(<NewsView g={g} top={<p>bande</p>} />)).toContain('bande');
  });
});
