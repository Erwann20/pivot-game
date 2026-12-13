// « Services maison » (produits › ecosystem): the player's own services (engine « bricks »: ad server, payment, cloud,
// sign-in, analytics…) that his products use instead of paying an outside provider, and that he can sell to other
// companies. The page shows what each service brings in euros (with it, without it), what outside providers still take,
// and the map of the links on wide screens. Also the cards of the product sheet: a service's own sections (value,
// products that use it, clients, rivals) and, on a product, the services it uses and the providers it pays.
// The sheet of a service is its product sheet (`produits` · `<id>`; the old `ecosystem:<id>` leads there).
import { useState } from 'react';
import type { GameState, Product } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { FAMILY_NAME } from '../../../engine/data/platforms';
import { marketShares } from '../../../engine/systems/market';
import { contractRevenue, monthlyRevenueRate, openLeads } from '../../../engine/systems/products';
import { brickContribution, platformEffects } from '../../../engine/systems/platforms/effects';
import { brickShare, clientLeadChance, cutReputation, inquiryChance, leaveChance, INQUIRY_DAYS } from '../../../engine/systems/platforms/clients';
import { brickAudience, brickCreateBlock, brickDef, brickPower, bricksOf, familyOf, isBrick, outsideFamilies, PROVIDER_FAMILIES, PROVIDER_ROLE, servedBy, thirdParty, type ProviderFamily } from '../../../engine/systems/platforms/rules';
import { store } from '../../../game/store';
import { Btn, Chip, Concept, ScreenHelp, useIsPhone } from '../../kit';
import { LIFE_LABEL, lifeStage, productType } from '../common/derive';
import { ProductLogo } from '../brand/Logo';
import { formatCount, inDays, pct, plural, ROLE_HIRE } from '../common/labels';
import { Alert, Confirm, Empty, Header, Item, Screen, Section, Stat, useCommand } from '../common/ui';
import { effectChips, levelPhrase, levelText } from './labels';
import { brickValue, providerTake, serviceValue } from './value';
import './ecosystem.css';

const open = (sub: string | null) => store.open('produits', sub);

/** a sum per month, signed: « +1 200 € par mois » */
const perMonth = (v: number, sign = true) => `${formatMoney(v, { sign })} par mois`;

/** what the player calls the engine's platform families */
export const SERVICE_KIND: Record<ProviderFamily, string> = {
  ads: 'Publicité',
  payment: 'Paiement',
  hosting: 'Hébergement',
};

function consumerProducts(g: GameState): Product[] {
  return g.products.filter((p) => p.stage !== 'closed' && !isBrick(p));
}

export function services(g: GameState): Product[] {
  return g.products.filter((p) => p.stage !== 'closed' && isBrick(p));
}

function familyName(p: Product): string {
  const def = brickDef(p.typeId);
  return def ? FAMILY_NAME[def.family] : '';
}

/** what a service's business clients bring every month */
function b2b(g: GameState, b: Product): { count: number; revenue: number } {
  const won = (b.deals ?? []).filter((d) => d.status === 'won');
  return { count: won.length, revenue: b.stage === 'live' ? contractRevenue(b, g.clock.day) : 0 };
}

/** the outside providers that still bill the player's live products, with what they take each month */
export function providerBills(g: GameState): { f: ProviderFamily; name: string; markup: number; share: number; playerShare: number; paying: Product[]; take: number }[] {
  const products = consumerProducts(g).filter((p) => p.stage === 'live');
  return PROVIDER_FAMILIES.map((f) => {
    const t = thirdParty(g, f);
    const paying = products.filter((p) => outsideFamilies(g, p).includes(f));
    const take = paying.reduce((a, p) => a + (providerTake(g, p, f) ?? 0), 0);
    return { f, name: t.name ?? '', markup: t.markup, share: t.share, playerShare: t.playerShare, paying, take };
  }).filter((r) => r.name);
}

export function EcosystemView({ g }: { g: GameState; sub?: string | null }) {
  return <Overview g={g} />;
}

// ——— the page ———

function Overview({ g }: { g: GameState }) {
  const phone = useIsPhone();
  const list = services(g);
  const products = consumerProducts(g);
  const clients = list.reduce((a, b) => a + b2b(g, b).revenue, 0);
  const gained = list.reduce((a, b) => a + brickValue(g, b).gain, 0);
  const bills = providerBills(g);
  const taken = bills.reduce((a, r) => a + r.take, 0);
  return (
    <Screen>
      <Header
        title={<>Services maison <Concept id="services" /></>}
        sub={list.length ? `${plural(list.length, 'service', 'services')} · ${plural(list.reduce((a, b) => a + b2b(g, b).count, 0), 'client', 'clients')}` : 'Aucun service maison pour l’instant'}
        action={list.length > 0 ? <Btn onClick={() => open('new')}>Créer un service</Btn> : undefined}
        onBack={() => store.open('produits', 'liste')}
      />
      <ScreenHelp id="services" title="Tes propres services">
        Une régie publicitaire, un paiement, un hébergement, des comptes membres… Tes produits les utilisent au lieu de payer un fournisseur extérieur, et tu peux les vendre à d’autres sociétés. Chaque service montre ce qu’il te rapporte : avec lui, sans lui.
      </ScreenHelp>
      {(list.length > 0 || taken > 0) && (
        <div className="pn-stats">
          <Stat label="Gagné par tes produits" value={perMonth(gained)} sub="Grâce à tes services" tone={gained >= 0 ? 'ok' : 'warn'} />
          <Stat label="Vendu à d’autres" value={perMonth(clients, false)} sub="Sociétés clientes de tes services" tone="ok" />
          <Stat label="Pris par les fournisseurs" value={taken > 0 ? perMonth(taken, false) : '—'} sub={taken > 0 ? 'Ce qu’un service à toi garderait' : 'Rien d’estimable'} tone={taken > 0 ? 'warn' : undefined} />
        </div>
      )}
      {!list.length && <Intro g={g} />}
      {list.length > 0 && (
        <Section title="Tes services" right="Ce que chacun rapporte à tes produits">
          <div className="pn-list">
            {list.map((b) => (
              <ServiceRow key={b.id} g={g} b={b} />
            ))}
          </div>
        </Section>
      )}
      {!phone && list.length > 0 && products.length > 0 && <MapCard g={g} products={products} bricks={list} />}
      <Providers g={g} />
    </Screen>
  );
}

function Intro({ g }: { g: GameState }) {
  const block = brickCreateBlock(g, DATA, 'pf-ad-server');
  return (
    <Section title="Pourquoi construire tes services">
      <span className="pn-text">Aujourd’hui, des sociétés extérieures font tourner la publicité, le paiement et l’hébergement de tes produits, et prennent leur part. Un service maison fait le même travail : tu le construis comme un produit, tu le branches sur tes produits, et cette part reste chez toi.</span>
      <span className="k-muted">Tu peux ensuite le vendre à d’autres sociétés, concurrents compris. Plus tes produits ont d’audience, plus tes services valent cher ; plus tes services sont bons, plus tes produits gagnent.</span>
      {block && <Alert tone="info">{block}</Alert>}
      <Btn kind="primary" onClick={() => open('new')}>Créer un service maison</Btn>
    </Section>
  );
}

/** products on the left, services on the right, a line for each link (wide screens) */
function MapCard({ g, products, bricks: list }: { g: GameState; products: Product[]; bricks: Product[] }) {
  const row = 64;
  const h = Math.max(products.length, list.length) * row;
  const y = (i: number, n: number) => (h - n * row) / 2 + i * row + row / 2;
  const lines: { key: string; y1: number; y2: number; live: boolean }[] = [];
  list.forEach((b, j) => {
    for (const p of servedBy(g, b)) {
      const i = products.indexOf(p);
      if (i >= 0) lines.push({ key: `${b.id}-${p.id}`, y1: y(i, products.length), y2: y(j, list.length), live: b.stage === 'live' && p.stage === 'live' });
    }
  });
  return (
    <Section title="Qui utilise quoi" right={plural(lines.length, 'branchement', 'branchements')} className="eco-map-card">
      <div className="eco-map" style={{ height: h }}>
        <svg viewBox={`0 0 100 ${h}`} preserveAspectRatio="none" aria-hidden="true">
          {lines.map((l) => (
            <path key={l.key} d={`M 36 ${l.y1} C 50 ${l.y1}, 50 ${l.y2}, 64 ${l.y2}`} className={l.live ? 'on' : ''} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="eco-col left">
          {products.map((p, i) => (
            <button key={p.id} className="eco-node" style={{ top: y(i, products.length) - 24 }} onClick={() => open(p.id)} aria-label={`Ouvrir ${p.name}`}>
              <ProductLogo g={g} p={p} size={32} />
              <span className="pn-ellipsis">{p.name}</span>
            </button>
          ))}
        </div>
        <div className="eco-col right">
          {list.map((b, j) => (
            <button key={b.id} className={`eco-node brick ${b.stage === 'live' ? '' : 'dim'}`} style={{ top: y(j, list.length) - 24 }} onClick={() => open(b.id)} aria-label={`Ouvrir ${b.name}`}>
              <span className="pn-col pn-min0" style={{ gap: 0 }}>
                <span className="pn-ellipsis">{b.name}</span>
                <span className="k-muted pn-ellipsis">{familyName(b)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </Section>
  );
}

function ServiceRow({ g, b }: { g: GameState; b: Product }) {
  const served = servedBy(g, b);
  const { count, revenue } = b2b(g, b);
  const value = brickValue(g, b).gain;
  return (
    <Item onClick={() => open(b.id)} label={`Ouvrir ${b.name}`}>
      <div className="pn-grow pn-col" style={{ gap: 4 }}>
        <div className="k-between">
          <span className="pn-name pn-ellipsis">{b.name}</span>
          <Chip tone={b.stage !== 'live' ? undefined : brickPower(g, DATA, b) <= 0 ? 'warn' : 'ok'}>{b.stage === 'live' ? levelPhrase(brickPower(g, DATA, b)) : LIFE_LABEL[lifeStage(g, b)]}</Chip>
        </div>
        <span className="k-muted">
          {familyName(b)} · {served.length ? `utilisé par ${served.map((p) => p.name).join(', ')}` : 'utilisé par aucun produit'}
        </span>
        {b.stage === 'live' && (served.length > 0 || count > 0) && (
          <span className="pn-text">
            {served.length > 0 && <b className={value >= 0 ? 'pn-ok' : 'pn-warn'}>{perMonth(value)}</b>}
            {served.length > 0 && <span className="k-muted"> pour tes produits</span>}
            {count > 0 && <span className="k-muted">{served.length ? ' · ' : ''}{plural(count, 'client', 'clients')}, {perMonth(revenue, false)}</span>}
          </span>
        )}
      </div>
    </Item>
  );
}

/** outside providers: who bills the products that have no service of their own, and how much */
function Providers({ g }: { g: GameState }) {
  const rows = providerBills(g);
  if (!rows.length) return null;
  return (
    <Section title={<>Fournisseurs extérieurs <Concept id="provider" /></>} right="Sans service à toi, ils prennent leur part">
      {rows.map((r) => {
        const up = Math.round((r.markup - 1) * 100);
        return (
          <div key={r.f} className="pn-col" style={{ gap: 2 }}>
            <div className="k-between">
              <span className="pn-name pn-min0 pn-ellipsis">{SERVICE_KIND[r.f]} : {r.name}</span>
              {r.take > 0 ? <b className="pn-num pn-warn">−{perMonth(r.take, false)}</b> : <Chip tone={up >= 10 ? 'warn' : undefined}>{up > 0 ? `Tarifs +${pct(up)}` : 'Tarifs normaux'}</Chip>}
            </div>
            <span className="k-muted">
              {PROVIDER_ROLE[r.f]} · {pct(Math.round(r.share * 100))} du marché{r.playerShare > 0 ? ` · toi ${pct(Math.round(r.playerShare * 100))}` : ''}{up > 0 && r.take > 0 ? ` · tarifs +${pct(up)}` : ''} · {r.paying.length ? `${r.paying.map((p) => p.name).join(', ')} ${r.paying.length > 1 ? 'passent' : 'passe'} par lui` : 'aucun de tes produits ne dépend de lui'}
            </span>
          </div>
        );
      })}
      <span className="k-muted">Les prix montent avec les années, plus vite quand un fournisseur domine son marché. Un service maison qui pèse sur ce marché les retient.</span>
    </Section>
  );
}

// ——— on the sheet of a service ———

/** the sections of a service's sheet: what it brings (with it, without it), products that use it, clients, rivals */
export function ServiceSections({ g, b }: { g: GameState; b: Product }) {
  const power = brickPower(g, DATA, b);
  const { count, revenue } = b2b(g, b);
  const audience = brickAudience(g, b);
  const share = brickShare(g, b);
  return (
    <>
      <Section>
        <span className="pn-text">
          <b>Service maison</b> <Concept id="services" /> · {familyName(b)}. Tes produits branchés dessus n’ont plus besoin d’un fournisseur extérieur pour ça, et d’autres sociétés peuvent te le louer.
        </span>
        {b.stage === 'building' && <span className="k-muted">En construction : ses effets commencent à son lancement. Tu peux déjà le brancher sur tes produits.</span>}
      </Section>
      {b.stage === 'live' && (
        <div className="pn-stats">
          <Stat label="Niveau" value={levelText(power)} sub={power <= 0 ? 'Il pénalise les produits branchés' : power < 0.5 ? 'Ajoute des fonctionnalités' : 'Solide'} tone={power <= 0 ? 'warn' : 'ok'} />
          <Stat label="Échelle" value={formatCount(Math.round(audience))} sub="Personnes derrière lui" />
          <Stat label="Clients" value={formatMoney(revenue)} sub={`${plural(count, 'contrat', 'contrats')} par mois`} tone="ok" />
          <Stat label="Part de marché" value={pct(Math.round(share * 100))} sub={`${formatNumber(b.users)} clients en libre-service`} />
        </div>
      )}
      <ValueCard g={g} b={b} />
      <Links g={g} b={b} />
      {b.stage === 'live' && <Clients g={g} b={b} />}
      <Rivals g={g} b={b} />
      <Inquiries g={g} b={b} />
    </>
  );
}

/** with it, without it: what each product that uses the service earns and pays */
function ValueCard({ g, b }: { g: GameState; b: Product }) {
  const chips = effectChips(brickContribution(g, DATA, b));
  const def = brickDef(b.typeId);
  const { gain, products } = brickValue(g, b);
  const fam = familyOf(b);
  const provider = fam && (PROVIDER_FAMILIES as string[]).includes(fam) ? thirdParty(g, fam as ProviderFamily) : null;
  return (
    <Section title="Avant, après" right={b.stage === 'live' && products.length ? <b className={gain >= 0 ? 'pn-ok' : 'pn-warn'}>{perMonth(gain)}</b> : undefined}>
      {b.stage !== 'live' ? (
        <Empty>Rien avant son lancement.</Empty>
      ) : !products.length ? (
        <Empty>Branche-le sur un produit pour voir ce qu’il rapporte.</Empty>
      ) : (
        <div className="eco-ba" role="table" aria-label="Avec et sans ce service">
          <span role="columnheader" />
          <span role="columnheader" className="k-muted">Sans lui</span>
          <span role="columnheader" className="k-muted">Avec lui</span>
          {products.map(({ p, v }) => (
            <BeforeAfterRow key={p.id} g={g} revenue={v.revenue} hosting={v.hosting} product={p} />
          ))}
        </div>
      )}
      {provider?.name && <span className="k-muted">Sans lui, tes produits repasseraient par {provider.name} ({PROVIDER_ROLE[fam as ProviderFamily].toLowerCase()}){provider.markup > 1.005 ? `, dont les tarifs ont pris ${pct(Math.round((provider.markup - 1) * 100))}` : ''}.</span>}
      {chips.length > 0 && (
        <div className="pn-wrap">
          {chips.map((c) => (
            <Chip key={c.key} tone={c.tone}>{c.text}</Chip>
          ))}
        </div>
      )}
      <span className="k-muted">
        Ses effets grandissent avec ses fonctionnalités et sa qualité{def && def.scale >= 0.5 ? ', et surtout avec l’audience de tes produits et les données de ses clients' : ''}. En panne ou de mauvaise qualité, il pénalise les produits qui en dépendent.
      </span>
    </Section>
  );
}

/** one product: its revenue of the month without the service, and with it (the gap, hosting saved included) */
function BeforeAfterRow({ g, revenue, hosting, product: p }: { g: GameState; revenue: number; hosting: number; product: Product }) {
  const now = p.stage === 'live' ? Math.round(monthlyRevenueRate(g, DATA, p)) : 0;
  return (
    <>
      <b className="pn-ellipsis" role="rowheader">{p.name}</b>
      <span className="pn-num" role="cell">{formatMoney(now - revenue)}{hosting ? <span className="k-muted"> · serveurs {formatMoney(-hosting, { sign: true })}</span> : null}</span>
      <span className="pn-num" role="cell">
        <b>{formatMoney(now)}</b> <span className={revenue + hosting >= 0 ? 'pn-ok' : 'pn-warn'}>({formatMoney(revenue + hosting, { sign: true })})</span>
      </span>
    </>
  );
}

function Links({ g, b }: { g: GameState; b: Product }) {
  const { run, error } = useCommand();
  const others = g.products.filter((p) => !isBrick(p) && p.stage !== 'closed');
  const links = b.platform?.links ?? [];
  return (
    <Section title="Produits qui l’utilisent" right={plural(links.length, 'produit', 'produits')}>
      {!others.length && <Empty>Aucun autre produit pour l’instant.</Empty>}
      {others.map((p) => {
        const on = links.includes(p.id);
        const v = on ? serviceValue(g, b, p).gain : 0;
        return (
          <div key={p.id} className="k-between">
            <button className="k-row pn-min0 eco-link" onClick={() => open(p.id)} aria-label={`Ouvrir ${p.name}`}>
              <ProductLogo g={g} p={p} size={36} />
              <span className="pn-col pn-min0" style={{ gap: 0 }}>
                <span className="pn-name pn-ellipsis">{p.name}</span>
                <span className="k-muted pn-ellipsis">{on && v ? `${perMonth(v)} grâce à lui` : `${formatNumber(p.users)} utilisateurs`}</span>
              </span>
            </button>
            <Btn kind={on ? 'soft' : 'primary'} onClick={() => run({ type: 'product/link', productId: b.id, targetId: p.id, on: !on })}>{on ? 'Débrancher' : 'Brancher'}</Btn>
          </div>
        );
      })}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

function Clients({ g, b }: { g: GameState; b: Product }) {
  const [price, setPrice] = useState(b.price);
  const priceCmd = useCommand();
  const won = (b.deals ?? []).filter((d) => d.status === 'won');
  const cut = (b.deals ?? []).filter((d) => d.status === 'ended' && d.cutDay !== undefined);
  const leads = openLeads(b).length;
  const sellers = g.people.filter((x) => x.role === 'sales' && x.hiredDay <= g.clock.day).length;
  const risk = won.length ? won.reduce((a, d) => a + leaveChance(g, DATA, b, d), 0) / won.length : 0;
  const perMonthLeads = clientLeadChance(g, DATA, b) * 30;
  return (
    <Section title="Sociétés clientes" right={perMonth(contractRevenue(b, g.clock.day), false)}>
      <div className="pn-field">
        <div className="k-between">
          <label className="pn-label" htmlFor={`tarif-${b.id}`}>Tarif</label>
          <b className="pn-num">{pct(price)} du prix du marché</b>
        </div>
        <input id={`tarif-${b.id}`} className="pn-range" type="range" min={50} max={300} step={5} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
        <span className="k-muted">Chaque client paie selon son nombre d’utilisateurs. Plus cher, tu gagnes plus sur chacun, mais ils comparent et partent. Risque de départ moyen : {pct(Math.round(risk * 1000) / 10, 1)} par mois.</span>
        {priceCmd.error && <Alert>{priceCmd.error}</Alert>}
        {price !== b.price && <Btn onClick={() => priceCmd.run({ type: 'product/setPrice', productId: b.id, price })}>Appliquer {pct(price)}</Btn>}
      </div>
      {won.map((d) => (
        <ClientRow key={d.id} g={g} b={b} dealId={d.id} />
      ))}
      {!won.length && <Empty>{perMonthLeads >= 0.3 ? 'Aucun client sous contrat. Les prospects arrivent : il faut les signer.' : 'Aucun client : un service plus complet en attire davantage.'}</Empty>}
      {cut.map((d) => (
        <ClientRow key={d.id} g={g} b={b} dealId={d.id} />
      ))}
      <div className="k-between">
        <span className="k-muted pn-min0">{leads ? `${plural(leads, 'prospect', 'prospects')} en attente` : 'Pas de prospect en attente'}{perMonthLeads >= 0.1 ? ` · environ ${formatNumber(Math.max(1, Math.round(perMonthLeads)))} par mois` : ''}{sellers ? '' : ' · sans commercial, ils signent rarement'}</span>
        {sellers ? <Btn onClick={() => open(`${b.id}:deals`)}>Prospects</Btn> : <Btn onClick={() => store.open('equipe', 'hire:sales')}>{ROLE_HIRE.sales}</Btn>}
      </div>
    </Section>
  );
}

function ClientRow({ g, b, dealId }: { g: GameState; b: Product; dealId: string }) {
  const [asking, setAsking] = useState(false);
  const { run, error } = useCommand();
  const d = (b.deals ?? []).find((x) => x.id === dealId);
  if (!d) return null;
  const c = d.client ? g.competitors.find((x) => x.id === d.client) : undefined;
  const isCut = d.status === 'ended' && d.cutDay !== undefined;
  const market = c ? productType(c.typeId)?.name.toLowerCase() : null;
  return (
    <div className="pn-col eco-client" style={{ gap: 6 }}>
      <div className="k-between">
        <div className="pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-name pn-ellipsis">{d.name}</span>
          <span className="k-muted pn-ellipsis">{formatCount(d.volume ?? 0)} utilisateurs{market ? ` · ${market}` : ''}</span>
        </div>
        <div className="pn-col" style={{ gap: 2, alignItems: 'flex-end' }}>
          {isCut ? <Chip tone="warn">Accès coupé</Chip> : <b className="pn-num">{formatMoney(d.value)}</b>}
          {c && !isCut && <Chip tone="accent">Concurrent</Chip>}
        </div>
      </div>
      {c && c.alive && !isCut && !asking && (
        <Btn kind="plain" onClick={() => setAsking(true)}>Couper l’accès</Btn>
      )}
      {asking && (
        <Confirm
          question={`Couper l’accès de ${d.name} ? Il perd des utilisateurs et de la qualité, et une partie vient chez toi. Tu perds ${formatMoney(d.value)} par mois et ${cutReputation(g, b)} points de réputation ; tes autres clients s’inquiètent. Risque d’enquête de la concurrence : ${pct(Math.round(inquiryChance(g, b) * 100))}.`}
          confirm="Couper"
          onCancel={() => setAsking(false)}
          onConfirm={() => run({ type: 'product/platformClient', productId: b.id, dealId: d.id, action: 'cut' }, () => setAsking(false))}
        />
      )}
      {isCut && c?.alive && <Btn onClick={() => run({ type: 'product/platformClient', productId: b.id, dealId: d.id, action: 'restore' })}>Rétablir l’accès</Btn>}
      {error && <Alert>{error}</Alert>}
    </div>
  );
}

function Rivals({ g, b }: { g: GameState; b: Product }) {
  const shares = marketShares(g, DATA, b.typeId);
  const rivals = shares.filter((x) => !x.player);
  if (!rivals.length) return null;
  return (
    <Section title="Concurrence" right="Clients en libre-service">
      {shares.map((x) => {
        const c = x.player ? null : g.competitors.find((y) => y.id === x.id);
        return (
          <div key={x.id} className="pn-col" style={{ gap: 4 }}>
            <div className="k-between">
              <span className="pn-name pn-ellipsis pn-min0">{x.name}{x.player ? ' (toi)' : ''}</span>
              <b className="pn-num">{pct(Math.round(x.share * 100))}</b>
            </div>
            <div className="k-bar" style={{ height: 7 }}>
              <div style={{ width: `${Math.max(2, x.share * 100)}%`, background: x.player ? 'var(--accent)' : x.color }} />
            </div>
            {c?.lastMove && c.lastMoveDay !== undefined && g.clock.day - c.lastMoveDay < 120 && <span className="k-muted">{c.lastMove} ({formatDate(c.lastMoveDay)})</span>}
          </div>
        );
      })}
    </Section>
  );
}

function Inquiries({ g, b }: { g: GameState; b: Product }) {
  const list = (g.ecosystem?.inquiries ?? []).filter((q) => q.brickId === b.id);
  if (!list.length) return null;
  return (
    <Section title="Autorité de la concurrence">
      {list.map((q) => (
        <div key={q.id} className="k-between">
          <span className="pn-text pn-min0">Coupure de {q.client}</span>
          {q.status === 'open' ? <Chip tone="warn">Décision {inDays(q.endDay - g.clock.day)}</Chip> : q.status === 'fined' ? <Chip tone="warn">Amende de {formatMoney(q.fine ?? 0)}</Chip> : <Chip tone="ok">Classée</Chip>}
        </div>
      ))}
      <span className="k-muted">Rétablir l’accès avant la décision fait classer l’enquête ({INQUIRY_DAYS} jours).</span>
    </Section>
  );
}

// ——— on the sheet of a product ———

/** the services a product uses (each with what it brings and a switch), and the outside providers it still pays */
export function ServicesCard({ g, product: p }: { g: GameState; product: Product }) {
  const { run, error } = useCommand();
  const all = services(g);
  const plugged = new Set(bricksOf(g, p).map((b) => b.id));
  const outside = outsideFamilies(g, p).map((f) => ({ f, t: thirdParty(g, f), take: providerTake(g, p, f) })).filter((x) => x.t.name);
  const fx = effectChips(platformEffects(g, DATA, p)).slice(0, 4);
  return (
    <Section title={<>Services <Concept id="services" /></>} right={plugged.size ? plural(plugged.size, 'service maison', 'services maison') : 'Fournisseurs extérieurs'}>
      {all.map((b) => {
        const on = plugged.has(b.id);
        const v = on ? serviceValue(g, b, p).gain : 0;
        return (
          <div key={b.id} className="k-between">
            <button className="pn-col pn-min0 eco-link" style={{ gap: 0 }} onClick={() => open(b.id)} aria-label={`Ouvrir ${b.name}`}>
              <span className="pn-name pn-ellipsis">{b.name}</span>
              <span className="k-muted pn-ellipsis">
                {familyName(b)} · {b.stage !== 'live' ? 'en construction' : on ? (v ? perMonth(v) : 'branché') : 'pas branché'}
              </span>
            </button>
            <Btn kind={on ? 'soft' : 'primary'} onClick={() => run({ type: 'product/link', productId: b.id, targetId: p.id, on: !on })}>{on ? 'Débrancher' : 'Brancher'}</Btn>
          </div>
        );
      })}
      {outside.map(({ f, t, take }) => (
        <div key={f} className="k-between">
          <span className="pn-col pn-min0" style={{ gap: 0 }}>
            <span className="pn-name pn-ellipsis">{SERVICE_KIND[f]} : {t.name}</span>
            <span className="k-muted pn-ellipsis">Fournisseur extérieur{t.markup > 1.005 ? ` · tarifs +${pct(Math.round((t.markup - 1) * 100))}` : ''}</span>
          </span>
          {take ? <b className="pn-num pn-warn">−{perMonth(take, false)}</b> : <Chip>Il prend sa part</Chip>}
        </div>
      ))}
      {fx.length > 0 && (
        <div className="pn-wrap">
          {fx.map((c) => (
            <Chip key={c.key} tone={c.tone}>{c.text}</Chip>
          ))}
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {!all.length && <span className="k-muted">Avec tes propres services (régie publicitaire, paiement, hébergement…), cette part resterait chez toi.</span>}
      <Btn onClick={() => open(all.length ? 'ecosystem' : 'new')}>{all.length ? 'Tous les services maison' : 'Créer un service maison'}</Btn>
    </Section>
  );
}

/** creation screen: what a service asks before it can be started */
export function BrickNote({ g, typeId }: { g: GameState; typeId: string }) {
  const def = brickDef(typeId);
  if (!def) return null;
  const block = brickCreateBlock(g, DATA, typeId);
  return (
    <>
      <span className="k-muted">Service maison · {FAMILY_NAME[def.family]} · mise en place {formatMoney(def.setup)} · tes produits l’utilisent à la place d’un fournisseur, et tu peux le vendre aux autres sociétés</span>
      {block && <span className="k-muted pn-warn">{block}</span>}
    </>
  );
}
