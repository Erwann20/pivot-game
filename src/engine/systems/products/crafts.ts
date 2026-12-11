// Crafts: each role is good at its own kind of work. A support answers tickets faster than anyone, a marketer steers
// campaigns, a salesperson closes deals, a designer gives features their polish, a developer writes code that holds.
// The founder is a generalist: he can do a bit of everything, rarely as well as the specialist.
import type { Person, Role, Skill } from '../../core/types';

export type Craft = 'tickets' | 'campaign' | 'deals' | 'redesign';

interface CraftDef {
  skill: Skill;
  /** the role whose job it is */
  role: Role;
  /** output multiplier by role (others: `other`) */
  mul: Partial<Record<Role, number>> & { other: number };
}

export const CRAFTS: Record<Craft, CraftDef> = {
  // answering users: the support's job; the founder knows the product, others do it reluctantly
  tickets: { skill: 'sales', role: 'support', mul: { support: 1.6, founder: 1, sales: 0.8, marketing: 0.8, product: 0.8, other: 0.6 } },
  // preparing and steering campaigns
  campaign: { skill: 'sales', role: 'marketing', mul: { marketing: 1.2, sales: 0.6, founder: 0.5, product: 0.5, other: 0.35 } },
  // working the sales pipeline
  deals: { skill: 'sales', role: 'sales', mul: { sales: 1.2, founder: 0.8, marketing: 0.6, manager: 0.6, other: 0.4 } },
  // a visual redesign needs a real designer
  redesign: { skill: 'design', role: 'designer', mul: { designer: 1.25, other: 0.5 } },
};

/** output multiplier of a person on a craft */
export function craftMul(p: Pick<Person, 'role'>, craft: Craft): number {
  const d = CRAFTS[craft];
  return d.mul[p.role] ?? d.mul.other;
}

/** technical debt a person leaves per point of code: developers write code that holds, the others (the founder coding
 *  alone and in a hurry first) leave more */
export function debtMul(p: Pick<Person, 'role'>): number {
  return p.role === 'developer' ? 1 : 1.5;
}

/** bugs a person leaves compared with a developer */
export function roleBugMul(p: Pick<Person, 'role'>): number {
  return p.role === 'developer' ? 1 : 1.15;
}

/** chance a finished deal is signed: a salesperson knows how to close, the founder sometimes, others rarely;
 *  business clients and key accounts barely sign without a salesperson */
export function signChance(p: Pick<Person, 'role' | 'skills'>, kind: 'advertiser' | 'partner' | 'business' | 'key', reputation: number): number {
  const rep = (reputation - 30) / 300;
  const skill = (p.skills.sales - 5) * 0.04;
  let base: number;
  if (p.role === 'sales') base = 0.68 + skill;
  else if (p.role === 'founder') base = 0.4 + skill + rep;
  else base = 0.2 + skill * 0.5;
  if ((kind === 'business' || kind === 'key') && p.role !== 'sales') base *= 0.35;
  return Math.max(0.03, Math.min(0.92, base));
}
