// A grave crisis stops the clock and shows its card over the office (GameState.crises.focus). « Décider plus tard »
// lets time go on: the crisis waits in the « Crises » screen until its deadline. Minor crises and good surprises do
// not stop the game: a short message, then a reminder under the time bar while they wait for an answer.
import { useEffect, useRef } from 'react';
import { crisisById, openCrises } from '../../../engine/systems/crises';
import { store, useStore } from '../../../game/store';
import { act, Icon, Kicker, Modal, toast } from '../../kit';
import { plural } from '../common/labels';
import { CrisisHead, crisisKicker, Deadline, Responses } from './parts';

export function CrisisDialog({ phone }: { phone: boolean }) {
  const ui = useStore();
  const g = ui.game!;
  const focus = g.crises?.focus;
  const c = focus ? crisisById(g, focus) : undefined;
  if (!c || c.status !== 'open' || g.status !== 'playing' || g.event) return null;
  return (
    <Modal label={c.title} className={`g-event cr-modal ${phone ? 'phone' : ''}`}>
      <div className="k-between">
        <Kicker>{crisisKicker(c)}</Kicker>
        <span className="g-paused"><Icon name="pause" size={14} />Jeu en pause</span>
      </div>
      <CrisisHead c={c} size={52} />
      <p className="g-event-body">{c.body}</p>
      <Deadline g={g} c={c} />
      <Responses g={g} c={c} />
      <button className="cr-later" onClick={() => act({ type: 'world/crisisLater', crisisId: c.id })}>
        Décider plus tard
      </button>
    </Modal>
  );
}

/** reminder of the crises waiting for an answer, and a message when a minor one opens */
export function CrisisBanner({ phone, hidden }: { phone: boolean; hidden?: boolean }) {
  const ui = useStore();
  const g = ui.game!;
  const open = openCrises(g);
  const seen = useRef<Set<string> | null>(null);
  const ids = open.map((c) => c.id).join(',');
  useEffect(() => {
    // the first render only remembers what is already open (a loaded game does not repeat its messages)
    if (!seen.current) {
      seen.current = new Set(open.map((c) => c.id));
      return;
    }
    for (const c of open) {
      if (seen.current.has(c.id)) continue;
      seen.current.add(c.id);
      if (c.id !== g.crises?.focus) toast(c.tone === 'good' ? `Bonne nouvelle : ${c.title}` : `Imprévu : ${c.title}`, c.tone === 'good' ? 'ok' : 'info');
    }
  }, [ids]);
  const waiting = open.filter((c) => c.id !== g.crises?.focus);
  if (hidden || !waiting.length || g.status !== 'playing') return null;
  const first = waiting[0];
  const grave = waiting.some((c) => c.severity === 'grave' && c.tone === 'bad');
  const label = waiting.length === 1 ? first.title : `${plural(waiting.length, 'décision', 'décisions')} en attente`;
  return (
    <button
      className={`cr-banner ${grave ? 'grave' : first.tone === 'good' ? 'good' : ''} ${phone ? 'phone' : ''}`}
      onClick={() => store.open('actus', waiting.length === 1 ? `crise:${first.id}` : 'crises')}
    >
      <Icon name={first.tone === 'good' && waiting.length === 1 ? 'heart' : 'alert'} size={18} />
      <span>
        <small>{waiting.length === 1 ? crisisKicker(first) : 'Crises'}</small>
        <b>{label}</b>
      </span>
      <Icon name="next" size={18} />
    </button>
  );
}
