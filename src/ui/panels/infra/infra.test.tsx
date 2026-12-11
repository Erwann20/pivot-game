// The Infrastructure screens render with no site, then with a room, rented servers and a hosted product.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { GameState } from '../../../engine/core/types';
import { dispatch } from '../../../engine/game';
import { infraOf } from '../../../engine/systems/infra';
import { demoGame } from '../demo/demoState';
import { ProductsView } from '../ProductsPanel';
import { TeamView } from '../TeamPanel';

function run(g: GameState, cmd: Parameters<typeof dispatch>[1]): string {
  const r = dispatch(g, cmd);
  if (!r.ok) throw new Error(`${cmd.type}: ${r.reason}`);
  return r.id as string;
}

const html = (g: GameState, sub: string) => renderToStaticMarkup(<ProductsView g={g} sub={sub} />);

describe('infrastructure screens', () => {
  it('render before and after the first machines', () => {
    const g = demoGame();
    g.company.cash = 500000;
    const p = g.products.find((x) => x.stage === 'live')!;
    for (const sub of ['infra', `infra:product:${p.id}`, 'infra:site:nope']) {
      const out = html(g, sub);
      expect(out).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(html(g, 'infra')).toContain('Changer de palier');

    const ded = run(g, { type: 'infra/openSite', kind: 'dedicated' });
    run(g, { type: 'infra/buy', siteId: ded, model: 'web-1' });
    const room = run(g, { type: 'infra/openSite', kind: 'room' });
    run(g, { type: 'infra/place', siteId: room, x: 0, y: 0, model: 'rack-1' });
    run(g, { type: 'infra/place', siteId: room, x: 1, y: 0, model: 'cooling-1' });
    run(g, { type: 'infra/buy', siteId: room, model: 'web-1' });
    run(g, { type: 'infra/buy', siteId: room, model: 'db-1' });
    run(g, { type: 'infra/host', productId: p.id, host: ded });
    const infra = infraOf(g);
    infra.machines[1].broken = true;
    const subs = ['infra', `infra:site:${ded}`, `infra:site:${room}`, `infra:product:${p.id}`, ...infra.machines.map((m) => `infra:machine:${m.id}`)];
    for (const sub of subs) {
      const out = html(g, sub);
      expect(out.length, sub).toBeGreaterThan(200);
      expect(out, sub).not.toMatch(/NaN|undefined|Infinity/);
    }
    expect(html(g, `infra:site:${room}`)).toContain('Plan de la salle');
    expect(html(g, `infra:product:${p.id}`)).toContain('Déménagement en cours');
    expect(renderToStaticMarkup(<TeamView g={g} sub="task:founder" />)).toContain('Infrastructure : machines et serveurs');
    expect(renderToStaticMarkup(<TeamView g={g} sub="hire:sysadmin" />).length).toBeGreaterThan(200);
  });
});
