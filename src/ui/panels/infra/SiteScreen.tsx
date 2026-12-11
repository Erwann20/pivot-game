// One site: the grid of the room (racks, air conditioning, UPS: tap an empty cell to place, a placed one to see it),
// power, heat and bill, the machines to buy and the ones running, the works to expand, closing.
import { useState } from 'react';
import type { InfraSite, MachineRole, SiteCell } from '../../../engine/core/infraTypes';
import type { GameState } from '../../../engine/core/types';
import { formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { COLO_RACK } from '../../../engine/data/machines';
import {
  facilitiesOnSale, facilityDef, hostedOn, infraOf, machineDef, machinesOnSale, rackSlots, rackUsed, ROLES, siteAllocation, siteBill,
  siteCostFactor, siteDef, siteMetrics,
} from '../../../engine/systems/infra';
import { store } from '../../../game/store';
import { Btn, Chip } from '../../kit';
import { pct, plural } from '../common/labels';
import { Alert, Confirm, Header, Item, Pills, Screen, Section, Stat, useCommand } from '../common/ui';
import { chipTone, machineRole, machineState, money, ROLE_LABEL } from './shared';

type Pick = { cell: string } | { x: number; y: number } | null;

export function SiteScreen({ g, site }: { g: GameState; site: InfraSite }) {
  const def = siteDef(site.kind);
  const infra = infraOf(g);
  const machines = infra.machines.filter((m) => m.siteId === site.id);
  const metrics = siteMetrics(g, site);
  const bill = siteBill(g, site, metrics);
  const factor = siteCostFactor(g, DATA, site.id);
  const opening = g.clock.day < site.openedDay;
  const grid = site.kind !== 'dedicated';
  const [pick, setPick] = useState<Pick>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const picked = pick && 'cell' in pick ? site.cells.find((c) => c.id === pick.cell) ?? null : null;
  const rackId = picked?.kind === 'rack' ? picked.id : undefined;
  return (
    <Screen>
      <Header title={def.name} sub={grid ? `${site.cols} × ${site.rows} cases · ${plural(machines.length, 'machine', 'machines')}` : `${machines.length} sur ${def.max} machines louées`} onBack={() => store.open('produits', 'infra')} />
      {opening && <Alert tone="info">Travaux en cours : ouverture dans {plural(site.openedDay - g.clock.day, 'jour', 'jours')}. Tu peux déjà installer l’équipement.</Alert>}
      {site.worksDay !== undefined && <Alert tone="info">Agrandissement en cours : fini dans {plural(site.worksDay - g.clock.day, 'jour', 'jours')}.</Alert>}
      <div className="pn-stats">
        <Stat label="Coût par mois" value={money(bill.total * factor)} sub={billText(site, bill)} />
        {Number.isFinite(metrics.capacity) ? (
          <Stat label="Courant" value={`${kw(metrics.draw)} / ${kw(metrics.capacity)} kW`} sub={metrics.draw > metrics.capacity ? 'Surcharge : le disjoncteur va sauter' : metrics.ups > 0 ? `Onduleur ${kw(metrics.ups)} kW${metrics.ups < metrics.draw ? ', trop petit' : ''}` : 'Sans onduleur'} tone={metrics.draw > metrics.capacity * 0.9 || metrics.ups < metrics.draw ? 'warn' : 'ok'} />
        ) : (
          <Stat label="Courant et froid" value="Fournis" sub={site.kind === 'colo' ? `${COLO_RACK.kw} kW par baie, puis ${COLO_RACK.extraKw} € le kW` : 'Par l’hébergeur'} />
        )}
        {Number.isFinite(metrics.cooling) && <Stat label="Chaleur" value={metrics.maxHeat > 0 ? pct(Math.round(metrics.maxHeat * 100)) : '—'} sub={metrics.maxHeat > 1 ? 'Trop chaud : pannes et ralentissements' : `${kw(metrics.heat)} kW à évacuer, ${kw(metrics.cooling)} kW de froid`} tone={metrics.maxHeat > 1 ? 'warn' : 'ok'} />}
        {grid && <Stat label="Emplacements" value={`${metrics.used} / ${metrics.slots}`} sub={Number.isFinite(metrics.bandwidth) && metrics.bandwidth > 0 ? `Bande passante comprise : ${formatNumber(metrics.bandwidth * 1000)} utilisateurs` : 'Dans les baies'} />}
      </div>
      {grid && <Grid g={g} site={site} pick={pick} setPick={setPick} moving={moving} setMoving={setMoving} />}
      {grid && pick && !('cell' in pick) && <PlaceCard g={g} site={site} x={pick.x} y={pick.y} onDone={() => setPick(null)} />}
      {grid && picked && <CellCard g={g} site={site} cell={picked} onMove={() => { setMoving(picked.id); setPick(null); }} onDone={() => setPick(null)} />}
      <BuyCard g={g} site={site} rackId={rackId} />
      <Section title="Machines" right={machines.length ? plural(machines.length, 'machine', 'machines') : undefined}>
        {!machines.length && <span className="k-muted">Aucune machine ici pour l’instant.</span>}
        <MachineList g={g} site={site} only={rackId} />
      </Section>
      <Section title="Produits hébergés">
        {hostedOn(g, site.id).length ? (
          <div className="pn-list">
            {hostedOn(g, site.id).map((p) => (
              <Item key={p.id} onClick={() => store.open('produits', `infra:product:${p.id}`)} label={`Hébergement de ${p.name}`}>
                <span className="pn-name pn-grow pn-ellipsis">{p.name}</span>
                {p.stage === 'live' && <Chip tone={chipTone(p.load)}>{pct(Math.round(p.load * 100))}</Chip>}
              </Item>
            ))}
          </div>
        ) : (
          <span className="k-muted">Aucun produit ne tourne ici. Déménage un produit depuis son hébergement.</span>
        )}
      </Section>
      {(site.kind === 'room' || site.kind === 'dc') && <ExpandCard site={site} />}
      <CloseCard g={g} site={site} />
    </Screen>
  );
}

const kw = (v: number) => (Math.round(v * 10) / 10).toLocaleString('fr-FR');

function billText(site: InfraSite, b: ReturnType<typeof siteBill>): string {
  const parts: string[] = [];
  if (b.rent) parts.push(`${site.kind === 'colo' ? 'baies' : 'locations'} ${money(b.rent)}`);
  if (b.power) parts.push(`${site.kind === 'colo' ? 'kW en plus' : 'électricité'} ${money(b.power)}`);
  if (b.fees) parts.push(`réseau ${money(b.fees)}`);
  if (b.fixed) parts.push(`bâtiment ${money(b.fixed)}`);
  return parts.length ? parts.join(' · ') : 'Rien pour l’instant';
}

// ——— the grid ———

function Grid({ g, site, pick, setPick, moving, setMoving }: { g: GameState; site: InfraSite; pick: Pick; setPick: (p: Pick) => void; moving: string | null; setMoving: (id: string | null) => void }) {
  const { run, error } = useCommand();
  const infra = infraOf(g);
  const metrics = siteMetrics(g, site);
  const usage = siteAllocation(g, DATA, site, metrics).usage;
  const at = (x: number, y: number) => site.cells.find((c) => c.x === x && c.y === y);
  const boxed = site.cells.filter((c) => c.x < 0);
  const movingCell = moving ? site.cells.find((c) => c.id === moving) : null;
  const cells = [];
  for (let y = 0; y < site.rows; y++) {
    for (let x = 0; x < site.cols; x++) {
      const c = at(x, y);
      if (!c) {
        const on = !!pick && !('cell' in pick) && pick.x === x && pick.y === y;
        cells.push(
          <button key={`${x},${y}`} className={`if-cell ${movingCell ? 'target' : ''} ${on ? 'sel' : ''}`} aria-label={movingCell ? `Déplacer ici, case ${x + 1}, rangée ${y + 1}` : `Case libre ${x + 1}, rangée ${y + 1}`}
            onClick={() => {
              if (movingCell) run({ type: 'infra/moveCell', siteId: site.id, cellId: movingCell.id, x, y }, () => setMoving(null));
              else setPick(on ? null : { x, y });
            }}>
            {movingCell ? 'Ici' : '+'}
          </button>,
        );
        continue;
      }
      cells.push(<CellButton key={c.id} g={g} site={site} cell={c} heat={metrics.rackHeat[c.id] ?? 0} usage={usage} on={!!pick && 'cell' in pick && pick.cell === c.id} onClick={() => setPick(pick && 'cell' in pick && pick.cell === c.id ? null : { cell: c.id })} />);
    }
  }
  return (
    <Section title={site.kind === 'colo' ? 'Ta cage' : 'Plan de la salle'} right={movingCell ? 'Touche une case libre' : 'Touche une case'}>
      {error && <Alert>{error}</Alert>}
      <div className="if-gridwrap">
        <div className="if-grid" style={{ gridTemplateColumns: `repeat(${site.cols}, auto)` }} role="grid" aria-label="Plan de la salle">
          {cells}
        </div>
      </div>
      <div className="if-legend" aria-hidden="true">
        <span><i style={{ background: '#4f4a6e' }} />Baie</span>
        {site.kind !== 'colo' && <span><i style={{ background: '#b9dcf5' }} />Climatisation</span>}
        {site.kind !== 'colo' && <span><i style={{ background: '#f3d790' }} />Onduleur</span>}
        <span><i style={{ background: 'var(--bad)', borderRadius: 99 }} />Panne</span>
      </div>
      {movingCell && <Btn onClick={() => setMoving(null)}>Annuler le déplacement</Btn>}
      {boxed.length > 0 && (
        <div className="pn-col" style={{ gap: 6 }}>
          <span className="pn-name">Dans les cartons</span>
          <span className="k-muted">Ces éléments n’ont pas trouvé de place après le déménagement : replace-les sur une case libre ou revends-les.</span>
          <div className="pn-wrap">
            {boxed.map((c) => (
              <Btn key={c.id} onClick={() => setMoving(c.id)}>{facilityDef(c.model)?.name ?? 'Élément'}{c.kind === 'rack' ? ` · ${infra.machines.filter((m) => m.rackId === c.id).length} machines` : ''}</Btn>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}

function CellButton({ g, site, cell, heat, usage, on, onClick }: { g: GameState; site: InfraSite; cell: SiteCell; heat: number; usage: Record<string, number>; on: boolean; onClick: () => void }) {
  const infra = infraOf(g);
  const f = facilityDef(cell.model);
  if (cell.kind !== 'rack') {
    return (
      <button className={`if-cell ${cell.kind} ${on ? 'sel' : ''}`} onClick={onClick} aria-label={`${f?.name ?? cell.kind}, ${formatNumber(f?.kw ?? 0)} kW`}>
        <span>{cell.kind === 'cooling' ? 'Clim' : 'Ondul.'}</span>
        <span>{formatNumber(f?.kw ?? 0)} kW</span>
      </button>
    );
  }
  const ms = infra.machines.filter((m) => m.rackId === cell.id);
  const slots = rackSlots(cell);
  const dots: string[] = [];
  for (const m of ms) {
    const n = machineDef(m.model)?.slots ?? 1;
    const state = m.broken ? 'off' : m.job ? 'busy' : (usage[m.id] ?? 0) > 0.85 ? 'busy' : 'on';
    for (let i = 0; i < n; i++) dots.push(state);
  }
  while (dots.length < slots) dots.push('');
  const broken = ms.some((m) => m.broken);
  return (
    <button className={`if-cell rack ${broken ? 'broken' : heat > 1 ? 'hot' : ''} ${on ? 'sel' : ''}`} onClick={onClick}
      aria-label={`Baie, ${rackUsed(infra, cell.id)} emplacements sur ${slots}${broken ? ', une machine en panne' : ''}${heat > 1 ? ', trop chaude' : ''}`}>
      <span className="if-slots" aria-hidden="true">{dots.map((d, i) => <span key={i} className={d} />)}</span>
      <span>{rackUsed(infra, cell.id)}/{slots}</span>
      {site.kind !== 'colo' && heat > 0 && <span style={{ opacity: 0.8 }}>{pct(Math.round(heat * 100))}</span>}
    </button>
  );
}

/** what to place on an empty cell */
function PlaceCard({ g, site, x, y, onDone }: { g: GameState; site: InfraSite; x: number; y: number; onDone: () => void }) {
  const { run, error } = useCommand();
  const items = facilitiesOnSale(g.clock.day).filter((f) => site.kind !== 'colo' || f.kind === 'rack');
  return (
    <Section title={`Case ${x + 1}, rangée ${y + 1}`} right={<Btn kind="plain" onClick={onDone}>Fermer</Btn>}>
      {error && <Alert>{error}</Alert>}
      {items.map((f) => (
        <div key={f.id} className="pn-col" style={{ gap: 4 }}>
          <div className="k-between">
            <span className="pn-name pn-min0">{f.name}</span>
            <b className="pn-num">{site.kind === 'colo' ? `${money(COLO_RACK.rent)} / mois` : money(f.price)}</b>
          </div>
          <span className="k-muted">{f.blurb} {f.kind === 'rack' ? `${f.slots} emplacements.` : `${formatNumber(f.kw ?? 0)} kW${f.watts ? `, consomme ${formatNumber(f.watts)} W` : ''}.`}</span>
          <Btn onClick={() => run({ type: 'infra/place', siteId: site.id, x, y, model: f.id }, onDone)}>{site.kind === 'colo' ? 'Louer cette baie' : 'Installer ici'}</Btn>
        </div>
      ))}
    </Section>
  );
}

/** a placed cell: what it does, move it, remove it */
function CellCard({ g, site, cell, onMove, onDone }: { g: GameState; site: InfraSite; cell: SiteCell; onMove: () => void; onDone: () => void }) {
  const { run, error } = useCommand();
  const f = facilityDef(cell.model);
  const infra = infraOf(g);
  const n = infra.machines.filter((m) => m.rackId === cell.id).length;
  return (
    <Section title={f?.name ?? 'Équipement'} right={<Btn kind="plain" onClick={onDone}>Fermer</Btn>}>
      <span className="k-muted">{f?.blurb}</span>
      {cell.kind === 'rack' && <span className="pn-text">{rackUsed(infra, cell.id)} emplacements pris sur {rackSlots(cell)}{n ? ` · ${plural(n, 'machine', 'machines')}, listées plus bas` : ' · vide'}</span>}
      {cell.kind !== 'rack' && <span className="pn-text">{formatNumber(f?.kw ?? 0)} kW · consomme {formatNumber(f?.watts ?? 0)} W</span>}
      {error && <Alert>{error}</Alert>}
      <div className="pn-btns">
        <Btn onClick={onMove}>Déplacer</Btn>
        <Btn kind="danger" onClick={() => run({ type: 'infra/removeCell', siteId: site.id, cellId: cell.id }, onDone)}>{cell.rented ? 'Rendre' : 'Retirer et revendre'}</Btn>
      </div>
      {cell.kind === 'rack' && site.kind !== 'colo' && <span className="k-muted">Déplacer une baie débranche ses machines le temps de les réinstaller.</span>}
    </Section>
  );
}

// ——— machines ———

function BuyCard({ g, site, rackId }: { g: GameState; site: InfraSite; rackId?: string }) {
  const { run, error } = useCommand();
  const roles = ROLES.filter((r) => machinesOnSale(g.clock.day, r).length && !(site.kind === 'dedicated' && r === 'net'));
  const [role, setRole] = useState<MachineRole>('web');
  const model = machinesOnSale(g.clock.day, role)[0];
  const rented = site.kind === 'dedicated';
  return (
    <Section title={rented ? 'Louer une machine' : 'Acheter une machine'} right={rackId ? 'Dans la baie choisie' : undefined}>
      <Pills options={roles.map((r) => ({ id: r, label: ROLE_LABEL[r] }))} value={role} onChange={setRole} label="Rôle de la machine" />
      {model && (
        <div className="pn-col" style={{ gap: 4 }}>
          <div className="k-between">
            <span className="pn-name pn-min0">{model.name}</span>
            <b className="pn-num">{rented ? `${money(model.rent)} / mois` : money(model.price)}</b>
          </div>
          <span className="k-muted">{model.blurb}</span>
          <span className="pn-text">Tient environ {formatNumber(model.power * 1000)} utilisateurs de l’an 2000 · {formatNumber(model.watts)} W · {plural(model.slots, 'emplacement', 'emplacements')}{model.fee ? ` · abonnement ${money(model.fee)} par mois` : ''}</span>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      <Btn kind="primary" disabled={!model} onClick={() => model && run({ type: 'infra/buy', siteId: site.id, model: model.id, rackId })}>{rented ? 'Louer' : 'Acheter'}</Btn>
      <span className="k-muted">Une machine neuve demande 2 h d’installation. Les produits les plus récents consomment plus de ressources chaque année.</span>
    </Section>
  );
}

function MachineList({ g, site, only }: { g: GameState; site: InfraSite; only?: string }) {
  const infra = infraOf(g);
  const usage = siteAllocation(g, DATA, site).usage;
  const list = infra.machines.filter((m) => m.siteId === site.id && (!only || m.rackId === only)).sort((a, b) => ROLES.indexOf(machineRole(a)) - ROLES.indexOf(machineRole(b)));
  const name = (id: string | null) => (id ? g.products.find((p) => p.id === id)?.name ?? '' : '');
  return (
    <div className="pn-list">
      {list.map((m) => {
        const st = machineState(m);
        const u = usage[m.id] ?? 0;
        return (
          <Item key={m.id} onClick={() => store.open('produits', `infra:machine:${m.id}`)} label={`Ouvrir ${machineDef(m.model)?.name ?? 'la machine'}`}>
            <div className="pn-grow pn-col" style={{ gap: 0 }}>
              <span className="pn-name pn-ellipsis">{machineDef(m.model)?.name ?? m.model}</span>
              <span className="k-muted pn-ellipsis">{ROLE_LABEL[machineRole(m)]}{m.productId ? ` · réservée à ${name(m.productId)}` : ''} · {st.text}</span>
            </div>
            {st.tone === 'ok' ? <Chip tone={chipTone(u)}>{pct(Math.round(u * 100))}</Chip> : <Chip tone={st.tone}>{st.tone === 'bad' ? 'Panne' : 'En cours'}</Chip>}
          </Item>
        );
      })}
    </div>
  );
}

function ExpandCard({ site }: { site: InfraSite }) {
  const { run, error } = useCommand();
  const def = siteDef(site.kind);
  const left = (def.maxExpansions ?? 0) - site.expansions;
  const cost = (def.expandCost ?? 0) * site.cols;
  return (
    <Section title="Agrandir" right={left > 0 ? `${plural(left, 'agrandissement possible', 'agrandissements possibles')}` : 'Au maximum'}>
      <span className="k-muted">{left > 0 ? `Une rangée de ${site.cols} cases de plus et 40 % de courant en plus : ${money(cost)} et 10 jours de travaux.` : site.kind === 'room' ? 'Les murs ne bougent plus : il faudra des locaux plus grands ou un datacenter.' : 'Le bâtiment est plein.'}</span>
      {error && <Alert>{error}</Alert>}
      {left > 0 && <Btn disabled={site.worksDay !== undefined} onClick={() => run({ type: 'infra/expand', siteId: site.id })}>{site.worksDay !== undefined ? 'Travaux en cours' : `Lancer les travaux · ${money(cost)}`}</Btn>}
    </Section>
  );
}

function CloseCard({ g, site }: { g: GameState; site: InfraSite }) {
  const [asking, setAsking] = useState(false);
  const { run, error } = useCommand();
  const def = siteDef(site.kind);
  const empty = !infraOf(g).machines.some((m) => m.siteId === site.id) && !hostedOn(g, site.id).length;
  return (
    <Section>
      {asking ? (
        <Confirm question={`Fermer ${def.name.toLowerCase()} ? ${site.kind === 'room' || site.kind === 'dc' ? 'L’équipement est revendu.' : 'Le contrat s’arrête.'}`} confirm="Fermer" onCancel={() => setAsking(false)} onConfirm={() => run({ type: 'infra/closeSite', siteId: site.id }, () => store.open('produits', 'infra'))} />
      ) : (
        <Btn kind="danger" disabled={!empty} onClick={() => setAsking(true)}>{empty ? 'Fermer ce site' : 'Pour fermer ce site, vide-le d’abord'}</Btn>
      )}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

