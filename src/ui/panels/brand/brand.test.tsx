import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { dispatch } from '../../../engine/game';
import { game } from '../../../engine/systems/products/testkit';
import { CompanyBrandCard, CompanyBrandScreen, ProductBrandCard, ProductBrandScreen } from './BrandScreens';
import { LogoMark } from './Logo';

describe('identity screens', () => {
  it('draw every logo and the screens of a product and of the company', () => {
    const s = game();
    const r = dispatch(s, { type: 'product/create', name: 'Petitpaquet', typeId: 'classifieds', stack: { lang: 'php4', db: 'mysql', hosting: 'own-servers' }, featureIds: ['listings', 'search'], revenueModel: 'options' });
    const p = s.products.find((x) => r.ok && x.id === r.id)!;
    const svg = renderToStaticMarkup(<LogoMark spec={{ shape: 'diamond', mark: 'orbit', bg: '#6247d9', fg: '#ffffff', font: 'serif', text: 'P' }} size={32} />);
    expect(svg).toContain('<svg');
    const product = renderToStaticMarkup(<ProductBrandScreen g={s} product={p} />);
    expect(product).toContain('Identité de Petitpaquet');
    expect(product).toContain('Recruter un designer');
    expect(renderToStaticMarkup(<ProductBrandCard g={s} product={p} />)).toContain('Identité de départ');
    expect(renderToStaticMarkup(<CompanyBrandScreen g={s} />)).toContain('Identité de la société');
    expect(renderToStaticMarkup(<CompanyBrandCard g={s} />)).toContain(s.company.name);
  });
});
