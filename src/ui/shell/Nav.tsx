// Sections of the game (sections.ts): a bottom bar on phones (Accueil, Produits, Équipe, Argent, Monde), a side rail on
// tablets and computers (the same, then Partie for notifications, journal, saves and settings, and the quick search).
// Touching the open section again goes back to its first page, then to the office.
import { openCrises } from '../../engine/systems/crises';
import { store, useStore } from '../../game/store';
import { Icon } from '../kit';
import { openPalette } from './CommandPalette';
import { MAIN_SECTIONS, SECTIONS, sectionOf, type Section } from './sections';

/** the label of each engine tab, used by the panels' titles */
export const TAB_LABELS: Record<string, string> = {
  bureau: 'Bureau',
  accueil: 'Accueil',
  produits: 'Produits',
  equipe: 'Équipe',
  finances: 'Argent',
  marche: 'Marché',
  moi: 'Ta fortune',
  actus: 'Actualités',
  plus: 'Partie',
  ambitions: 'Ambitions',
};

export function goSection(sec: Section, phone: boolean) {
  const ui = store.get();
  const current = sectionOf(ui.tab);
  if (current?.id === sec.id) {
    const atHome = ui.tab === sec.tab && ui.sub === sec.sub;
    // on a deeper screen: back to the section's first page; on it: close (back to the office)
    if (!atHome && phone) store.open(sec.tab, sec.sub);
    else store.open('bureau');
  } else store.open(sec.tab, sec.sub);
}

export function Nav({ phone }: { phone: boolean }) {
  const ui = useStore();
  const g = ui.game!;
  const active = sectionOf(ui.tab)?.id ?? null;
  const waiting = openCrises(g).length;
  const badge: Partial<Record<string, number>> = { monde: waiting };
  const main = SECTIONS.filter((s) => MAIN_SECTIONS.includes(s.id));
  const partie = SECTIONS.find((s) => s.id === 'partie')!;
  return (
    <nav className={phone ? 'g-bottom' : 'g-rail'} aria-label="Sections">
      {main.map((s) => (
        <NavBtn key={s.id} sec={s} on={active === s.id} badge={badge[s.id]} onClick={() => goSection(s, phone)} />
      ))}
      {!phone && (
        <>
          <span className="g-rail-sep" aria-hidden="true" />
          <NavBtn sec={partie} on={active === 'partie'} onClick={() => goSection(partie, phone)} />
          <button onClick={() => openPalette()} title="Recherche rapide (Ctrl K)" aria-label="Recherche rapide" data-nav="search">
            <Icon name="search" size={22} />
            <span>Chercher</span>
          </button>
        </>
      )}
    </nav>
  );
}

function NavBtn({ sec, on, onClick, badge }: { sec: Section; on: boolean; onClick: () => void; badge?: number }) {
  return (
    <button className={on ? 'on' : ''} onClick={onClick} aria-current={on ? 'page' : undefined} data-nav={sec.id}>
      <Icon name={sec.icon} size={22} />
      <span>{sec.label}</span>
      {!!badge && <i className="g-nav-badge" aria-label={`${badge} en attente`}>{badge}</i>}
    </button>
  );
}
