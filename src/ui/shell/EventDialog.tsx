// A decision waiting for the player (GameState.event): a dialog over the paused game, one button per choice.
import { useStore } from '../../game/store';
import { act, Icon, IconTile, Kicker, Modal } from '../kit';

export function EventDialog() {
  const ui = useStore();
  const g = ui.game!;
  const e = g.event;
  if (!e || g.status !== 'playing') return null;
  return (
    <Modal label={e.title} className="g-event">
      <div className="k-between">
        <Kicker>Décision à prendre</Kicker>
        <span className="g-paused"><Icon name="pause" size={14} />Jeu en pause</span>
      </div>
      <div className="k-row">
        <IconTile icon="alert" size={52} tone="warn" />
        <h2 className="g-event-title">{e.title}</h2>
      </div>
      <p className="g-event-body">{e.body}</p>
      <div className="g-choices">
        {e.choices.map((c) => (
          <button key={c.id} className="g-choice" onClick={() => act({ type: 'world/choose', eventId: e.id, choiceId: c.id })}>
            <span>
              <b>{c.label}</b>
              {c.detail && <small>{c.detail}</small>}
            </span>
            <Icon name="next" size={22} />
          </button>
        ))}
      </div>
    </Modal>
  );
}
