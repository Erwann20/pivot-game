// Monetization: how a product earns beyond its price. Ads (formats of each era, pressure, who sells the slots,
// targeting, the ad market), subscription tiers (free tier, trial, yearly plan, pro tier), commission options.
// Effects in effects.ts (read by the product rules), content in formats.ts, the estimate in preview.ts.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type MonetizationSettings } from '../../core/commands';
import type { GameState, MonetizationState, Product } from '../../core/types';
import { yearOf } from '../../core/util';
import { revenueModel } from '../market/model';
import { adsView, formatReason, moneyEffects, moneySettings } from './effects';
import { AD_FORMATS, ANNUAL_DISCOUNTS, FREE_TIERS, SELLER_OPTIONS, TRIAL_DAYS } from './formats';

export * from './effects';
export * from './formats';
export { previewMoney, withChange, type MoneyChange, type MoneyPreview } from './preview';

const AD_KEYS = ['formats', 'sales', 'targeting'] as const;
const SUB_KEYS = ['freeTier', 'pro', 'trialDays', 'annual'] as const;
const COMMISSION_KEYS = ['options', 'listingFee'] as const;
const KEYS_OF: Record<string, readonly string[]> = { ads: AD_KEYS, subscription: SUB_KEYS, commission: COMMISSION_KEYS };

/** the pro tier costs at least this many times the standard price, at most PRO_MAX times */
export const PRO_MIN = 1.5;
export const PRO_MAX = 12;

/** why these settings can't be applied to the product now (French), or null */
export function settingsRefusal(s: GameState, ctx: Ctx, p: Product, settings: MonetizationSettings): string | null {
  const data = ctx.data;
  const model = revenueModel(data, p.revenueModel);
  if (!model) return 'Ce modèle de revenus n’existe pas.';
  const allowed = KEYS_OF[model.id] ?? [];
  const keys = Object.keys(settings).filter((k) => (settings as Record<string, unknown>)[k] !== undefined);
  if (!keys.length) return 'Aucun réglage à changer.';
  const wrong = keys.find((k) => !allowed.includes(k));
  if (wrong) return `Ce réglage ne concerne pas le modèle « ${model.name} ».`;
  const year = yearOf(s.clock.day);
  const now = moneySettings(p);
  if (settings.formats !== undefined) {
    if (!Array.isArray(settings.formats) || !settings.formats.length) return 'Garde au moins un format de publicité (ou baisse la pression).';
    if (new Set(settings.formats).size !== settings.formats.length) return 'Un format est choisi deux fois.';
    for (const id of settings.formats) {
      const def = AD_FORMATS.find((f) => f.id === id);
      if (!def) return 'Ce format de publicité n’existe pas.';
      // a format already on may stay on (it simply stops paying when its era is over)
      const reason = now.formats.includes(id) ? null : formatReason(data, p, def, year);
      if (reason) return `${def.name} : ${reason.charAt(0).toLowerCase()}${reason.slice(1)}.`;
    }
  }
  if (settings.sales !== undefined) {
    if (!['network', 'house', 'own'].includes(settings.sales)) return 'Choisis qui vend tes espaces.';
    const view = adsView(s, data, p);
    if (settings.sales === 'house' && !view.house.available) return 'Il faut au moins un commercial dans l’équipe pour monter ta régie.';
    if (settings.sales === 'own' && !view.own.available) return 'Nécessite ta propre régie publicitaire : construis d’abord un produit d’ad-tech.';
  }
  if (settings.targeting !== undefined && !['contextual', 'behavioral'].includes(settings.targeting)) return 'Ce ciblage n’existe pas.';
  if (settings.freeTier !== undefined && !(settings.freeTier in FREE_TIERS)) return 'Choisis ce que permet la formule gratuite.';
  if (settings.trialDays !== undefined && !TRIAL_DAYS.includes(settings.trialDays)) return `L’essai gratuit dure ${TRIAL_DAYS.filter((d) => d).join(', ')} jours, ou rien.`;
  if (settings.annual !== undefined && !ANNUAL_DISCOUNTS.includes(settings.annual)) return 'La remise annuelle est de 0, 10, 20 ou 30 %.';
  if (settings.pro !== undefined) {
    if (!Number.isFinite(settings.pro) || settings.pro < 0) return 'Le prix de la formule pro doit être positif.';
    if (settings.pro > 0 && (settings.pro < PRO_MIN * p.price - 1e-9 || settings.pro > PRO_MAX * p.price + 1e-9))
      return `La formule pro coûte entre ${PRO_MIN.toLocaleString('fr-FR')} et ${PRO_MAX} fois la formule standard.`;
  }
  if (settings.options !== undefined) {
    if (!Array.isArray(settings.options)) return 'Choisis les options vendues aux vendeurs.';
    for (const id of settings.options) {
      const def = SELLER_OPTIONS.find((o) => o.id === id);
      if (!def) return 'Cette option n’existe pas.';
      if (year < def.fromYear && !now.options.includes(id)) return `${def.name} : à partir de ${Math.ceil(def.fromYear)}.`;
    }
  }
  if (settings.listingFee !== undefined && typeof settings.listingFee !== 'boolean') return 'Frais de dépôt : oui ou non.';
  return null;
}

export function handleMonetization(s: GameState, ctx: Ctx, p: Product, settings: MonetizationSettings): CommandResult {
  if (!settings || typeof settings !== 'object') return fail('Aucun réglage à changer.');
  const refusal = settingsRefusal(s, ctx, p, settings);
  if (refusal) return fail(refusal);
  const money: MonetizationState = (p.money ??= {});
  for (const [k, v] of Object.entries(settings)) if (v !== undefined) (money as Record<string, unknown>)[k] = Array.isArray(v) ? [...v] : v;
  money.mood = moneyEffects(s, ctx.data, p).mood;
  ctx.log(`${p.name} : réglages de monétisation modifiés`, 'money');
  return ok(p.id);
}

/** a day of a live product's monetization: the annoyance it costs (read by the satisfaction), and the sales of the ad
 *  slots fall back on the network when the house team or the player's ad-tech is gone */
export function monetizationDay(s: GameState, ctx: Ctx, p: Product): void {
  if (p.stage !== 'live') return;
  const m = p.money;
  if (p.revenueModel === 'ads' && m?.sales && m.sales !== 'network') {
    const view = adsView(s, ctx.data, p);
    if (view.sales === 'network') {
      const why = m.sales === 'house' ? 'plus aucun commercial dans l’équipe' : 'ta régie publicitaire n’est plus là';
      m.sales = 'network';
      ctx.notify(`${p.name} : ${why}, tes espaces publicitaires repassent par un réseau tiers.`, 'money', { tab: 'produits', id: `${p.id}:money` });
    }
  }
  const mood = moneyEffects(s, ctx.data, p).mood;
  if (m || mood !== 0) (p.money ??= {}).mood = mood;
}
