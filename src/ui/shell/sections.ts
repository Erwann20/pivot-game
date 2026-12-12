// The navigation of the game: five sections (Accueil, Produits, Équipe, Argent, Monde) plus « Partie » (saves, settings),
// each with a few pages shown as a row of tabs at the top of the panel. A route (tab, sub) belongs to one section.
// Contract with the engine and the other screens: docs/v1.md section 6.
import type { UiTab } from '../../game/routes';
import type { IconName } from '../kit';

export type SectionId = 'accueil' | 'produits' | 'equipe' | 'argent' | 'monde' | 'partie';

export interface Page {
  id: string;
  label: string;
  tab: UiTab;
  sub: string | null;
}

export interface Section {
  id: SectionId;
  label: string;
  icon: IconName;
  /** what the section opens on */
  tab: UiTab;
  sub: string | null;
  /** the pages shown as tabs at the top of the section's panel */
  pages: Page[];
}

export const SECTIONS: Section[] = [
  {
    id: 'accueil',
    label: 'Accueil',
    icon: 'bureau',
    tab: 'accueil',
    sub: null,
    pages: [
      { id: 'dashboard', label: 'Tableau de bord', tab: 'accueil', sub: null },
      { id: 'ambitions', label: 'Ambitions', tab: 'ambitions', sub: null },
      { id: 'ranking', label: 'Classement', tab: 'ambitions', sub: 'ranking' },
    ],
  },
  {
    id: 'produits',
    label: 'Produits',
    icon: 'produits',
    tab: 'produits',
    sub: null,
    pages: [
      { id: 'list', label: 'Produits', tab: 'produits', sub: null },
      { id: 'portfolio', label: 'Portefeuille', tab: 'produits', sub: 'portfolio' },
      { id: 'services', label: 'Services maison', tab: 'produits', sub: 'ecosystem' },
      { id: 'infra', label: 'Infrastructure', tab: 'produits', sub: 'infra' },
    ],
  },
  {
    id: 'equipe',
    label: 'Équipe',
    icon: 'equipe',
    tab: 'equipe',
    sub: null,
    pages: [
      { id: 'people', label: 'Personnes', tab: 'equipe', sub: null },
      { id: 'org', label: 'Organigramme', tab: 'equipe', sub: 'org' },
      { id: 'recruit', label: 'Recrutement', tab: 'equipe', sub: 'recrutement' },
    ],
  },
  {
    id: 'argent',
    label: 'Argent',
    icon: 'finances',
    tab: 'finances',
    sub: null,
    pages: [
      { id: 'company', label: 'Société', tab: 'finances', sub: null },
      { id: 'funding', label: 'Se financer', tab: 'finances', sub: 'funding' },
      { id: 'me', label: 'Ta fortune', tab: 'moi', sub: null },
    ],
  },
  {
    id: 'monde',
    label: 'Monde',
    icon: 'globe',
    tab: 'marche',
    sub: null,
    pages: [
      { id: 'market', label: 'Marché', tab: 'marche', sub: null },
      { id: 'news', label: 'Actualités', tab: 'actus', sub: null },
      { id: 'crises', label: 'Crises', tab: 'actus', sub: 'crises' },
    ],
  },
  {
    id: 'partie',
    label: 'Partie',
    icon: 'settings',
    tab: 'plus',
    sub: 'saves',
    pages: [
      { id: 'notices', label: 'Notifications', tab: 'plus', sub: 'notices' },
      { id: 'journal', label: 'Journal', tab: 'plus', sub: 'journal' },
      { id: 'saves', label: 'Sauvegardes', tab: 'plus', sub: 'saves' },
      { id: 'settings', label: 'Paramètres', tab: 'plus', sub: 'settings' },
    ],
  },
];

const TAB_SECTION: Record<UiTab, SectionId | null> = {
  bureau: null,
  accueil: 'accueil',
  ambitions: 'accueil',
  produits: 'produits',
  equipe: 'equipe',
  finances: 'argent',
  moi: 'argent',
  marche: 'monde',
  actus: 'monde',
  plus: 'partie',
};

export function sectionOf(tab: UiTab): Section | null {
  const id = TAB_SECTION[tab];
  return id ? SECTIONS.find((s) => s.id === id)! : null;
}

/** the page of its section a route shows (null for a sheet or a deeper screen, which keep their back button) */
export function pageOf(tab: UiTab, sub: string | null): Page | null {
  const sec = sectionOf(tab);
  if (!sec) return null;
  return sec.pages.find((p) => p.tab === tab && p.sub === sub) ?? null;
}

/** the page a route belongs to, for the tabs at the top (a sheet of a person belongs to « Personnes ») */
export function ownerPage(tab: UiTab, sub: string | null): Page | null {
  const exact = pageOf(tab, sub);
  if (exact) return exact;
  const sec = sectionOf(tab);
  if (!sec) return null;
  if (tab === 'equipe') {
    if (sub?.startsWith('org:')) return sec.pages[1];
    if (sub === 'hire' || sub?.startsWith('hire:') || sub?.startsWith('candidate:') || sub === 'office') return sec.pages[2];
    return sec.pages[0];
  }
  if (tab === 'produits') {
    if (sub?.startsWith('infra')) return sec.pages.find((x) => x.id === 'infra') ?? sec.pages[0];
    return sec.pages[0];
  }
  if (tab === 'actus' && sub?.startsWith('crise')) return sec.pages[2];
  if (tab === 'ambitions') return sub === 'ranking' ? sec.pages[2] : sec.pages[1];
  if (tab === 'finances') return ['funding', 'loan', 'angels', 'captable', 'rounds'].includes(sub ?? '') || sub?.startsWith('offer:') ? sec.pages[1] : sec.pages[0];
  return sec.pages.find((p) => p.tab === tab) ?? null;
}

/** sections in the bottom bar (phones) and the side rail (large screens, then Partie apart) */
export const MAIN_SECTIONS: SectionId[] = ['accueil', 'produits', 'equipe', 'argent', 'monde'];
