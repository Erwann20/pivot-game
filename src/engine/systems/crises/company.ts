// Crises born inside the company or around its products: a big outage, a data leak, a public outcry, a key person who
// may leave, lawsuits (patents, personal data), a journalist digging, an ad network or a platform client that squeezes.
// Each definition reads the state that makes it likely (weight) and announces its consequences with the numbers it applies.
import type { Product } from '../../core/types';
import { clamp, yearOf } from '../../core/util';
import { worldFactor } from '../world/news';
import { waitDays } from '../products/ops';
import { monthlyPayroll, monthlyRevenue } from '../finance/selectors';
import { resign } from '../team/mood';
import { handleInfraCommand, machineDef, machineName, machinesOnSale } from '../infra';
import { isBrick } from '../platforms/rules';
import { lobbyFactor } from '../ambition/perks';
import {
  averageEnergy, averageMorale, crisesOf, employees, liveProducts, money, monthScale, pct, response, roundMoney, techLabel, techPeople, users, type CrisisDef,
} from './rules';

// ——— fictional names ———

const MEDIA = ['Netactu', 'L’Hebdo du Net', 'Écran libre', 'Le Courrier numérique', 'Octets & Cie', 'La Lettre du Web'];
const TROLLS = ['Brevex Holdings', 'Intellect Licensing', 'Patentia', 'Northgate IP'];
const PATENTS = ['le tri des résultats d’une recherche', 'l’envoi d’alertes par e-mail', 'le chargement progressif des pages', 'la sauvegarde automatique d’un formulaire', 'l’achat en un clic'];
const PRIVACY_GROUPS = ['Données libres', 'Vie privée d’abord', 'le Collectif Clic respect'];
const NETWORKS = ['Régie Hertz', 'Clicmédia', 'Pubnet', 'AdSphère'];

const GDPR_YEAR = 2018.4;

/** how likely a big outage is on a product: reliability of its host, load, recent incidents, debt, failing machines */
export function outageRisk(s: import('../../core/types').GameState, p: Product): number {
  let r = 0.4 * (p.hostState?.risk ?? 1);
  if (p.load > 0.8) r += (p.load - 0.8) * 4;
  r += (p.ops?.incidentsRecent ?? 0) * 0.3;
  r += p.debt / 60;
  const infra = s.infra;
  if (infra && p.host && p.host !== 'cloud') {
    r += infra.machines.filter((m) => m.siteId === p.host && m.broken).length * 0.4;
    r += (infra.month?.failures ?? 0) * 0.2;
    if ((infra.sites.find((x) => x.id === p.host)?.heat ?? 0) > 1) r += 0.5;
  }
  return r;
}

/** chance a data leak opens on a product, relative: era, size, debt and bugs, a recent security audit */
export function leakRisk(s: import('../../core/types').GameState, p: Product): number {
  const y = yearOf(s.clock.day);
  const era = y < 2005 ? 0.35 : y < 2013 ? 0.7 : y < GDPR_YEAR ? 1 : 1.4;
  const audited = (s.crises?.flags.secured ?? -1) >= s.clock.day ? 0.3 : 1;
  return era * (1 + p.debt / 60 + p.bugs / 60) * audited * (p.users >= 50_000 ? 1.3 : 1);
}

function pickBy<T>(rng: { next(): number }, list: T[], w: (x: T) => number): T {
  const total = list.reduce((a, x) => a + w(x), 0);
  let r = rng.next() * total;
  for (const x of list) {
    r -= w(x);
    if (r < 0) return x;
  }
  return list[list.length - 1];
}

export const COMPANY_CRISES: CrisisDef[] = [
  // ——— a big outage, tied to the infrastructure ———
  {
    id: 'outage',
    tone: 'bad',
    severity: 'grave',
    cooldown: 120,
    weight: (s) => {
      const list = liveProducts(s, 1500);
      return list.length ? Math.max(...list.map((p) => outageRisk(s, p))) : 0;
    },
    make(s, ctx) {
      const list = liveProducts(s, 1500);
      if (!list.length) return null;
      const p = pickBy(ctx.rng, list, (x) => outageRisk(s, x));
      const M = monthScale(s, ctx.data);
      const machines = p.host && p.host !== 'cloud' ? (s.infra?.machines ?? []).filter((m) => m.siteId === p.host && (!m.productId || m.productId === p.id)) : [];
      const m = machines.length ? ctx.rng.pick(machines) : undefined;
      const cause = m
        ? `La machine « ${machineName(m)} » qui fait tourner ${p.name} a lâché en pleine journée, et rien ne prend le relais.`
        : p.host === 'cloud'
          ? `Une panne géante chez ton fournisseur de cloud coupe ${p.name} et des milliers d’autres sites.`
          : p.load > 0.95
            ? `Sous la charge, la base de données de ${p.name} s’est effondrée et refuse de redémarrer.`
            : `L’hébergeur de ${p.name} a perdu une baie entière : ton site ne répond plus.`;
      const small = Math.round(p.users * 0.01);
      const big = Math.round(p.users * 0.03);
      const experts = roundMoney(clamp(M * 0.12, 1500, 400_000));
      const who = techLabel(s);
      const spareDef = m && !m.rented ? machinesOnSale(s.clock.day, machineDef(m.model)?.role).find((x) => x.price > 0) : undefined;
      const responses = [
        response('experts', `Faire venir des experts (${money(experts)})`, `−${money(experts)}. En ligne en quelques heures, personne ne s’épuise. Environ −${users(small / 2)} utilisateurs.`, experts),
        response('all-hands', 'Toute l’équipe sur la panne', `${p.name} revient demain. Énergie −30 pour ${who}, environ −${users(small)} utilisateurs.`),
        response('restore', 'Restaurer la sauvegarde d’hier', `En ligne ce soir, mais une journée de données perdue : satisfaction −12, environ −${users(p.users * 0.015)} utilisateurs. Une chance sur quatre que la sauvegarde soit abîmée : trois jours de coupure.`, 0, { risky: true }),
      ];
      if (spareDef && s.company.cash > spareDef.price * 2) {
        responses.push(response('spare', `Acheter une machine de secours (${money(spareDef.price)})`, `${spareDef.name} rejoint ta salle : ${p.name} repart demain, environ −${users(small)} utilisateurs, énergie −10 pour ${who} qui l’installe. Ce rôle a désormais une machine de plus, donc moins de coupures à l’avenir.`, spareDef.price));
      } else {
        responses.push(response('degrade', 'Rester en ligne en mode dégradé', 'Pas de coupure franche, mais un site lent pendant deux semaines : nouveaux utilisateurs −35 %, qualité −4.', 0, { lasting: 14 }));
      }
      return {
        title: `Panne majeure sur ${p.name}`,
        body: `${cause} Les utilisateurs s’impatientent et chaque heure compte.`,
        responses,
        fallback: response('none', 'La panne s’éternise', `${p.name} reste coupé trois jours : environ −${users(big)} utilisateurs, réputation −3, et des départs pendant trois semaines.`, 0, { lasting: 21 }),
        days: 1,
        productId: p.id,
        data: { small, big, experts, machine: m?.id ?? '', spare: spareDef?.id ?? '', price: spareDef?.price ?? 0 },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      if (choice === 'all-hands') {
        k.energy(techPeople(k.s), -30);
        k.effect('down', 1, 1, `${name} coupé`);
        k.users(p, -k.num('small'));
        k.say(`Toute l’équipe passe la journée sur la panne : ${name} revient le lendemain.`);
      } else if (choice === 'experts') {
        k.pay(k.num('experts'));
        k.effect('down', 0.5, 1, `${name} coupé quelques heures`);
        k.users(p, -Math.round(k.num('small') / 2));
        k.say(`Des experts remettent ${name} en ligne en quelques heures.`);
      } else if (choice === 'restore') {
        if (k.chance(0.25)) {
          k.effect('down', 1, 3, `${name} coupé`);
          k.users(p, -Math.round((p?.users ?? 0) * 0.02));
          k.say('La sauvegarde était abîmée : il faut trois jours pour tout reconstruire.');
        } else {
          k.effect('down', 0.4, 1, `${name} coupé quelques heures`);
          k.satisfaction(p, -12);
          k.users(p, -Math.round((p?.users ?? 0) * 0.015));
          k.say('La sauvegarde de la veille remet le site en ligne ; les membres ont perdu une journée de données.');
        }
      } else if (choice === 'spare') {
        const site = k.s.infra?.machines.find((m) => m.id === k.str('machine'))?.siteId;
        const r = site ? handleInfraCommand(k.s, k.ctx, { type: 'infra/buy', siteId: site, model: k.str('spare'), productId: p?.id ?? null }) : { ok: false as const, reason: 'La salle n’existe plus.' };
        if (r.ok) {
          k.c.tally.money -= k.num('price');
          k.effect('down', 1, 1, `${name} coupé`);
          k.users(p, -k.num('small'));
          k.energy(techPeople(k.s), -10);
          k.say(`Une machine de secours est installée : ${name} repart, avec une machine de plus pour ce rôle.`);
        } else {
          k.energy(techPeople(k.s), -20);
          k.effect('down', 1, 2, `${name} coupé`);
          k.say(`Impossible d’installer la machine (${r.reason.replace(/\.$/, '').toLowerCase()}) : l’équipe répare à la main, deux jours de coupure.`);
        }
      } else if (choice === 'degrade') {
        k.effect('acquisition', -0.35, 14, `Nouveaux utilisateurs −35 % sur ${name} (site lent)`);
        k.quality(p, -4);
        k.say(`${name} reste en ligne au ralenti pendant deux semaines.`);
      } else {
        k.effect('down', 1, 3, `${name} coupé`);
        k.users(p, -k.num('big'));
        k.reputation(-3);
        k.effect('churn', 0.001, 21, `Départs d’utilisateurs de ${name} après la panne`);
        k.say(`Sans décision, ${name} reste coupé trois jours.`);
      }
    },
  },

  // ——— a data leak ———
  {
    id: 'leak',
    tone: 'bad',
    severity: 'grave',
    cooldown: 365,
    weight: (s) => {
      const list = liveProducts(s, 3000);
      return list.length ? Math.max(...list.map((p) => leakRisk(s, p))) * 0.8 : 0;
    },
    make(s, ctx) {
      const list = liveProducts(s, 3000);
      if (!list.length) return null;
      const p = pickBy(ctx.rng, list, (x) => leakRisk(s, x) * Math.sqrt(x.users));
      const y = yearOf(s.clock.day);
      const gdpr = y >= GDPR_YEAR;
      const M = monthScale(s, ctx.data);
      const n = Math.round(p.users * ctx.rng.range(0.2, 0.6));
      const what = y < 2008 ? 'adresses e-mail et mots de passe' : 'adresses, mots de passe et numéros de téléphone';
      const fine = gdpr ? roundMoney(clamp(M * 1.5, 20_000, 20_000_000)) : 0;
      const coop = roundMoney(fine * 0.2);
      const audit = roundMoney(clamp(M * 0.08, 1000, 300_000));
      const deep = roundMoney(audit * 3);
      const refund = roundMoney(clamp(n * (y >= 2010 ? 1 : 0.5), 1000, M * 0.6));
      const quietOdds = gdpr ? 0.55 : 0.4;
      const fineText = (v: number) => (v ? `, amende de ${money(v)}` : '');
      const who = techLabel(s);
      const responses = [
        response('disclose', `Tout dire et corriger (${money(audit + coop)})`, `−${money(audit)} pour l’enquête technique${fineText(coop)}. Réputation −3, environ 3 % des utilisateurs partent en deux semaines. Énergie −15 pour ${who}.`, audit + coop, { lasting: 15 }),
        response('audit', `Tout dire et faire auditer la sécurité (${money(deep + coop)})`, `Réputation −2, environ 2 % des utilisateurs partent, dette technique −10${fineText(coop)}. Le risque d’une nouvelle fuite baisse nettement pendant deux ans.`, deep + coop, { lasting: 730 }),
        response('compensate', `Dédommager les comptes touchés (${money(refund + coop)})`, `Réputation −1, environ 1 % des utilisateurs partent, satisfaction +4${fineText(coop)}.`, refund + coop),
        response('quiet', 'Corriger sans rien dire', `Énergie −15 pour ${who}. Rien ne se voit, sauf si ça fuit : ${pct(quietOdds)} de risque que la presse le révèle dans les semaines qui viennent (réputation −10, environ 9 % des utilisateurs partent${fineText(fine)}).`, 0, { risky: true }),
      ];
      return {
        title: `Fuite de données chez ${p.name}`,
        body: `Des pirates ont récupéré les ${what} d’environ ${users(n)} membres de ${p.name}. Un forum spécialisé commence à en parler.${gdpr ? ' Depuis le RGPD, tu as 72 heures pour prévenir l’autorité.' : ''}`,
        responses,
        fallback: response('none', 'La fuite se sait avant que tu parles', `Réputation −8, environ 10 % des utilisateurs partent en un mois${fineText(fine)}.`, 0, { lasting: 30 }),
        days: 2,
        productId: p.id,
        data: { n, fine, coop, audit, deep, refund, quietOdds },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      const coop = k.num('coop');
      if (choice === 'disclose' || choice === 'audit' || choice === 'compensate') {
        k.pay(coop);
        if (coop) k.say(`L’autorité tient compte de ta coopération : amende réduite à ${money(coop)}.`);
      }
      if (choice === 'disclose') {
        k.pay(k.num('audit'));
        k.reputation(-3);
        k.effect('churn', 0.002, 15, `Départs d’utilisateurs de ${name} après la fuite`);
        k.energy(techPeople(k.s), -15);
        k.say('Tu préviens les membres et corriges la faille : la presse salue la transparence.');
      } else if (choice === 'audit') {
        k.pay(k.num('deep'));
        k.reputation(-2);
        k.effect('churn', 0.002, 10, `Départs d’utilisateurs de ${name} après la fuite`);
        k.debt(p, -10);
        crisesOf(k.s).flags.secured = k.s.clock.day + 730;
        k.say('Un cabinet audite toute la sécurité : moins de risques de fuite pendant deux ans.');
      } else if (choice === 'compensate') {
        k.pay(k.num('refund'));
        k.reputation(-1);
        k.users(p, -Math.round((p?.users ?? 0) * 0.01));
        k.satisfaction(p, 4);
        k.say('Les membres touchés sont dédommagés : la plupart restent.');
      } else if (choice === 'quiet') {
        k.energy(techPeople(k.s), -15);
        const revealed = k.chance(k.num('quietOdds'));
        k.later(revealed ? k.ctx.rng.int(15, 60) : 60, revealed ? 'revealed' : 'buried', revealed ? 'Un journaliste enquête sur la fuite' : 'La fuite reste-t-elle secrète ?');
        k.say('La faille est corrigée discrètement.');
      } else {
        k.reputation(-8);
        k.effect('churn', 0.0035, 30, `Départs d’utilisateurs de ${name} après la fuite`);
        k.pay(k.num('fine'));
        k.ctx.news({ title: `Fuite de données chez ${name}`, body: `Les données de milliers de membres de ${name} circulent sur internet. ${k.s.company.name} est resté silencieux.`, effect: 'Ta réputation en prend un coup et des membres s’en vont.', tag: 'company' });
        k.say(`La fuite est révélée avant toute réaction de ta part${k.num('fine') ? ` ; amende de ${money(k.num('fine'))}` : ''}.`);
      }
    },
    later(k, action) {
      const name = k.product?.name ?? 'ton produit';
      if (action === 'buried') {
        k.say('Personne n’a jamais su pour la fuite.');
        return;
      }
      k.reputation(-10);
      k.effect('churn', 0.003, 30, `Départs d’utilisateurs de ${name} : fuite cachée révélée`);
      k.pay(k.num('fine'));
      k.ctx.news({ title: `${k.s.company.name} a caché une fuite de données`, body: `Une enquête révèle que ${name} a perdu les données de ses membres il y a plusieurs semaines, sans rien dire.`, effect: 'Ta réputation chute et des membres s’en vont.', tag: 'company' });
      k.ctx.notify(`La fuite cachée de ${name} est révélée par la presse.`, 'world', { tab: 'actus', id: `crise:${k.c.id}` });
      k.say(`La presse révèle la fuite cachée : réputation −10${k.num('fine') ? `, amende de ${money(k.num('fine'))}` : ''}.`);
    },
  },

  // ——— a public outcry ———
  {
    id: 'buzz',
    tone: 'bad',
    severity: 'minor',
    cooldown: 200,
    weight: (s) => {
      const p = liveProducts(s, 1000)[0];
      if (!p) return 0;
      const era = yearOf(s.clock.day) < 2004 ? 0.4 : 0.8;
      const sat = p.ops?.satisfaction ?? 60;
      return era * (1 + Math.max(0, 55 - sat) / 20 + ((p.money?.mood ?? 0) <= -3 ? 1 : 0) + (p.bugs > 25 ? 0.5 : 0));
    },
    make(s, ctx) {
      const p = liveProducts(s, 1000)[0];
      if (!p) return null;
      const y = yearOf(s.clock.day);
      const M = monthScale(s, ctx.data);
      const topic = (p.money?.mood ?? 0) <= -3 ? 'ads' : p.bugs > 25 ? 'bug' : waitDays(p) >= 3 ? 'support' : 'terms';
      const what = {
        ads: `les publicités envahissantes de ${p.name}`,
        bug: `un bug de ${p.name} qui a montré les messages privés d’un membre à d’autres`,
        support: `une réponse cinglante du support de ${p.name} à une utilisatrice`,
        terms: `un changement des conditions d’utilisation de ${p.name}, jugé abusif`,
      }[topic];
      const where = y < 2004 ? 'sur les forums' : y < 2008 ? 'sur les blogs' : 'sur les réseaux sociaux';
      const counter = roundMoney(clamp(M * 0.15, 1000, 500_000));
      const who = techLabel(s);
      const fix = topic === 'ads'
        ? response('fix', 'Alléger la publicité pendant un mois', `Revenus de ${p.name} −15 % pendant un mois, nouveaux utilisateurs −10 % une semaine, satisfaction +6.`, 0, { lasting: 30 })
        : response('fix', 'Corriger en urgence et l’annoncer', `Énergie −20 pour ${who}, nouveaux utilisateurs −10 % pendant une semaine, qualité +2.`, 0, { lasting: 7 });
      return {
        title: `Polémique autour de ${p.name}`,
        body: `Tout part de ${what}. L’histoire tourne ${where} et des journalistes commencent à la reprendre.`,
        severity: p.users >= 100_000 ? 'grave' : 'minor',
        responses: [
          response('apologize', 'Présenter des excuses publiques', 'Réputation −1, nouveaux utilisateurs −15 % pendant dix jours, satisfaction +5.', 0, { lasting: 10 }),
          fix,
          response('counter', `Contre-attaquer par une campagne (${money(counter)})`, 'Une chance sur deux de retourner l’opinion (notoriété +8, nouveaux utilisateurs +15 % pendant vingt jours) ; sinon elle jette de l’huile sur le feu (nouveaux utilisateurs −35 % pendant vingt jours, réputation −3).', counter, { risky: true, lasting: 20 }),
          response('ignore', 'Attendre que ça passe', 'Nouveaux utilisateurs −35 % pendant trois semaines, environ 2 % des utilisateurs partent.', 0, { lasting: 21 }),
        ],
        fallback: 'ignore',
        days: 3,
        productId: p.id,
        data: { counter, topic },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      if (choice === 'apologize') {
        k.reputation(-1);
        k.effect('acquisition', -0.15, 10, `Nouveaux utilisateurs −15 % sur ${name} (polémique)`);
        k.satisfaction(p, 5);
        k.say('Tes excuses calment le jeu en quelques jours.');
      } else if (choice === 'fix') {
        if (k.str('topic') === 'ads') {
          k.effect('revenueCut', 0.15, 30, `Revenus de ${name} −15 % (publicité allégée)`);
          k.satisfaction(p, 6);
        } else {
          k.energy(techPeople(k.s), -20);
          k.quality(p, 2);
        }
        k.effect('acquisition', -0.1, 7, `Nouveaux utilisateurs −10 % sur ${name} (polémique)`);
        k.say('Le problème est corrigé et tu le fais savoir : la polémique retombe.');
      } else if (choice === 'counter') {
        k.pay(k.num('counter'), 'marketing');
        if (k.chance(0.5)) {
          k.awareness(p, 8);
          k.effect('acquisition', 0.15, 20, `Nouveaux utilisateurs +15 % sur ${name} (campagne réussie)`);
          k.say('La campagne retourne l’opinion : on parle de toi en bien.');
        } else {
          k.effect('acquisition', -0.35, 20, `Nouveaux utilisateurs −35 % sur ${name} (campagne ratée)`);
          k.reputation(-3);
          k.say('La campagne passe pour de l’arrogance : la polémique repart de plus belle.');
        }
      } else {
        k.effect('acquisition', -0.35, 21, `Nouveaux utilisateurs −35 % sur ${name} (polémique)`);
        k.effect('churn', 0.001, 21, `Départs d’utilisateurs de ${name} (polémique)`);
        k.say('Tu laisses passer l’orage : il dure trois semaines.');
      }
    },
  },

  // ——— a key person who may leave ———
  {
    id: 'key-person',
    tone: 'bad',
    severity: 'grave',
    cooldown: 180,
    weight: (s) => {
      const pool = employees(s).filter((p) => s.clock.day - p.hiredDay >= 120 && p.salary > 0);
      if (!pool.length) return 0;
      const low = pool.filter((p) => p.morale < 55).length;
      const talent = worldFactor('talent', s.clock.day) > 1.1 ? 1.4 : 1;
      return (0.3 + 0.15 * Math.min(4, pool.length) + 0.5 * Math.min(3, low)) * talent;
    },
    make(s, ctx) {
      const pool = employees(s).filter((p) => s.clock.day - p.hiredDay >= 120 && p.salary > 0);
      if (!pool.length) return null;
      const main = (p: (typeof pool)[number]) => Math.max(p.skills.dev, p.skills.design, p.skills.sales, p.skills.management) * (p.morale < 55 ? 1.5 : 1) * Math.min(2, (s.clock.day - p.hiredDay) / 365 + 0.5);
      pool.sort((a, b) => main(b) - main(a));
      const p = ctx.rng.pick(pool.slice(0, 2));
      const first = p.name.split(' ')[0];
      const rivals = s.competitors.filter((c) => c.alive && s.products.some((x) => x.stage === 'live' && x.typeId === c.typeId)).sort((a, b) => b.cash - a.cash);
      const rival = rivals[0]?.name ?? ctx.rng.pick(['Netvision Conseil', 'Arobase Partners', 'Webforce', 'Hexagone Interactive']);
      const raise = Math.round((p.salary * 1.2) / 50) * 50;
      const bonus = Math.round((p.salary * 3) / 100) * 100;
      const others = employees(s).length >= 4;
      return {
        title: `${p.name} pense à partir`,
        body: `${rival} a fait une offre à ${p.name}, l’un des piliers de l’équipe${p.morale < 55 ? ', qui n’a plus vraiment le moral' : ''}. ${first} attend ta réponse avant de signer.`,
        responses: [
          response('raise', `Augmenter ${first} à ${money(raise)} par mois`, `Salaire de ${money(p.salary)} à ${money(raise)} par mois. Moral +15 pour ${first}${others ? ' ; les autres l’apprennent vite : moral −3 pour le reste de l’équipe' : ''}.`),
          response('bonus', `Prime de fidélité (${money(bonus)})`, `−${money(bonus)}, moral +10. Une chance sur quatre que ${first} parte quand même dans les deux mois.`, bonus, { risky: true }),
          response('project', 'Lui confier un projet qui le passionne', `Gratuit, moral +8 pour ${first}. Une chance sur deux que ${first} parte quand même dans le mois.`, 0, { risky: true }),
          response('let-go', `Laisser partir ${first}`, `${first} rejoint ${rival}. ${TECH_ROLES.has(p.role) ? 'Son savoir part avec : dette technique +5 sur tes produits, ' : 'Le carnet d’adresses part avec : '}moral −3 pour l’équipe, et ${rival} gagne en qualité.`),
        ],
        fallback: 'let-go',
        days: 3,
        competitorId: rivals[0]?.id,
        data: { personId: p.id, first, rival, raise, bonus, others: others ? 1 : 0 },
      };
    },
    apply(k, choice) {
      const p = k.s.people.find((x) => x.id === k.str('personId'));
      const first = k.str('first');
      if (!p) {
        k.say(`${first} n’était déjà plus là.`);
        return;
      }
      if (choice === 'raise') {
        p.salary = k.num('raise');
        k.morale([p], 15);
        if (k.num('others')) k.morale(employees(k.s).filter((x) => x !== p), -3);
        k.say(`${first} reste, avec ${money(p.salary)} par mois.`);
      } else if (choice === 'bonus') {
        k.pay(k.num('bonus'), 'salaries');
        k.morale([p], 10);
        const leaves = k.chance(0.25);
        k.later(k.ctx.rng.int(20, 60), leaves ? 'leaves' : 'stays', `${first} va-t-il rester ?`);
        k.say(`${first} touche sa prime et reste pour l’instant.`);
      } else if (choice === 'project') {
        k.morale([p], 8);
        const leaves = k.chance(0.5);
        k.later(k.ctx.rng.int(10, 30), leaves ? 'leaves' : 'stays', `${first} va-t-il rester ?`);
        k.say(`${first} prend la tête d’un nouveau projet.`);
      } else {
        leave(k);
      }
    },
    later(k, action) {
      const first = k.str('first');
      if (!k.s.people.some((x) => x.id === k.str('personId'))) return;
      if (action === 'stays') {
        k.say(`${first} a finalement décidé de rester.`);
        return;
      }
      leave(k);
    },
  },

  // ——— a patent lawsuit ———
  {
    id: 'patent',
    tone: 'bad',
    severity: 'grave',
    cooldown: 540,
    weight: (s) => {
      const y = yearOf(s.clock.day);
      if (y < 2002) return 0;
      const p = liveProducts(s)[0];
      if (!p || (p.users < 30_000 && monthlyRevenue(s) < 15_000)) return 0;
      return 0.5 + (y >= 2004 && y < 2015 ? 0.4 : 0);
    },
    make(s, ctx) {
      const p = liveProducts(s)[0];
      if (!p) return null;
      const M = monthScale(s, ctx.data);
      const troll = ctx.rng.pick(TROLLS);
      const topic = ctx.rng.pick(PATENTS);
      const claim = roundMoney(clamp(M * 2.5, 20_000, 50_000_000));
      const settle = roundMoney(claim * 0.3);
      const lawyers = roundMoney(clamp(M * 0.06, 1500, 300_000));
      const verdict = roundMoney(claim * 0.8);
      const who = techLabel(s);
      return {
        title: `${troll} t’attaque en justice`,
        body: `${troll}, une société qui ne fabrique rien, affirme détenir un brevet sur ${topic} et réclame ${money(claim)} à ${s.company.name} pour ${p.name}.`,
        responses: [
          response('settle', `Payer une licence (${money(settle)})`, `−${money(settle)} tout de suite, l’affaire est close.`, settle),
          response('fight', 'Te défendre au tribunal', `Avocats : ${money(lawyers)} par mois pendant quatre mois. Trois chances sur cinq de gagner ; sinon ${money(claim)} de dommages.`, 0, { risky: true, lasting: 120 }),
          response('rework', 'Contourner le brevet', `Ton équipe réécrit la fonction en cause : énergie −25 pour ${who}, dette technique +8, qualité −3. Aucun frais.`),
        ],
        fallback: response('none', 'Jugement par défaut', `Sans réponse, le tribunal te condamne : ${money(verdict)} de dommages.`),
        days: 10,
        productId: p.id,
        data: { troll, claim, settle, lawyers, verdict },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice === 'settle') {
        k.pay(k.num('settle'));
        k.say(`Tu paies une licence à ${k.str('troll')} : l’affaire est close.`);
      } else if (choice === 'fight') {
        k.effect('cost', k.num('lawyers') / 30, 120, `Avocats contre ${k.str('troll')}`);
        k.later(120, 'verdict', 'Le tribunal rend son verdict');
        k.say('Tes avocats préparent la défense.');
      } else if (choice === 'rework') {
        k.energy(techPeople(k.s), -25);
        k.debt(p, 8);
        k.quality(p, -3);
        k.say('La fonction est réécrite pour ne plus tomber sous le brevet.');
      } else {
        k.pay(k.num('verdict'));
        k.say(`Jugement par défaut : ${money(k.num('verdict'))} de dommages.`);
      }
    },
    later(k) {
      if (k.chance(0.6)) {
        k.reputation(2);
        k.ctx.news({ title: `${k.s.company.name} gagne contre ${k.str('troll')}`, body: `Le tribunal annule le brevet invoqué par ${k.str('troll')}.`, effect: 'Ta réputation s’améliore un peu.', tag: 'company' });
        k.say('Le tribunal te donne raison : le brevet est annulé.');
      } else {
        k.pay(k.num('claim'));
        k.say(`Le tribunal te condamne : ${money(k.num('claim'))} de dommages.`);
      }
      k.ctx.notify(`Verdict du procès contre ${k.str('troll')}`, 'world', { tab: 'actus', id: `crise:${k.c.id}` });
    },
  },

  // ——— a complaint about personal data ———
  {
    id: 'privacy',
    tone: 'bad',
    severity: 'minor',
    cooldown: 400,
    weight: (s) => {
      const y = yearOf(s.clock.day);
      if (y < 2006) return 0;
      const list = liveProducts(s, 20_000);
      const targeted = list.some((p) => p.money?.targeting === 'behavioral');
      const big = list.some((p) => p.users >= 100_000);
      const w = targeted ? 1.2 : big ? 0.5 : 0;
      return w * (y >= GDPR_YEAR ? 3 : 1);
    },
    make(s, ctx) {
      const list = liveProducts(s, 20_000);
      const p = list.find((x) => x.money?.targeting === 'behavioral') ?? list[0];
      if (!p) return null;
      const gdpr = yearOf(s.clock.day) >= GDPR_YEAR;
      const M = monthScale(s, ctx.data);
      const group = ctx.rng.pick(PRIVACY_GROUPS);
      // ambition system: lobbying softens the fines (projects.ts)
      const fine = roundMoney((gdpr ? clamp(M * 1.2, 20_000, 30_000_000) : clamp(M * 0.3, 3000, 1_000_000)) * lobbyFactor(s).fine);
      const comply = roundMoney(clamp(M * 0.1, 1000, 500_000));
      const settle = roundMoney(fine * 0.35);
      const lawyers = roundMoney(clamp(M * 0.05, 1000, 200_000));
      return {
        title: `Plainte sur les données de ${p.name}`,
        body: `L’association ${group} porte plainte : ${p.name} exploiterait les données de ses membres sans leur accord${p.money?.targeting === 'behavioral' ? ' pour cibler la publicité' : ''}.`,
        severity: gdpr ? 'grave' : 'minor',
        responses: [
          response('comply', `Te mettre en conformité (${money(comply)})`, `−${money(comply)}. Revenus de ${p.name} −8 % pendant six mois (moins de données exploitées), satisfaction +4.`, comply, { lasting: 180 }),
          response('settle', `Transiger avec l’association (${money(settle)})`, `−${money(settle)}, réputation −1, l’affaire est close.`, settle),
          response('fight', 'Contester', `Avocats : ${money(lawyers)} par mois pendant trois mois. Une chance sur deux d’être condamné : ${money(fine)} d’amende et réputation −4.`, 0, { risky: true, lasting: 90 }),
        ],
        fallback: response('none', 'Laisser l’autorité trancher', `Sept chances sur dix d’être condamné dans trois mois : ${money(fine)} d’amende et réputation −4.`),
        days: 10,
        productId: p.id,
        data: { fine, comply, settle, lawyers },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice === 'comply') {
        k.pay(k.num('comply'));
        k.effect('revenueCut', 0.08, 180, `Revenus de ${p?.name ?? 'ton produit'} −8 % (données moins exploitées)`);
        k.satisfaction(p, 4);
        k.say('Tu revois ta collecte de données : l’association retire sa plainte.');
      } else if (choice === 'settle') {
        k.pay(k.num('settle'));
        k.reputation(-1);
        k.say('Un accord est signé avec l’association.');
      } else {
        if (choice === 'fight') k.effect('cost', k.num('lawyers') / 30, 90, 'Avocats pour la plainte sur les données');
        k.c.data.lose = choice === 'fight' ? 0.5 : 0.7;
        k.later(90, 'verdict', 'L’autorité rend sa décision');
        k.say(choice === 'fight' ? 'Tes avocats contestent la plainte.' : 'Tu laisses l’autorité trancher.');
      }
    },
    later(k) {
      if (k.chance(k.num('lose'))) {
        k.pay(k.num('fine'));
        k.reputation(-4);
        k.ctx.news({ title: `${k.s.company.name} condamné pour l’usage des données`, body: `L’autorité inflige une amende de ${money(k.num('fine'))} à ${k.s.company.name}.`, effect: 'Ta réputation en souffre.', tag: 'company' });
        k.say(`Condamnation : ${money(k.num('fine'))} d’amende.`);
      } else {
        k.say('La plainte est rejetée.');
      }
      k.ctx.notify('L’autorité a rendu sa décision sur la plainte', 'world', { tab: 'actus', id: `crise:${k.c.id}` });
    },
  },

  // ——— a journalist investigates ———
  {
    id: 'investigation',
    tone: 'bad',
    severity: 'minor',
    cooldown: 300,
    weight: (s) => {
      if (s.people.length < 6) return 0;
      return 0.3 + (averageMorale(s) < 50 ? 1 : 0) + (averageEnergy(s) < 45 ? 0.8 : 0);
    },
    make(s, ctx) {
      const media = ctx.rng.pick(MEDIA);
      const tired = averageEnergy(s) < 45;
      const low = averageMorale(s) < 50;
      const topic = tired ? `les semaines de soixante heures chez ${s.company.name}` : low ? `l’ambiance chez ${s.company.name}` : `les coulisses de la croissance de ${s.company.name}`;
      const M = monthScale(s, ctx.data);
      const measures = roundMoney(clamp(monthlyPayroll(s) * 0.25, 1000, 1_000_000));
      const lawyer = roundMoney(clamp(M * 0.04, 800, 100_000));
      const morale = Math.round(averageMorale(s));
      return {
        title: `${media} enquête sur ${s.company.name}`,
        body: `Un journaliste de ${media} prépare un article sur ${topic}. Il a déjà parlé à d’anciens employés et demande à te rencontrer.`,
        responses: [
          response('measures', `Annoncer des mesures pour l’équipe (${money(measures)})`, `−${money(measures)} en primes et jours de repos : moral +10 et énergie +15 pour tous, l’article salue les mesures (réputation +1).`, measures),
          response('open', 'Ouvrir tes portes au journaliste', `L’article dira ce qu’il voit. Avec une équipe en forme (moral moyen ${morale} aujourd’hui, il faut 55), réputation +3 ; sinon réputation −4.`),
          response('lawyer', `Faire écrire un avocat (${money(lawyer)})`, 'Une chance sur deux que l’article soit abandonné ; sinon il sort quand même, et raconte la menace : réputation −7.', lawyer, { risky: true }),
          response('silence', 'Ne pas répondre', 'L’article sort sans ta version : réputation −4, moral −5 pour l’équipe.'),
        ],
        fallback: 'silence',
        days: 6,
        data: { media, measures, lawyer },
      };
    },
    apply(k, choice) {
      const media = k.str('media');
      if (choice === 'open') {
        if (averageMorale(k.s) >= 55 && averageEnergy(k.s) >= 45) {
          k.reputation(3);
          k.say(`${media} publie un portrait flatteur de l’équipe.`);
        } else {
          k.reputation(-4);
          k.say(`${media} raconte une équipe à bout : l’article fait du bruit.`);
        }
      } else if (choice === 'measures') {
        k.pay(k.num('measures'), 'salaries');
        k.morale(employees(k.s), 10);
        k.energy(k.s.people, 15);
        k.reputation(1);
        k.say('Primes et jours de repos : l’équipe souffle, l’article le remarque.');
      } else if (choice === 'lawyer') {
        k.pay(k.num('lawyer'));
        if (k.chance(0.5)) k.say('L’article est abandonné.');
        else {
          k.reputation(-7);
          k.say(`${media} publie l’article, et la lettre de ton avocat avec.`);
        }
      } else {
        k.reputation(-4);
        k.morale(employees(k.s), -5);
        k.say(`${media} publie son enquête sans ta version des faits.`);
      }
    },
  },

  // ——— the outside ad network raises its share ———
  {
    id: 'ad-network',
    tone: 'bad',
    severity: 'minor',
    cooldown: 365,
    weight: (s) => (yearOf(s.clock.day) >= 2003 && liveProducts(s, 20_000).some((p) => p.revenueModel === 'ads' && (p.money?.sales ?? 'network') === 'network') ? 0.7 : 0),
    make(s, ctx) {
      const p = liveProducts(s, 20_000).find((x) => x.revenueModel === 'ads' && (x.money?.sales ?? 'network') === 'network');
      if (!p) return null;
      const network = ctx.rng.pick(NETWORKS);
      return {
        title: `${network} augmente sa commission`,
        body: `La régie ${network}, qui vend les espaces publicitaires de ${p.name}, garde désormais une plus grosse part. Pour ne plus en dépendre, il faudra vendre tes espaces toi-même ou avoir ta propre régie (écran Monétisation).`,
        responses: [
          response('accept', 'Accepter', `Revenus de ${p.name} −6 % pendant six mois.`, 0, { lasting: 180 }),
          response('negotiate', 'Négocier', 'Une chance sur deux de limiter la hausse (−3 %) ; sinon la régie se vexe (−9 %), pendant six mois.', 0, { risky: true, lasting: 180 }),
          response('switch', 'Changer de régie', 'Un mois de transition : revenus −20 % pendant trente jours, puis plus de hausse.', 0, { lasting: 30 }),
        ],
        fallback: 'accept',
        days: 8,
        productId: p.id,
        data: { network },
      };
    },
    apply(k, choice) {
      const name = k.product?.name ?? 'ton produit';
      const cut = (v: number, days: number) => k.effect('revenueCut', v, days, `Revenus publicitaires de ${name} −${Math.round(v * 100)} %`);
      if (choice === 'negotiate') {
        if (k.chance(0.5)) {
          cut(0.03, 180);
          k.say('La régie accepte une hausse limitée.');
        } else {
          cut(0.09, 180);
          k.say('La négociation tourne mal : la régie durcit ses conditions.');
        }
      } else if (choice === 'switch') {
        cut(0.2, 30);
        k.say('Tu changes de régie : un mois de transition difficile.');
      } else {
        cut(0.06, 180);
        k.say(`Tu acceptes la nouvelle commission de ${k.str('network')}.`);
      }
    },
  },

  // ——— a business client of a platform brick asks for a discount ———
  {
    id: 'brick-client',
    tone: 'bad',
    severity: 'minor',
    cooldown: 240,
    weight: (s) => (brickClients(s).length ? 0.8 : 0),
    make(s) {
      const found = brickClients(s)[0];
      if (!found) return null;
      const { brick, deal } = found;
      const low = Math.round(deal.value * 0.7);
      const mid = Math.round(deal.value * 0.85);
      return {
        title: `${deal.name} exige une remise`,
        body: `${deal.name}, ton plus gros client de ${brick.name}, réclame 30 % de remise et parle d’aller chez un concurrent.`,
        responses: [
          response('accept', 'Accepter la remise', `Contrat ramené de ${money(deal.value)} à ${money(low)} par mois ; le client reste.`),
          response('counter', 'Proposer 15 %', `Sept chances sur dix que ${deal.name} accepte (${money(mid)} par mois) ; sinon il part.`, 0, { risky: true }),
          response('refuse', 'Refuser', `Une chance sur deux que ${deal.name} parte (−${money(deal.value)} par mois) ; sinon il reste au même prix.`, 0, { risky: true }),
        ],
        fallback: 'refuse',
        days: 7,
        productId: brick.id,
        data: { dealId: deal.id, client: deal.name, low, mid, value: deal.value },
      };
    },
    apply(k, choice) {
      const brick = k.s.products.find((p) => p.id === k.c.productId);
      const deal = brick?.deals?.find((d) => d.id === k.str('dealId') && d.status === 'won');
      if (!deal) {
        k.say('Le contrat n’existait plus.');
        return;
      }
      const lose = () => {
        deal.status = 'ended';
        deal.endDay = k.s.clock.day;
        k.c.tally.money -= deal.value;
        k.say(`${deal.name} part chez un concurrent : −${money(deal.value)} par mois.`);
      };
      if (choice === 'accept') {
        k.c.tally.money -= deal.value - k.num('low');
        deal.value = k.num('low');
        k.say(`${deal.name} reste, à ${money(deal.value)} par mois.`);
      } else if (choice === 'counter') {
        if (k.chance(0.7)) {
          k.c.tally.money -= deal.value - k.num('mid');
          deal.value = k.num('mid');
          k.say(`${deal.name} accepte 15 % de remise.`);
        } else lose();
      } else if (k.chance(0.5)) lose();
      else k.say(`${deal.name} bluffait : il reste au même prix.`);
    },
  },
];

/** the person leaves for the rival: last pay, knowledge lost, the rival gets better */
/** roles whose departure takes knowledge of the code with them */
const TECH_ROLES = new Set<string>(['developer', 'sysadmin', 'product']);

function leave(k: import('./rules').Kit): void {
  const p = k.s.people.find((x) => x.id === k.str('personId'));
  if (!p) return;
  const dev = TECH_ROLES.has(p.role);
  resign(k.s, k.ctx, p);
  if (dev) for (const x of liveProducts(k.s)) k.debt(x, 5);
  k.morale(employees(k.s), -3);
  const rival = k.s.competitors.find((c) => c.id === k.c.competitorId && c.alive);
  if (rival) rival.quality = clamp(rival.quality + 2, 25, 85);
  k.say(`${k.str('first')} part chez ${k.str('rival')}${dev ? ' : la dette technique monte' : ''}.`);
}

/** platform bricks' business clients worth keeping, biggest first */
function brickClients(s: import('../../core/types').GameState) {
  const out: { brick: Product; deal: NonNullable<Product['deals']>[number] }[] = [];
  for (const b of s.products) {
    if (b.stage !== 'live' || !isBrick(b)) continue;
    for (const d of b.deals ?? []) if (d.status === 'won' && d.value >= 300 && (d.endDay ?? Infinity) > s.clock.day) out.push({ brick: b, deal: d });
  }
  return out.sort((a, b) => b.deal.value - a.deal.value);
}
