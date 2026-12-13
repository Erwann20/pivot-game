// A grave crisis stops the clock and shows its card over the office (GameState.crises.focus). « Décider plus tard »
// lets time go on: the crisis waits until its deadline. Minor crises and good surprises do not stop the game: a short
// message, then a card under the time bar with the answers right on it (one touch); « › » opens the details in a light
// panel (openCrisisSheet, also used by the notifications), never a new screen.
import { useEffect, useRef } from 'react';
import { crisisById, openCrises } from '../../../engine/systems/crises';
import { store, useStore } from '../../../game/store';
import type { Crisis } from '../../../engine/core/crisisTypes';
import type { GameState } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { act, closeSheet, Icon, Kicker, Modal, openSheet, toast } from '../../kit';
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
  if (waiting.length > 1) {
    return (
      <button className={`cr-banner ${grave ? 'grave' : ''} ${phone ? 'phone' : ''}`} onClick={() => openCrisesSheet()}>
        <Icon name="alert" size={18} />
        <span>
          <small>Crises</small>
          <b>{plural(waiting.length, 'décision', 'décisions')} en attente</b>
        </span>
        <Icon name="next" size={18} />
      </button>
    );
  }
  return (
    <section className={`cr-banner card ${grave ? 'grave' : first.tone === 'good' ? 'good' : ''} ${phone ? 'phone' : ''}`} aria-label={first.title}>
      <button className="cr-banner-head" onClick={() => openCrisisSheet(first.id)} aria-label={`Détails : ${first.title}`}>
        <Icon name={first.tone === 'good' ? 'heart' : 'alert'} size={18} />
        <span>
          <small>{crisisKicker(first)}</small>
          <b>{first.title}</b>
        </span>
        <Icon name="next" size={18} />
      </button>
      <QuickAnswers g={g} c={first} />
    </section>
  );
}

/** the answers as small buttons (what they cost on them): one touch answers */
function QuickAnswers({ g, c }: { g: GameState; c: Crisis }) {
  return (
    <div className="cr-quick">
      {c.responses.map((r) => (
        <button key={r.id} className="cr-quick-btn" disabled={r.cost > g.company.cash} title={r.detail} onClick={() => act({ type: 'world/respond', crisisId: c.id, responseId: r.id }, `Décision prise : ${r.label.charAt(0).toLowerCase()}${r.label.slice(1)}.`)}>
          <b>{r.label}</b>
          <small>{r.cost > 0 ? formatMoney(-r.cost) : 'Sans frais'}{r.risky ? ' · risqué' : ''}</small>
        </button>
      ))}
    </div>
  );
}

/** one crisis in a light panel: what happens, the deadline, the answers with their details */
export function openCrisisSheet(id: string, anchor?: HTMLElement | null) {
  openSheet('Crise', () => <CrisisSheet id={id} />, { anchor, width: 420 });
}

/** every crisis waiting, each with its answers */
export function openCrisesSheet() {
  openSheet('Crises en attente', () => <CrisesSheet />, { width: 420 });
}

function CrisisSheet({ id }: { id: string }) {
  const g = useStore().game!;
  const c = crisisById(g, id);
  if (!c) return null;
  if (c.status !== 'open') {
    return (
      <div className="cr-sheet">
        <CrisisHead c={c} size={44} />
        <p className="k-muted">Cette crise est passée. Son bilan est dans les actualités.</p>
        <button className="k-btn" onClick={() => { closeSheet(); store.open('actus', `crise:${c.id}`); }}>Voir le bilan</button>
      </div>
    );
  }
  return (
    <div className="cr-sheet">
      <Kicker>{crisisKicker(c)}</Kicker>
      <CrisisHead c={c} size={44} />
      <p className="g-event-body">{c.body}</p>
      <Deadline g={g} c={c} />
      <Responses g={g} c={c} onDone={closeSheet} />
    </div>
  );
}

function CrisesSheet() {
  const g = useStore().game!;
  const open = openCrises(g);
  if (!open.length) {
    return <p className="k-muted cr-sheet">Plus rien n’attend de réponse.</p>;
  }
  return (
    <div className="cr-sheet">
      {open.map((c) => (
        <div key={c.id} className="pn-col" style={{ gap: 8 }}>
          <Kicker>{crisisKicker(c)}</Kicker>
          <CrisisHead c={c} size={40} />
          <Deadline g={g} c={c} />
          <Responses g={g} c={c} />
        </div>
      ))}
    </div>
  );
}
