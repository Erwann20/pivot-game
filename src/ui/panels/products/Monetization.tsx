// Monetization of a product (<productId>:money): how it earns beyond its price. Ads: formats of the era, pressure with
// an annoyance gauge, who sells the slots (network, house sales team, own ad-tech), targeting and the ad market.
// Subscription: free tier, pro tier, trial, yearly plan. Commission: rate, sellers' options, listing fee. Other models:
// the price. Every change is a draft: the estimate (revenue, departures, arrivals) shows before the player validates.
import { useState, type ReactNode } from 'react';
import type { MonetizationSettings } from '../../../engine/core/commands';
import type { GameState, Product, RevenueModelDef } from '../../../engine/core/types';
import { formatMoney, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  ANNUAL_DISCOUNTS,
  FREE_TIERS,
  moneyEffects,
  previewMoney,
  PRO_MAX,
  PRO_MIN,
  TRIAL_DAYS,
  withChange,
  type AdsView,
  type CommissionView,
  type SubView,
} from '../../../engine/systems/monetization';
import { revenuePerUser } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, Seg, Switch } from '../../kit';
import { monthlyRevenue, revenueModel } from '../common/derive';
import { pct } from '../common/labels';
import { Alert, Header, Option, Screen, Section, Stat, useCommand } from '../common/ui';

type Draft = MonetizationSettings;

const NETWORK_SHARE_HALF = 0.5;

/** « +12 % » / « −3 % » / « stable » */
export function signedPct(v: number): string {
  const r = Math.round(v * 100);
  if (r === 0) return 'stable';
  return `${r > 0 ? '+' : '−'}${pct(Math.abs(r))}`;
}

const euros = (v: number) => (v < 10 ? `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : formatMoney(v));

/** how annoying one slot of a format is */
const annoyWord = (a: number) => (a <= 0.5 ? 'Discret' : a <= 1.2 ? 'Gêne moyenne' : a <= 2 ? 'Gênant' : 'Très gênant');

function annoyLabel(v: number): { text: string; color?: string } {
  if (v < 35) return { text: 'Discrète' };
  if (v < 55) return { text: 'Présente', color: 'var(--warn)' };
  if (v < 80) return { text: 'Envahissante', color: 'var(--warn)' };
  return { text: 'Insupportable', color: 'var(--bad)' };
}

export function Monetization({ g, product: p }: { g: GameState; product: Product }) {
  const model = revenueModel(p.revenueModel);
  const [price, setPrice] = useState(p.price);
  const [draft, setDraft] = useState<Draft>({});
  const { run, error, clear } = useCommand();
  if (!model) return null;
  const settings = Object.keys(draft).length ? draft : undefined;
  const change = { price: price !== p.price ? price : undefined, settings };
  const dirty = change.price !== undefined || !!settings;
  const fx = moneyEffects(g, DATA, p, change);
  const preview = dirty ? previewMoney(g, DATA, p, change) : null;
  const perUser = revenuePerUser(g, DATA, withChange(p, change));
  const patch = (d: Draft) => {
    clear();
    setDraft((x) => ({ ...x, ...d }));
  };
  const reset = () => {
    clear();
    setDraft({});
    setPrice(p.price);
  };
  const validate = () => {
    if (change.price !== undefined && !run({ type: 'product/setPrice', productId: p.id, price }).ok) return;
    if (settings && !run({ type: 'product/setMonetization', productId: p.id, settings }).ok) return;
    setDraft({});
  };
  return (
    <Screen>
      <Header title="Monétisation" sub={`${p.name} · ${model.name}`} onBack={() => store.open('produits', p.id)} />
      <div className="pn-stats">
        <Stat label="Par utilisateur" value={euros(perUser)} sub="par mois, au prix du jour" />
        <Stat label="Revenus par mois" value={formatMoney(monthlyRevenue(p))} sub={p.stage === 'live' ? `${formatNumber(p.users)} utilisateurs` : 'Pas encore en ligne'} />
      </div>
      {model.id === 'ads' && fx.ads && <AdsSettings model={model} ads={fx.ads} price={price} setPrice={setPrice} patch={patch} />}
      {model.id === 'subscription' && fx.sub && <SubSettings product={p} model={model} sub={fx.sub} price={price} setPrice={setPrice} draft={draft} patch={patch} />}
      {model.id === 'commission' && fx.commission && <CommissionSettings model={model} c={fx.commission} price={price} setPrice={setPrice} patch={patch} />}
      {!['ads', 'subscription', 'commission'].includes(model.id) && (
        <Section title="Prix">
          <span className="k-muted">{model.blurb}</span>
          <PriceSlider model={model} value={price} onChange={setPrice} />
          <span className="k-muted">Plus cher : chaque utilisateur rapporte plus, mais moins de monde vient et davantage partent.</span>
        </Section>
      )}
      <div style={dirty ? { position: 'sticky', bottom: 0, zIndex: 2 } : undefined}>
        <Section title="Estimation" right={dirty ? 'Avant de valider' : undefined}>
          {preview ? (
            <>
              <div className="pn-wrap">
                <Chip tone={preview.revenue >= 0 ? 'ok' : 'bad'}>Revenu par utilisateur {signedPct(preview.revenue)}</Chip>
                <Chip tone={preview.churn > 0.005 ? 'warn' : 'ok'}>Départs {signedPct(preview.churn)}</Chip>
                <Chip tone={preview.arrivals < -0.005 ? 'warn' : 'ok'}>Arrivées {signedPct(preview.arrivals)}</Chip>
              </div>
              {error && <Alert>{error}</Alert>}
              <div className="pn-btns">
                <Btn onClick={reset}>Annuler</Btn>
                <Btn kind="primary" onClick={validate}>Valider</Btn>
              </div>
            </>
          ) : (
            <span className="k-muted">Change un réglage : l’effet sur les revenus et les départs s’affiche ici avant que tu valides.</span>
          )}
        </Section>
      </div>
    </Screen>
  );
}

function PriceSlider({ model, value, onChange, label, unit }: { model: RevenueModelDef; value: number; onChange: (v: number) => void; label?: string; unit?: string }) {
  const step = model.maxPrice - model.minPrice <= 10 ? 0.5 : 1;
  const u = unit ?? model.priceUnit;
  const fmt = (v: number) => `${v.toLocaleString('fr-FR')} ${u}`;
  return (
    <div className="pn-field">
      <div className="k-between">
        <label className="pn-label" htmlFor="money-price">{label ?? model.priceLabel}</label>
        <b className="pn-num">{fmt(value)}</b>
      </div>
      <input id="money-price" className="pn-range" type="range" min={model.minPrice} max={model.maxPrice} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <div className="k-between k-muted">
        <span>{fmt(model.minPrice)}</span>
        <span>Habituel : {fmt(model.defaultPrice)}</span>
        <span>{fmt(model.maxPrice)}</span>
      </div>
    </div>
  );
}

function Row({ title, right, children }: { title: ReactNode; right?: ReactNode; children?: ReactNode }) {
  return (
    <div className="pn-col" style={{ gap: 2 }}>
      <div className="k-between">
        <span className="pn-name pn-min0">{title}</span>
        {right}
      </div>
      {children}
    </div>
  );
}

// ——— ads ———

function AdsSettings({ model, ads, price, setPrice, patch }: { model: RevenueModelDef; ads: AdsView; price: number; setPrice: (v: number) => void; patch: (d: Draft) => void }) {
  const on = ads.formats.filter((f) => f.on).map((f) => f.def.id);
  const toggle = (id: string) => patch({ formats: on.includes(id) ? on.filter((x) => x !== id) : [...on, id] });
  const annoy = annoyLabel(ads.annoy);
  const m = ads.market;
  return (
    <>
      <Section title="Formats" right={`${on.length} actif${on.length > 1 ? 's' : ''}`}>
        <span className="k-muted">Chaque format ajoute des revenus et de la gêne. Les nouveaux arrivent avec les années.</span>
        <div className="pn-gap">
          {ads.formats.map((f) => {
            const locked = !!f.reason && !f.on;
            return (
              <Option key={f.def.id} on={f.on} disabled={locked} onClick={() => toggle(f.def.id)} label={`${f.def.name}${f.reason ? `, ${f.reason}` : ''}`}>
                <div className="k-between">
                  <span className="pn-name">{f.def.name}</span>
                  {f.reason ? <Chip>{f.reason.length > 22 ? 'Indisponible' : f.reason}</Chip> : <Chip tone={f.def.annoy > 1.2 ? 'warn' : 'ok'}>{annoyWord(f.def.annoy)}</Chip>}
                </div>
                <span className="k-muted">{f.def.blurb}</span>
                {!f.reason && <span className="k-muted">Rapporte {pct(Math.round(f.units * 100))} de ce que rapportent les bannières de 2000.</span>}
                {f.reason && f.reason.length > 22 && <span className="k-muted">{f.reason}.</span>}
              </Option>
            );
          })}
        </div>
      </Section>
      <Section title="Pression publicitaire" right={annoy.text}>
        <PriceSlider model={model} value={price} onChange={setPrice} label="Emplacements par page" unit="par page" />
        <div className="k-between">
          <span className="pn-name">Gêne des utilisateurs</span>
          <b className="pn-num" style={{ color: annoy.color }}>{Math.round(ads.annoy)} sur 100</b>
        </div>
        <Bar pct={ads.annoy} color={annoy.color} />
        <span className="k-muted">Plus d’emplacements : plus de revenus, mais au-delà de « Présente » la satisfaction baisse, moins de visiteurs restent et davantage partent.</span>
      </Section>
      <Section title="Vente des espaces">
        <div className="pn-gap" role="radiogroup" aria-label="Qui vend tes espaces">
          <Option round on={ads.sales === 'network'} onClick={() => patch({ sales: 'network' })} label="Réseau tiers">
            <Row title="Réseau tiers" right={<Chip>Commission {pct(Math.round(ads.network.commission * 100))}</Chip>} />
            <span className="k-muted">{ads.network.commission > NETWORK_SHARE_HALF ? 'Une régie extérieure place des annonces sur tes pages. Rien à faire, mais elle garde plus de la moitié.' : 'Une régie extérieure place des annonces sur tes pages. Rien à faire, mais elle garde près de la moitié.'}</span>
          </Option>
          <Option round on={ads.sales === 'house'} disabled={!ads.house.available} onClick={() => patch({ sales: 'house' })} label="Régie interne">
            <Row title="Régie interne" right={<Chip tone={ads.house.available ? 'ok' : undefined}>{ads.house.available ? `Revenus ${signedPct(ads.house.rel - 1)}` : 'Indisponible'}</Chip>} />
            <span className="k-muted">
              {ads.house.available
                ? `Tes commerciaux vendent ${pct(Math.round(ads.house.share * 100))} des espaces sans commission, à meilleur prix ; le reste part au réseau. ${ads.house.contracts} contrat${ads.house.contracts > 1 ? 's' : ''} d’annonceur en cours : chaque contrat en vend davantage.`
                : 'Il faut au moins un commercial dans l’équipe. Ses contrats d’annonceurs remplissent tes espaces à meilleur prix.'}
            </span>
          </Option>
          <Option round on={ads.sales === 'own'} disabled={!ads.own.available} onClick={() => patch({ sales: 'own' })} label={ads.own.reason ?? 'Ta propre ad-tech'}>
            <Row title="Ta propre ad-tech" right={<Chip>{ads.own.available ? `Revenus ${signedPct(ads.own.rel - 1)}` : 'Grisé'}</Chip>} />
            <span className="k-muted">{ads.own.reason ?? 'Ta plateforme publicitaire vend tes espaces : le meilleur prix, presque sans intermédiaire.'}</span>
          </Option>
        </div>
        {!ads.house.available && <Btn onClick={() => store.open('equipe', 'hire:sales')}>Recruter un commercial</Btn>}
      </Section>
      <Section title="Ciblage" right={`Données ${pct(Math.round(ads.data * 100))}`}>
        <Bar pct={ads.data * 100} />
        <span className="k-muted">Ce que tu sais de tes utilisateurs : comptes, profils, recommandations, outils de mesure.</span>
        <div className="pn-gap" role="radiogroup" aria-label="Ciblage">
          <Option round on={ads.targeting === 'contextual'} onClick={() => patch({ targeting: 'contextual' })} label="Ciblage contextuel">
            <Row title="Contextuel" />
            <span className="k-muted">Les annonces suivent le contenu de la page. Personne ne se sent observé.</span>
          </Option>
          <Option round on={ads.targeting === 'behavioral'} onClick={() => patch({ targeting: 'behavioral' })} label="Ciblage comportemental">
            <Row title="Comportemental" right={<Chip tone="ok">Prix {signedPct(ads.behavioralRel - 1)}</Chip>} />
            <span className="k-muted">Les annonces suivent ce que chacun fait : plus cher pour les annonceurs, un peu de gêne en plus{m.gdpr ? `. RGPD : seuls ${pct(Math.round(ads.consent * 100))} des utilisateurs acceptent` : ''}.</span>
          </Option>
        </div>
        {m.gdpr && ads.consent < 0.6 && <span className="k-muted">Une fonctionnalité « Protection des données personnelles » ferait accepter plus d’utilisateurs.</span>}
      </Section>
      <Section title="Marché publicitaire">
        <span className="pn-text">{m.text}</span>
        <div className="pn-stats">
          <Stat label="Prix du marché" value={`${Math.round(m.climate * 100)} sur 100`} sub={m.climate >= 1.05 ? 'Au-dessus de la normale' : m.climate <= 0.85 ? 'En dessous de la normale' : 'Normal'} tone={m.climate <= 0.85 ? 'warn' : undefined} />
          <Stat label="Bloqueurs de pub" value={pct(Math.round(m.blockers * 100))} sub={m.blockers >= 0.1 ? 'Ils cachent une partie de tes annonces' : 'Encore rares'} tone={m.blockers >= 0.2 ? 'warn' : undefined} />
        </div>
        {m.gdpr && <span className="k-muted">RGPD en vigueur : consentement obligatoire pour le ciblage comportemental.</span>}
        <span className="k-muted">Les prix suivent l’époque : bulle, krach, reprise, mobile, enchères automatiques.</span>
      </Section>
    </>
  );
}

// ——— subscription ———

const PRO_STEPS = [0, 2, 3, 5, 8];

function SubSettings({ product: p, model, sub, price, setPrice, draft, patch }: { product: Product; model: RevenueModelDef; sub: SubView; price: number; setPrice: (v: number) => void; draft: Draft; patch: (d: Draft) => void }) {
  const st = { ...(p.money ?? {}), ...draft };
  const tier = (st.freeTier ?? 'standard') as keyof typeof FREE_TIERS;
  const pro = st.pro ?? 0;
  const proK = pro > 0 ? Math.round(pro / Math.max(0.01, price)) : 0;
  const proOptions = PRO_STEPS.filter((k) => k === 0 || (k >= PRO_MIN && k <= PRO_MAX));
  return (
    <>
      <Section title="Formule standard">
        <PriceSlider model={model} value={price} onChange={(v) => { setPrice(v); if (pro > 0) patch({ pro: Math.round(v * Math.max(2, proK) * 100) / 100 }); }} />
        <div className="pn-stats">
          <Stat label="Passent à la caisse" value={pct(sub.conversion * 100, 1)} sub={`${formatNumber(sub.payers)} abonnés payants`} />
          <Stat label="Désabonnements" value={`${pct(sub.churn * 100, 1)} par mois`} sub={sub.annualShare ? `${pct(Math.round(sub.annualShare * 100))} à l’année` : 'Tous au mois'} tone={sub.churn > 0.08 ? 'warn' : undefined} />
        </div>
      </Section>
      <Section title="Formule gratuite" right={FREE_TIERS[tier].name}>
        <Seg options={(Object.keys(FREE_TIERS) as (keyof typeof FREE_TIERS)[]).map((id) => ({ id, label: FREE_TIERS[id].name }))} value={tier} onChange={(v) => patch({ freeTier: v })} />
        <span className="k-muted">{FREE_TIERS[tier].blurb}</span>
      </Section>
      <Section title="Formule pro" right={pro > 0 ? `${euros(pro)} par mois` : 'Aucune'}>
        <Seg options={proOptions.map((k) => ({ id: String(k), label: k ? `× ${k}` : 'Aucune' }))} value={String(proOptions.includes(proK) ? proK : 0)} onChange={(v) => patch({ pro: Number(v) ? Math.round(price * Number(v) * 100) / 100 : 0 })} />
        <span className="k-muted">
          {pro > 0
            ? `${pct(Math.round(sub.proShare * 100))} des abonnés la prennent. Elle se vend avec des fonctionnalités avancées (niveau 3 ou plus) : tu en as ${sub.advanced}.`
            : `Une formule plus chère pour les plus exigeants. Elle se vend si tes fonctionnalités sont avancées (niveau 3 ou plus) : tu en as ${sub.advanced}.`}
        </span>
      </Section>
      <Section title="Essai et engagement">
        <span className="pn-label">Essai gratuit</span>
        <Seg options={TRIAL_DAYS.map((d) => ({ id: String(d), label: d ? `${d} jours` : 'Aucun' }))} value={String(st.trialDays ?? 0)} onChange={(v) => patch({ trialDays: Number(v) })} />
        <span className="k-muted">Plus d’abonnés qui essaient puis restent ; chaque jour d’essai offert coûte un peu de revenu.</span>
        <span className="pn-label">Remise sur l’abonnement annuel</span>
        <Seg options={ANNUAL_DISCOUNTS.map((d) => ({ id: String(d), label: d ? `−${pct(d * 100)}` : 'Aucune' }))} value={String(st.annual ?? 0)} onChange={(v) => patch({ annual: Number(v) })} />
        <span className="k-muted">Les abonnés à l’année partent moins, mais paient moins cher.</span>
      </Section>
    </>
  );
}

// ——— commission ———

function CommissionSettings({ model, c, price, setPrice, patch }: { model: RevenueModelDef; c: CommissionView; price: number; setPrice: (v: number) => void; patch: (d: Draft) => void }) {
  const on = c.options.filter((o) => o.on).map((o) => o.def.id);
  const toggle = (id: string) => patch({ options: on.includes(id) ? on.filter((x) => x !== id) : [...on, id] });
  return (
    <>
      <Section title="Commission">
        <PriceSlider model={model} value={price} onChange={setPrice} />
        <span className="k-muted">Une commission plus haute rapporte plus par vente, mais les vendeurs vont voir ailleurs.</span>
        <Switch label="Frais de dépôt" detail="Un petit montant fixe par annonce : +10 % de revenus, moins de vendeurs." on={c.listingFee} onChange={(v) => patch({ listingFee: v })} />
      </Section>
      <Section title="Options pour les vendeurs" right={`${on.length} active${on.length > 1 ? 's' : ''}`}>
        <div className="pn-gap">
          {c.options.map((o) => (
            <Option key={o.def.id} on={o.on} disabled={!!o.reason && !o.on} onClick={() => toggle(o.def.id)} label={o.def.name}>
              <div className="k-between">
                <span className="pn-name">{o.def.name}</span>
                {o.reason ? <Chip>{o.reason}</Chip> : <Chip tone="ok">+{pct(Math.round(o.def.arpu * 100))}</Chip>}
              </div>
              <span className="k-muted">{o.def.blurb}</span>
              <span className="k-muted">Revers : {o.def.cost}.</span>
            </Option>
          ))}
        </div>
      </Section>
    </>
  );
}
