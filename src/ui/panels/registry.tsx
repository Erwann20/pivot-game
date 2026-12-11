// Which component renders each tab's panel. The shell shows the panel of the current tab (except « bureau »).
import type { ComponentType } from 'react';
import type { Tab } from '../../engine/core/types';
import FinancesPanel from './FinancesPanel';
import MarketPanel from './MarketPanel';
import MePanel from './MePanel';
import NewsPanel from './NewsPanel';
import ProductsPanel from './ProductsPanel';
import TeamPanel from './TeamPanel';
import AmbitionsPanel from './ambition/AmbitionsPanel';

export const PANELS: Partial<Record<Tab, { title: string; Component: ComponentType }>> = {
  produits: { title: 'Produits', Component: ProductsPanel },
  equipe: { title: 'Équipe', Component: TeamPanel },
  finances: { title: 'Finances', Component: FinancesPanel },
  marche: { title: 'Marché', Component: MarketPanel },
  moi: { title: 'Moi', Component: MePanel },
  actus: { title: 'Actualités', Component: NewsPanel },
  ambitions: { title: 'Ambitions', Component: AmbitionsPanel },
};
