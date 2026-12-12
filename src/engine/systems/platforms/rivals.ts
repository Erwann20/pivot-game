// Rival platforms: the competitors of the brick types (fictional ad networks, payment gateways, hosts, clouds...).
// They are created by the market system with the other competitors; their life is simulated here. They win and lose
// clients on their market like any competitor (without daily noise), pay their costs, die when out of cash.
// Their moves (price cuts, new services, fund raising) only happen once the player has a brick of his own: a player who
// never enters the ecosystem plays exactly the game he played before it existed (same random draws).
import type { Ctx } from '../../core/ctx';
import type { Competitor, GameState, ProductTypeDef } from '../../core/types';
import { clamp, formatMoney, formatNumber, yearOf } from '../../core/util';
import { FAMILY_NAME, type BrickFamily } from '../../data/platforms';
import { competitorFundingChance, competitorMonthlyResult, marketContextOf } from '../market/competitors';
import { competitorActor, dailyFlow, relativeAttraction } from '../market/model';
import { brickDef, isBrick, playerBricks } from './rules';

/** monthly chance a rival launches a new service, cuts its prices (when it struggles) */
export const RIVAL_SERVICE = 0.05;
export const RIVAL_PRICE_CUT = 0.12;
const MAX_QUALITY = 85;

const RIVAL_SERVICES: Record<BrickFamily, string[]> = {
  ads: ['un ciblage plus fin', 'des formats vidéo', 'des enchères plus rapides', 'une offre pour les petits annonceurs'],
  payment: ['le paiement en un clic', 'des frais réduits pour les petits marchands', 'une protection contre la fraude', 'le paiement en plusieurs fois'],
  hosting: ['des serveurs à la minute', 'une nouvelle région', 'une offre gratuite pour démarrer', 'une protection contre les attaques'],
  analytics: ['un tableau de bord en temps réel', 'des tests A/B', 'une mesure des applications', 'des prévisions'],
  identity: ['la double authentification', 'une connexion sans mot de passe', 'une offre pour les entreprises', 'la connexion avec les réseaux sociaux'],
  reco: ['des suggestions en temps réel', 'un fil personnalisé', 'un module pour l’e-mail', 'un modèle plus précis'],
  messaging: ['l’envoi de SMS', 'les notifications mobiles', 'une meilleure délivrabilité', 'une messagerie instantanée'],
  ai: ['un modèle plus puissant', 'des prix divisés par deux', 'la voix en temps réel', 'des agents'],
};

function brickTypes(s: GameState, ctx: Ctx): { type: ProductTypeDef; list: Competitor[] }[] {
  const out: { type: ProductTypeDef; list: Competitor[] }[] = [];
  for (const type of ctx.data.productTypes) {
    if (!isBrick({ typeId: type.id })) continue;
    const list = s.competitors.filter((c) => c.typeId === type.id && c.alive);
    if (list.length) out.push({ type, list });
  }
  return out;
}

/** clients won and lost by every rival platform today */
export function rivalsDay(s: GameState, ctx: Ctx): void {
  const year = yearOf(s.clock.day);
  for (const { type, list } of brickTypes(s, ctx)) {
    const m = marketContextOf(s, ctx.data, type);
    for (const c of list) {
      const flow = dailyFlow(competitorActor(c, type, year), m, null);
      c.users = Math.max(0, Math.round(c.users + flow.gain - flow.lost));
    }
  }
}

/** the month of the rival platforms: costs and revenue, deaths, and their moves once the player competes */
export function rivalsMonth(s: GameState, ctx: Ctx): void {
  const data = ctx.data;
  const day = s.clock.day;
  const year = yearOf(day);
  const engaged = playerBricks(s).length > 0;
  for (const { type, list } of brickTypes(s, ctx)) {
    const m = marketContextOf(s, data, type);
    const def = brickDef(type.id)!;
    const mine = s.products.find((p) => p.stage !== 'closed' && p.typeId === type.id);
    for (const c of list) {
      const net = competitorMonthlyResult(data, c, day, m.money ?? 1);
      c.cash += net;
      const growth = c.prevUsers ? (c.users - c.prevUsers) / c.prevUsers : 0;
      c.prevUsers = c.users;
      if (c.cash < 0) {
        rivalDies(s, ctx, type, c);
        continue;
      }
      c.quality = clamp(c.quality + 0.1 + (c.cash > 500_000 ? 0.25 : 0), 25, MAX_QUALITY);
      if (!engaged) continue;
      const burn = Math.max(0, -net);
      const runway = burn > 0 ? c.cash / burn : Infinity;
      const rel = relativeAttraction(competitorActor(c, type, year), m);
      if (runway < 6 && ctx.rng.chance(competitorFundingChance(day))) {
        const amount = Math.round(clamp(c.users * ctx.rng.range(200, 500), 300_000, 50_000_000) / 100_000) * 100_000;
        c.cash += amount;
        c.marketing = Math.round(clamp(amount / 18, c.marketing * 1.15, c.marketing * 3 + 2000));
        move(s, ctx, c, `lève ${formatMoney(amount)}`, mine ? `${c.name} lève ${formatMoney(amount)} pour attaquer le marché de ${mine.name}.` : null);
      } else if ((rel < 0.9 || growth < 0) && c.priceLevel > 0.15 && ctx.rng.chance(RIVAL_PRICE_CUT)) {
        c.priceLevel = Math.max(0.12, c.priceLevel - ctx.rng.range(0.04, 0.1));
        move(s, ctx, c, 'baisse ses prix', mine ? `${c.name} baisse ses prix : les clients de ${mine.name} vont comparer.` : null);
      } else if (ctx.rng.chance(RIVAL_SERVICE)) {
        const service = ctx.rng.pick(RIVAL_SERVICES[def.family]);
        c.quality = clamp(c.quality + 3, 25, MAX_QUALITY);
        move(s, ctx, c, `lance ${service}`, mine ? `${c.name} lance ${service} : ${mine.name} doit suivre pour garder ses clients.` : null);
        if (mine) ctx.news({ title: `${c.name} lance ${service}`, body: `${c.name} enrichit son offre (${FAMILY_NAME[def.family].toLowerCase()}) et revendique ${formatNumber(c.users)} clients.`, effect: `${c.name} devient plus attirant pour les clients de ${mine.name}.`, tag: 'competitor' });
      }
    }
  }
}

function move(s: GameState, ctx: Ctx, c: Competitor, label: string, notice: string | null): void {
  c.lastMove = label;
  c.lastMoveDay = s.clock.day;
  if (notice) ctx.notify(notice, 'world', { tab: 'marche', id: `competitor:${c.id}` }, { key: `rival:${c.id}`, every: 60 });
}

/** a rival platform out of cash closes; part of its clients move to the player's brick of the same market */
function rivalDies(s: GameState, ctx: Ctx, type: ProductTypeDef, c: Competitor): void {
  const users = c.users;
  c.alive = false;
  c.users = 0;
  c.cash = 0;
  c.marketing = 0;
  c.lastMove = 'ferme ses portes';
  c.lastMoveDay = s.clock.day;
  ctx.news({ title: `${c.name} ferme ses portes`, body: `À court d’argent, ${c.name} cesse son activité. Ses ${formatNumber(users)} clients cherchent un autre fournisseur.`, effect: `Des clients se libèrent sur le marché « ${type.name} ».`, tag: 'competitor' });
  const mine = s.products.find((p) => p.stage === 'live' && p.typeId === type.id);
  if (!mine) return;
  const n = Math.round(users * 0.4);
  mine.users += n;
  ctx.notify(`${c.name} ferme : ${formatNumber(n)} de ses clients passent chez ${mine.name}.`, 'world', { tab: 'produits', id: `ecosystem:${mine.id}` });
}
