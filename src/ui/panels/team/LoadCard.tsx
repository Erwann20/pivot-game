// The founder's load: how much of his day goes to everything nobody else handles, item by item, with who would take it
// off his hands. Full card on the organisation screen, compact on the team list and the founder's sheet.
import type { GameState } from '../../../engine/core/types';
import { founderLoad, loadCulprits, loadRelief, loadText } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Bar, Btn } from '../../kit';
import { ROLE_LABEL } from '../common/labels';
import { Section } from '../common/ui';

/** colour of the load: fine, busy, overloaded */
export function loadTone(total: number): { color?: string; word: string } {
  if (total >= 1) return { color: 'var(--bad)', word: 'Débordé' };
  if (total >= 0.75) return { color: 'var(--bad)', word: 'Très chargé' };
  if (total >= 0.5) return { color: 'var(--warn)', word: 'Chargé' };
  return { word: 'Ça va' };
}

export function LoadCard({ g, compact }: { g: GameState; compact?: boolean }) {
  const load = founderLoad(g);
  const tone = loadTone(load.total);
  const hasRole = (r: string) => g.people.some((p) => p.role === r);
  return (
    <Section title="Ta charge" right={<b style={{ color: tone.color ?? 'var(--ink)' }}>{loadText(load.total)} · {tone.word}</b>}>
      <div role="meter" aria-label="Charge du fondateur" aria-valuenow={Math.round(load.total * 100)} aria-valuemin={0} aria-valuemax={100}>
        <Bar pct={Math.min(100, load.total * 100)} color={tone.color} height={10} />
      </div>
      <span className="pn-text">
        {load.total >= 1
          ? `Tu n’y arrives plus : tu t’épuises et tu travailles dans l’urgence, avec plus de bugs. Il te reste ${loadText(load.production)} de tes journées pour ton propre travail.`
          : `Il te reste ${loadText(load.production)} de tes journées pour ton propre travail${load.total >= 0.5 ? ` : ${loadCulprits(load)} te prennent le reste.` : '.'}`}
      </span>
      {compact ? (
        <>
          {load.total >= 0.5 && <span className="k-muted">{loadRelief(load)}</span>}
          <Btn onClick={() => store.open('equipe', 'org')}>Organisation et organigramme</Btn>
        </>
      ) : (
        <div className="og-load">
          {load.items.map((x) => (
            <div key={x.key} className="og-loadrow">
              <div className="k-between">
                <span className="pn-name pn-min0" style={{ fontSize: 14 }}>{x.label}</span>
                <b className="pn-num">{loadText(x.share)}</b>
              </div>
              <Bar pct={Math.min(100, x.share * 250)} height={5} color={x.share >= 0.2 ? 'var(--warn)' : undefined} />
              {x.relief && (
                <div className="k-between" style={{ gap: 8 }}>
                  <span className="k-muted">{x.relief}</span>
                  {x.hire && x.share >= 0.05 && (
                    <Btn kind="plain" label={`Recruter : ${ROLE_LABEL[x.hire]}`} onClick={() => store.open('equipe', `hire:${x.hire}`)}>
                      {hasRole(x.hire) ? 'Un de plus' : 'Recruter'}
                    </Btn>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
