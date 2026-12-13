// French labels shown by the panels (roles, stages, ledger lines...). Text only, no game logic.
import type { NewsItem, Role, Seniority, Skill, TechCategory } from '../../../engine/core/types';
import type { TechStage } from '../../../engine/core/techs';
import { formatNumber } from '../../../engine/core/util';

export const SKILL_LABEL: Record<Skill, string> = {
  dev: 'Développement',
  design: 'Design',
  sales: 'Vente et marketing',
  management: 'Management',
};

export const SKILL_SHORT: Record<Skill, string> = { dev: 'dév.', design: 'design', sales: 'vente', management: 'management' };

export const ROLE_LABEL: Record<Role, string> = {
  founder: 'Fondateur',
  developer: 'Développeur',
  designer: 'Designer',
  sales: 'Commercial',
  marketing: 'Marketing',
  support: 'Support',
  manager: 'Manager',
  product: 'Chef de produit',
  sysadmin: 'Administrateur système',
};

/** « Recruter un support », for the buttons that lead to a job post */
export const ROLE_HIRE: Record<Role, string> = {
  founder: '',
  developer: 'Recruter un développeur',
  designer: 'Recruter un designer',
  sales: 'Recruter un commercial',
  marketing: 'Recruter quelqu’un du marketing',
  support: 'Recruter un support',
  manager: 'Recruter un manager',
  product: 'Recruter un chef de produit',
  sysadmin: 'Recruter un administrateur système',
};

export const SENIORITY_LABEL: Record<Seniority, string> = { junior: 'Junior', confirmed: 'Confirmé', senior: 'Senior' };

export const TECH_CATEGORY_LABEL: Record<TechCategory, string> = { lang: 'Langage', db: 'Base de données', hosting: 'Hébergement' };

export const TECH_STAGE_LABEL: Record<TechStage, string> = {
  future: 'Pas encore sortie',
  emerging: 'Émergente',
  trendy: 'En vogue',
  dominant: 'Dominante',
  declining: 'Déclinante',
  obsolete: 'Obsolète',
};

export const TECH_STAGE_TONE: Record<TechStage, 'ok' | 'warn' | undefined> = {
  future: undefined,
  emerging: undefined,
  trendy: 'ok',
  dominant: 'ok',
  declining: 'warn',
  obsolete: 'warn',
};

export const NEWS_TAG_LABEL: Record<NewsItem['tag'], string> = {
  tech: 'Technologie',
  market: 'Marché',
  economy: 'Économie',
  competitor: 'Concurrent',
  company: 'Ta société',
};

/** ledger lines, in display order; `in` = brings cash in */
export const LEDGER_LINES: { key: string; label: string; pnl: boolean; in: boolean }[] = [
  { key: 'revenue', label: 'Revenus', pnl: true, in: true },
  { key: 'salaries', label: 'Salaires', pnl: true, in: false },
  { key: 'rent', label: 'Loyer', pnl: true, in: false },
  { key: 'servers', label: 'Serveurs', pnl: true, in: false },
  { key: 'infra', label: 'Matériel informatique', pnl: true, in: false },
  { key: 'marketing', label: 'Marketing', pnl: true, in: false },
  { key: 'recruiting', label: 'Recrutement', pnl: true, in: false },
  { key: 'training', label: 'Formation', pnl: true, in: false },
  { key: 'interest', label: 'Intérêts d’emprunt', pnl: true, in: false },
  { key: 'crises', label: 'Crises et imprévus', pnl: true, in: false },
  { key: 'other', label: 'Divers', pnl: true, in: false },
  { key: 'decor', label: 'Aménagement du bureau', pnl: true, in: false },
  { key: 'structure', label: 'Frais de structure', pnl: true, in: false },
  { key: 'expansion', label: 'Implantations à l’étranger', pnl: true, in: false },
  { key: 'subsidiaries', label: 'Charges des filiales', pnl: true, in: false },
  { key: 'fees', label: 'Frais de Bourse', pnl: true, in: false },
  { key: 'projects', label: 'Grands projets', pnl: true, in: false },
  { key: 'placements', label: 'Intérêts des placements', pnl: true, in: false },
  { key: 'tax', label: 'Impôt sur les sociétés', pnl: true, in: false },
  { key: 'acquisitions', label: 'Rachats de sociétés', pnl: false, in: false },
  { key: 'dividends', label: 'Dividendes versés', pnl: false, in: false },
  { key: 'buyback', label: 'Rachat d’actions', pnl: false, in: false },
  { key: 'treasury', label: 'Trésorerie placée (en négatif : récupérée)', pnl: false, in: false },
  { key: 'productSale', label: 'Ventes de produits', pnl: false, in: true },
  { key: 'equity', label: 'Apports en capital', pnl: false, in: true },
  { key: 'loanIn', label: 'Prêts reçus', pnl: false, in: true },
  { key: 'loanRepay', label: 'Remboursements de prêt', pnl: false, in: false },
];

/** « 62 % » with a non-breaking space */
export function pct(v: number, digits = 0): string {
  return `${v.toLocaleString('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })} %`.replace(/ /g, ' ');
}

/** « 3 jours », « 1 jour » */
export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('fr-FR')} ${Math.abs(n) >= 2 ? many : one}`;
}

/** « dans 3 semaines », « demain », « aujourd’hui » for a number of days ahead */
export function inDays(days: number): string {
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days < 14) return `dans ${days} jours`;
  if (days < 60) return `dans ${Math.round(days / 7)} semaines`;
  return `dans ${Math.round(days / 30)} mois`;
}

/** rough duration for a number of work days: « 9 jours », « 3 semaines », « 2 mois » */
export function workDuration(days: number): string {
  const d = Math.max(1, Math.ceil(days));
  if (d < 15) return plural(d, 'jour', 'jours');
  if (d < 45) return plural(Math.round(d / 5), 'semaine', 'semaines');
  return `${Math.round(d / 21)} mois`;
}

/** « 1,5 million », « 96 000 », « 840 »: rounded counts of people */
export function formatCount(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} million${v >= 2e6 ? 's' : ''}`;
  if (v >= 1e4) return formatNumber(Math.round(v / 1000) * 1000);
  return formatNumber(v);
}

/** « 213 000 personnes », « 1,3 million de personnes » */
export function formatPeople(v: number): string {
  const n = formatCount(v);
  return v >= 1e6 ? `${n} de personnes` : `${n} personne${v >= 2 ? 's' : ''}`;
}

/** price level 0..1 (0.5 = market price) */
export function priceLevelLabel(level: number): string {
  if (level < 0.3) return 'Très bas';
  if (level < 0.45) return 'Bas';
  if (level <= 0.55) return 'Moyen';
  if (level <= 0.7) return 'Élevé';
  return 'Très élevé';
}

export function reputationLabel(r: number): string {
  if (r < 20) return 'Inconnu';
  if (r < 40) return 'On commence à te connaître';
  if (r < 60) return 'Respecté dans le milieu';
  if (r < 80) return 'Une figure du secteur';
  return 'Une légende';
}
