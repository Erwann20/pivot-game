// French labels shared by the shell and the panels: roles, skills, tasks, runway, small number helpers.
import type { GameState, Person, Role, Skill, Task } from '../../engine/core/types';
import { formatNumber } from '../../engine/core/util';
import { DATA } from '../../engine/data';
import { featureDef as productFeatureDef } from '../../engine/systems/products/rules';
import type { IconName } from './icons';

export const SKILL_LABEL: Record<Skill, string> = {
  dev: 'Développement',
  design: 'Design',
  sales: 'Vente et marketing',
  management: 'Management',
};

export const SKILL_ICON: Record<Skill, IconName> = { dev: 'code', design: 'design', sales: 'sales', management: 'management' };
export const SKILL_COLOR: Record<Skill, string> = { dev: '#3f6fe0', design: '#d9567f', sales: '#e8872e', management: '#2fa67f' };

/** « 3 bugs », « 1 bug » */
export function plural(n: number, one: string, many: string): string {
  return `${formatNumber(n)} ${Math.abs(n) >= 2 ? many : one}`;
}

export function roleName(role: Role): string {
  return DATA.roles.find((r) => r.id === role)?.name ?? (role === 'founder' ? 'Fondateur' : role);
}

/** « Fondateur », « Développeur senior » */
export function personTitle(p: Pick<Person, 'role' | 'seniority' | 'founder'>): string {
  if (p.founder || p.role === 'founder') return 'Fondateur';
  const s = p.seniority === 'junior' ? ' junior' : p.seniority === 'senior' ? ' senior' : '';
  return roleName(p.role) + s;
}

export function firstName(name: string): string {
  return name.split(' ')[0] ?? name;
}

/** colour of a tile for a name (company, product), stable for a given name */
export function colorFor(name: string): string {
  const colors = ['#2f8fb0', '#6247d9', '#e8872e', '#2fa67f', '#d9567f', '#3f6fe0', '#b9548f', '#c0702a'];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return colors[Math.abs(h) % colors.length];
}

export interface TaskInfo {
  /** what is being done: « Publication d’annonces », « Correction de bugs » */
  title: string;
  /** where or how much: « Troczone · 3 bugs » */
  detail: string;
  /** progress 0..100 when the task has an end */
  pct: number | null;
  icon: IconName;
}

/** describes a person's current task for cards and lists */
export function taskInfo(g: GameState, task: Task | null): TaskInfo {
  if (!task) return { title: 'Aucune tâche', detail: 'En attente : choisis une tâche', pct: null, icon: 'task' };
  const product = 'productId' in task ? g.products.find((p) => p.id === task.productId) : undefined;
  const pname = product?.name ?? 'Produit';
  switch (task.kind) {
    case 'feature': {
      const f = product?.features.find((x) => x.id === task.featureId);
      const def = product ? productFeatureDef(DATA, product, task.featureId) : undefined;
      const sum = (m: Partial<Record<Skill, number>> | undefined) => Object.values(m ?? {}).reduce((a: number, b) => a + (b ?? 0), 0);
      const total = sum(f?.total);
      const pct = total > 0 ? Math.min(100, (sum(f?.done) / total) * 100) : f?.status === 'live' ? 100 : 0;
      return { title: def?.name ?? 'Fonctionnalité', detail: pname, pct, icon: 'code' };
    }
    case 'bugs':
      return { title: 'Correction de bugs', detail: `${pname} · ${plural(Math.round(product?.bugs ?? 0), 'bug ouvert', 'bugs ouverts')}`, pct: null, icon: 'check' };
    case 'debt':
      return { title: 'Dette technique', detail: `${pname} · dette ${Math.round(product?.debt ?? 0)} sur 100`, pct: null, icon: 'server' };
    case 'support':
      return { title: 'Support', detail: `${pname} · répondre aux demandes`, pct: null, icon: 'heart' };
    case 'sales':
      return { title: 'Vente', detail: 'Traiter les prospects, signer des contrats', pct: null, icon: 'sales' };
    case 'recruiting':
      return { title: 'Recrutement', detail: 'Trier les candidatures, recevoir les candidats', pct: null, icon: 'hire' };
    case 'training': {
      const t = DATA.techs.find((x) => x.id === task.techId);
      return { title: 'Formation', detail: t?.name ?? 'Nouvelle technologie', pct: null, icon: 'journal' };
    }
    case 'rest':
      return { title: 'Repos', detail: 'Reprend des forces', pct: null, icon: 'heart' };
    case 'board':
      return { title: 'Tableau produit', detail: `${pname} · les cartes par priorité`, pct: null, icon: 'code' };
    case 'card': {
      const c = product?.board?.cards.find((x) => x.id === task.cardId);
      const name = c?.featureId && product ? productFeatureDef(DATA, product, c.featureId)?.name : undefined;
      const title = c?.kind === 'improve' ? `Amélioration${name ? ` : ${name}` : ''}` : c?.kind === 'bugs' ? 'Correction de bugs' : c?.kind === 'debt' ? 'Refonte du code' : c?.kind === 'design' ? 'Refonte visuelle' : 'Performances';
      return { title, detail: pname, pct: null, icon: 'code' };
    }
    case 'pm':
      return { title: 'Pilotage des produits', detail: 'Trie les idées, ordonne les tableaux', pct: null, icon: 'task' };
    case 'marketing':
      return { title: 'Campagnes', detail: `${pname} · préparer et piloter les campagnes`, pct: null, icon: 'sales' };
    case 'lead':
      return { title: 'Diriger la société', detail: 'Investisseurs, partenaires, presse, recrutements', pct: null, icon: 'task' };
    case 'infra':
      return { title: 'Infrastructure', detail: 'Installations, réparations, entretien des machines', pct: null, icon: 'code' };
    case 'brand':
      return { title: 'Identité visuelle', detail: task.target === 'company' ? 'Logo de la société' : `Logo de ${g.products.find((p) => p.id === task.target)?.name ?? 'Produit'}`, pct: null, icon: 'code' };
  }
}

/** « 7 mois », « 3 ans », « ∞ » (the company earns money) */
export function formatRunway(months: number): string {
  if (!Number.isFinite(months)) return '∞';
  if (months < 1) return 'moins d’un mois';
  if (months < 24) return `${Math.floor(months)} mois`;
  return `${Math.floor(months / 12)} ans`;
}
