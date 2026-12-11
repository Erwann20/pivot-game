// What the infrastructure says to the player outside its own screen: what a system administrator would change today
// (job post), whether a hosting offer has reached its limit.
import type { GameState, Product } from '../../core/types';
import { formatNumber } from '../../core/util';
import { infraBacklog } from './life';
import { infraOf, OFFER_PLAN_CAP } from './rules';

/** what hiring a system administrator would change today, in plain words */
export function sysadminOutlook(s: GameState): string[] {
  const infra = infraOf(s);
  const owned = infra.machines.filter((m) => !m.rented).length;
  const broken = infra.machines.filter((m) => m.broken).length;
  const b = infraBacklog(s);
  if (!infra.machines.length) return ['Utile une fois que tes produits tournent sur tes propres machines : installations, pannes, améliorations, entretien.'];
  return [
    `${formatNumber(owned)} machine${owned > 1 ? 's' : ''} à toi${broken ? `, dont ${broken} en panne` : ''} ; ${formatNumber(Math.round(b.jobs + b.moves + b.care))} heures de travail en attente sur l’infrastructure.`,
    'Il travaille 1,6 fois plus vite qu’un développeur sur les machines et prend les incidents serveur de tous les produits.',
  ];
}

/** the product's hosting offer can't take one more plan */
export function offerFull(p: Product): boolean {
  return !p.host && p.servers >= OFFER_PLAN_CAP;
}
