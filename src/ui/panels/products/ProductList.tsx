// List of the company's products, then its « services maison » (engine bricks), then the closed ones: stage, users,
// revenue, who works on it, alerts, and a menu of the usual actions on each row. On large screens it stays on the left
// of the open sheet (selectedId).
import type { GameState, Product } from '../../../engine/core/types';
import { formatMoney, formatNumber } from '../../../engine/core/util';
import { isBrick } from '../../../engine/systems/platforms/rules';
import { onSale } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Btn, Chip, MenuButton, ScreenHelp, type MenuGroup } from '../../kit';
import { featureProgress, LIFE_LABEL, lifeStage, monthlyRevenue, productAlerts, productType, shortName, workersOn } from '../common/derive';
import { plural } from '../common/labels';
import { ProductLogo } from '../brand/Logo';
import { Empty, Header, Icon, Screen, Section } from '../common/ui';
import { brickValue } from '../ecosystem/value';
import './products.css';

export function ProductList({ g, selectedId = null }: { g: GameState; selectedId?: string | null }) {
  const open = g.products.filter((p) => p.stage !== 'closed');
  const products = open.filter((p) => !isBrick(p));
  const services = open.filter((p) => isBrick(p));
  const closed = g.products.filter((p) => p.stage === 'closed');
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
      <ScreenHelp id="produits" title="Tes produits">
        Une ligne ouvre la fiche du produit : chiffres, réglages, équipe.
      </ScreenHelp>
      {!g.products.length && (
        <Section>
          <p className="pn-title">Ton premier produit</p>
          <Empty>Choisis un type de site, une pile technique et les fonctionnalités de départ. Ensuite, affecte-toi dessus depuis sa fiche pour le développer.</Empty>
        </Section>
      )}
      {products.length > 0 && (
        <div className="pn-list pd-list">
          {products.map((p) => (
            <ProductRow key={p.id} g={g} p={p} on={p.id === selectedId} />
          ))}
        </div>
      )}
      {services.length > 0 && (
        <>
          <p className="pd-group">Services maison</p>
          <div className="pn-list pd-list">
            {services.map((p) => (
              <ProductRow key={p.id} g={g} p={p} on={p.id === selectedId} />
            ))}
          </div>
        </>
      )}
      {open.length > 0 && (
        <div className="pn-btns">
          {products.length > 1 && <Btn kind="plain" onClick={() => store.open('produits', 'portfolio')}>Comparer les produits</Btn>}
          <Btn kind="plain" onClick={() => store.open('produits', 'ecosystem')}>Services maison</Btn>
        </div>
      )}
      {closed.length > 0 && (
        <>
          <p className="pd-group">Fermés</p>
          <div className="pn-list pd-list">
            {closed.map((p) => (
              <ProductRow key={p.id} g={g} p={p} on={p.id === selectedId} />
            ))}
          </div>
        </>
      )}
    </Screen>
  );
}

function ProductRow({ g, p, on }: { g: GameState; p: Product; on: boolean }) {
  const type = productType(p.typeId);
  const stage = lifeStage(g, p);
  const alerts = productAlerts(g, p);
  const core = p.features.filter((f) => type?.features.find((d) => d.id === f.id)?.core);
  const coreDone = core.length ? core.reduce((a, f) => a + featureProgress(f), 0) / core.length : 0;
  const workers = workersOn(g, p.id);
  const service = isBrick(p);
  const value = service && p.stage === 'live' ? brickValue(g, p).gain : 0;
  return (
    <div className={`pd-row ${on ? 'on' : ''} ${p.stage === 'closed' ? 'closed' : ''}`}>
      <button className="pd-main" onClick={() => store.open('produits', p.id)} aria-label={`Ouvrir ${p.name}`} aria-current={on || undefined}>
        <ProductLogo g={g} p={p} size={40} />
        <span className="pn-col pn-min0 pn-grow" style={{ gap: 2 }}>
          <span className="k-between" style={{ gap: 8 }}>
            <b className="pn-ellipsis pd-name">{p.name}</b>
            {onSale(p) ? <Chip tone="accent">En vente</Chip> : p.sold ? <Chip>Vendu</Chip> : <Chip tone={stage === 'growth' ? 'ok' : stage === 'decline' ? 'warn' : undefined}>{LIFE_LABEL[stage]}</Chip>}
          </span>
          {p.stage === 'building' ? (
            <span className="pd-line">
              <span className="k-muted pn-ellipsis">Fonctionnalités de base {Math.round(coreDone)} %</span>
              <span className="k-bar pd-bar"><span style={{ display: 'block', height: '100%', borderRadius: 99, width: `${coreDone}%`, background: 'var(--accent)' }} /></span>
            </span>
          ) : p.stage === 'live' ? (
            <span className="pd-figs">
              <span><b className="pn-num">{formatNumber(p.users)}</b> <span className="k-muted">{service ? 'clients' : 'utilisateurs'}</span></span>
              <span><b className="pn-num">{formatMoney(monthlyRevenue(p))}</b> <span className="k-muted">par mois</span></span>
              {service ? (
                value !== 0 && <span><b className={`pn-num ${value > 0 ? 'pn-ok' : 'pn-warn'}`}>{formatMoney(value, { sign: true })}</b> <span className="k-muted">pour tes produits</span></span>
              ) : (
                <span><b className="pn-num">{Math.round(p.quality)}</b> <span className="k-muted">qualité</span></span>
              )}
            </span>
          ) : (
            <span className="k-muted pn-ellipsis">{type?.name ?? p.typeId}</span>
          )}
          {p.stage !== 'closed' && (
            <span className="k-muted pn-ellipsis">
              {workers.length ? `${workers.slice(0, 3).map(shortName).join(', ')}${workers.length > 3 ? ` et ${workers.length - 3} autres` : ''} dessus` : 'Personne dessus'}
            </span>
          )}
          {alerts.length > 0 && (
            <span className="pn-wrap">
              {alerts.map((a) => (
                <Chip key={a.text} tone={a.tone}>{a.text}</Chip>
              ))}
            </span>
          )}
        </span>
      </button>
      {p.stage !== 'closed' && <MenuButton label={`Actions pour ${p.name}`} groups={() => productMenu(g, p)} />}
    </div>
  );
}

/** the usual actions on a product, from its row */
export function productMenu(g: GameState, p: Product): MenuGroup[] {
  const go = (sub: string) => () => store.open('produits', sub);
  const items = [
    { label: 'Ouvrir le tableau', detail: 'Fonctionnalités à faire, en cours, en ligne', onSelect: go(`${p.id}:board`) },
    { label: 'Ajouter des fonctionnalités', onSelect: go(`${p.id}:features`) },
  ];
  if (p.stage === 'live') {
    items.push({ label: 'Revenus et monétisation', onSelect: go(`${p.id}:money`) });
    items.push({ label: 'Campagnes', onSelect: go(`${p.id}:campaigns`) });
    items.push({ label: 'Contrats et prospects', onSelect: go(`${p.id}:deals`) });
    items.push({ label: 'Serveurs', detail: p.load > 0.85 ? `Charge ${Math.round(p.load * 100)} %` : undefined, onSelect: go(`infra:product:${p.id}`) });
  }
  const workers = workersOn(g, p.id);
  return [
    { items: [{ label: 'Ouvrir la fiche', onSelect: go(p.id) }, ...items] },
    { title: 'Équipe', items: [{ label: workers.length ? `Voir les ${plural(workers.length, 'personne', 'personnes')} dessus` : 'Affecter quelqu’un', onSelect: () => store.open('equipe', `filtre:${p.id}`) }] },
  ];
}
