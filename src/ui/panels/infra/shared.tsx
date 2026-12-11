// Small pieces shared by the infrastructure screens: names, states, colours, the load bar of a role.
import type { Machine, MachineRole } from '../../../engine/core/infraTypes';
import type { GameState, Product } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { ROLE_NAMES } from '../../../engine/data/machines';
import { infraOf, machineDef, siteDef, siteBill, siteCostFactor, type RoleLoad } from '../../../engine/systems/infra';
import { Bar } from '../../kit';
import { pct } from '../common/labels';
import { techName } from '../common/derive';

export const ROLE_LABEL: Record<MachineRole, string> = ROLE_NAMES;

/** colour of a load: green, orange from 80 %, red past 100 % */
export function loadTone(load: number): string | undefined {
  return load > 1 ? 'var(--bad)' : load > 0.8 ? 'var(--warn)' : undefined;
}

export function chipTone(load: number): 'bad' | 'warn' | 'ok' {
  return load > 1 ? 'bad' : load > 0.8 ? 'warn' : 'ok';
}

/** where a product runs, in words */
export function hostLabel(g: GameState, p: Product): string {
  if (!p.host) return `Offre ${techName(p.stack.hosting).toLowerCase()} · ${p.servers} forfait${p.servers > 1 ? 's' : ''}`;
  if (p.host === 'cloud') return 'Cloud à la demande';
  const site = infraOf(g).sites.find((x) => x.id === p.host);
  return site ? siteDef(site.kind).name : 'Site fermé';
}

/** state of a machine, in words, with its tone */
export function machineState(m: Machine): { text: string; tone?: 'ok' | 'warn' | 'bad' } {
  if (m.broken && m.incident) return { text: 'En panne, produit coupé', tone: 'bad' };
  if (m.broken) return { text: m.job ? `En réparation · reste ${Math.ceil(m.job.left)} h` : 'En panne', tone: 'bad' };
  if (m.job?.kind === 'install') return { text: `Installation · reste ${Math.ceil(m.job.left)} h`, tone: 'warn' };
  if (m.job) return { text: `Amélioration en cours · reste ${Math.ceil(m.job.left)} h`, tone: 'warn' };
  return { text: 'En service', tone: 'ok' };
}

export function machineRole(m: Machine): MachineRole {
  return machineDef(m.model)?.role ?? 'web';
}

/** what a site costs a month, platform effects applied */
export function siteMonthly(g: GameState, siteId: string): number {
  const site = infraOf(g).sites.find((x) => x.id === siteId);
  return site ? siteBill(g, site).total * siteCostFactor(g, DATA, siteId) : 0;
}

/** the load bar of one role of a product */
export function RoleBar({ r, bottleneck }: { r: RoleLoad; bottleneck: boolean }) {
  const tone = loadTone(r.load);
  const detail = r.onWeb
    ? 'Fait par les serveurs web : aucune machine de ce rôle'
    : r.role === 'net'
      ? !Number.isFinite(r.capacity) ? 'Bande passante comprise' : 'Forfait du site et liens réseau'
      : `${r.machines} en service${r.down ? `, ${r.down} à l’arrêt` : ''}`;
  return (
    <div className={`if-role ${bottleneck ? 'bottleneck' : ''}`}>
      <span className="pn-name pn-min0">{ROLE_LABEL[r.role]}{bottleneck && <span className="k-muted"> · le maillon qui sature</span>}</span>
      <b className="pn-num" style={{ color: tone }}>{r.demand <= 0 ? '—' : pct(Math.round(r.load * 100))}</b>
      <Bar pct={Math.min(100, r.load * 100)} color={tone} height={7} />
      <span className="k-muted" style={{ gridColumn: '1 / -1' }}>{detail}</span>
    </div>
  );
}

export const money = (v: number) => formatMoney(Math.round(v));
