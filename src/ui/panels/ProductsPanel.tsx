// Panel « produits »: null (phones: the current product's sheet under a row of product chips; large screens: the list
// and the sheet side by side) · liste (the overview of every product) · new (creation, one screen with good defaults) ·
// <productId> (product sheet) · <productId>:features (every feature to add) ·
// <productId>:board (product board) · <productId>:invent (invent a feature) · <productId>:research (breakthrough innovations) ·
// <productId>:campaigns (marketing campaigns) · <productId>:deals (sales pipeline and contracts) ·
// ecosystem (« Services maison »: the player's own services, engine bricks) · ecosystem:<productId> (old route: the sheet) ·
// <productId>:money (monetization settings) · <productId>:sale (selling the product, its offers) · <productId>:feature:<featureId> (sheet of a live feature) ·
// infra, infra:site:<id>, infra:machine:<id>, infra:product:<id>, infra:delegation (the Infrastructure screen,
// src/ui/panels/infra) · portfolio (the products side by side, their course and teams: products/Portfolio.tsx).
// On large screens the list stays on the left of a product's sheet (Split).
import type { GameState } from '../../engine/core/types';
import { useStore } from '../../game/store';
import { useCanSplit, useIsPhone } from '../kit';
import { Split } from './common/ui';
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
import { SaleScreen } from './products/SaleScreen';
import { InfraView } from './infra/InfraView';
import { ProductBrandScreen } from './brand/BrandScreens';
import { currentProduct, ProductStrip, rememberProduct } from './products/QuickControls';

export function ProductsView({ g, sub: route, split = false }: { g: GameState; sub: string | null; split?: boolean }) {
  // the old `ecosystem:<id>` is the sheet of that product or service
  const sub = route?.startsWith('ecosystem:') && route.length > 10 ? route.slice(10) : route;
  const isSheet = sub !== null && g.products.some((p) => p.id === sub);
  if (isSheet) rememberProduct(sub!);
  if (split && g.products.length && (sub === null || sub === 'liste' || isSheet)) {
    const p = (isSheet ? g.products.find((x) => x.id === sub) : currentProduct(g)) ?? g.products[0];
    return <Split sheet list={<ProductList g={g} selectedId={p.id} />} detail={<div key={p.id} className="pn-split-pane"><ProductSheet g={g} product={p} back={false} /></div>} />;
  }
  // phones: the products as chips on top, the sheet of the current one below (no list to go back to)
  if (!split && (sub === null || isSheet) && g.products.some((p) => p.stage !== 'closed')) {
    const p = isSheet ? g.products.find((x) => x.id === sub)! : currentProduct(g)!;
    return (
      <>
        <ProductStrip g={g} on={p.id} />
        <ProductSheet key={p.id} g={g} product={p} back={false} />
      </>
    );
  }
  if (sub === 'new') return <CreateProduct g={g} />;
  if (sub === 'portfolio') return <Portfolio g={g} />;
  if (sub === 'ecosystem' || sub === 'ecosystem:') return <EcosystemView g={g} />;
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
    if (product && part === 'sale') return <SaleScreen g={g} product={product} />;
    if (product && part === 'brand') return <ProductBrandScreen g={g} product={product} />;
    if (product && part === 'feature' && rest.length) return <FeatureSheet g={g} product={product} featureId={rest.join(':')} />;
    if (product) return <ProductSheet g={g} product={product} />;
  }
  return (
    <>
      {!split && g.products.some((p) => p.stage !== 'closed') && <ProductStrip g={g} on="all" />}
      <ProductList g={g} />
    </>
  );
}

export default function ProductsPanel() {
  const ui = useStore();
  const canSplit = useCanSplit();
  const phone = useIsPhone();
  if (!ui.game) return null;
  const split = canSplit && !phone;
  const sheet = split && (ui.sub === null || ui.sub === 'liste' || ui.game.products.some((p) => p.id === ui.sub));
  return <ProductsView key={sheet ? 'split' : (ui.sub ?? '')} g={ui.game} sub={ui.sub} split={split} />;
}
