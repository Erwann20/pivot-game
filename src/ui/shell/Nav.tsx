// Sections of the game: a bottom bar on phones (Bureau, Produits, Équipe, Finances, Plus),
// a side rail on tablets and computers (all sections, then Plus for the journal, saves and settings).
import type { Tab } from '../../engine/core/types';
import { store, useStore } from '../../game/store';
import { Icon, type IconName } from '../kit';

const LABELS: Record<Tab, string> = {
  bureau: 'Bureau',
  produits: 'Produits',
  equipe: 'Équipe',
  finances: 'Finances',
  marche: 'Marché',
  moi: 'Moi',
  actus: 'Actualités',
  plus: 'Plus',
  ambitions: 'Ambitions',
};

const PHONE: Tab[] = ['bureau', 'produits', 'equipe', 'finances', 'plus'];
const WIDE: Tab[] = ['bureau', 'produits', 'equipe', 'marche', 'finances', 'ambitions', 'moi', 'actus'];
/** on phones these sections live under « Plus » */
const UNDER_PLUS = new Set<Tab>(['marche', 'moi', 'actus', 'plus', 'ambitions']);

export function Nav({ phone }: { phone: boolean }) {
  const ui = useStore();
  const active = phone && UNDER_PLUS.has(ui.tab) ? 'plus' : ui.tab;
  const go = (t: Tab) => {
    // touching the open section again closes it (back to the office); on phones it returns to its first screen
    if (t === ui.tab && t !== 'bureau') store.open(phone && ui.sub ? t : 'bureau');
    else store.open(t);
  };
  const tabs = phone ? PHONE : WIDE;
  return (
    <nav className={phone ? 'g-bottom' : 'g-rail'} aria-label="Sections">
      {tabs.map((t) => (
        <NavBtn key={t} tab={t} on={active === t} onClick={() => go(t)} />
      ))}
      {!phone && (
        <>
          <span className="g-rail-sep" aria-hidden="true" />
          <NavBtn tab="plus" on={active === 'plus'} onClick={() => go('plus')} />
        </>
      )}
    </nav>
  );
}

function NavBtn({ tab, on, onClick }: { tab: Tab; on: boolean; onClick: () => void }) {
  return (
    <button className={on ? 'on' : ''} onClick={onClick} aria-current={on ? 'page' : undefined} data-nav={tab}>
      <Icon name={tab as IconName} size={22} />
      <span>{LABELS[tab]}</span>
    </button>
  );
}

export { LABELS as TAB_LABELS };
