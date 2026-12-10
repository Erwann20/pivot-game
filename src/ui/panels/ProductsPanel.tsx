// Panel « produits »: list · new (creation in 3 steps) · <productId> (product sheet) · <productId>:features (add features) ·
// <productId>:board (product board).
import type { GameState } from '../../engine/core/types';
import { useStore } from '../../game/store';
import { AddFeatures } from './products/AddFeatures';
import { Board } from './products/Board';
import { CreateProduct } from './products/CreateProduct';
import { ProductList } from './products/ProductList';
import { ProductSheet } from './products/ProductSheet';

export function ProductsView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub === 'new') return <CreateProduct g={g} />;
  if (sub) {
    const [id, part] = sub.split(':');
    const product = g.products.find((p) => p.id === id);
    if (product && part === 'features') return <AddFeatures g={g} product={product} />;
    if (product && part === 'board') return <Board g={g} product={product} />;
    if (product) return <ProductSheet g={g} product={product} />;
  }
  return <ProductList g={g} />;
}

export default function ProductsPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <ProductsView key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
