// Rivals that act: a competitor of the player's market cuts its prices, copies the flagship feature, buys another
// rival, nearly goes under, or comes for one of the player's products. The move happens when the card opens (the news
// tells it), the player answers on the card.
import type { Competitor, GameState, Product } from '../../core/types';
import { clamp, formatNumber } from '../../core/util';
import { worldFactor } from '../world/news';
import { competitorMonthlyResult } from '../market/competitors';
import { revenueMultiple } from '../finance/selectors';
import { productType } from '../market/model';
import { featureDef } from '../products/rules';
import { liveProducts, money, monthScale, response, roundMoney, techLabel, techPeople, users, type CrisisDef } from './rules';

/** a rival's best quality (as in the market system) */
const RIVAL_MAX_QUALITY = 85;

function rivalsOf(s: GameState, p: Product): Competitor[] {
  return s.competitors.filter((c) => c.alive && c.typeId === p.typeId);
}

function typeName(data: Parameters<typeof productType>[0], p: Product): string {
  const name = productType(data, p.typeId)?.name ?? 'ton marché';
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** price war candidates: a rival with money and room to cut, on a product with an audience */
function priceWarTargets(s: GameState): { p: Product; c: Competitor; w: number }[] {
  const out: { p: Product; c: Competitor; w: number }[] = [];
  for (const p of liveProducts(s, 2000))
    for (const c of rivalsOf(s, p)) if (c.cash >= 50_000 && c.priceLevel > 0.15 && c.users >= p.users * 0.2) out.push({ p, c, w: 0.5 + (p.users > c.users ? 0.5 : 0) });
  return out;
}

/** the product's most distinctive live feature: an invented one first, else the highest level */
function flagship(data: Parameters<typeof featureDef>[0], p: Product): { id: string; name: string; invented: boolean } | null {
  const inv = (p.inventions ?? []).filter((x) => x.revealed && x.outcome !== 'flop' && p.features.some((f) => f.id === x.id && f.status === 'live'));
  if (inv.length) {
    const x = inv[inv.length - 1];
    return { id: x.id, name: x.name, invented: true };
  }
  const live = p.features.filter((f) => f.status === 'live').sort((a, b) => (b.level ?? 1) - (a.level ?? 1) || (b.life?.use ?? 0) - (a.life?.use ?? 0));
  const f = live[0];
  if (!f || (f.level ?? 1) < 2) return null;
  return { id: f.id, name: featureDef(data, p, f.id)?.name ?? 'ta fonctionnalité phare', invented: false };
}

function patented(s: GameState, p: Product, featureId: string): boolean {
  const inv = p.inventions?.find((x) => x.id === featureId);
  return !!inv?.innovationId && !!s.lab?.states[inv.innovationId]?.patent;
}

/** a rival close to running out of cash, on a market where the player has a product */
function struggling(s: GameState, data: Parameters<typeof competitorMonthlyResult>[0]): { p: Product; c: Competitor }[] {
  const out: { p: Product; c: Competitor }[] = [];
  for (const p of liveProducts(s, 500))
    for (const c of rivalsOf(s, p)) {
      const burn = -competitorMonthlyResult(data, c, s.clock.day);
      if (burn > 0 && c.cash < burn * 2 && c.users >= 2000) out.push({ p, c });
    }
  return out;
}

function mergers(s: GameState): { p: Product; buyer: Competitor; target: Competitor }[] {
  const out: { p: Product; buyer: Competitor; target: Competitor }[] = [];
  for (const p of liveProducts(s, 1000)) {
    const list = rivalsOf(s, p).sort((a, b) => b.cash - a.cash);
    const buyer = list[0];
    if (!buyer || buyer.cash < 300_000) continue;
    // a struggling rival is left to its fate (rival-falls, or the market system closes it)
    const target = list.filter((c) => c !== buyer && c.users < buyer.users && c.users >= 500 && c.cash >= 100_000).sort((a, b) => b.users - a.users)[0];
    if (target) out.push({ p, buyer, target });
  }
  return out;
}

function hostiles(s: GameState): { p: Product; c: Competitor }[] {
  const out: { p: Product; c: Competitor }[] = [];
  for (const p of liveProducts(s, 15_000)) {
    if (p.launchDay === null || s.clock.day - p.launchDay < 365) continue;
    for (const c of rivalsOf(s, p)) if (c.users >= p.users * 0.8 && c.cash >= 500_000) out.push({ p, c });
  }
  return out;
}

export const RIVAL_CRISES: CrisisDef[] = [
  // ——— a rival cuts its prices ———
  {
    id: 'price-war',
    tone: 'bad',
    severity: 'minor',
    cooldown: 240,
    weight: (s) => Math.max(0, ...priceWarTargets(s).map((x) => x.w)),
    make(s, ctx) {
      const list = priceWarTargets(s);
      if (!list.length) return null;
      const { p, c } = ctx.rng.pick(list);
      const M = monthScale(s, ctx.data);
      // the move itself: lower prices, more advertising
      c.priceLevel = Math.max(0.08, c.priceLevel - 0.15);
      c.marketing = Math.round(c.marketing * 1.2);
      c.lastMove = 'casse ses prix';
      c.lastMoveDay = s.clock.day;
      const type = typeName(ctx.data, p);
      ctx.news({ title: `${c.name} casse ses prix`, body: `Pour prendre la tête du marché des ${type}, ${c.name} baisse fortement ses tarifs et le fait savoir partout.`, effect: `Ses prix attirent une partie des utilisateurs de ${p.name} tant que tu ne réponds pas.`, tag: 'competitor' });
      const ad = roundMoney(clamp(M * 0.3, 1500, 2_000_000));
      return {
        title: `${c.name} lance une guerre des prix`,
        body: `${c.name} baisse fortement ses prix face à ${p.name}. Tes utilisateurs comparent, certains commencent à partir.`,
        severity: c.users >= p.users * 0.6 ? 'grave' : 'minor',
        responses: [
          response('discount', 'Accorder 15 % de remise pendant trois mois', `Revenus de ${p.name} −15 % pendant trois mois, mais tes utilisateurs n’ont plus de raison de partir.`, 0, { lasting: 90 }),
          response('quality', 'Miser sur la qualité', `Ton équipe soigne le produit : énergie −10 pour ${techLabel(s)}, qualité +3. Environ 4 % des utilisateurs partent en un mois et demi.`, 0, { lasting: 45 }),
          response('marketing', `Répliquer par la publicité (${money(ad)})`, `−${money(ad)}, notoriété +10 ; seuls 2 % des utilisateurs partent en un mois.`, ad, { lasting: 30 }),
          response('wait', 'Le laisser s’épuiser', `Environ 11 % des utilisateurs partent en deux mois. ${c.name} brûle sa trésorerie à ce rythme : il pourrait ne pas tenir.`, 0, { lasting: 60 }),
        ],
        fallback: 'wait',
        days: 5,
        productId: p.id,
        competitorId: c.id,
        data: { ad, rival: c.name },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      const c = k.s.competitors.find((x) => x.id === k.c.competitorId);
      if (choice === 'discount') {
        k.effect('revenueCut', 0.15, 90, `Remise de 15 % sur ${name}`);
        k.say('Tu alignes tes prix pour trois mois : tes utilisateurs restent.');
      } else if (choice === 'quality') {
        k.energy(techPeople(k.s), -10);
        k.quality(p, 3);
        k.effect('churn', 0.001, 45, `Départs d’utilisateurs de ${name} (guerre des prix)`);
        k.say('Tu ne baisses pas tes prix et tu soignes le produit.');
      } else if (choice === 'marketing') {
        k.pay(k.num('ad'), 'marketing');
        k.awareness(p, 10);
        k.effect('churn', 0.0007, 30, `Départs d’utilisateurs de ${name} (guerre des prix)`);
        k.say('Ta publicité rappelle ce que ton produit a de plus.');
      } else {
        k.effect('churn', 0.002, 60, `Départs d’utilisateurs de ${name} (guerre des prix)`);
        if (c) c.cash -= Math.max(20_000, c.marketing * 2);
        k.say(`Tu laisses ${k.str('rival')} s’épuiser.`);
      }
      k.later(90, 'end', 'Fin de la guerre des prix ?');
    },
    later(k) {
      const c = k.s.competitors.find((x) => x.id === k.c.competitorId);
      if (!c?.alive) {
        k.say(`${k.str('rival')} n’a pas survécu à sa guerre des prix.`);
        return;
      }
      c.priceLevel = Math.min(0.6, c.priceLevel + 0.1);
      c.lastMove = 'remonte ses prix';
      c.lastMoveDay = k.s.clock.day;
      k.ctx.news({ title: `${c.name} remonte ses prix`, body: `La guerre des prix a coûté cher à ${c.name}, qui revient à des tarifs plus raisonnables.`, effect: 'La pression sur tes prix retombe.', tag: 'competitor' });
      k.say(`${c.name} remonte ses prix : la guerre est finie.`);
    },
  },

  // ——— a rival copies the flagship feature ———
  {
    id: 'copycat',
    tone: 'bad',
    severity: 'minor',
    cooldown: 200,
    weight: (s, data) => {
      let w = 0;
      for (const p of liveProducts(s, 1000)) {
        if (!rivalsOf(s, p).length) continue;
        const f = flagship(data, p);
        if (f) w = Math.max(w, f.invented ? 1.2 : 0.5);
      }
      return w;
    },
    make(s, ctx) {
      const list = liveProducts(s, 1000).map((p) => ({ p, f: flagship(ctx.data, p), rivals: rivalsOf(s, p) })).filter((x) => x.f && x.rivals.length);
      if (!list.length) return null;
      const { p, f, rivals } = ctx.rng.pick(list);
      const c = rivals.sort((a, b) => b.cash - a.cash)[0];
      c.quality = clamp(c.quality + 4, 25, RIVAL_MAX_QUALITY);
      c.lastMove = `copie ${f!.name.toLowerCase()}`;
      c.lastMoveDay = s.clock.day;
      ctx.news({ title: `${c.name} lance sa version de « ${f!.name} »`, body: `${c.name} présente une nouveauté qui ressemble trait pour trait à ce que propose ${p.name}.`, effect: `${p.name} perd un peu de son avance.`, tag: 'competitor' });
      const M = monthScale(s, ctx.data);
      const lawyers = roundMoney(clamp(M * 0.08, 1000, 400_000));
      const remind = roundMoney(clamp(M * 0.06, 500, 300_000));
      const damages = roundMoney(clamp(M * 0.5, 3000, 5_000_000));
      const patent = patented(s, p, f!.id);
      const responses = [
        response('ahead', 'Garder une longueur d’avance', `Ton équipe accélère : énergie −15 pour ${techLabel(s)}, qualité +3, notoriété +3.`),
        response('remind', `Rappeler qui l’a inventée (${money(remind)})`, `−${money(remind)}, notoriété +8 : les curieux viennent voir l’original.`, remind),
        response('ignore', 'Laisser faire', 'Nouveaux utilisateurs −15 % pendant un mois.', 0, { lasting: 30 }),
      ];
      if (f!.invented) responses.splice(1, 0, response('sue', `Attaquer pour copie (${money(lawyers)})`, `${patent ? 'Avec ton brevet, quatre chances sur cinq' : 'Sans brevet, deux chances sur cinq'} de gagner dans deux mois : ${c.name} retire sa copie et te verse ${money(damages)}.`, lawyers, { risky: true }));
      return {
        title: `${c.name} copie ${p.name}`,
        body: `${c.name} vient de sortir « ${f!.name} », une copie presque exacte de ce qui fait le succès de ${p.name}.`,
        responses,
        fallback: 'ignore',
        days: 7,
        productId: p.id,
        competitorId: c.id,
        data: { rival: c.name, feature: f!.name, lawyers, remind, damages, odds: patent ? 0.8 : 0.4 },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      if (choice === 'sue') {
        k.pay(k.num('lawyers'));
        k.later(60, 'verdict', 'Le tribunal juge la copie');
        k.say(`Tu attaques ${k.str('rival')} pour copie.`);
      } else if (choice === 'ahead') {
        k.energy(techPeople(k.s), -15);
        k.quality(p, 3);
        k.awareness(p, 3);
        k.say('Ton équipe améliore encore l’original.');
      } else if (choice === 'remind') {
        k.pay(k.num('remind'), 'marketing');
        k.awareness(p, 8);
        k.say(`Ta campagne rappelle que ${name} était là en premier.`);
      } else {
        k.effect('acquisition', -0.15, 30, `Nouveaux utilisateurs −15 % sur ${name} (copie de ${k.str('rival')})`);
        k.say('Tu laisses faire la copie.');
      }
    },
    later(k) {
      const c = k.s.competitors.find((x) => x.id === k.c.competitorId);
      if (k.chance(k.num('odds'))) {
        if (c) c.quality = clamp(c.quality - 4, 25, RIVAL_MAX_QUALITY);
        k.earn(k.num('damages'));
        k.ctx.news({ title: `${k.str('rival')} condamné pour copie`, body: `Le tribunal donne raison à ${k.s.company.name} : ${k.str('rival')} doit retirer « ${k.str('feature')} ».`, effect: 'Tu retrouves ton avance.', tag: 'competitor' });
        k.say(`Procès gagné : ${k.str('rival')} retire sa copie et te verse ${money(k.num('damages'))}.`);
      } else {
        k.say('Le tribunal juge que la copie est assez différente : procès perdu.');
      }
      k.ctx.notify(`Verdict du procès contre ${k.str('rival')}`, 'world', { tab: 'actus', id: `crise:${k.c.id}` });
    },
  },

  // ——— a rival buys another one ———
  {
    id: 'merger',
    tone: 'bad',
    severity: 'minor',
    cooldown: 365,
    weight: (s) => (mergers(s).length ? 0.4 : 0),
    make(s, ctx) {
      const list = mergers(s);
      if (!list.length) return null;
      const { p, buyer, target } = ctx.rng.pick(list);
      const moved = Math.round(target.users * 0.7);
      buyer.users += moved;
      buyer.cash -= Math.min(buyer.cash * 0.4, target.users * 2);
      buyer.marketing = Math.round(buyer.marketing * 1.3);
      buyer.lastMove = `rachète ${target.name}`;
      buyer.lastMoveDay = s.clock.day;
      const left = target.users - moved;
      target.alive = false;
      target.users = 0;
      target.lastMove = `racheté par ${buyer.name}`;
      target.lastMoveDay = s.clock.day;
      ctx.news({ title: `${buyer.name} rachète ${target.name}`, body: `${buyer.name} s’offre son concurrent ${target.name} et récupère environ ${formatNumber(moved)} utilisateurs.`, effect: 'Le marché se resserre autour d’un acteur plus gros, qui va accélérer sa publicité.', tag: 'competitor' });
      const M = monthScale(s, ctx.data);
      const cost = roundMoney(clamp(M * 0.1, 800, 500_000));
      const gain = Math.max(50, Math.round(left * 0.4 + moved * 0.05));
      return {
        title: `${buyer.name} avale ${target.name}`,
        body: `En rachetant ${target.name}, ${buyer.name} devient plus gros que jamais face à ${p.name}. Une partie des membres de ${target.name} n’aiment pas ce mariage.`,
        responses: [
          response('welcome', `Accueillir les déçus de ${target.name} (${money(cost)})`, `−${money(cost)} de campagne ciblée : environ +${users(gain)} utilisateurs.`, cost),
          response('watch', `Surveiller ${buyer.name}`, `Rien tout de suite ; ${buyer.name} accélère sa publicité : nouveaux utilisateurs −10 % pendant un mois.`, 0, { lasting: 30 }),
        ],
        fallback: 'watch',
        days: 6,
        productId: p.id,
        competitorId: buyer.id,
        data: { cost, gain, buyer: buyer.name, target: target.name },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice === 'welcome') {
        k.pay(k.num('cost'), 'marketing');
        k.users(p, k.num('gain'));
        k.say(`Des membres de ${k.str('target')} rejoignent ${p?.name ?? 'ton produit'}.`);
      } else {
        k.effect('acquisition', -0.1, 30, `Nouveaux utilisateurs −10 % sur ${p?.name ?? 'ton produit'} (${k.str('buyer')} accélère)`);
        k.say(`Tu observes ${k.str('buyer')} sans réagir.`);
      }
    },
  },

  // ——— a rival is about to go under ———
  {
    id: 'rival-falls',
    tone: 'good',
    severity: 'minor',
    cooldown: 240,
    weight: (s, data) => (struggling(s, data).length ? 0.6 : 0),
    make(s, ctx) {
      const list = struggling(s, ctx.data);
      if (!list.length) return null;
      const { p, c } = ctx.rng.pick(list);
      const M = monthScale(s, ctx.data);
      const cost = roundMoney(clamp(M * 0.1, 800, 500_000));
      const gain = Math.max(50, Math.round(c.users * 0.1));
      const tech = roundMoney(clamp(M * 0.2, 2000, 1_000_000));
      return {
        title: `${c.name} est au bord de la faillite`,
        body: `${c.name} n’a presque plus d’argent. Ses ${users(c.users)} membres s’inquiètent et regardent ailleurs.`,
        responses: [
          response('welcome', `Lancer une offre de bienvenue (${money(cost)})`, `−${money(cost)} : environ +${users(gain)} utilisateurs tout de suite.`, cost),
          response('tech', `Racheter sa technologie (${money(tech)})`, `−${money(tech)} : qualité de ${p.name} +4, mais du code à intégrer (dette technique +6).`, tech),
          response('wait', 'Attendre sa chute', `Rien tout de suite ; s’il ferme, ses membres se répartiront entre les produits du marché.`),
        ],
        fallback: 'wait',
        days: 6,
        productId: p.id,
        competitorId: c.id,
        data: { cost, gain, tech, rival: c.name },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice === 'welcome') {
        k.pay(k.num('cost'), 'marketing');
        k.users(p, k.num('gain'));
        const c = k.s.competitors.find((x) => x.id === k.c.competitorId);
        if (c) c.users = Math.max(0, c.users - k.num('gain'));
        k.say(`Des membres de ${k.str('rival')} passent chez toi.`);
      } else if (choice === 'tech') {
        k.pay(k.num('tech'));
        k.quality(p, 4);
        k.debt(p, 6);
        k.say(`Tu rachètes le code de ${k.str('rival')}.`);
      } else {
        k.say(`Tu attends la chute de ${k.str('rival')}.`);
      }
    },
  },

  // ——— a big rival comes for a product ———
  {
    id: 'hostile',
    tone: 'bad',
    severity: 'grave',
    cooldown: 540,
    weight: (s) => (hostiles(s).length ? 0.35 : 0),
    make(s, ctx) {
      const list = hostiles(s);
      if (!list.length) return null;
      const { p, c } = ctx.rng.pick(list);
      const recent = p.history.slice(-3);
      const revenue = recent.length ? recent.reduce((a, m) => a + m.revenue, 0) / recent.length : 0;
      const price = roundMoney(Math.max(p.users, revenue * 12 * revenueMultiple(s.clock.day) * 0.6));
      const M = monthScale(s, ctx.data);
      const income = roundMoney(clamp(M * 0.1, 500, 3_000_000));
      const odds = clamp(0.2 + 0.3 * worldFactor('investors', s.clock.day), 0.2, 0.7);
      const several = liveProducts(s).length >= 2;
      const responses = [
        response('refuse', 'Refuser', `${c.name} lance son offensive : nouveaux utilisateurs de ${p.name} −30 % pendant trois mois.`, 0, { lasting: 90 }),
        response('ally', 'Négocier une alliance', `${c.name} renonce contre 10 % des revenus de ${p.name} pendant un an. Pas d’offensive.`, 0, { lasting: 365 }),
        response('knight', 'Chercher un allié plus gros', `${Math.round(odds * 100)} chances sur 100 qu’un grand groupe signe avec toi (+${money(income)} par mois pendant six mois) ; sinon l’offensive a lieu quand même, et ça se sait (réputation −2).`, 0, { risky: true, lasting: 180 }),
      ];
      if (several) responses.push(response('sell', `Vendre ${p.name} pour ${money(price)}`, `+${money(price)} pour la société. ${p.name} ferme, ses membres partent chez ${c.name}, l’équipe qui y travaillait est libérée.`));
      return {
        title: `${c.name} veut avaler ${p.name}`,
        body: `${c.name} propose de racheter ${p.name} pour ${money(price)}, bien en dessous de sa valeur, et prévient : en cas de refus, il mettra tous ses moyens pour te prendre tes membres.`,
        responses,
        fallback: 'refuse',
        days: 7,
        productId: p.id,
        competitorId: c.id,
        data: { price, income, odds, rival: c.name },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      const c = k.s.competitors.find((x) => x.id === k.c.competitorId && x.alive);
      const offensive = () => {
        if (c) {
          c.marketing = Math.round(c.marketing * 2);
          c.lastMove = `attaque ${name}`;
          c.lastMoveDay = k.s.clock.day;
        }
        k.effect('acquisition', -0.3, 90, `Nouveaux utilisateurs −30 % sur ${name} (offensive de ${k.str('rival')})`);
        k.ctx.news({ title: `${k.str('rival')} part à l’assaut de ${name}`, body: `Publicité massive, offres d’essai : ${k.str('rival')} veut prendre les membres de ${name}.`, effect: 'Tes nouveaux utilisateurs se font plus rares pendant quelques mois.', tag: 'competitor' });
      };
      if (choice === 'ally') {
        k.effect('revenueCut', 0.1, 365, `10 % des revenus de ${name} reversés à ${k.str('rival')}`);
        k.say(`Alliance signée avec ${k.str('rival')} : pas d’offensive.`);
      } else if (choice === 'knight') {
        if (k.chance(k.num('odds'))) {
          k.effect('income', k.num('income') / 30, 180, `Partenariat avec un grand groupe (+${money(k.num('income'))} par mois)`);
          k.say('Un grand groupe signe un partenariat avec toi : l’offensive tourne court.');
        } else {
          k.reputation(-2);
          offensive();
          k.say('Aucun allié ne se présente : l’offensive a lieu.');
        }
      } else if (choice === 'sell' && p) {
        k.earn(k.num('price'));
        if (c) {
          c.users += p.users;
          c.lastMove = `a racheté ${p.name}`;
          c.lastMoveDay = k.s.clock.day;
        }
        k.c.tally.users -= p.users;
        p.stage = 'closed';
        p.users = 0;
        p.marketing = 0;
        p.servers = 0;
        p.load = 0;
        for (const person of k.s.people) if (person.task && 'productId' in person.task && person.task.productId === p.id) person.task = null;
        k.say(`${p.name} est vendu à ${k.str('rival')} pour ${money(k.num('price'))}.`);
      } else {
        offensive();
        k.say(`Tu refuses : ${k.str('rival')} lance son offensive.`);
      }
    },
  },
];
