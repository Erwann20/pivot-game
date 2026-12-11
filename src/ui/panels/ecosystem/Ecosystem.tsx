// Ecosystem (produits › ecosystem, ecosystem:<productId>): the player's products and platform bricks with their links
// (a map on wide screens, a list on the phone), what each brick brings, its business clients, its rivals, and the outside
// providers who bill the products that have no brick of their own. Also the small cards used by the product sheet,
// the product list and the creation screen.
import { useState } from 'react';
import type { GameState, Product } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { FAMILY_NAME } from '../../../engine/data/platforms';
import { marketShares } from '../../../engine/systems/market';
import { contractRevenue, openLeads } from '../../../engine/systems/products';
import { brickContribution, platformEffects } from '../../../engine/systems/platforms/effects';
import { brickShare, clientLeadChance, cutReputation, inquiryChance, leaveChance, INQUIRY_DAYS } from '../../../engine/systems/platforms/clients';
import { brickAudience, brickCreateBlock, brickDef, brickPower, bricksOf, isBrick, outsideFamilies, PROVIDER_FAMILIES, PROVIDER_ROLE, servedBy, thirdParty } from '../../../engine/systems/platforms/rules';
import { store } from '../../../game/store';
import { Btn, Chip, Tile, useIsPhone, useWidePanel } from '../../kit';
import { initial, LIFE_LABEL, lifeStage, productColor, productType } from '../common/derive';
import { formatCount, inDays, pct, plural, ROLE_HIRE } from '../common/labels';
import { Alert, Confirm, Empty, Header, Item, Screen, Section, Stat, useCommand } from '../common/ui';
import { effectChips, levelPhrase, levelText } from './labels';
import './ecosystem.css';

const open = (sub: string | null) => store.open('produits', sub);

function consumerProducts(g: GameState): Product[] {
  return g.products.filter((p) => p.stage !== 'closed' && !isBrick(p));
}

function bricks(g: GameState): Product[] {
  return g.products.filter((p) => p.stage !== 'closed' && isBrick(p));
}

function familyName(p: Product): string {
  const def = brickDef(p.typeId);
  return def ? FAMILY_NAME[def.family] : '';
}

/** what a brick's business clients bring every month */
function b2b(g: GameState, b: Product): { count: number; revenue: number } {
  const won = (b.deals ?? []).filter((d) => d.status === 'won');
  return { count: won.length, revenue: b.stage === 'live' ? contractRevenue(b, g.clock.day) : 0 };
}

export function EcosystemView({ g, sub }: { g: GameState; sub: string }) {
  const id = sub.split(':')[1];
  const p = id ? g.products.find((x) => x.id === id) : undefined;
  if (p && isBrick(p)) return <BrickScreen g={g} b={p} />;
  if (p) return <ProductBricks g={g} p={p} />;
  return <Overview g={g} />;
}

// ——— overview ———

function Overview({ g }: { g: GameState }) {
  // the map needs room: the side panel widens on large screens, the phone gets the list only
  const phone = useIsPhone();
  useWidePanel(!phone);
  const list = bricks(g);
  const products = consumerProducts(g);
  const total = list.reduce((a, b) => a + b2b(g, b).revenue, 0);
  const clients = list.reduce((a, b) => a + b2b(g, b).count, 0);
  return (
    <Screen>
      <Header title="Écosystème" sub={list.length ? `${plural(list.length, 'brique', 'briques')} · ${plural(clients, 'client', 'clients')} · ${formatMoney(total)} par mois` : 'Aucune brique pour l’instant'} onBack={() => open(null)} />
      {!list.length && <Intro g={g} />}
      {!phone && list.length > 0 && products.length > 0 && <MapCard g={g} products={products} bricks={list} />}
      {list.length > 0 && (
        <Section title="Tes briques">
          <div className="pn-list">
            {list.map((b) => (
              <BrickRow key={b.id} g={g} b={b} />
            ))}
          </div>
        </Section>
      )}
      <Providers g={g} />
      {list.length > 0 && (
        <Btn onClick={() => open('new')}>Créer une autre brique</Btn>
      )}
    </Screen>
  );
}

function Intro({ g }: { g: GameState }) {
  const block = brickCreateBlock(g, DATA, 'pf-ad-server');
  return (
    <Section title="Construire ta plateforme">
      <span className="pn-text">Une brique est un produit pour les autres produits : serveur de publicité, passerelle de paiement, hébergement, mesure d’audience, connexion unique… Tu la construis comme un produit, puis tu la branches sur tes sites et tu la vends à d’autres sociétés, tes concurrents compris.</span>
      <span className="k-muted">Plus tes produits ont d’audience, plus tes briques valent cher. Et plus tes briques sont bonnes, plus tes produits gagnent : c’est le cercle vertueux.</span>
      {block && <Alert tone="info">{block}</Alert>}
      <Btn kind="primary" onClick={() => open('new')}>Créer une brique</Btn>
    </Section>
  );
}

/** products on the left, bricks on the right, a line for each link (wide screens) */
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
    <Section title="Schéma" right={plural(lines.length, 'lien', 'liens')} className="eco-map-card">
      <div className="eco-map" style={{ height: h }}>
        <svg viewBox={`0 0 100 ${h}`} preserveAspectRatio="none" aria-hidden="true">
          {lines.map((l) => (
            <path key={l.key} d={`M 36 ${l.y1} C 50 ${l.y1}, 50 ${l.y2}, 64 ${l.y2}`} className={l.live ? 'on' : ''} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div className="eco-col left">
          {products.map((p, i) => (
            <button key={p.id} className="eco-node" style={{ top: y(i, products.length) - 24 }} onClick={() => open(`ecosystem:${p.id}`)} aria-label={`Briques de ${p.name}`}>
              <Tile letter={initial(p.name)} color={productColor(g, p)} size={32} />
              <span className="pn-ellipsis">{p.name}</span>
            </button>
          ))}
        </div>
        <div className="eco-col right">
          {list.map((b, j) => (
            <button key={b.id} className={`eco-node brick ${b.stage === 'live' ? '' : 'dim'}`} style={{ top: y(j, list.length) - 24 }} onClick={() => open(`ecosystem:${b.id}`)} aria-label={`Ouvrir ${b.name}`}>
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

function BrickRow({ g, b }: { g: GameState; b: Product }) {
  const served = servedBy(g, b);
  const { count, revenue } = b2b(g, b);
  const chips = effectChips(brickContribution(g, DATA, b));
  return (
    <Item onClick={() => open(`ecosystem:${b.id}`)} label={`Ouvrir ${b.name}`}>
      <div className="pn-grow pn-col" style={{ gap: 6 }}>
        <div className="k-between">
          <span className="pn-name pn-ellipsis">{b.name}</span>
          <Chip tone={b.stage !== 'live' ? undefined : brickPower(g, DATA, b) <= 0 ? 'warn' : 'ok'}>{b.stage === 'live' ? levelPhrase(brickPower(g, DATA, b)) : LIFE_LABEL[lifeStage(g, b)]}</Chip>
        </div>
        <span className="k-muted">
          {familyName(b)} · {served.length ? `branchée sur ${served.map((p) => p.name).join(', ')}` : 'branchée sur aucun produit'}
          {count ? ` · ${plural(count, 'client', 'clients')}, ${formatMoney(revenue)} par mois` : ''}
        </span>
        {chips.length > 0 && served.length > 0 && (
          <div className="pn-wrap">
            {chips.slice(0, 3).map((c) => (
              <Chip key={c.key} tone={c.tone}>{c.text}</Chip>
            ))}
          </div>
        )}
      </div>
    </Item>
  );
}

/** outside providers: who bills the products that have no brick of their own */
function Providers({ g }: { g: GameState }) {
  const products = consumerProducts(g).filter((p) => p.stage === 'live');
  const rows = PROVIDER_FAMILIES.map((f) => ({ f, t: thirdParty(g, f), paying: products.filter((p) => outsideFamilies(g, p).includes(f)) })).filter((r) => r.t.name);
  if (!rows.length) return null;
  return (
    <Section title="Fournisseurs extérieurs" right="Sans brique à toi, ils prennent leur part">
      {rows.map(({ f, t, paying }) => {
        const up = Math.round((t.markup - 1) * 100);
        return (
          <div key={f} className="pn-col" style={{ gap: 2 }}>
            <div className="k-between">
              <span className="pn-name pn-min0 pn-ellipsis">{t.name}</span>
              <Chip tone={up >= 10 ? 'warn' : undefined}>{up > 0 ? `Tarifs +${pct(up)}` : 'Tarifs normaux'}</Chip>
            </div>
            <span className="k-muted">
              {PROVIDER_ROLE[f]} · {pct(Math.round(t.share * 100))} du marché{t.playerShare > 0 ? ` · toi ${pct(Math.round(t.playerShare * 100))}` : ''} · {paying.length ? `${plural(paying.length, 'produit paie', 'produits paient')} ses tarifs` : 'aucun de tes produits ne dépend de lui'}
            </span>
          </div>
        );
      })}
      <span className="k-muted">Les prix montent avec les années, plus vite quand un fournisseur domine son marché. Une brique à toi qui pèse sur ce marché les retient.</span>
    </Section>
  );
}

// ——— a brick ———

function BrickScreen({ g, b }: { g: GameState; b: Product }) {
  const type = productType(b.typeId);
  const power = brickPower(g, DATA, b);
  const { count, revenue } = b2b(g, b);
  const audience = brickAudience(g, b);
  const share = brickShare(g, b);
  return (
    <Screen>
      <Header title={b.name} sub={`${type?.name ?? ''} · ${LIFE_LABEL[lifeStage(g, b)]}`} onBack={() => open('ecosystem')} action={<Tile letter={initial(b.name)} color={productColor(g, b)} size={44} />} />
      {b.stage === 'building' && (
        <Alert tone="info">En construction : ses effets commencent à son lancement. Tu peux déjà la brancher sur tes produits.</Alert>
      )}
      {b.stage === 'live' && (
        <div className="pn-stats">
          <Stat label="Niveau" value={levelText(power)} sub={power <= 0 ? 'Elle pénalise les produits branchés' : power < 0.5 ? 'Ajoute des fonctionnalités' : 'Solide'} tone={power <= 0 ? 'warn' : 'ok'} />
          <Stat label="Échelle" value={formatCount(Math.round(audience))} sub="Personnes derrière elle" />
          <Stat label="Clients" value={formatMoney(revenue)} sub={`${plural(count, 'contrat', 'contrats')} par mois`} tone="ok" />
          <Stat label="Part de marché" value={pct(Math.round(share * 100))} sub={`${formatNumber(b.users)} clients en libre-service`} />
        </div>
      )}
      <Effects g={g} b={b} />
      <Links g={g} b={b} />
      {b.stage === 'live' && <Clients g={g} b={b} />}
      <Rivals g={g} b={b} />
      <Inquiries g={g} b={b} />
      <Btn onClick={() => open(b.id)}>Fiche de la brique</Btn>
    </Screen>
  );
}

function Effects({ g, b }: { g: GameState; b: Product }) {
  const chips = effectChips(brickContribution(g, DATA, b));
  const def = brickDef(b.typeId);
  return (
    <Section title="Ce qu’elle apporte" right="À chaque produit branché">
      {b.stage !== 'live' ? (
        <Empty>Rien avant son lancement.</Empty>
      ) : chips.length ? (
        <div className="pn-wrap">
          {chips.map((c) => (
            <Chip key={c.key} tone={c.tone}>{c.text}</Chip>
          ))}
        </div>
      ) : (
        <Empty>Pas encore d’effet mesurable.</Empty>
      )}
      <span className="k-muted">
        Les effets grandissent avec ses fonctionnalités et sa qualité{def && def.scale >= 0.5 ? ', et surtout avec l’audience de tes produits et les données de ses clients' : ''}. En panne ou de mauvaise qualité, elle pénalise les produits qui en dépendent.
      </span>
    </Section>
  );
}

function Links({ g, b }: { g: GameState; b: Product }) {
  const { run, error } = useCommand();
  const others = g.products.filter((p) => !isBrick(p) && p.stage !== 'closed');
  const links = b.platform?.links ?? [];
  return (
    <Section title="Produits branchés" right={plural(links.length, 'produit', 'produits')}>
      {!others.length && <Empty>Aucun autre produit pour l’instant.</Empty>}
      {others.map((p) => {
        const on = links.includes(p.id);
        return (
          <div key={p.id} className="k-between">
            <div className="k-row pn-min0">
              <Tile letter={initial(p.name)} color={productColor(g, p)} size={36} />
              <div className="pn-col pn-min0" style={{ gap: 0 }}>
                <span className="pn-name pn-ellipsis">{p.name}</span>
                <span className="k-muted pn-ellipsis">{isBrick(p) ? familyName(p) : `${formatNumber(p.users)} utilisateurs`}</span>
              </div>
            </div>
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
  const perMonth = clientLeadChance(g, DATA, b) * 30;
  return (
    <Section title="Clients" right={`${formatMoney(contractRevenue(b, g.clock.day))} par mois`}>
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
      {!won.length && <Empty>{perMonth >= 0.3 ? 'Aucun client sous contrat. Les prospects arrivent : il faut les signer.' : 'Aucun client : une brique plus complète en attire davantage.'}</Empty>}
      {cut.map((d) => (
        <ClientRow key={d.id} g={g} b={b} dealId={d.id} />
      ))}
      <div className="k-between">
        <span className="k-muted pn-min0">{leads ? `${plural(leads, 'prospect', 'prospects')} en attente` : 'Pas de prospect en attente'}{perMonth >= 0.1 ? ` · environ ${formatNumber(Math.max(1, Math.round(perMonth)))} par mois` : ''}{sellers ? '' : ' · sans commercial, ils signent rarement'}</span>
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

// ——— a product's bricks ———

function ProductBricks({ g, p }: { g: GameState; p: Product }) {
  const { run, error } = useCommand();
  const plugged = bricksOf(g, p);
  const all = bricks(g);
  const fx = effectChips(platformEffects(g, DATA, p));
  const outside = outsideFamilies(g, p).map((f) => ({ f, t: thirdParty(g, f) })).filter((x) => x.t.name);
  return (
    <Screen>
      <Header title="Briques branchées" sub={p.name} onBack={() => open(p.id)} />
      <Section title="Effet sur ce produit">
        {fx.length ? (
          <div className="pn-wrap">
            {fx.map((c) => (
              <Chip key={c.key} tone={c.tone}>{c.text}</Chip>
            ))}
          </div>
        ) : (
          <Empty>Aucun effet pour l’instant.</Empty>
        )}
        <span className="k-muted">Les inscriptions et les départs comptent déjà dans la croissance du produit.</span>
      </Section>
      <Section title="Tes briques" right={`${plugged.length} sur ${all.length}`}>
        {!all.length && <Empty>Tu n’as pas encore de brique.</Empty>}
        {all.map((b) => {
          const on = plugged.includes(b);
          return (
            <div key={b.id} className="k-between">
              <button className="pn-col pn-min0 eco-link" style={{ gap: 0 }} onClick={() => open(`ecosystem:${b.id}`)} aria-label={`Ouvrir ${b.name}`}>
                <span className="pn-name pn-ellipsis">{b.name}</span>
                <span className="k-muted pn-ellipsis">{familyName(b)} · {b.stage === 'live' ? levelPhrase(brickPower(g, DATA, b)).toLowerCase() : 'en construction'}</span>
              </button>
              <Btn kind={on ? 'soft' : 'primary'} onClick={() => run({ type: 'product/link', productId: b.id, targetId: p.id, on: !on })}>{on ? 'Débrancher' : 'Brancher'}</Btn>
            </div>
          );
        })}
        {error && <Alert>{error}</Alert>}
        <Btn onClick={() => open('new')}>Créer une brique</Btn>
      </Section>
      {outside.length > 0 && (
        <Section title="Fournisseurs qu’il paie">
          {outside.map(({ f, t }) => (
            <div key={f} className="k-between">
              <span className="pn-text pn-min0">{PROVIDER_ROLE[f]} : {t.name}</span>
              <Chip tone={t.markup >= 1.1 ? 'warn' : undefined}>{t.markup > 1.005 ? `+${pct(Math.round((t.markup - 1) * 100))}` : 'Prix normal'}</Chip>
            </div>
          ))}
        </Section>
      )}
      <Btn onClick={() => open('ecosystem')}>Tout l’écosystème</Btn>
    </Screen>
  );
}

// ——— cards for the other screens ———

/** product sheet: the bricks plugged into a product (or, for a brick, its links and clients) */
export function BricksCard({ g, product: p }: { g: GameState; product: Product }) {
  if (isBrick(p)) {
    const served = servedBy(g, p);
    const { count, revenue } = b2b(g, p);
    return (
      <Section title="Écosystème">
        <span className="k-muted">{served.length ? `Branchée sur ${served.map((x) => x.name).join(', ')}` : 'Branchée sur aucun produit'} · {count ? `${plural(count, 'client', 'clients')}, ${formatMoney(revenue)} par mois` : 'aucun client sous contrat'}</span>
        <Btn onClick={() => open(`ecosystem:${p.id}`)}>Liens, clients et concurrence</Btn>
      </Section>
    );
  }
  const plugged = bricksOf(g, p);
  const fx = effectChips(platformEffects(g, DATA, p)).slice(0, 4);
  return (
    <Section title="Briques branchées" right={plugged.length ? plural(plugged.length, 'brique', 'briques') : undefined}>
      {plugged.length ? <span className="k-muted">{plugged.map((b) => b.name).join(', ')}</span> : <span className="k-muted">Aucune brique : des fournisseurs extérieurs font le travail et prennent leur part.</span>}
      {fx.length > 0 && (
        <div className="pn-wrap">
          {fx.map((c) => (
            <Chip key={c.key} tone={c.tone}>{c.text}</Chip>
          ))}
        </div>
      )}
      <Btn onClick={() => open(`ecosystem:${p.id}`)}>{plugged.length ? 'Gérer les briques' : 'Voir les briques'}</Btn>
    </Section>
  );
}

/** product list: the way into the ecosystem */
export function EcosystemEntry({ g }: { g: GameState }) {
  if (!g.products.some((p) => p.stage === 'live')) return null;
  const list = bricks(g);
  const revenue = list.reduce((a, b) => a + b2b(g, b).revenue, 0);
  return (
    <Section>
      <Item onClick={() => open('ecosystem')} label="Ouvrir l’écosystème">
        <div className="pn-grow pn-col" style={{ gap: 2 }}>
          <span className="pn-name">Écosystème</span>
          <span className="k-muted">{list.length ? `${plural(list.length, 'brique', 'briques')} · ${formatMoney(revenue)} par mois de clients` : 'Ad-tech, paiement, cloud : construis tes briques'}</span>
        </div>
      </Item>
    </Section>
  );
}

/** creation screen: what a brick asks before it can be started */
export function BrickNote({ g, typeId }: { g: GameState; typeId: string }) {
  const def = brickDef(typeId);
  if (!def) return null;
  const block = brickCreateBlock(g, DATA, typeId);
  return (
    <>
      <span className="k-muted">Brique · {FAMILY_NAME[def.family]} · mise en place {formatMoney(def.setup)} · se vend aux autres sociétés</span>
      {block && <span className="k-muted pn-warn">{block}</span>}
    </>
  );
}
