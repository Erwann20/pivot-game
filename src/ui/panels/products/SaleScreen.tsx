// Selling one product: the card of the product sheet (put up for sale, the offers waiting) and the screen
// <productId>:sale (what makes the price, each offer with what it changes for the company's cash and the founder's
// fortune and what leaves with the product, accept or turn down). Engine: systems/products/resale.ts.
import type { GameState, Product, ProductOffer } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { fortune } from '../../../engine/systems/finance';
import { BUYER_KIND_NAME, onSale, pendingOffers, productSaleRefusal, productValue, saleImpact, SALE_OFFER_DAYS } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Btn, Chip, confirmDialog } from '../../kit';
import { pct, plural } from '../common/labels';
import { Alert, Empty, Header, Item, Screen, Section, Stat, useCommand } from '../common/ui';

const times = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

/** « 1,2 fois sa valeur estimée, 20 % de plus » */
export function ratioText(ratio: number): string {
  const r = Math.round(ratio * 100) / 100;
  if (Math.abs(r - 1) < 0.03) return '1 fois sa valeur estimée, ni plus ni moins';
  return r > 1 ? `${times(r)} fois sa valeur estimée, ${pct(Math.round((r - 1) * 100))} de plus` : `${times(r)} fois sa valeur estimée, ${pct(Math.round((1 - r) * 100))} de moins`;
}

/** on the product sheet: put it up for sale, or the offers waiting */
export function SaleCard({ g, product: p }: { g: GameState; product: Product }) {
  const { run, error } = useCommand();
  const selling = onSale(p);
  const offers = pendingOffers(p);
  const no = productSaleRefusal(g, p);
  const value = productValue(g, DATA, p).value;
  const open = () => store.open('produits', `${p.id}:sale`);
  return (
    <Section title="Vendre ce produit" right={selling ? <Chip tone="accent">En vente</Chip> : `Valeur estimée ${formatMoney(value)}`}>
      {!selling && (
        <>
          <span className="pn-text">Des concurrents, des grands groupes ou des fonds te font une offre en deux à six semaines. Tu restes libre de refuser.</span>
          {no ? <Alert>{no}</Alert> : (
            <div className="pn-btns">
              <Btn kind="primary" onClick={() => run({ type: 'product/putOnSale', productId: p.id })}>Mettre en vente</Btn>
              <Btn onClick={open}>Ce qui fait le prix</Btn>
            </div>
          )}
        </>
      )}
      {selling && !offers.length && <span className="pn-text">Les acheteurs étudient le dossier : les premières offres arrivent dans les semaines qui viennent.</span>}
      {offers.length > 0 && (
        <div className="pn-list">
          {offers.map((o) => (
            <Item key={o.id} onClick={open} label={`Offre de ${o.buyer}`}>
              <div className="pn-grow pn-col" style={{ gap: 1 }}>
                <b className="pn-name">{o.buyer} · {formatMoney(o.price)}</b>
                <span className="k-muted">{BUYER_KIND_NAME[o.kind]} · jusqu’au {formatDate(o.expiresDay)}</span>
              </div>
            </Item>
          ))}
        </div>
      )}
      {selling && <div className="pn-btns"><Btn onClick={open}>{offers.length ? 'Voir les offres' : 'Suivre la vente'}</Btn></div>}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

function OfferCard({ g, product: p, offer: o, fortuneNow }: { g: GameState; product: Product; offer: ProductOffer; fortuneNow: number }) {
  const { run, error } = useCommand();
  const value = productValue(g, DATA, p).value;
  const x = saleImpact(g, DATA, p, o.price, fortuneNow);
  const accept = async () => {
    const yes = await confirmDialog({
      title: `Vendre ${p.name} à ${o.buyer} ?`,
      body: `${formatMoney(o.price)} entrent dans ta trésorerie. ${p.name} part avec ses ${formatNumber(x.usersLost)} utilisateurs et devient un concurrent tenu par ${o.buyer}. Ton équipe reste chez toi.`,
      ok: 'Vendre',
      danger: true,
    });
    if (yes) run({ type: 'product/answerSale', productId: p.id, offerId: o.id, accept: true }, () => store.open('produits', p.id));
  };
  return (
    <section className="k-card pn-col" style={{ gap: 10 }} aria-label={`Offre de ${o.buyer}`}>
      <div className="k-between" style={{ gap: 8 }}>
        <div className="pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-title pn-ellipsis">{o.buyer}</span>
          <span className="k-muted">Reçue le {formatDate(o.day)} · valable jusqu’au {formatDate(o.expiresDay)}</span>
        </div>
        <Chip tone={o.kind === 'giant' ? 'accent' : undefined}>{BUYER_KIND_NAME[o.kind]}</Chip>
      </div>
      <div className="pn-stats">
        <Stat label="Prix proposé" value={formatMoney(o.price)} sub={ratioText(value > 0 ? o.price / value : 1)} tone="ok" />
        <Stat label="Ta trésorerie" value={formatMoney(x.cashAfter)} sub={`${formatMoney(o.price, { sign: true })} aujourd’hui`} tone="ok" />
        <Stat label="Ta fortune" value={`≈ ${formatMoney(x.fortuneAfter)}`} sub={`${formatMoney(x.fortuneAfter - x.fortuneNow, { sign: true })} environ`} tone={x.fortuneAfter < x.fortuneNow ? 'warn' : 'ok'} />
        <Stat label="Ce que tu perds" value={`${formatMoney(x.revenueLost)} par mois`} sub={`${formatNumber(x.usersLost)} utilisateurs`} tone="warn" />
      </div>
      <span className="pn-text">
        {p.name} devient un concurrent tenu par {o.buyer}, avec ses utilisateurs. {x.people ? `${plural(x.people, 'personne travaille', 'personnes travaillent')} dessus : elles restent chez toi, libres pour tes autres projets.` : 'Personne ne travaille dessus en ce moment.'}
      </span>
      {error && <Alert>{error}</Alert>}
      <div className="pn-btns">
        <Btn kind="primary" onClick={accept}>Accepter</Btn>
        <Btn onClick={() => run({ type: 'product/answerSale', productId: p.id, offerId: o.id, accept: false })}>Refuser</Btn>
      </div>
    </section>
  );
}

const FACTOR_TEXT: { key: keyof ReturnType<typeof productValue>['factors']; label: string; text: (v: number) => string }[] = [
  { key: 'growth', label: 'Croissance', text: (v) => (v > 1.05 ? 'il grandit vite' : v < 0.95 ? 'il perd des utilisateurs' : 'stable') },
  { key: 'share', label: 'Part de marché', text: (v) => (v > 1.1 ? 'un leader de son marché' : v > 0.95 ? 'une place solide' : 'un petit acteur') },
  { key: 'quality', label: 'Qualité', text: (v) => (v >= 1.05 ? 'bien fait' : v <= 0.92 ? 'à reprendre' : 'correcte') },
  { key: 'margin', label: 'Marge', text: (v) => (v >= 1.02 ? 'rentable' : v <= 0.85 ? 'il coûte plus qu’il ne rapporte' : 'juste à l’équilibre') },
];

export function SaleScreen({ g, product: p }: { g: GameState; product: Product }) {
  const { run, error } = useCommand();
  const v = productValue(g, DATA, p);
  const selling = onSale(p);
  const offers = pendingOffers(p);
  const past = (p.sale?.offers ?? []).filter((o) => o.status !== 'pending').slice(0, 6);
  const no = productSaleRefusal(g, p);
  const fortuneNow = fortune(g, DATA);
  const back = () => store.open('produits', p.id);
  return (
    <Screen>
      <Header title={`Vendre ${p.name}`} sub={p.sold ? `Vendu à ${p.sold.buyer}` : `Valeur estimée ${formatMoney(v.value)}`} onBack={back} />
      {p.sold && <Alert tone="info">{p.name} a été vendu à {p.sold.buyer} le {formatDate(p.sold.day)} pour {formatMoney(p.sold.price)}.</Alert>}
      {!p.sold && (
        <>
          <Section title={selling ? 'Offres en cours' : 'Mettre en vente'} right={selling ? <Chip tone="accent">En vente</Chip> : undefined}>
            {!selling && <span className="pn-text">Des concurrents de son marché, des grands groupes et des fonds étudient le dossier : une à trois offres arrivent en deux à six semaines, chacune valable {SALE_OFFER_DAYS} jours. Tu acceptes la meilleure, ou aucune.</span>}
            {offers.length > 0 && <span className="pn-text">{offers.length > 1 ? `${offers.length} acheteurs font une offre : accepte la meilleure, ou aucune.` : 'Un acheteur fait une offre : accepte-la, ou attends les suivantes.'} L’argent entre dans la trésorerie de {g.company.name}.</span>}
            {selling && !offers.length && <Empty>Les acheteurs étudient le dossier : les premières offres arrivent dans les semaines qui viennent.</Empty>}
            {!selling && (no ? <Alert>{no}</Alert> : <Btn kind="primary" onClick={() => run({ type: 'product/putOnSale', productId: p.id })}>Mettre en vente</Btn>)}
            {error && <Alert>{error}</Alert>}
          </Section>
          {offers.map((o) => <OfferCard key={o.id} g={g} product={p} offer={o} fortuneNow={fortuneNow} />)}
          <Section title="Ce qui fait le prix" right={v.multiple > 0 ? `${times(Math.round(v.multiple * 10) / 10)} fois ses revenus annuels` : 'Sans revenus'}>
            <span className="pn-text">Un acheteur paie un multiple des revenus de l’année ({formatMoney(v.revenue * 12)}), plus ce que valent ses {formatNumber(v.users)} utilisateurs. L’époque compte beaucoup : la bulle de 2000 paie cher, les krachs de 2001 et 2008 très peu.</span>
            <div className="pn-line"><span>Époque : multiple des revenus</span><span>× {times(Math.round(v.factors.era * 10) / 10)}</span></div>
            {FACTOR_TEXT.map((f) => (
              <div key={f.key} className="pn-line sub"><span>{f.label} : {f.text(v.factors[f.key])}</span><span>× {times(Math.round(v.factors[f.key] * 100) / 100)}</span></div>
            ))}
            <span className="k-muted">Un concurrent paie un peu plus que la valeur, un grand groupe davantage, un fonds un peu moins.</span>
          </Section>
          {selling && (
            <Section>
              <Btn kind="danger" onClick={() => run({ type: 'product/stopSale', productId: p.id })}>Retirer de la vente</Btn>
            </Section>
          )}
        </>
      )}
      {past.length > 0 && (
        <Section title="Offres passées">
          {past.map((o) => (
            <div key={o.id} className="pn-line sub"><span>{o.buyer} · {formatMoney(o.price)}</span><span>{o.status === 'rejected' ? 'refusée' : o.status === 'accepted' ? 'acceptée' : 'expirée'}</span></div>
          ))}
        </Section>
      )}
    </Screen>
  );
}
