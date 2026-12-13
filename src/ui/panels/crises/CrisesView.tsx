// The « Crises » screen, inside the « actus » panel (docs/v1.md section 6): crises (what waits for an answer, the
// effects still running, the journal of past crises with the decision taken and what it gave) · crise:<id> (one crisis).
import type { Crisis } from '../../../engine/core/crisisTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate } from '../../../engine/core/util';
import { effectsOf, openCrises } from '../../../engine/systems/crises';
import { store } from '../../../game/store';
import { Chip } from '../../kit';
import { inDays, plural } from '../common/labels';
import { Empty, Header, Item, Screen, Section } from '../common/ui';
import { CrisisHead, crisisKicker, Deadline, Responses, tallyText, tallyTone } from './parts';

export function CrisesView({ g, sub }: { g: GameState; sub: string }) {
  if (sub.startsWith('crise:')) {
    const c = g.crises?.list.find((x) => x.id === sub.slice(6));
    if (c) return <CrisisScreen g={g} c={c} />;
  }
  return <CrisesHome g={g} />;
}

function CrisesHome({ g }: { g: GameState }) {
  const open = openCrises(g);
  const past = (g.crises?.list ?? []).filter((c) => c.status !== 'open');
  const running = (g.crises?.effects ?? []).filter((e) => e.kind !== 'later' && e.endDay > g.clock.day);
  const bad = past.filter((c) => c.tone === 'bad').length;
  return (
    <Screen>
      <Header title="Crises" sub={past.length ? `${plural(bad, 'crise traversée', 'crises traversées')}, ${plural(past.length - bad, 'bonne surprise', 'bonnes surprises')}` : undefined} onBack={() => store.open('actus', null)} />
      {open.length > 0 ? (
        open.map((c) => (
          <Section key={c.id} title={crisisKicker(c)} right={c.severity === 'grave' && c.tone === 'bad' ? <Chip tone="bad">Grave</Chip> : undefined}>
            <CrisisHead c={c} size={44} />
            <p className="pn-text">{c.body}</p>
            <Deadline g={g} c={c} />
            <Responses g={g} c={c} />
          </Section>
        ))
      ) : (
        <Section>
          <Empty>Rien ne t’attend pour l’instant. Pannes, procès, concurrents qui attaquent ou bonnes surprises : chaque situation qui demande ta décision arrivera ici.</Empty>
        </Section>
      )}
      {running.length > 0 && (
        <Section title="Effets en cours">
          <div className="pn-list">
            {running.map((e) => (
              <div key={e.id} className="cr-effect">
                <span className="pn-text">{e.label}</span>
                <span className="pn-tag">jusqu’au {formatDate(e.endDay)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Journal des crises">
          <div className="pn-list">
            {past.map((c) => (
              <Item key={c.id} onClick={() => store.open('actus', `crise:${c.id}`)} label={c.title}>
                <span className="pn-col cr-past">
                  <span className="pn-tag">{formatDate(c.day)} · {crisisKicker(c)}</span>
                  <span className="pn-name">{c.title}</span>
                  <span className="pn-text">{decisionText(c)}</span>
                  <span className={`cr-tally ${tallyTone(c.tally) ?? ''}`}>{tallyText(c.tally)}</span>
                </span>
              </Item>
            ))}
          </div>
        </Section>
      )}
    </Screen>
  );
}

function decisionText(c: Crisis): string {
  const r = c.responses.find((x) => x.id === c.choice) ?? (c.fallback.id === c.choice ? c.fallback : undefined);
  if (c.status === 'expired') return `Sans réponse : ${lowerFirst(r?.label ?? c.fallback.label)}`;
  return `Ta décision : ${r ? lowerFirst(r.label) : '—'}`;
}

/** « Augmenter Maxime » → « augmenter Maxime » (names keep their capital) */
function lowerFirst(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function CrisisScreen({ g, c }: { g: GameState; c: Crisis }) {
  const effects = effectsOf(g, c.id).filter((e) => e.endDay > g.clock.day);
  return (
    <Screen>
      <Header title={crisisKicker(c)} sub={formatDate(c.day)} onBack={() => store.open('actus', 'crises')} />
      <Section>
        <CrisisHead c={c} size={48} />
        <p className="pn-text">{c.body}</p>
        {c.status === 'open' && (
          <>
            <Deadline g={g} c={c} />
            <Responses g={g} c={c} />
          </>
        )}
      </Section>
      {c.status !== 'open' && (
        <Section title="Ce que ta décision a donné" right={c.closedDay !== undefined ? formatDate(c.closedDay) : undefined}>
          <p className="pn-name">{decisionText(c)}</p>
          <ul className="cr-outcome">
            {c.outcome.map((o, i) => (
              <li key={i} className="pn-text">{o}</li>
            ))}
          </ul>
          <span className={`cr-tally ${tallyTone(c.tally) ?? ''}`}>Bilan mesuré : {tallyText(c.tally)}</span>
        </Section>
      )}
      {effects.length > 0 && (
        <Section title="Effets en cours">
          <div className="pn-list">
            {effects.map((e) => (
              <div key={e.id} className="cr-effect">
                <span className="pn-text">{e.kind === 'later' ? 'La suite se jouera plus tard' : e.label}</span>
                <span className="pn-tag">{e.kind === 'later' ? inDays(e.endDay - g.clock.day) : `jusqu’au ${formatDate(e.endDay)}`}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
      {c.status !== 'open' && c.responses.length > 1 && (
        <Section title="Les autres réponses possibles">
          <div className="pn-list">
            {c.responses.filter((r) => r.id !== c.choice).map((r) => (
              <div key={r.id} className="pn-col" style={{ padding: '8px 0' }}>
                <span className="pn-name">{r.label}</span>
                <span className="pn-text k-muted">{r.detail}</span>
              </div>
            ))}
          </div>
        </Section>
      )}
    </Screen>
  );
}
