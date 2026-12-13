// Quick search on computers (Ctrl K or Cmd K, or the « Rechercher » button of the rail): type a few letters to go to a
// screen, a person or a product, or to run a usual action (recruit for a role, a new product, raise money, pause).
// Arrows to move, Entrée to run, Échap to close.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { GameState, Role } from '../../engine/core/types';
import { DATA } from '../../engine/data';
import { store, useStore } from '../../game/store';
import { Icon, type IconName } from '../kit';
import { shortName } from '../panels/common/derive';
import { ROLE_LABEL } from '../panels/common/labels';
import { quickPost } from '../panels/team/TeamList';
import { openCrisesSheet } from '../panels/crises/CrisisDialog';
import { openCrises } from '../../engine/systems/crises';
import { SECTIONS } from './sections';

let open = false;
const listeners = new Set<() => void>();
export function openPalette(v = true) {
  open = v;
  listeners.forEach((l) => l());
}

interface Entry {
  id: string;
  group: 'Actions' | 'Écrans' | 'Produits' | 'Personnes';
  label: string;
  detail?: string;
  icon: IconName;
  /** extra words that find it */
  words?: string;
  run: () => void;
}

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function entries(g: GameState): Entry[] {
  const out: Entry[] = [];
  const go = (tab: Parameters<typeof store.open>[0], sub: string | null = null) => () => store.open(tab, sub);
  // actions
  for (const r of DATA.roles.filter((x) => x.id !== 'founder')) {
    const role = r.id as Role;
    out.push({ id: `hire:${role}`, group: 'Actions', label: `Recruter : ${ROLE_LABEL[role].toLowerCase()}`, detail: 'Annonce aux conditions habituelles', icon: 'hire', words: 'embaucher annonce poste', run: () => quickPost(store.get().game!, role) });
  }
  out.push({ id: 'new-product', group: 'Actions', label: 'Nouveau produit', icon: 'produits', words: 'creer lancer site', run: go('produits', 'new') });
  out.push({ id: 'funding', group: 'Actions', label: 'Lever des fonds', detail: 'Prêt, business angels, fonds', icon: 'finances', words: 'emprunter pret banque argent financer', run: go('finances', null) });
  out.push({ id: 'invest', group: 'Actions', label: 'Placer ton argent perso', icon: 'finances', words: 'placement livret actions bourse immobilier', run: go('moi', null) });
  out.push({ id: 'team', group: 'Actions', label: 'Créer une équipe', detail: 'Coche des personnes, puis « Créer une équipe »', icon: 'equipe', words: 'groupe', run: go('equipe', null) });
  if (openCrises(g).length) out.push({ id: 'crises', group: 'Actions', label: 'Répondre aux crises', icon: 'alert', words: 'crise decision', run: () => openCrisesSheet() });
  out.push({ id: 'pause', group: 'Actions', label: store.get().speed ? 'Mettre en pause' : 'Reprendre le temps', icon: store.get().speed ? 'pause' : 'play', words: 'temps vitesse', run: () => store.togglePause() });
  // screens
  for (const s of SECTIONS) for (const p of s.pages) out.push({ id: `page:${s.id}:${p.id}`, group: 'Écrans', label: p.label, detail: s.label, icon: s.icon, run: go(p.tab, p.sub) });
  out.push({ id: 'screen:services', group: 'Écrans', label: 'Services maison', detail: 'Produits', icon: 'produits', words: 'briques ecosysteme', run: go('produits', 'ecosystem') });
  out.push({ id: 'screen:portfolio', group: 'Écrans', label: 'Portefeuille de produits', detail: 'Produits', icon: 'produits', words: 'comparer', run: go('produits', 'portfolio') });
  out.push({ id: 'screen:ranking', group: 'Écrans', label: 'Classement des fortunes', detail: 'Accueil', icon: 'flag', run: go('ambitions', 'ranking') });
  out.push({ id: 'screen:crises', group: 'Écrans', label: 'Journal des crises', detail: 'Monde', icon: 'alert', run: go('actus', 'crises') });
  out.push({ id: 'screen:funding', group: 'Écrans', label: 'Toutes les façons de se financer', detail: 'Argent', icon: 'finances', words: 'capital table', run: go('finances', 'funding') });
  out.push({ id: 'screen:office', group: 'Écrans', label: 'Déménager', detail: 'Équipe', icon: 'equipe', words: 'bureaux locaux', run: go('equipe', 'office') });
  // products and people
  for (const p of g.products.filter((x) => x.stage !== 'closed')) out.push({ id: `p:${p.id}`, group: 'Produits', label: p.name, detail: 'Fiche du produit', icon: 'produits', run: go('produits', p.id) });
  for (const p of g.people) out.push({ id: `person:${p.id}`, group: 'Personnes', label: p.founder ? `${p.name} (toi)` : p.name, detail: ROLE_LABEL[p.role], icon: 'equipe', words: shortName(p), run: go('equipe', `person:${p.id}`) });
  return out;
}

export function CommandPalette() {
  const isOpen = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openPalette(!open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  if (!isOpen) return null;
  return <Palette />;
}

function Palette() {
  const g = useStore().game!;
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const all = useMemo(() => entries(g), [g, g.people.length, g.products.length]);
  const words = norm(q).split(/\s+/).filter(Boolean);
  const found = (words.length ? all.filter((e) => words.every((w) => norm(`${e.label} ${e.detail ?? ''} ${e.words ?? ''} ${e.group}`).includes(w))) : all.filter((e) => e.group !== 'Personnes')).slice(0, 12);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => setAt(0), [q]);
  const run = (e: Entry | undefined) => {
    if (!e) return;
    openPalette(false);
    e.run();
  };
  return (
    <div className="k-scrim cp-scrim" onPointerDown={(e) => e.target === e.currentTarget && openPalette(false)}>
      <div className="cp-box" role="dialog" aria-modal="true" aria-label="Recherche rapide">
        <div className="cp-search">
          <Icon name="search" size={20} />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Un écran, une personne, un produit, une action…"
            aria-label="Rechercher"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') (e.preventDefault(), setAt(Math.min(found.length - 1, at + 1)));
              else if (e.key === 'ArrowUp') (e.preventDefault(), setAt(Math.max(0, at - 1)));
              else if (e.key === 'Enter') (e.preventDefault(), run(found[at]));
              else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), openPalette(false));
            }}
          />
          <kbd>Échap</kbd>
        </div>
        <ul className="cp-list" role="listbox" aria-label="Résultats">
          {!found.length && <li className="cp-empty">Rien ne correspond.</li>}
          {found.map((e, i) => (
            <li key={e.id} role="option" aria-selected={i === at}>
              <button className={`cp-item ${i === at ? 'on' : ''}`} onMouseEnter={() => setAt(i)} onClick={() => run(e)}>
                <Icon name={e.icon} size={18} />
                <span className="cp-text">
                  <b>{e.label}</b>
                  {e.detail && <small>{e.detail}</small>}
                </span>
                <span className="cp-group">{e.group}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
