// Which component renders each screen's panel. The shell shows the panel of the current tab (except « bureau »), with
// the pages of its section on top (src/ui/shell/sections.ts).
import type { ComponentType } from 'react';
import type { UiTab } from '../../game/routes';
import ActusPanel from './crises/ActusPanel';
import FinancesPanel from './FinancesPanel';
import HomePanel from './home/HomePanel';
import MarketPanel from './MarketPanel';
import MePanel from './MePanel';
import ProductsPanel from './ProductsPanel';
import TeamPanel from './TeamPanel';
import AmbitionsPanel from './ambition/AmbitionsPanel';

export const PANELS: Partial<Record<UiTab, { title: string; Component: ComponentType }>> = {
  accueil: { title: 'Accueil', Component: HomePanel },
  produits: { title: 'Produits', Component: ProductsPanel },
  equipe: { title: 'Équipe', Component: TeamPanel },
  finances: { title: 'Argent', Component: FinancesPanel },
  marche: { title: 'Marché', Component: MarketPanel },
  moi: { title: 'Ta fortune', Component: MePanel },
  // the news, with the crises on top (crises/ActusPanel.tsx wraps NewsPanel)
  actus: { title: 'Actualités', Component: ActusPanel },
  ambitions: { title: 'Ambitions', Component: AmbitionsPanel },
};
