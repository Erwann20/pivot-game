// One machine: its state, age and risk of failure, its use, the upgrades (memory, disks, processor), the product it is
// kept for (or shared by every product of its site), replacement by a newer model, resale.
import { useState } from 'react';
import type { Machine, UpgradeKind } from '../../../engine/core/infraTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { MAX_UPGRADE, UPGRADES } from '../../../engine/data/machines';
import {
  ageYears, failureOdds, hostedOn, infraOf, machineDef, machinePower, machinesOnSale, machineWatts, resaleValue, siteAllocation, siteDef, siteMetrics,
  upgradePrice,
} from '../../../engine/systems/infra';
import { store } from '../../../game/store';
import { Btn, Chip } from '../../kit';
import { pct } from '../common/labels';
import { Alert, Confirm, Header, Pills, Screen, Section, Stat, useCommand } from '../common/ui';
import { machineRole, machineState, money, ROLE_LABEL } from './shared';

export function MachineScreen({ g, machine: m }: { g: GameState; machine: Machine }) {
  const def = machineDef(m.model);
  const infra = infraOf(g);
  const site = infra.sites.find((x) => x.id === m.siteId);
  const role = machineRole(m);
  const st = machineState(m);
  const metrics = site ? siteMetrics(g, site) : null;
  const heat = m.rackId && metrics ? metrics.rackHeat[m.rackId] ?? 0 : 0;
  const usage = site ? siteAllocation(g, DATA, site, metrics ?? undefined).usage[m.id] ?? 0 : 0;
  const odds = failureOdds(g, m, heat, usage);
  const monthRisk = 1 - Math.pow(1 - odds.chance, 30);
  const age = ageYears(g.clock.day, m);
  const why = [odds.age > 1.6 && 'l’âge', odds.heat > 1.3 && 'la chaleur', odds.load > 1.1 && 'la surcharge', odds.care > 1.3 && 'l’entretien en retard'].filter(Boolean) as string[];
  const back = () => store.open('produits', site ? `infra:site:${site.id}` : 'infra');
  return (
    <Screen>
      <Header title={def?.name ?? 'Machine'} sub={`${ROLE_LABEL[role]} · ${site ? siteDef(site.kind).short : ''}`} onBack={back} />
      {m.broken && m.incident && <Alert>Cette panne coupe un produit : un développeur ou un administrateur système doit traiter l’incident serveur, la machine repart ensuite.</Alert>}
      <div className="pn-stats">
        <Stat label="État" value={st.tone === 'ok' ? 'En service' : st.tone === 'bad' ? 'En panne' : 'Intervention'} sub={st.text} tone={st.tone === 'ok' ? 'ok' : 'warn'} />
        <Stat label="Utilisation" value={pct(Math.round(usage * 100))} sub={usage > 1 ? 'Surchargée' : usage > 0.85 ? 'Presque pleine' : 'Correcte'} tone={usage > 0.85 ? 'warn' : 'ok'} />
        <Stat label="Risque de panne" value={`${pct(Math.round(monthRisk * 1000) / 10, 1)} par mois`} sub={why.length ? `Augmenté par ${why.join(', ')}` : 'Normal'} tone={why.length ? 'warn' : 'ok'} />
        <Stat label="Âge" value={`${age.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} an${age >= 2 ? 's' : ''}`} sub={m.rented ? 'Louée' : `Achetée le ${formatDate(m.boughtDay)}`} />
      </div>
      <Section title="Caractéristiques">
        <div className="pn-line"><span>Puissance</span><span>{formatNumber(Math.round(machinePower(m) * 1000))} utilisateurs de 2000</span></div>
        <div className="pn-line"><span>Consommation</span><span>{formatNumber(Math.round(machineWatts(m)))} W</span></div>
        {m.rackId && site?.kind !== 'colo' && <div className="pn-line"><span>Chaleur de sa baie</span><span>{pct(Math.round(heat * 100))}</span></div>}
        {def?.fee ? <div className="pn-line"><span>Abonnement</span><span>{money(def.fee)} par mois</span></div> : null}
        {m.rented && def && <div className="pn-line"><span>Location</span><span>{money(def.rent)} par mois</span></div>}
        <span className="k-muted">{def?.blurb}</span>
      </Section>
      {site && <Assign g={g} machine={m} />}
      {!m.rented && <Upgrades machine={m} />}
      <Replace g={g} machine={m} />
    </Screen>
  );
}

/** the product the machine is kept for, or shared */
function Assign({ g, machine: m }: { g: GameState; machine: Machine }) {
  const { run, error } = useCommand();
  const products = hostedOn(g, m.siteId).concat(g.products.filter((p) => infraOf(g).moves.some((x) => x.productId === p.id && x.to === m.siteId)));
  if (!products.length) return null;
  const options = [{ id: '', label: 'Partagée' }, ...products.map((p) => ({ id: p.id, label: p.name }))];
  return (
    <Section title="Pour quel produit">
      <Pills options={options} value={m.productId ?? ''} onChange={(id) => run({ type: 'infra/assign', machineId: m.id, productId: id || null })} label="Produit servi" />
      <span className="k-muted">{m.productId ? 'Réservée à ce produit : les autres ne s’en servent pas.' : 'Partagée : sa puissance est répartie automatiquement entre les produits du site, selon leurs besoins.'}</span>
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

function Upgrades({ machine: m }: { machine: Machine }) {
  const { run, error } = useCommand();
  const role = machineRole(m);
  const kinds = (Object.keys(UPGRADES) as UpgradeKind[]).sort((a, b) => (UPGRADES[b].gain[role] ?? 0) - (UPGRADES[a].gain[role] ?? 0));
  return (
    <Section title="Améliorer" right={m.job && m.job.kind !== 'install' && m.job.kind !== 'repair' ? 'Une amélioration en cours' : undefined}>
      {kinds.map((k) => {
        const u = UPGRADES[k];
        const level = m.upgrades[k] ?? 0;
        const gain = u.gain[role] ?? 0;
        return (
          <div key={k} className="pn-col" style={{ gap: 4 }}>
            <div className="k-between">
              <span className="pn-name">{u.name} <span className="k-muted">· niveau {level} sur {MAX_UPGRADE}</span></span>
              <Chip tone={gain >= 0.3 ? 'ok' : undefined}>{gain > 0 ? `+${pct(Math.round(gain * 100))}` : 'Rien'}</Chip>
            </div>
            <span className="k-muted">{money(upgradePrice(m, k))} · {u.work} h d’intervention · {gain > 0 ? `+${pct(Math.round(gain * 100))} de puissance pour ce rôle` : 'n’aide pas ce rôle'} · consomme {pct(Math.round(u.watts * 100))} de plus</span>
            {level < MAX_UPGRADE && <Btn disabled={!!m.job || !!m.broken || gain <= 0} onClick={() => run({ type: 'infra/upgrade', machineId: m.id, kind: k })}>Améliorer · {money(upgradePrice(m, k))}</Btn>}
          </div>
        );
      })}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}

function Replace({ g, machine: m }: { g: GameState; machine: Machine }) {
  const { run, error } = useCommand();
  const [selling, setSelling] = useState(false);
  const def = machineDef(m.model);
  const next = def ? machinesOnSale(g.clock.day, def.role)[0] : undefined;
  const newer = !!next && !!def && next.gen > def.gen;
  const back = resaleValue(g.clock.day, m);
  const site = infraOf(g).sites.find((x) => x.id === m.siteId);
  return (
    <Section title={m.rented ? 'Changer ou rendre' : 'Remplacer ou revendre'}>
      {newer && next ? (
        <span className="pn-text">{next.name} : {formatNumber(Math.round(next.power * 1000))} utilisateurs de 2000 au lieu de {formatNumber(Math.round((def?.power ?? 0) * 1000))}, pour {m.rented ? `${money(next.rent)} par mois` : `${money(next.price)} moins la reprise de celle-ci (${money(back)})`}.</span>
      ) : (
        <span className="k-muted">Pas encore de modèle plus récent pour ce rôle.</span>
      )}
      {error && <Alert>{error}</Alert>}
      {(newer || m.broken) && <Btn onClick={() => run({ type: 'infra/replace', machineId: m.id })}>{m.broken && !newer ? 'Remplacer par une neuve' : `Remplacer par ${next?.name}`}</Btn>}
      {selling ? (
        <Confirm question={m.rented ? 'Rendre cette machine à l’hébergeur ? Sa location s’arrête.' : `Revendre cette machine pour ${money(back)} ?`} confirm={m.rented ? 'Rendre' : 'Revendre'} onCancel={() => setSelling(false)} onConfirm={() => run({ type: 'infra/sell', machineId: m.id }, () => store.open('produits', site ? `infra:site:${site.id}` : 'infra'))} />
      ) : (
        <Btn kind="danger" onClick={() => setSelling(true)}>{m.rented ? 'Rendre la machine' : `Revendre · ${money(back)}`}</Btn>
      )}
      <span className="k-muted">{m.rented ? 'L’hébergeur répare lui-même ses machines.' : 'Une machine perd sa valeur en cinq ans ; plus elle vieillit, plus elle tombe en panne.'}</span>
    </Section>
  );
}

