// Who runs the infrastructure: the player, or a manager (the head of technology, else the best system administrator)
// within the reliability and the monthly envelope the player sets. A leaf module (core imports only): the infrastructure
// and products systems read it to send a monthly report instead of an alert for each machine, the founder's load reads
// it too. The manager's decisions themselves are in steward.ts.
import type { DelegationMode, InfraDelegation, Reliability } from '../../core/infraTypes';
import type { GameState, Person } from '../../core/types';
import { clamp } from '../../core/util';

export const MODE_NAME: Record<DelegationMode, string> = {
  manual: 'Manuel',
  approve: 'Validation des grosses dépenses',
  auto: 'Autonome',
};
export const MODE_TEXT: Record<DelegationMode, string> = {
  manual: 'Tu achètes, refroidis, répares et déménages toi-même. Les alertes arrivent une par une.',
  approve: 'Le responsable gère tout dans son enveloppe et te demande avant un datacenter ou le cloud.',
  auto: 'Le responsable décide de tout, datacenter et cloud compris, et te fait un rapport chaque mois.',
};
export const RELIABILITY_NAME: Record<Reliability, string> = { lean: 'Économe', balanced: 'Équilibré', solid: 'À toute épreuve' };
export const RELIABILITY_TEXT: Record<Reliability, string> = {
  lean: 'Achète au dernier moment, garde les machines longtemps, pas de machine de secours : moins cher, plus de pannes.',
  balanced: 'Achète avant la saturation, double les rôles clés des gros produits, remplace les machines vers 4 ans et demi.',
  solid: 'Garde de la marge partout, des machines de secours, des onduleurs, renouvelle tôt : cher, mais presque aucune panne.',
};

export interface InfraManager {
  person: Person;
  /** head of technology, or the best system administrator when there is no head */
  as: 'head' | 'sysadmin';
}

const arrived = (s: GameState, p: Person) => p.hiredDay <= s.clock.day;

/** people working on the infrastructure today (system administrators count fully, others less) */
export function infraTeam(s: GameState): number {
  return s.people.reduce((a, p) => (arrived(s, p) && p.task?.kind === 'infra' ? a + (p.role === 'sysadmin' ? 1 : 0.6) : a), 0);
}

/** the person who runs the infrastructure for the player, if any */
export function infraManager(s: GameState): InfraManager | null {
  const id = s.org?.heads.tech;
  const head = id ? s.people.find((p) => p.id === id && arrived(s, p)) : undefined;
  if (head) return { person: head, as: 'head' };
  const admins = s.people.filter((p) => p.role === 'sysadmin' && arrived(s, p)).sort((a, b) => b.skills.dev + b.skills.management - (a.skills.dev + a.skills.management));
  return admins[0] ? { person: admins[0], as: 'sysadmin' } : null;
}

/** 0.2..0.95: how well the infrastructure is run (the manager's skills, the size of the team on the machines). A
 *  poor manager reacts late, forgets the cooling, buys what nobody needs. */
export function stewardJudgement(s: GameState, m: InfraManager | null = infraManager(s)): number {
  if (!m) return 0;
  const p = m.person;
  const craft = p.role === 'sysadmin' ? 0.1 : 0;
  return clamp(0.2 + 0.045 * p.skills.dev + 0.035 * p.skills.management + craft + 0.06 * Math.min(3, infraTeam(s)), 0.2, 0.95);
}

/** the player's settings (defaults: a manager asks before the big spending, balanced reliability) */
export function delegationOf(s: GameState): InfraDelegation | undefined {
  return s.infra?.delegation;
}

export function delegationMode(s: GameState): DelegationMode {
  return s.infra?.delegation?.mode ?? 'approve';
}

/** true when a manager runs the infrastructure: then the machines' alerts become a monthly report */
export function infraDelegated(s: GameState): boolean {
  return delegationMode(s) !== 'manual' && !!infraManager(s);
}

/** « Bon », « Moyen »… : how the manager runs the machines, in a word */
export function judgementWord(j: number): string {
  return j >= 0.75 ? 'Excellent' : j >= 0.6 ? 'Bon' : j >= 0.45 ? 'Correct' : j >= 0.3 ? 'Hésitant' : 'Faible';
}
