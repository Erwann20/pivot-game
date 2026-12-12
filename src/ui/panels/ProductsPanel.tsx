// Panel « produits »: list · new (creation in 3 steps) · <productId> (product sheet) · <productId>:features (add features) ·
// <productId>:board (product board) · <productId>:invent (invent a feature) · <productId>:research (breakthrough innovations) ·
// <productId>:campaigns (marketing campaigns) · <productId>:deals (sales pipeline and contracts) ·
// ecosystem (bricks and their links) · ecosystem:<productId> (a brick, or the bricks plugged into a product) ·
// <productId>:money (monetization settings) · <productId>:feature:<featureId> (sheet of a live feature) ·
// infra, infra:site:<id>, infra:machine:<id>, infra:product:<id>, infra:delegation (the Infrastructure screen,
// src/ui/panels/infra) · portfolio (the products side by side, their course and teams: products/Portfolio.tsx).
import type { GameState } from '../../engine/core/types';
import { useStore } from '../../game/store';
import { EcosystemView } from './ecosystem/Ecosystem';
import { AddFeatures } from './products/AddFeatures';
import { Board } from './products/Board';
import { Campaigns } from './products/Campaigns';
import { Deals } from './products/Deals';
import { FeatureSheet } from './products/FeatureSheet';
import { Monetization } from './products/Monetization';
import { CreateProduct } from './products/CreateProduct';
import { Invent } from './products/Invent';
import { Portfolio } from './products/Portfolio';
import { Research } from './products/Research';
import { ProductList } from './products/ProductList';
import { ProductSheet } from './products/ProductSheet';
import { InfraView } from './infra/InfraView';

export function ProductsView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub === 'new') return <CreateProduct g={g} />;
  if (sub === 'portfolio') return <Portfolio g={g} />;
  if (sub === 'ecosystem' || sub?.startsWith('ecosystem:')) return <EcosystemView g={g} sub={sub} />;
  if (sub === 'infra' || sub?.startsWith('infra:')) return <InfraView g={g} sub={sub} />;
  if (sub) {
    const [id, part, ...rest] = sub.split(':');
    const product = g.products.find((p) => p.id === id);
    if (product && part === 'features') return <AddFeatures g={g} product={product} />;
    if (product && part === 'board') return <Board g={g} product={product} />;
    if (product && part === 'invent') return <Invent g={g} product={product} />;
    if (product && part === 'research') return <Research g={g} product={product} />;
    if (product && part === 'campaigns') return <Campaigns g={g} product={product} />;
    if (product && part === 'deals') return <Deals g={g} product={product} />;
    if (product && part === 'money') return <Monetization g={g} product={product} />;
    if (product && part === 'feature' && rest.length) return <FeatureSheet g={g} product={product} featureId={rest.join(':')} />;
    if (product) return <ProductSheet g={g} product={product} />;
  }
  return <ProductList g={g} />;
}

export default function ProductsPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <ProductsView key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
