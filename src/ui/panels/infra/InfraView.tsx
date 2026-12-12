// The Infrastructure screen, inside the « produits » panel (docs/v1.md section 6):
// infra (overview: products, sites, work, tiers to open) · infra:site:<id> (the room grid or the rented machines) ·
// infra:machine:<id> (one machine: upgrades, replacement, resale, product) · infra:product:<id> (load by role, host) ·
// infra:delegation (who runs the machines in the player's place: Delegation.tsx).
import { useState } from 'react';
import type { InfraSite } from '../../../engine/core/infraTypes';
import type { GameState } from '../../../engine/core/types';
import { formatNumber, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { CLOUD, ROOM_BY_OFFICE, SITES } from '../../../engine/data/machines';
import { infraBacklog, infraDelegated, infraOf, infraMonthlyCost, siteDef, siteMetrics } from '../../../engine/systems/infra';
import { store } from '../../../game/store';
import { Btn, Chip } from '../../kit';
import { AssignPicker } from '../common/AssignPicker';
import { pct, plural } from '../common/labels';
import { Alert, Header, Item, Screen, Section, Stat, useCommand } from '../common/ui';
import { DelegationCard, DelegationScreen } from './Delegation';
import { MachineScreen } from './MachineScreen';
import { ProductHost } from './ProductHost';
import { SiteScreen } from './SiteScreen';
import { chipTone, hostLabel, money, siteMonthly } from './shared';
import './infra.css';

export function InfraView({ g, sub }: { g: GameState; sub: string }) {
  const [, kind, id] = sub.split(':');
  const infra = infraOf(g);
  if (kind === 'site') {
    const site = infra.sites.find((x) => x.id === id);
    if (site) return <SiteScreen g={g} site={site} />;
  }
  if (kind === 'machine') {
    const m = infra.machines.find((x) => x.id === id);
    if (m) return <MachineScreen g={g} machine={m} />;
  }
  if (kind === 'delegation') return <DelegationScreen g={g} />;
  if (kind === 'product') {
    const p = g.products.find((x) => x.id === id);
    if (p) return <ProductHost g={g} product={p} />;
  }
  return <InfraHome g={g} />;
}

function InfraHome({ g }: { g: GameState }) {
  const infra = infraOf(g);
  const products = g.products.filter((p) => p.stage !== 'closed');
  const broken = infra.machines.filter((m) => m.broken).length;
  const monthly = infraMonthlyCost(g, DATA);
  return (
    <Screen>
      <Header title="Infrastructure" sub={`${plural(infra.machines.length, 'machine', 'machines')} · ${money(monthly)} par mois`} onBack={() => store.open('produits', null)} />
      {broken > 0 && !infraDelegated(g) && <Alert>{plural(broken, 'machine en panne', 'machines en panne')} : ouvre le site pour voir laquelle.</Alert>}
      <DelegationCard g={g} />
      <div className="pn-stats">
        <Stat label="Coût par mois" value={money(monthly)} sub="Locations, électricité, bande passante" />
        <Stat label="Pannes ce mois" value={formatNumber(infra.month?.failures ?? 0)} sub={infra.month?.cuts ? `${plural(infra.month.cuts, 'coupure', 'coupures')} de courant` : 'Aucune coupure de courant'} tone={(infra.month?.failures ?? 0) > 0 ? 'warn' : 'ok'} />
      </div>
      <Section title="Tes produits" right="Où ils tournent">
        {!products.length && <span className="k-muted">Aucun produit pour l’instant.</span>}
        <div className="pn-list">
          {products.map((p) => (
            <Item key={p.id} onClick={() => store.open('produits', `infra:product:${p.id}`)} label={`Hébergement de ${p.name}`}>
              <div className="pn-grow pn-col" style={{ gap: 0 }}>
                <span className="pn-name pn-ellipsis">{p.name}</span>
                <span className="k-muted pn-ellipsis">{hostLabel(g, p)}{infra.moves.some((m) => m.productId === p.id) ? ' · déménagement en cours' : ''}</span>
              </div>
              {p.stage === 'live' && <Chip tone={chipTone(p.load)}>{pct(Math.round(p.load * 100))}</Chip>}
            </Item>
          ))}
        </div>
      </Section>
      <Sites g={g} />
      <Work g={g} />
      <Tiers g={g} />
    </Screen>
  );
}

function Sites({ g }: { g: GameState }) {
  const infra = infraOf(g);
  if (!infra.sites.length) return null;
  return (
    <Section title="Tes sites">
      <div className="pn-list">
        {infra.sites.map((site) => <SiteRow key={site.id} g={g} site={site} />)}
      </div>
    </Section>
  );
}

function SiteRow({ g, site }: { g: GameState; site: InfraSite }) {
  const infra = infraOf(g);
  const n = infra.machines.filter((m) => m.siteId === site.id).length;
  const broken = infra.machines.filter((m) => m.siteId === site.id && m.broken).length;
  const m = siteMetrics(g, site);
  const opening = g.clock.day < site.openedDay;
  return (
    <Item onClick={() => store.open('produits', `infra:site:${site.id}`)} label={`Ouvrir ${siteDef(site.kind).name}`}>
      <div className="pn-grow pn-col" style={{ gap: 2 }}>
        <span className="pn-name pn-ellipsis">{siteDef(site.kind).name}</span>
        <span className="k-muted pn-ellipsis">{opening ? `Travaux : ouverture dans ${site.openedDay - g.clock.day} j` : `${plural(n, 'machine', 'machines')} · ${money(siteMonthly(g, site.id))} par mois`}</span>
        {(broken > 0 || m.maxHeat > 1 || (site.power ?? 0) > 0.9) && (
          <div className="pn-wrap">
            {broken > 0 && <Chip tone="bad">{plural(broken, 'panne', 'pannes')}</Chip>}
            {m.maxHeat > 1 && <Chip tone="warn">Trop chaud</Chip>}
            {(site.power ?? 0) > 0.9 && <Chip tone="warn">Courant {pct(Math.round((site.power ?? 0) * 100))}</Chip>}
          </div>
        )}
      </div>
    </Item>
  );
}

/** interventions, moves and routine maintenance waiting, and who does them */
function Work({ g }: { g: GameState }) {
  const [picking, setPicking] = useState(false);
  const infra = infraOf(g);
  if (!infra.machines.length && !infra.moves.length) return null;
  const b = infraBacklog(g);
  const on = g.people.filter((p) => p.task?.kind === 'infra');
  const admin = g.people.some((p) => p.role === 'sysadmin');
  const total = b.jobs + b.moves + b.care;
  return (
    <Section title="Travail sur les machines" right={`${formatNumber(Math.round(total))} h en attente`}>
      <div className="pn-col" style={{ gap: 2 }}>
        <span className="pn-text">Installations et réparations : {formatNumber(Math.ceil(b.jobs))} h · déménagements : {formatNumber(Math.ceil(b.moves))} h · entretien : {formatNumber(Math.ceil(b.care))} h</span>
        <span className="k-muted">{on.length ? `${on.map((p) => p.name.split(' ')[0]).join(', ')} dessus.` : 'Personne dessus : un technicien extérieur passe, lentement, et facture 60 € de l’heure. L’entretien en retard fait tomber les machines plus souvent.'}</span>
      </div>
      <div className="pn-btns">
        {!admin && <Btn onClick={() => store.open('equipe', 'hire:sysadmin')}>Recruter un admin système</Btn>}
        <Btn onClick={() => setPicking(!picking)}>Affecter</Btn>
      </div>
      {picking && <AssignPicker g={g} task={{ kind: 'infra' }} work={{ dev: 1 }} onDone={() => setPicking(false)} />}
    </Section>
  );
}

/** the hosting tiers not opened yet */
function Tiers({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  const infra = infraOf(g);
  const year = yearOf(g.clock.day);
  const room = ROOM_BY_OFFICE[g.company.office] ?? ROOM_BY_OFFICE.garage;
  const closed = SITES.filter((d) => !infra.sites.some((x) => x.kind === d.kind));
  return (
    <Section title="Changer de palier" right="Du plus simple au plus lourd">
      <span className="k-muted">Louer est simple mais cher ; posséder coûte moins par utilisateur mais demande d’investir et d’entretenir ; le cloud suit la demande mais coûte cher à grande échelle.</span>
      {error && <Alert>{error}</Alert>}
      {closed.map((d) => {
        const cost = d.kind === 'room' ? room.cost : d.openCost;
        const facts =
          d.kind === 'dedicated' ? `Ouverture ${money(cost)} · machines louées au mois · ${d.max} au plus`
          : d.kind === 'colo' ? `Ouverture ${money(cost)} · 400 € par baie et par mois · ${d.max} baies au plus`
          : d.kind === 'room' ? `Travaux ${money(cost)}, 7 jours · ${room.cols} × ${room.rows} cases · ${formatNumber(room.kw)} kW`
          : `Construction ${money(cost)}, 90 jours · 3 000 € par mois · électricité 30 % moins chère`;
        return (
          <div key={d.kind} className="pn-col" style={{ gap: 6 }}>
            <span className="pn-name">{d.name}</span>
            <span className="k-muted">{d.blurb}</span>
            <span className="pn-text">{facts}</span>
            <Btn onClick={() => run({ type: 'infra/openSite', kind: d.kind })}>{d.kind === 'room' ? 'Lancer les travaux' : d.kind === 'dc' ? 'Construire' : 'Ouvrir le contrat'}</Btn>
          </div>
        );
      })}
      <div className="pn-col" style={{ gap: 4 }}>
        <span className="pn-name">Cloud à la demande</span>
        <span className="k-muted">{year >= CLOUD.fromYear ? 'Des machines virtuelles payées à l’usage, sans rien acheter : la charge reste basse quoi qu’il arrive, mais chaque utilisateur coûte environ deux fois plus qu’en location. Il se choisit dans l’hébergement d’un produit.' : 'Pas encore : les premières offres de calcul à la demande arriveront vers la fin 2006.'}</span>
      </div>
    </Section>
  );
}
