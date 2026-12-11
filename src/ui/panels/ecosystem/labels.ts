// Words and numbers of the ecosystem screens: effects of the bricks as short chips, outside providers.
import type { PlatformEffects } from '../../../engine/systems/platforms/effects';
import { pct } from '../common/labels';

export interface EffectChip {
  key: string;
  text: string;
  tone?: 'ok' | 'warn';
}

const signed = (v: number) => `${v > 0 ? '+' : '−'}${pct(Math.abs(Math.round(v * 100)))}`;

/** the effects that differ from neutral, as chips (green when they help, orange when they hurt) */
export function effectChips(e: Partial<PlatformEffects>): EffectChip[] {
  const out: EffectChip[] = [];
  const up = (key: string, label: string, v: number | undefined) => {
    if (v === undefined || Math.abs(v - 1) < 0.005) return;
    out.push({ key, text: `${label} ${signed(v - 1)}`, tone: v > 1 ? 'ok' : 'warn' });
  };
  const down = (key: string, label: string, v: number | undefined) => {
    if (v === undefined || Math.abs(v - 1) < 0.005) return;
    out.push({ key, text: `${label} ${signed(v - 1)}`, tone: v < 1 ? 'ok' : 'warn' });
  };
  up('adPrice', 'Prix de la pub', e.adPrice);
  up('adFill', 'Espaces vendus', e.adFill);
  if (e.adCommission !== undefined && e.adCommission !== null) out.push({ key: 'adCommission', text: `Intermédiaires ${pct(Math.round(e.adCommission * 100))}` });
  down('adNetworkFee', 'Commission du réseau', e.adNetworkFee);
  down('paymentFees', 'Frais de paiement', e.paymentFees);
  down('serverCost', 'Coût des serveurs', e.serverCost);
  if (e.analytics) out.push({ key: 'analytics', text: `Données d’usage ${pct(Math.round(e.analytics * 100))}`, tone: 'ok' });
  up('conversion', 'Inscriptions', e.conversion);
  down('churn', 'Départs', e.churn);
  return out;
}

/** level of a brick for the player, from its power (-0.6..1.1) */
export function levelText(power: number): string {
  if (power <= 0) return 'Nuisible';
  return `${Math.round(Math.min(1, power) * 100)} sur 100`;
}

/** the same, as a phrase of its own (« Niveau 80 sur 100 », « Nuisible ») */
export function levelPhrase(power: number): string {
  return power <= 0 ? 'Nuisible' : `Niveau ${levelText(power)}`;
}
