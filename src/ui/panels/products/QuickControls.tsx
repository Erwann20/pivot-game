// The settings changed most often, right on the product sheet, in one click each (no screen to open): the products as
// a row of chips (phones), the basic advertising budget, a campaign on the recommended channel, the board's heading,
// one more machine, and the features worth adding next. Each change is applied at once, with « Annuler » for a few
// seconds instead of a confirmation.
import type { GameState, Heading, Product } from '../../../engine/core/types';
import { formatMoney, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { machinesOnSale } from '../../../engine/systems/infra/rules';
import { featureOpen } from '../../../engine/systems/market/model';
import { isBrick } from '../../../engine/systems/platforms/rules';
import { activeCampaigns, campaignForecast, campaignRefusal, channelBudget, hasRole, managerOf, MAX_ACTIVE, openChannels } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { act, Btn, Chip, MenuButton, toast, type MenuGroup } from '../../kit';
import { ProductLogo } from '../brand/Logo';
import { productAlerts, productType } from '../common/derive';
import { pct, plural } from '../common/labels';
import { Section } from '../common/ui';
import { quickPost } from '../team/TeamList';
import { HEADING_LABEL } from './Board';
import { bestValue, isNew } from './featureGroups';

/** the product shown when the « Produits » section opens on a phone: the last one opened, else the first live one */
let current: string | null = null;
export function currentProduct(g: GameState): Product | undefined {
  const open = g.products.filter((p) => p.stage !== 'closed');
  return open.find((p) => p.id === current) ?? open.find((p) => p.stage === 'live' && !isBrick(p)) ?? open[0];
}
export function rememberProduct(id: string): void {
  current = id;
}

/** phones: the products as chips over the sheet (one touch to switch), « Tous » for the overview, « + » to create */
export function ProductStrip({ g, on }: { g: GameState; on: string | 'all' | 'new' }) {
  const open = g.products.filter((p) => p.stage !== 'closed');
  return (
    <nav className="pd-strip" aria-label="Tes produits">
      <button className={`pd-chip ${on === 'all' ? 'on' : ''}`} aria-current={on === 'all' || undefined} onClick={() => store.open('produits', 'liste')}>
        Tous
      </button>
      {open.map((p) => {
        const warn = productAlerts(g, p).some((a) => a.tone === 'warn');
        return (
          <button key={p.id} className={`pd-chip ${on === p.id ? 'on' : ''}`} aria-current={on === p.id || undefined} onClick={() => store.open('produits', p.id)}>
            <ProductLogo g={g} p={p} size={24} />
            <span>{p.name}</span>
            {warn && <i className="pd-chip-dot" aria-label="à surveiller" />}
          </button>
        );
      })}
      <button className={`pd-chip add ${on === 'new' ? 'on' : ''}`} onClick={() => store.open('produits', 'new')} aria-label="Nouveau produit">
        + Nouveau
      </button>
    </nav>
  );
}

const AD_STEPS = [0, 1000, 3000, 10000, 30000];
const shortMoney = (v: number) => (v === 0 ? 'Aucune' : v >= 1000 ? `${(v / 1000).toLocaleString('fr-FR')} k€` : `${v} €`);

/** « Réglages » of a live product: advertising, campaign, heading of the board, machines */
export function PilotCard({ g, product: p }: { g: GameState; product: Product }) {
  if (p.stage === 'closed') return null;
  const service = isBrick(p);
  const pm = managerOf(g, p);
  const auto = !!p.board?.auto && !!pm;
  // nothing to set before the launch (unless a product manager steers it)
  if (p.stage !== 'live' && !auto) return null;
  return (
    <Section title="Réglages" className="pd-pilot">
      {p.stage === 'live' && !service && <AdRow product={p} />}
      {p.stage === 'live' && !service && <CampaignRow g={g} product={p} />}
      {auto && <HeadingRow product={p} />}
      {p.stage === 'live' && <MachineRow g={g} product={p} />}
    </Section>
  );
}

function Row({ label, value, children }: { label: string; value?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="pd-set">
      <div className="pd-set-head">
        <span className="pn-name">{label}</span>
        {value !== undefined && <span className="k-muted">{value}</span>}
      </div>
      {children}
    </div>
  );
}

function AdRow({ product: p }: { product: Product }) {
  const steps = AD_STEPS.includes(p.marketing) ? AD_STEPS : [...AD_STEPS, p.marketing].sort((a, b) => a - b);
  const set = (v: number) => {
    if (v === p.marketing) return;
    const before = p.marketing;
    act({ type: 'product/setMarketing', productId: p.id, budget: v }, v ? `Publicité de ${p.name} : ${formatMoney(v)} par mois.` : `Plus de publicité pour ${p.name}.`, [{ type: 'product/setMarketing', productId: p.id, budget: before }]);
  };
  return (
    <Row label="Publicité par mois" value={p.marketing ? 'payée en fin de mois' : 'bouche-à-oreille seul'}>
      <div className="pn-hscroll" role="radiogroup" aria-label={`Publicité par mois pour ${p.name}`}>
        {steps.map((v) => (
          <button key={v} role="radio" aria-checked={v === p.marketing} className={`pn-pill ${v === p.marketing ? 'on' : ''}`} onClick={() => set(v)} aria-label={v ? `${formatMoney(v)} par mois` : 'Aucune publicité'}>
            {shortMoney(v)}
          </button>
        ))}
      </div>
    </Row>
  );
}

function CampaignRow({ g, product: p }: { g: GameState; product: Product }) {
  const active = activeCampaigns(p);
  if (!hasRole(g, 'marketing')) {
    return (
      <Row label="Campagne" value="il faut quelqu’un du marketing">
        <Btn onClick={() => quickPost(g, 'marketing')}>Recruter au marketing</Btn>
      </Row>
    );
  }
  const channels = openChannels(g, DATA);
  const launch = (ch: (typeof channels)[number], budget: number) => {
    const r = store.dispatch({ type: 'product/launchCampaign', productId: p.id, channel: ch.id, budget, days: ch.days });
    if (!r.ok) toast(r.reason, 'bad');
    else toast(`Campagne ${ch.name} en préparation (${formatMoney(budget)}).`, 'ok', () => store.dispatch({ type: 'product/stopCampaign', productId: p.id, campaignId: r.id! }));
  };
  // the channel proposed first: the most users per euro among those the company can run now
  const best = channels
    .map((ch) => {
      const budget = channelBudget(g, DATA, ch)[0];
      return { ch, budget, ok: !campaignRefusal(g, DATA, p, ch.id, budget, ch.days), rate: campaignForecast(g, DATA, ch, budget, ch.days) / Math.max(1, budget) };
    })
    .filter((x) => x.ok)
    .sort((x, y) => y.rate - x.rate)[0];
  const menu = (): MenuGroup[] => [
    {
      title: 'Canal, budget conseillé',
      items: channels.map((ch) => {
        const budget = channelBudget(g, DATA, ch)[0];
        const refusal = campaignRefusal(g, DATA, p, ch.id, budget, ch.days);
        const users = Math.round(campaignForecast(g, DATA, ch, budget, ch.days) / 10) * 10;
        return {
          label: `${ch.name} · ${formatMoney(budget)}`,
          detail: refusal ?? `${ch.days} jours · environ ${plural(users, 'utilisateur', 'utilisateurs')}`,
          disabled: !!refusal,
          onSelect: () => launch(ch, budget),
        };
      }),
    },
    { items: [{ label: 'Budget et durée sur mesure…', detail: 'Et les bilans des campagnes passées', onSelect: () => store.open('produits', `${p.id}:campaigns`) }] },
  ];
  return (
    <Row label="Campagne" value={active.length ? `${active.length} sur ${MAX_ACTIVE} en cours` : 'aucune en cours'}>
      <div className="pn-btns">
        {active.length < MAX_ACTIVE && best && (
          <Btn kind="soft" onClick={() => launch(best.ch, best.budget)}>
            Lancer : {best.ch.name} · {formatMoney(best.budget)}
          </Btn>
        )}
        {active.length < MAX_ACTIVE && (
          <MenuButton kind="plain" label={`Choisir le canal d’une campagne pour ${p.name}`} groups={menu} width={360}>
            {best ? 'Autre canal' : 'Lancer une campagne'}
          </MenuButton>
        )}
        {active.length > 0 && <Btn kind="plain" onClick={() => store.open('produits', `${p.id}:campaigns`)}>Suivre</Btn>}
      </div>
    </Row>
  );
}

function HeadingRow({ product: p }: { product: Product }) {
  const now = p.board!.heading;
  const set = (h: Heading) => {
    if (h === now) return;
    act({ type: 'product/setAutopilot', productId: p.id, on: true, heading: h }, `Cap de ${p.name} : ${HEADING_LABEL[h].toLowerCase()}.`, [{ type: 'product/setAutopilot', productId: p.id, on: true, heading: now }]);
  };
  return (
    <Row label="Cap du chef de produit" value="ce qu’il fait passer en premier">
      <div className="pn-hscroll" role="radiogroup" aria-label={`Cap de ${p.name}`}>
        {(Object.keys(HEADING_LABEL) as Heading[]).map((h) => (
          <button key={h} role="radio" aria-checked={h === now} className={`pn-pill ${h === now ? 'on' : ''}`} onClick={() => set(h)}>
            {HEADING_LABEL[h]}
          </button>
        ))}
      </div>
    </Row>
  );
}

function MachineRow({ g, product: p }: { g: GameState; product: Product }) {
  const load = Math.round(p.load * 100);
  const tone = p.load > 1 ? 'bad' : p.load > 0.8 ? 'warn' : 'ok';
  const site = p.host && p.host !== 'cloud' ? g.infra?.sites.find((s) => s.id === p.host) : undefined;
  const model = machinesOnSale(g.clock.day, 'web')[0];
  return (
    <Row label="Serveurs" value={<Chip tone={tone}>{`Charge ${pct(load)}`}</Chip>}>
      <div className="pn-btns">
        {!p.host && <Btn onClick={() => act({ type: 'product/addServer', productId: p.id }, `Un serveur de plus pour ${p.name}.`, [{ type: 'product/removeServer', productId: p.id }])}>Ajouter un serveur</Btn>}
        {site && model && (
          <Btn onClick={() => act({ type: 'infra/buy', siteId: site.id, model: model.id, productId: p.id }, `${model.name} commandée pour ${p.name} (${formatMoney(site.kind === 'dedicated' ? model.rent : model.price)}).`)}>
            {site.kind === 'dedicated' ? 'Louer' : 'Ajouter'} une machine · {formatMoney(site.kind === 'dedicated' ? model.rent : model.price)}
          </Btn>
        )}
        <Btn kind="plain" onClick={() => store.open('produits', `infra:product:${p.id}`)}>Détail</Btn>
      </div>
    </Row>
  );
}

/** the features worth adding next (ready, newest wave first, most valued), each added in one click; the full list
 *  stays one touch away */
export function FeatureIdeas({ g, product: p }: { g: GameState; product: Product }) {
  const type = productType(p.typeId);
  if (!type || p.stage === 'closed') return null;
  const y = yearOf(g.clock.day);
  const has = new Set(p.features.map((f) => f.id));
  const ideas = type.features
    .filter((f) => !has.has(f.id) && featureOpen(f, y) && (f.requires ?? []).every((r) => has.has(r)))
    .sort((a, b) => Number(isNew(b, y)) - Number(isNew(a, y)) || bestValue(b) - bestValue(a))
    .slice(0, 3);
  const add = (id: string, name: string) => act({ type: 'product/addFeature', productId: p.id, featureId: id, mode: 'careful' }, `« ${name} » ajoutée au tableau de ${p.name}.`, [{ type: 'product/removeFeature', productId: p.id, featureId: id }]);
  return (
    <div className="pn-col" style={{ gap: 4 }}>
      <span className="k-kicker">À ajouter</span>
      {!ideas.length && <span className="k-muted">Rien de nouveau à ajouter pour l’instant.</span>}
      {ideas.map((f) => (
        <div key={f.id} className="k-between" style={{ minHeight: 44 }}>
          <span className="pn-col pn-min0" style={{ gap: 0 }}>
            <span className="pn-name pn-ellipsis">{f.name}{isNew(f, y) && <Chip tone="accent">Nouveauté</Chip>}</span>
            <span className="k-muted pn-ellipsis">{f.blurb}</span>
          </span>
          <Btn label={`Ajouter « ${f.name} »`} onClick={() => add(f.id, f.name)}>Ajouter</Btn>
        </div>
      ))}
      <Btn kind="plain" onClick={() => store.open('produits', `${p.id}:features`)}>Toutes les fonctionnalités</Btn>
    </div>
  );
}

