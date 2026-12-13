// The player's product commands: create, features, launch, price, revenue model, marketing, servers, close.
import type { Ctx } from '../../core/ctx';
import { fail, ok, type CommandResult, type ProductCommand } from '../../core/commands';
import type { FeatureDef, FeatureState, GameState, Id, Product, TechCategory } from '../../core/types';
import { formatMoney, formatNumber, yearOf } from '../../core/util';
import { techPopularity } from '../../core/techs';
import { productType, revenueModel } from '../market/model';
import {
  CATEGORIES,
  computeLoad,
  featureBlock,
  featureDef,
  findTech,
  licenceCost,
  missingCore,
  qualityTarget,
  serverSetupCost,
  typeOf,
  usersPerServer,
} from './rules';
import { addCard, cardTitle, ensureBoard, handleBoardCommand, isBoardCommand } from './board';
import { pilotPass } from './pilot';
import { handleInvent, revealInventions } from './invent';
import { handleResearch, typeUnlocked } from './innovations';
import { handleCampaign } from './campaigns';
import { dropDeal } from './deals';
import { brickCreateBlock, handlePlatformCommand, isPlatformCommand, startBrick } from '../platforms';
import { retireFeature } from './featureLife';
import { handleMonetization } from '../monetization';
import { OFFER_PLAN_CAP } from '../infra/rules';
import { dropTeam, handlePortfolioCommand } from './portfolio';
import { handleResale } from './resale';
import { nonCompeteOn, nonCompeteText } from '../ambition/career';

const CATEGORY_NAMES: Record<TechCategory, string> = { lang: 'le langage', db: 'la base de données', hosting: 'l’hébergement' };
const MAX_SERVERS = 500;
const MAX_MARKETING = 2_000_000;

export function newFeature(def: FeatureDef, mode: FeatureState['mode']): FeatureState {
  return { id: def.id, status: 'planned', mode, total: { ...def.work }, done: {} };
}

/** a product the player can still act on */
function openProduct(s: GameState, id: Id): Product | string {
  const p = s.products.find((x) => x.id === id);
  if (!p) return 'Ce produit n’existe pas.';
  if (p.stage === 'closed') return `${p.name} est fermé.`;
  return p;
}

export function handleProductCommand(s: GameState, ctx: Ctx, cmd: ProductCommand): CommandResult {
  const data = ctx.data;
  if (cmd.type === 'product/create') return create(s, ctx, cmd);

  const p = openProduct(s, cmd.productId);
  if (typeof p === 'string') return fail(p);
  const type = typeOf(data, p);
  if (!type) return fail('Ce type de produit n’existe plus.');
  if (isBoardCommand(cmd)) return handleBoardCommand(s, ctx, p, cmd, (x) => void pilotPass(s, ctx, x));
  if (cmd.type === 'product/invent') return handleInvent(s, ctx, p, cmd);
  if (cmd.type === 'product/research' || cmd.type === 'product/patent') return handleResearch(s, ctx, p, cmd);
  if (cmd.type === 'product/launchCampaign' || cmd.type === 'product/stopCampaign') return handleCampaign(s, ctx, p, cmd);
  if (cmd.type === 'product/dropDeal') return dropDeal(p, cmd.dealId);
  if (isPlatformCommand(cmd)) return handlePlatformCommand(s, ctx, p, cmd);
  if (cmd.type === 'product/setMonetization') return handleMonetization(s, ctx, p, cmd.settings);
  if (cmd.type === 'product/setStance' || cmd.type === 'product/merge') return handlePortfolioCommand(s, ctx, p, cmd);
  if (cmd.type === 'product/putOnSale' || cmd.type === 'product/stopSale' || cmd.type === 'product/answerSale') return handleResale(s, ctx, p, cmd);
  if (cmd.type === 'product/reworkFeature') {
    const r = addCard(s, ctx, p, 'improve', { featureId: cmd.featureId, by: 'player', rework: true });
    if (typeof r === 'string') return fail(r);
    ctx.log(`${p.name} : « ${cardTitle(data, p, r)} » ajoutée au tableau`, 'product');
    return ok(r.id);
  }

  switch (cmd.type) {
    case 'product/addFeature': {
      const def = featureDef(data, p, cmd.featureId);
      if (!def) return fail('Cette fonctionnalité n’existe pas pour ce type de produit.');
      if (p.features.some((f) => f.id === def.id)) return fail(`« ${def.name} » est déjà prévue dans ${p.name}.`);
      if (cmd.mode !== 'careful' && cmd.mode !== 'fast') return fail('Choisis une cadence : normale ou au plus vite.');
      const block = featureBlock(type, def, p.features.map((f) => f.id), yearOf(s.clock.day));
      if (block) return fail(block);
      p.features.push(newFeature(def, cmd.mode));
      // the idea of a competitor's feature: the race goes on with the card (pace.ts)
      const idea = p.board?.ideas.find((i) => i.kind === 'feature' && i.featureId === def.id && i.race);
      if (idea?.race) {
        const card = ensureBoard(p).cards.find((c) => c.kind === 'feature' && c.featureId === def.id);
        if (card) card.race = { ...idea.race };
      }
      ctx.log(`${p.name} : « ${def.name} » ajoutée au programme${cmd.mode === 'fast' ? ' (au plus vite)' : ''}`, 'product');
      return ok(def.id);
    }

    case 'product/removeFeature': {
      const i = p.features.findIndex((f) => f.id === cmd.featureId);
      if (i < 0) return fail('Cette fonctionnalité n’est pas dans le produit.');
      const f = p.features[i];
      const def = featureDef(data, p, f.id);
      const name = def?.name ?? f.id;
      if (f.status === 'live' && def?.core && p.stage === 'live') return fail(`« ${name} » fait partie du cœur de ${p.name} : impossible de la retirer d’un produit en ligne.`);
      const dependent = p.features.find((x) => featureDef(data, p, x.id)?.requires?.includes(f.id));
      if (dependent) return fail(`« ${featureDef(data, p, dependent.id)?.name ?? dependent.id} » a besoin de « ${name} » : retire-la d’abord.`);
      // a live feature leaves with its users' habits: some leave, its bugs and debt go with its code (featureLife.ts)
      const summary = f.status === 'live' ? retireFeature(s, ctx, p, f) : '';
      p.features.splice(i, 1);
      if (p.board) p.board.cards = p.board.cards.filter((c) => !(c.kind === 'improve' && c.featureId === f.id));
      ctx.log(`${p.name} : « ${name} » ${f.status === 'live' ? 'retirée' : 'abandonnée'}${summary ? ` (${summary})` : ''}`, 'product');
      return ok(f.id);
    }

    case 'product/launch': {
      if (p.stage !== 'building') return fail(`${p.name} est déjà en ligne.`);
      const missing = missingCore(data, p);
      if (missing.length) return fail(`Il manque encore ${missing.map((d) => `« ${d.name} »`).join(', ')} pour lancer ${p.name}.`);
      if (p.servers === 0) {
        const cost = serverSetupCost(data, p);
        if (cost > s.company.cash) return fail(`Il faut ${formatMoney(cost)} de trésorerie pour installer le premier serveur.`);
        if (cost > 0) ctx.book('servers', cost);
        p.servers = 1;
      }
      p.stage = 'live';
      p.launchDay = s.clock.day;
      // friends, family and the first curious visitors
      p.users = Math.round(ctx.rng.range(60, 160));
      p.quality = qualityTarget(s, data, p);
      p.load = computeLoad(data, p);
      ctx.notify(`${p.name} est en ligne ! Les premiers visiteurs arrivent.`, 'product', { tab: 'produits', id: p.id });
      ctx.log(`Lancement de ${p.name}`, 'milestone');
      revealInventions(s, ctx, p);
      return ok(p.id);
    }

    case 'product/setPrice': {
      const model = revenueModel(data, p.revenueModel);
      if (!model) return fail('Ce modèle de revenus n’existe pas.');
      if (!Number.isFinite(cmd.price) || cmd.price < model.minPrice || cmd.price > model.maxPrice)
        return fail(`${model.priceLabel} : entre ${formatNumber(model.minPrice)} et ${formatNumber(model.maxPrice)} ${model.priceUnit}.`);
      p.price = cmd.price;
      return ok(p.id);
    }

    case 'product/setRevenueModel': {
      if (!type.revenueModels.includes(cmd.revenueModel)) return fail('Ce modèle de revenus ne convient pas à ce type de produit.');
      const model = revenueModel(data, cmd.revenueModel);
      if (!model) return fail('Ce modèle de revenus n’existe pas.');
      if (p.revenueModel === model.id) return ok(p.id);
      p.revenueModel = model.id;
      p.price = model.defaultPrice;
      ctx.log(`${p.name} passe au modèle « ${model.name} »`, 'product');
      return ok(p.id);
    }

    case 'product/setMarketing': {
      if (!Number.isFinite(cmd.budget) || cmd.budget < 0) return fail('Le budget marketing doit être positif ou nul.');
      if (cmd.budget > MAX_MARKETING) return fail(`Le budget marketing est limité à ${formatMoney(MAX_MARKETING)} par mois.`);
      p.marketing = Math.round(cmd.budget);
      return ok(p.id);
    }

    case 'product/addServer': {
      if (p.servers >= MAX_SERVERS) return fail(`${p.name} a déjà ${MAX_SERVERS} serveurs.`);
      // infra: a hosting offer stops at a few plans; beyond, the product moves to the company's infrastructure
      if (p.host) return fail(`${p.name} tourne sur ton infrastructure : ajoute des machines dans l’écran Infrastructure.`);
      if (p.servers >= OFFER_PLAN_CAP) return fail(`${findTech(data, p.stack.hosting)?.name ?? 'Cette offre'} ne va pas au-delà de ${OFFER_PLAN_CAP} serveurs : pour grandir, installe ${p.name} sur ta propre infrastructure.`);
      const cost = serverSetupCost(data, p);
      if (cost > s.company.cash) return fail(`Il faut ${formatMoney(cost)} de trésorerie pour acheter un serveur.`);
      if (cost > 0) ctx.book('servers', cost);
      p.servers++;
      p.load = computeLoad(data, p);
      ctx.log(`${p.name} : un serveur de plus (${p.servers}, capacité ${formatNumber(p.servers * usersPerServer(data, p))} utilisateurs)`, 'product');
      return ok(p.id);
    }

    case 'product/removeServer': {
      if (p.servers <= 0) return fail(`${p.name} n’a aucun serveur.`);
      if (p.stage === 'live' && p.servers === 1) return fail('Un produit en ligne a besoin d’au moins un serveur.');
      p.servers--;
      p.load = computeLoad(data, p);
      ctx.log(`${p.name} : un serveur retiré (${p.servers})`, 'product');
      return ok(p.id);
    }

    case 'product/close': {
      const users = p.users;
      p.stage = 'closed';
      p.users = 0;
      p.servers = 0;
      p.marketing = 0;
      p.load = 0;
      p.gain = 0;
      for (const c of p.campaigns ?? []) if (c.status === 'prep' || c.status === 'running') c.status = 'stopped';
      dropTeam(s, p);
      ctx.log(users > 0 ? `Fermeture de ${p.name} (${formatNumber(users)} utilisateurs)` : `Abandon de ${p.name}`, 'milestone');
      return ok(p.id);
    }
  }
}

function create(s: GameState, ctx: Ctx, cmd: Extract<ProductCommand, { type: 'product/create' }>): CommandResult {
  const data = ctx.data;
  const name = (cmd.name ?? '').trim();
  if (!name) return fail('Donne un nom à ton produit.');
  if (name.length > 40) return fail('Ce nom est trop long (40 caractères au plus).');
  if (s.products.some((p) => p.stage !== 'closed' && p.name.toLowerCase() === name.toLowerCase())) return fail(`Tu as déjà un produit qui s’appelle ${name}.`);

  const type = productType(data, cmd.typeId);
  const year = yearOf(s.clock.day);
  if (!type) return fail('Ce type de produit n’existe pas.');
  if (type.fromYear > year && !typeUnlocked(s, type.id)) return fail('Personne n’attend encore ce genre de produit : il faudra patienter.');
  if (type.toYear !== undefined && year >= type.toYear) return fail('Ce marché s’éteint : plus personne ne lance ce genre de produit aujourd’hui.');
  const clause = nonCompeteOn(s, type.id);
  if (clause) return fail(nonCompeteText(type.name, clause));

  for (const cat of CATEGORIES) {
    const tech = findTech(data, cmd.stack?.[cat]);
    if (!tech || tech.category !== cat) return fail(`Choisis ${CATEGORY_NAMES[cat]} de ton produit.`);
    if (techPopularity(s, tech) < 0.02) return fail(`${tech.name} n’est pas disponible aujourd’hui.`);
  }

  const ids = cmd.featureIds ?? [];
  if (new Set(ids).size !== ids.length) return fail('Une fonctionnalité est choisie deux fois.');
  const defs: FeatureDef[] = [];
  for (const id of ids) {
    const def = type.features.find((f) => f.id === id);
    if (!def) return fail('Une des fonctionnalités choisies n’existe pas pour ce type de produit.');
    const block = featureBlock(type, def, ids, year);
    if (block) return fail(block);
    defs.push(def);
  }

  if (!type.revenueModels.includes(cmd.revenueModel)) return fail('Choisis un modèle de revenus adapté à ce type de produit.');
  const model = revenueModel(data, cmd.revenueModel);
  if (!model) return fail('Ce modèle de revenus n’existe pas.');

  // platform bricks (ecosystem): the chain, the era's technologies, a first product, a team and the setup money
  const brickBlock = brickCreateBlock(s, data, type.id);
  if (brickBlock) return fail(brickBlock);

  const stack = { lang: cmd.stack.lang, db: cmd.stack.db, hosting: cmd.stack.hosting };
  const licence = licenceCost(data, stack);
  if (licence > s.company.cash) return fail(`Les licences de cette pile coûtent ${formatMoney(licence)} : ta trésorerie ne suffit pas.`);
  if (licence > 0) ctx.book('servers', licence);

  const p: Product = {
    id: ctx.id('p'),
    name,
    typeId: type.id,
    stage: 'building',
    createdDay: s.clock.day,
    launchDay: null,
    stack,
    features: defs.map((d) => newFeature(d, 'careful')),
    quality: 0,
    bugs: 0,
    debt: 0,
    users: 0,
    revenueModel: model.id,
    price: model.defaultPrice,
    marketing: 0,
    servers: 0,
    load: 0,
    monthRevenue: 0,
    history: [],
  };
  p.quality = qualityTarget(s, data, p);
  ensureBoard(p);
  s.products.push(p);
  startBrick(s, ctx, p);
  ctx.log(`Début du développement de ${name} (${type.name.toLowerCase()})`, 'milestone');
  return ok(p.id);
}
