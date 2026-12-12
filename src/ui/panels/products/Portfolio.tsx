// Portfolio (sub « portfolio »): the products side by side (growth, revenue, margin, team, load, market), the course of
// each (invest, keep, harvest), the dedicated teams spread among them, the marketing envelope, the big decisions (stop,
// sell, merge) and the markets open for a next product (engine: systems/products/portfolio.ts).
import { useState } from 'react';
import type { GameState, Stance } from '../../../engine/core/types';
import { formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  MARKET_STAGE_NAME,
  marketingSplit,
  mergeRefusal,
  mergeShare,
  portfolioView,
  saleOffer,
  sellRefusal,
  STANCE_NAME,
  STANCE_TEXT,
  type PortfolioRow,
} from '../../../engine/systems/products';
import { DEFAULT_MARKETING_BUDGET } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Btn, Chip, Tile } from '../../kit';
import { initial, productColor } from '../common/derive';
import { pct, plural } from '../common/labels';
import { Alert, Confirm, Header, Pills, Screen, Section, Stepper, useCommand } from '../common/ui';

const STANCES: { id: Stance; label: string }[] = (['grow', 'steady', 'harvest'] as Stance[]).map((id) => ({ id, label: STANCE_NAME[id] }));

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${formatMoney(Math.abs(Math.round(v)))}`;

export function Portfolio({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  const v = portfolioView(g, DATA);
  const live = v.rows.filter((r) => r.product.stage === 'live');
  const head = g.org?.heads.marketing ? g.people.find((x) => x.id === g.org!.heads.marketing) : undefined;
  const split = marketingSplit(g, DATA);
  const [spreadNote, setSpreadNote] = useState<string | null>(null);
  return (
    <Screen>
      <Header title="Portefeuille" sub={`${plural(v.rows.length, 'produit', 'produits')} · ${formatMoney(live.reduce((a, r) => a + r.revenue, 0))} par mois`} onBack={() => store.open('produits', null)} />
      {error && <Alert>{error}</Alert>}
      {v.rows.length < 2 && (
        <Alert tone="info">Un deuxième produit relance la croissance quand ton marché s’essouffle : tes utilisateurs le découvrent, un compte unique double l’effet, et un marché qui vient d’ouvrir grandit tout seul quelques années.</Alert>
      )}
      {v.rows.map((r) => <ProductRow key={r.product.id} g={g} r={r} rows={v.rows} />)}

      <Section title="Équipes" right="Une équipe par produit">
        <span className="k-muted">Chaque produit a son équipe. Répartir déplace les développeurs, designers, supports et marketeurs d’une équipe à l’autre selon le cap et les besoins de chaque produit, et ramène chez eux ceux que tu as prêtés.</span>
        {spreadNote && <span className="pn-text">{spreadNote}</span>}
        <div className="pn-btns">
          <Btn kind="primary" onClick={() => run({ type: 'team/spread' }, (id) => setSpreadNote(Number(id) ? `${plural(Number(id), 'personne change', 'personnes changent')} d’équipe.` : 'Les équipes sont déjà bien réparties.'))}>Répartir l’équipe</Btn>
          <Btn onClick={() => store.open('equipe', 'org')}>Organigramme</Btn>
        </div>
      </Section>

      <Section title="Marketing" right={head ? `Géré par ${head.name.split(' ')[0]}` : 'Produit par produit'}>
        {head ? (
          <>
            <Stepper label="Enveloppe mensuelle des campagnes" value={g.org?.marketingBudget ?? DEFAULT_MARKETING_BUDGET} step={250} max={50000} suffix="€" onChange={(amount) => run({ type: 'team/setMarketingBudget', amount })} />
            <div className="pn-col" style={{ gap: 4 }}>
              {split.map((x) => (
                <div key={x.product.id} className="k-between pn-text">
                  <span className="pn-ellipsis">{x.product.name}</span>
                  <b className="pn-num">{pct(Math.round(x.share * 100))}</b>
                </div>
              ))}
            </div>
            <span className="k-muted">L’enveloppe se partage selon le cap de chaque produit et la place qui reste sur son marché. Un produit en récolte n’a plus de campagnes.</span>
          </>
        ) : (
          <>
            <span className="k-muted">Sans responsable marketing, tu règles le budget de chaque produit sur sa fiche. Un responsable partage une enveloppe entre les produits selon leur cap.</span>
            <div className="pn-btns">
              <Btn onClick={() => store.open('equipe', 'org')}>Nommer un responsable</Btn>
            </div>
          </>
        )}
      </Section>

      <Section title="Marchés ouverts" right="Pour un prochain produit">
        {!v.markets.length && <span className="k-muted">Aucun autre marché ouvert pour l’instant.</span>}
        <div className="pn-col" style={{ gap: 8 }}>
          {v.markets.map((m) => (
            <div key={m.typeId} className="k-between" style={{ gap: 8 }}>
              <div className="pn-col pn-min0" style={{ gap: 0 }}>
                <span className="pn-name pn-ellipsis">{m.name}</span>
                <span className="k-muted pn-ellipsis">{formatNumber(Math.round(m.potential))} internautes intéressés · {pct(Math.round(m.room * 100))} à conquérir · {plural(m.rivals, 'concurrent', 'concurrents')}</span>
              </div>
              <Chip tone={m.stage === 'wave' ? 'accent' : m.stage === 'stalling' ? 'warn' : undefined}>{MARKET_STAGE_NAME[m.stage]}</Chip>
            </div>
          ))}
        </div>
        <div className="pn-btns">
          <Btn kind="primary" onClick={() => store.open('produits', 'new')}>Lancer un produit</Btn>
          <Btn onClick={() => store.open('marche', 'group')}>Filiales et rachats</Btn>
        </div>
      </Section>
    </Screen>
  );
}

function ProductRow({ g, r, rows }: { g: GameState; r: PortfolioRow; rows: PortfolioRow[] }) {
  const { run, error } = useCommand();
  const [ask, setAsk] = useState<null | 'close' | 'sell' | 'merge'>(null);
  const [into, setInto] = useState<string | null>(null);
  const p = r.product;
  const live = p.stage === 'live';
  const others = rows.filter((x) => x.product.id !== p.id && x.product.stage === 'live');
  const target = others.find((x) => x.product.id === into)?.product ?? others[0]?.product;
  const offer = live ? saleOffer(g, DATA, p) : null;
  const sellNo = sellRefusal(p);
  const mergeNo = mergeRefusal(p, target);
  return (
    <section className="k-card pn-col" style={{ gap: 10 }} aria-label={p.name}>
      <button className="k-row" style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, color: 'inherit', font: 'inherit' }} onClick={() => store.open('produits', p.id)} aria-label={`Ouvrir ${p.name}`}>
        <Tile letter={initial(p.name)} color={productColor(g, p)} size={40} />
        <div className="pn-grow pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-title pn-ellipsis">{p.name}</span>
          <span className="k-muted pn-ellipsis">{r.market ? `${r.market.name} · ${MARKET_STAGE_NAME[r.market.stage].toLowerCase()}` : p.typeId}</span>
        </div>
        {r.market && <Chip tone={r.market.stage === 'wave' ? 'accent' : r.market.stage === 'stalling' ? 'warn' : r.market.stage === 'growing' ? 'ok' : undefined}>{pct(Math.round(r.market.room * 100))} libre</Chip>}
      </button>
      {error && <Alert>{error}</Alert>}
      <div className="pn-stats" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
        <Mini label="Utilisateurs" value={formatNumber(Math.round(r.users))} sub={r.growth === null ? 'Pas encore d’historique' : `${r.growth >= 0 ? '+' : '−'}${pct(Math.abs(Math.round(r.growth * 100)))} en 3 mois`} tone={r.growth !== null && r.growth < 0 ? 'warn' : undefined} />
        <Mini label="Revenus" value={formatMoney(Math.round(r.revenue))} sub="par mois" />
        <Mini label="Marge" value={signed(r.margin)} sub={`coûts ${formatMoney(Math.round(r.costs.total))}`} tone={r.margin < 0 ? 'warn' : 'ok'} />
        <Mini label={r.crew ? r.crew.name : 'Équipe'} value={plural(r.team.length, 'personne', 'personnes')} sub={[r.pm ? `chef ${r.pm.name.split(' ')[0]}` : 'sans chef', r.lentIn ? `${r.lentIn} prêté${r.lentIn > 1 ? 's' : ''} ici` : '', r.lentOut ? `${r.lentOut} prêté${r.lentOut > 1 ? 's' : ''} ailleurs` : ''].filter(Boolean).join(' · ')} />
        <Mini label="Charge" value={live ? pct(Math.round(r.load * 100)) : '—'} sub={r.outage ? `${formatNumber(r.outage)} perdus en pannes` : 'serveurs'} tone={r.load > 1 || r.outage ? 'warn' : undefined} />
        <Mini label="Serveurs" value={formatMoney(Math.round(r.costs.servers))} sub="par mois" />
      </div>
      <Pills label={`Cap de ${p.name}`} options={STANCES} value={r.stance} onChange={(stance) => run({ type: 'product/setStance', productId: p.id, stance })} />
      <span className="k-muted">{STANCE_TEXT[r.stance]}</span>
      {ask === null && (
        <div className="pn-btns">
          {live && <Btn onClick={() => setAsk('sell')} disabled={!!sellNo}>Vendre</Btn>}
          {live && others.length > 0 && <Btn onClick={() => setAsk('merge')}>Fusionner</Btn>}
          <Btn kind="danger" onClick={() => setAsk('close')}>Arrêter</Btn>
        </div>
      )}
      {ask === 'close' && (
        <Confirm question={`Arrêter ${p.name} ? ${live ? `Ses ${formatNumber(p.users)} utilisateurs partent, son équipe est libre.` : 'Le travail fait est perdu.'}`} confirm="Arrêter" onCancel={() => setAsk(null)} onConfirm={() => run({ type: 'product/close', productId: p.id }, () => setAsk(null))} />
      )}
      {ask === 'sell' && offer && (
        <Confirm
          question={`${offer.buyer ? offer.buyer.name : 'Un groupe de médias'} rachète ${p.name} pour ${formatMoney(Math.round(offer.price))}. Ses utilisateurs partent avec, son équipe reste chez toi.`}
          confirm="Vendre"
          onCancel={() => setAsk(null)}
          onConfirm={() => run({ type: 'product/sell', productId: p.id }, () => setAsk(null))}
        />
      )}
      {ask === 'merge' && target && (
        <div className="pn-col" style={{ gap: 8 }}>
          {others.length > 1 && <Pills label="Fusionner dans" options={others.map((x) => ({ id: x.product.id, label: x.product.name }))} value={target.id} onChange={setInto} />}
          <Confirm
            question={mergeNo ?? `Fusionner ${p.name} dans ${target.name} : environ ${pct(Math.round(mergeShare(g, DATA, p, target) * 100))} de ses utilisateurs suivent, son équipe rejoint celle de ${target.name}, et le code de ${target.name} prend un peu de dette.`}
            confirm="Fusionner"
            onCancel={() => setAsk(null)}
            onConfirm={() => run({ type: 'product/merge', productId: p.id, intoId: target.id }, () => setAsk(null))}
          />
        </div>
      )}
    </section>
  );
}

function Mini({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'ok' | 'warn' }) {
  return (
    <div className="pn-col" style={{ gap: 0, minWidth: 0 }}>
      <span className="k-muted pn-ellipsis">{label}</span>
      <b className="pn-num pn-ellipsis" style={{ fontSize: 15, fontWeight: 900, color: tone === 'warn' ? 'var(--warn)' : undefined }}>{value}</b>
      {sub && <span className="k-muted pn-ellipsis" style={{ fontSize: 12 }}>{sub}</span>}
    </div>
  );
}
