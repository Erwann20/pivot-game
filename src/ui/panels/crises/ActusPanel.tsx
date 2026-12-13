// Panel « actus »: the news feed (NewsPanel.tsx), with the crises on top of it (the old « Crises » tab: answered from a
// light panel); sub-screens crises (the journal of past crises) and crise:<id>.
import { openCrises } from '../../../engine/systems/crises';
import { store, useStore } from '../../../game/store';
import { Icon } from '../../kit';
import { NewsView } from '../NewsPanel';
import { plural } from '../common/labels';
import { openCrisesSheet, openCrisisSheet } from './CrisisDialog';
import { CrisesView } from './CrisesView';

export default function ActusPanel() {
  const ui = useStore();
  const g = ui.game;
  if (!g) return null;
  const sub = ui.sub ?? '';
  if (sub === 'crises' || sub.startsWith('crise:')) return <CrisesView g={g} sub={sub} />;
  return <NewsView g={g} top={<CrisesStrip />} />;
}

/** a row at the top of the news: the crises waiting for an answer, or the journal */
function CrisesStrip() {
  const g = useStore().game!;
  const open = openCrises(g);
  const past = (g.crises?.list ?? []).length - open.length;
  if (!open.length && !past) return null;
  return (
    <button className={`cr-strip ${open.length ? 'open' : ''}`} onClick={() => (open.length === 1 ? openCrisisSheet(open[0].id) : open.length ? openCrisesSheet() : store.open('actus', 'crises'))}>
      <Icon name={open.length ? 'alert' : 'journal'} size={20} />
      <span className="cr-strip-text">
        <b>{open.length ? `${plural(open.length, 'décision', 'décisions')} à prendre` : 'Journal des crises'}</b>
        <small>{open.length ? open.map((c) => c.title).join(' · ') : plural(past, 'situation traversée', 'situations traversées')}</small>
      </span>
      <Icon name="next" size={18} />
    </button>
  );
}
