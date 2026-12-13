// Routes of the interface: an engine tab (the `Tab` of the notifications, docs/v1.md section 6) or a screen of the
// interface only, and the redirections of the old routes. Pure functions: no React, no game state.
import type { Tab } from '../engine/core/types';

/** « accueil »: the home dashboard (situation, what goes well or badly, what to do now) */
export type UiTab = Tab | 'accueil';

export interface Route {
  tab: UiTab;
  sub: string | null;
}

/** where an old or shortcut route leads today. Every target the engine writes in a notification keeps working:
 *  - `produits` · `ecosystem:<id>`: the sheet of that product or service (one sheet per object);
 *  - `bureau` with a screen: the office;
 *  - `equipe` · `recrutement`, `candidates`, `jobs`: the people (posts and candidates are on top of the list);
 *  - `finances` · `moi`: the founder's fortune;
 *  - `actus` · `crise` without id: the crises;
 *  - `plus` alone (the old « Plus » menu): the saves, first page of « Partie ». */
export function resolveRoute(tab: UiTab, sub: string | null): Route {
  const s = sub === '' ? null : sub;
  if (tab === 'bureau') return { tab, sub: s === 'decor' ? s : null };
  if (tab === 'produits' && s?.startsWith('ecosystem:')) return { tab, sub: s.slice(10) || 'ecosystem' };
  if (tab === 'equipe' && (s === 'candidates' || s === 'jobs' || s === 'recrutement')) return { tab, sub: null };
  if (tab === 'finances' && s === 'moi') return { tab: 'moi', sub: null };
  if (tab === 'actus' && s === 'crise') return { tab, sub: 'crises' };
  if (tab === 'plus' && s === null) return { tab, sub: 'saves' };
  return { tab, sub: s };
}
