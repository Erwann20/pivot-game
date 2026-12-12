// List of the company's products, with their stage, users, revenue, quality and alerts.
import type { GameState } from '../../../engine/core/types';
import { formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { infraOf } from '../../../engine/systems/infra';
import { marketView, portfolioProducts } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Btn, Chip, Tile } from '../../kit';
import { productColor, featureProgress, initial, LIFE_LABEL, lifeStage, monthlyRevenue, productAlerts, productType } from '../common/derive';
import { Empty, Header, Icon, Screen, Section } from '../common/ui';
import { EcosystemEntry } from '../ecosystem/Ecosystem';

export function ProductList({ g }: { g: GameState }) {
  const products = [...g.products].sort((a, b) => (a.stage === 'closed' ? 1 : 0) - (b.stage === 'closed' ? 1 : 0));
  const live = g.products.filter((p) => p.stage === 'live');
  const revenue = live.reduce((a, p) => a + monthlyRevenue(p), 0);
  return (
    <Screen>
      <Header
        title="Produits"
        sub={g.products.length ? `${live.length} en ligne · ${formatMoney(revenue)} par mois` : 'Aucun produit pour l’instant'}
        action={
          <Btn kind="primary" onClick={() => store.open('produits', 'new')}>
            <Icon name="plus" size={18} /> Nouveau
          </Btn>
        }
      />
      <EcosystemEntry g={g} />
      {!products.length && (
        <Section>
          <p className="pn-title">Ton premier produit</p>
          <Empty>Choisis un type de site, une pile technique et les fonctionnalités de départ. Ensuite, affecte-toi dessus depuis sa fiche pour le développer.</Empty>
        </Section>
      )}
      {g.products.some((p) => p.stage === 'live') && (
        <button className="k-card" style={{ textAlign: 'left' }} onClick={() => store.open('produits', 'portfolio')} aria-label="Ouvrir le portefeuille">
          <div className="k-between">
            <div className="pn-col pn-min0" style={{ gap: 2 }}>
              <span className="pn-name">Portefeuille</span>
              <span className="k-muted pn-ellipsis">{portfolioSummary(g)}</span>
            </div>
            <Icon name="chevron" size={18} />
          </div>
        </button>
      )}
      {g.products.some((p) => p.stage === 'live') && (
        <button className="k-card" style={{ textAlign: 'left' }} onClick={() => store.open('produits', 'infra')} aria-label="Ouvrir l’infrastructure">
          <div className="k-between">
            <div className="pn-col pn-min0" style={{ gap: 2 }}>
              <span className="pn-name">Infrastructure</span>
              <span className="k-muted pn-ellipsis">{infraSummary(g)}</span>
            </div>
            <Icon name="chevron" size={18} />
          </div>
        </button>
      )}
      {products.map((p) => {
        const type = productType(p.typeId);
        const stage = lifeStage(g, p);
        const alerts = productAlerts(g, p);
        const core = p.features.filter((f) => type?.features.find((d) => d.id === f.id)?.core);
        const coreDone = core.length ? core.reduce((a, f) => a + featureProgress(f), 0) / core.length : 0;
        return (
          <button key={p.id} className="k-card" style={{ textAlign: 'left', opacity: p.stage === 'closed' ? 0.7 : 1 }} onClick={() => store.open('produits', p.id)} aria-label={`Ouvrir ${p.name}`}>
            <div className="k-row">
              <Tile letter={initial(p.name)} color={productColor(g, p)} size={46} />
              <div className="pn-grow pn-col">
                <span className="pn-title pn-ellipsis">{p.name}</span>
                <span className="k-muted pn-ellipsis">{type?.name ?? p.typeId}</span>
              </div>
              <Chip tone={stage === 'growth' ? 'ok' : stage === 'decline' ? 'warn' : undefined}>{LIFE_LABEL[stage]}</Chip>
            </div>
            {p.stage === 'building' ? (
              <div className="pn-col">
                <div className="k-between pn-text">
                  <span>Fonctionnalités de base</span>
                  <b className="pn-accent pn-num">{Math.round(coreDone)}&nbsp;%</b>
                </div>
                <div className="k-bar"><div style={{ width: `${coreDone}%` }} /></div>
              </div>
            ) : (
              <div className="pn-stats" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                <Mini label="Utilisateurs" value={formatNumber(p.users)} />
                <Mini label="Par mois" value={formatMoney(monthlyRevenue(p))} />
                <Mini label="Qualité" value={`${Math.round(p.quality)}`} />
              </div>
            )}
            {alerts.length > 0 && (
              <div className="pn-wrap">
                {alerts.map((a) => (
                  <Chip key={a.text} tone={a.tone}>{a.text}</Chip>
                ))}
              </div>
            )}
          </button>
        );
      })}
    </Screen>
  );
}

/** one line on the products: how many, and the market of the first one when it runs out of steam */
function portfolioSummary(g: GameState): string {
  const products = portfolioProducts(g).filter((p) => p.stage !== 'closed');
  const stalling = products.find((p) => p.stage === 'live' && marketView(g, DATA, p.typeId)?.stage === 'stalling');
  if (stalling) return `Le marché de ${stalling.name} s’essouffle`;
  if (products.length < 2) return 'Comparer tes produits, préparer le suivant';
  return `${products.length} produits côte à côte : cap, équipes, marges`;
}

/** one line on the machines: how many, how many down, or where the products run */
function infraSummary(g: GameState): string {
  const infra = infraOf(g);
  const broken = infra.machines.filter((m) => m.broken).length;
  if (!infra.machines.length) return 'Tes produits tournent sur une offre d’hébergement';
  return `${infra.machines.length} machine${infra.machines.length > 1 ? 's' : ''}${broken ? `, ${broken} en panne` : ''} · ${infra.sites.length} site${infra.sites.length > 1 ? 's' : ''}`;
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="pn-col" style={{ gap: 0, minWidth: 0 }}>
      <span className="k-muted">{label}</span>
      <b className="pn-num pn-ellipsis" style={{ fontSize: 16, fontWeight: 900 }}>{value}</b>
    </div>
  );
}
