// Which component renders each tab's panel. The shell shows the panel of the current tab (except « bureau »).
import type { ComponentType } from 'react';
import type { Tab } from '../../engine/core/types';
import ActusPanel from './crises/ActusPanel';
import FinancesPanel from './FinancesPanel';
import MarketPanel from './MarketPanel';
import MePanel from './MePanel';
import ProductsPanel from './ProductsPanel';
import TeamPanel from './TeamPanel';
import AmbitionsPanel from './ambition/AmbitionsPanel';

export const PANELS: Partial<Record<Tab, { title: string; Component: ComponentType }>> = {
  produits: { title: 'Produits', Component: ProductsPanel },
  equipe: { title: 'Équipe', Component: TeamPanel },
  finances: { title: 'Finances', Component: FinancesPanel },
  marche: { title: 'Marché', Component: MarketPanel },
  moi: { title: 'Moi', Component: MePanel },
  // the news, with the crises on top (crises/ActusPanel.tsx wraps NewsPanel)
  actus: { title: 'Actualités', Component: ActusPanel },
  ambitions: { title: 'Ambitions', Component: AmbitionsPanel },
};
