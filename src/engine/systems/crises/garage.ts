// Garage moments (2000 to 2002, stage « Garage »): small events of the first years, each with a choice, that give the
// start of the game a pulse. They are crises of the crises system (same card, journal and lasting effects), played once
// per game, never drawn at random, and they stop the clock like a grave crisis (CrisisDef.moment) so the player feels them.
// Pace: something that asks for the player's attention every 3 to 6 weeks of play (2 to 4 real minutes at ×2): a
// moment comes when nothing else did (world event, crisis, moment) for GARAGE_GAP days, surely after GARAGE_DUE days.
// The first hire is a moment of its own, whatever the stage (firstHire, below).
import type { Ctx } from '../../core/ctx';
import type { Crisis } from '../../core/crisisTypes';
import type { FundingOffer, GameState, Person } from '../../core/types';
import { clamp, formatMoney, isWeekend, yearOf } from '../../core/util';
import { runwayMonths, valuation } from '../finance/selectors';
import { productType } from '../market/model';
import { generateCandidate } from '../team/recruiting';
import { crisesOf, employees, founderOf, LAST_EVENT, liveProducts, money, openCrises, MAX_OPEN, response, roundMoney, techLabel, techPeople, users, type CrisisDef } from './rules';

/** days without anything that asked for the player's attention before a garage moment may come */
export const GARAGE_GAP = 21;
/** past this many days without anything, a moment comes for sure (if one is possible) */
export const GARAGE_DUE = 38;
/** chance per weekday between GARAGE_GAP and GARAGE_DUE */
const GARAGE_CHANCE = 1 / 7;
/** under this many months of cash (and only then), a company with traction meets its business angel before the other moments */
const ANGEL_RUNWAY = 6;
/** key of the last moment in CrisesState.fired */
const LAST_MOMENT = 'garage:last';

/** the garage years: the company's first stage, until the end of 2002 */
export function garageTime(s: GameState): boolean {
  return yearOf(s.clock.day) < 2003 && (s.ambition?.stage ?? 'garage') === 'garage';
}

/** the world's events that a garage moment plays in its own form (event id → moment id) */
const GARAGE_REPLACES: Record<string, string> = { 'trade-show': 'g-show', 'press-good': 'g-article' };

/** a moment already played by this company (each is played once) */
export function momentPlayed(s: GameState, id: string): boolean {
  const at = s.crises?.fired[id];
  return at !== undefined && at >= s.company.foundedDay;
}

/** a world event that waits while its garage moment may still come (systems/world) */
export function replacedByMoment(s: GameState, eventId: string): boolean {
  const moment = GARAGE_REPLACES[eventId];
  return moment !== undefined && garageTime(s) && !momentPlayed(s, moment);
}

const CLIENTS = ['la chambre de commerce de ta ville', 'un réseau d’agences immobilières', 'la mutuelle des artisans', 'un groupe de presse régional', 'une chaîne de magasins de sport', 'l’office de tourisme'];
const SHOWS = ['Salon de l’Internet', 'Salon Web Expo', 'Forum des nouvelles technologies', 'Salon du commerce en ligne'];
const MEDIA = ['Netactu', 'L’Hebdo du Net', 'Écran libre', 'Le Courrier numérique', 'Octets & Cie', 'La Lettre du Web'];
const HOSTS = ['Hébergix', 'Serveurs du Rhône', 'NetAbri', 'Webasile'];
const ANGELS = ['Philippe Varenne', 'Hélène Dumarais', 'Marc Aubertin', 'Sophie Lancrey'];
const BANKS = ['Banque du Confluent', 'Crédit des Entreprises', 'Banque Populaire du Centre'];
const BIG_COMPANIES = ['Télécité', 'Hexanet', 'Médiacom', 'Portail Azur'];

/** the company's main product: the biggest live one, else the one being built */
function mainProduct(s: GameState) {
  return liveProducts(s)[0] ?? s.products.find((p) => p.stage === 'building');
}

const age = (s: GameState) => s.clock.day - s.company.foundedDay;
const daysLive = (s: GameState) => {
  const p = liveProducts(s)[0];
  return p?.launchDay != null ? s.clock.day - p.launchDay : -1;
};

export const GARAGE_MOMENTS: CrisisDef[] = [
  // ——— a friend wants to join ———
  {
    id: 'g-friend',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (age(s) >= 25 && s.people.length === 1 && !s.candidates.length && mainProduct(s) ? 1.2 : 0),
    make(s, ctx) {
      const p = mainProduct(s);
      if (!p) return null;
      const c = generateCandidate(s, ctx, { role: 'developer', seniority: 'confirmed', techId: p.stack.lang }, 1);
      // the market's salary: a lower one would weigh on the friend's morale for good (team/mood)
      const ask = Math.round(c.ask / 50) * 50;
      const first = c.name.split(' ')[0];
      return {
        title: `${first}, de ton ancienne promo, veut te rejoindre`,
        body: `${c.name} a vu ${p.name} avancer et aimerait quitter sa SSII pour travailler avec toi. Solide en développement, ${first} demande le salaire du marché, ${money(ask)} par mois, et peut commencer tout de suite : pas d’annonce ni d’entretien à faire.`,
        responses: [
          response('meet', 'L’inviter à en parler', `${first} apparaît dans tes candidats, déjà reçu en entretien : à toi de l’embaucher ou non dans Équipe (${money(ask)} par mois, valable six semaines).`),
          response('test', 'Lui demander de tester ton produit', `Gratuit : ${first} te remonte ce qui cloche. Bugs −40 % sur ${p.name}, satisfaction +4.`),
          response('later', 'Lui dire que c’est trop tôt', 'Rien ne change ; vous restez en bons termes.'),
        ],
        fallback: 'later',
        days: 6,
        productId: p.id,
        data: { name: c.name, first, ask, candidate: JSON.stringify(c) },
      };
    },
    apply(k, choice) {
      const p = k.product ?? k.s.products.find((x) => x.id === k.c.productId);
      if (choice === 'meet') {
        const c = JSON.parse(k.str('candidate'));
        c.ask = k.num('ask');
        c.interviewed = true;
        c.shown = { ...c.skills };
        c.availableDay = k.s.clock.day;
        c.expiresDay = k.s.clock.day + 42;
        c.jobId = null;
        c.interviewDay = null;
        k.s.candidates.push(c);
        k.say(`${k.str('first')} attend ta réponse dans Équipe.`);
      } else if (choice === 'test') {
        if (p) p.bugs = Math.round(p.bugs * 0.6);
        k.satisfaction(p, 4);
        k.say(`${k.str('first')} passe un week-end sur ${p?.name ?? 'ton produit'} et te rend une liste de bugs.`);
      } else k.say(`Tu remercies ${k.str('first')} : ce n’est pas encore le moment.`);
    },
  },

  // ——— the bank calls ———
  {
    id: 'g-bank',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (age(s) >= 40 && !s.company.loans.length && !s.company.requests.length && !s.company.offers.some((o) => o.status === 'pending') ? 0.8 : 0),
    make(_s, ctx) {
      const bank = ctx.rng.pick(BANKS);
      const amount = 15_000;
      return {
        title: `Ton conseiller de la ${bank} te rappelle`,
        body: `Il a vu passer tes premiers mouvements de compte et te propose un prêt de lancement de ${money(amount)} sur trois ans, à 7 %, avec ta caution personnelle.`,
        responses: [
          response('meet', 'Prendre rendez-vous', `L’offre arrive dans Finances, valable un mois : ${money(amount)} tout de suite, environ ${money(463)} par mois pendant trois ans.`),
          response('no', 'Pas besoin pour l’instant', 'Rien ne change.'),
        ],
        fallback: 'no',
        days: 7,
        data: { bank, amount },
      };
    },
    apply(k, choice) {
      if (choice !== 'meet') {
        k.say('Tu gardes tes distances avec la banque pour l’instant.');
        return;
      }
      const offer: FundingOffer = { id: k.ctx.id('o'), investor: k.str('bank'), kind: 'loan', amount: k.num('amount'), preMoney: null, rate: 0.07, months: 36, conditions: ['Caution personnelle du fondateur'], expiresDay: k.s.clock.day + 30, status: 'pending' };
      k.s.company.offers.push(offer);
      k.ctx.notify(`${offer.investor} te propose un prêt de ${formatMoney(offer.amount)}`, 'money', { tab: 'finances', id: `offer:${offer.id}` }, { level: 'act', key: `offer:${offer.id}` });
      k.say(`L’offre de prêt de ${k.str('bank')} t’attend dans Finances.`);
    },
  },

  // ——— a job offer for the founder ———
  {
    id: 'g-job-offer',
    tone: 'bad',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (age(s) >= 60 && s.company.cash < 30_000 ? 0.9 : 0),
    make(s, ctx) {
      const rivals = s.competitors.filter((c) => c.alive).map((c) => c.name);
      const who = ctx.rng.pick(rivals.length ? rivals : BIG_COMPANIES);
      const salary = Math.round(ctx.rng.range(5200, 6500) / 100) * 100;
      const fee = roundMoney(clamp(salary * 0.35, 1200, 2500));
      return {
        title: `${who} veut t’embaucher`,
        body: `Le directeur technique de ${who} t’appelle : il te propose ${money(salary)} par mois pour diriger une équipe chez eux. Ta trésorerie fond, et la proposition est sérieuse.`,
        responses: [
          response('stay', 'Refuser : tu crois en ta société', 'Tu repars gonflé à bloc : énergie +20, moral +10 pour toi.'),
          response('consult', 'Proposer une mission de conseil à côté', `+${money(fee)} par mois pour ta société pendant trois mois ; énergie −25 pour toi, tu avances moins vite sur ton produit.`, 0, { lasting: 90 }),
          response('brag', 'Faire monter les enchères, puis refuser', 'Ça se sait dans le milieu : réputation +2.'),
        ],
        fallback: 'stay',
        days: 5,
        data: { who, salary, fee },
      };
    },
    apply(k, choice) {
      const f = founderOf(k.s);
      if (choice === 'consult') {
        k.effect('income', k.num('fee') / 30, 90, `Mission de conseil pour ${k.str('who')} (+${money(k.num('fee'))} par mois)`);
        if (f) k.energy([f], -25);
        k.say(`Tu conseilles ${k.str('who')} trois mois, ta société encaisse.`);
      } else if (choice === 'brag') {
        k.reputation(2);
        k.say(`Le milieu apprend que ${k.str('who')} voulait te débaucher.`);
      } else {
        if (f) {
          k.energy([f], 20);
          k.morale([f], 10);
        }
        k.say('Tu refuses : ta société d’abord.');
      }
    },
  },

  // ——— the first feedback after the launch ———
  {
    id: 'g-feedback',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => {
      const d = daysLive(s);
      return d >= 10 && d <= 120 && (liveProducts(s)[0]?.users ?? 0) >= 150 ? 2 : 0;
    },
    make(s) {
      const p = liveProducts(s)[0];
      if (!p) return null;
      return {
        title: `Les premiers utilisateurs de ${p.name} t’écrivent`,
        body: `Une centaine d’e-mails en une semaine : des idées, des bugs, des remerciements, quelques coups de gueule. Ce que tu en fais compte : ces premiers membres parlent de ${p.name} autour d’eux.`,
        responses: [
          response('listen', 'Répondre à chacun', `Énergie −15 pour toi. Satisfaction +8, et le bouche-à-oreille : nouveaux utilisateurs +35 % pendant deux mois.`, 0, { lasting: 60 }),
          response('fix', 'Corriger ce qui remonte', `Énergie −10 pour ${techLabel(s)}. Bugs −50 % sur ${p.name}, satisfaction +4.`),
          response('roadmap', 'Rester sur ta feuille de route', 'Rien ne change ; quelques membres déçus repartent.'),
        ],
        fallback: 'roadmap',
        days: 5,
        productId: p.id,
      };
    },
    apply(k, choice) {
      const p = k.product;
      const f = founderOf(k.s);
      if (choice === 'listen') {
        if (f) k.energy([f], -15);
        k.satisfaction(p, 8);
        k.effect('acquisition', 0.35, 60, `Nouveaux utilisateurs +35 % sur ${p?.name ?? 'ton produit'} (bouche-à-oreille)`);
        k.say('Tes premiers membres se sentent écoutés et en parlent.');
      } else if (choice === 'fix') {
        k.energy(techPeople(k.s), -10);
        if (p) p.bugs = Math.round(p.bugs * 0.5);
        k.satisfaction(p, 4);
        k.say('Tu corriges ce que tes membres signalent.');
      } else {
        k.users(p, -Math.round((p?.users ?? 0) * 0.03));
        k.say('Tu restes concentré sur ton plan.');
      }
    },
  },

  // ——— the first article ———
  {
    id: 'g-article',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (daysLive(s) >= 30 && (liveProducts(s)[0]?.users ?? 0) >= 400 ? 1.2 : 0),
    make(s, ctx) {
      const p = liveProducts(s)[0];
      if (!p) return null;
      const media = ctx.rng.pick(MEDIA);
      return {
        title: `${media} veut parler de ${p.name}`,
        body: `Une journaliste de ${media} prépare un dossier sur les jeunes sites qui montent et a repéré ${p.name}. Ce serait ton premier article.`,
        responses: [
          response('interview', 'L’inviter au garage pour une interview', `Énergie −10 pour toi. Notoriété +10, nouveaux utilisateurs +60 % pendant trois semaines, réputation +2.`, 0, { lasting: 21 }),
          response('mail', 'Répondre par e-mail', 'Notoriété +5, nouveaux utilisateurs +20 % pendant deux semaines.', 0, { lasting: 14 }),
          response('decline', 'Décliner', 'Rien ne change.'),
        ],
        fallback: 'mail',
        days: 4,
        productId: p.id,
        data: { media },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      if (choice === 'interview') {
        const f = founderOf(k.s);
        if (f) k.energy([f], -10);
        k.awareness(p, 10);
        k.reputation(2);
        k.effect('acquisition', 0.6, 21, `Nouveaux utilisateurs +60 % sur ${name} (article de ${k.str('media')})`);
        k.ctx.news({ title: `${k.str('media')} : « ${name}, le site qui monte »`, body: `Premier article sur ${k.s.company.name} : un portrait du garage et de ses premiers membres.`, effect: 'La notoriété de ton produit grimpe.', tag: 'company' });
        k.say(`${k.str('media')} publie ton portrait : les curieux affluent.`);
      } else if (choice === 'mail') {
        k.awareness(p, 5);
        k.effect('acquisition', 0.2, 14, `Nouveaux utilisateurs +20 % sur ${name} (brève dans ${k.str('media')})`);
        k.say(`${k.str('media')} publie une brève sur ${name}.`);
      } else k.say('Pas d’article cette fois.');
    },
  },

  // ——— a trade show ———
  {
    id: 'g-show',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (daysLive(s) >= 45 ? 1 : 0),
    make(s, ctx) {
      const p = liveProducts(s)[0];
      if (!p) return null;
      const show = ctx.rng.pick(SHOWS);
      const cost = roundMoney(ctx.rng.range(900, 1500));
      return {
        title: `${show} : un stand s’est libéré`,
        body: `Un exposant s’est désisté au ${show}, le mois prochain : son stand est à toi pour ${money(cost)}. Des milliers de visiteurs, la presse, et peut-être tes premiers partenaires.`,
        responses: [
          response('stand', `Prendre le stand (${money(cost)})`, `−${money(cost)}, énergie −15 pour toi. Notoriété +10, nouveaux utilisateurs +40 % pendant un mois, réputation +2.`, cost, { lasting: 30 }),
          response('visit', 'Y aller en visiteur', 'Gratuit : énergie −5, réputation +1, notoriété +3.'),
          response('skip', 'Rester coder', 'Rien ne change.'),
        ],
        fallback: 'skip',
        days: 5,
        productId: p.id,
        data: { show, cost },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const f = founderOf(k.s);
      if (choice === 'stand') {
        k.pay(k.num('cost'), 'marketing');
        if (f) k.energy([f], -15);
        k.awareness(p, 10);
        k.reputation(2);
        k.effect('acquisition', 0.4, 30, `Nouveaux utilisateurs +40 % sur ${p?.name ?? 'ton produit'} (${k.str('show')})`);
        k.say(`Ton stand au ${k.str('show')} ne désemplit pas.`);
      } else if (choice === 'visit') {
        if (f) k.energy([f], -5);
        k.reputation(1);
        k.awareness(p, 3);
        k.say(`Tu arpentes les allées du ${k.str('show')} et distribues tes cartes.`);
      } else k.say(`Tu restes au garage pendant le ${k.str('show')}.`);
    },
  },

  // ——— the first big client ———
  {
    id: 'g-client',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (daysLive(s) >= 50 && (liveProducts(s)[0]?.users ?? 0) >= 800 ? 1.3 : 0),
    make(s, ctx) {
      const p = liveProducts(s)[0];
      if (!p) return null;
      const client = ctx.rng.pick(CLIENTS);
      const type = productType(ctx.data, p.typeId)?.name.toLowerCase() ?? 'service';
      const monthly = roundMoney(clamp(250 + p.users * 0.05, 300, 1200) * (yearOf(s.clock.day) < 2002 ? 1 : 1.15));
      const better = roundMoney(monthly * 1.5);
      return {
        title: `Premier gros client : ${client}`,
        body: `${client.charAt(0).toUpperCase()}${client.slice(1)} veut une version de ${p.name} à ses couleurs pour ses membres (${type}) et propose ${money(monthly)} par mois pendant un an. Il faudra l’adapter.`,
        responses: [
          response('sign', 'Signer', `+${money(monthly)} par mois pendant un an. L’adaptation : énergie −20 pour ${techLabel(s)}, dette technique +4.`, 0, { lasting: 365 }),
          response('push', `Demander ${money(better)} par mois`, `Une chance sur deux d’obtenir ${money(better)} par mois (même effort) ; sinon le client va voir ailleurs.`, 0, { risky: true, lasting: 365 }),
          response('decline', 'Décliner pour rester concentré', 'Rien ne change.'),
        ],
        fallback: 'decline',
        days: 6,
        productId: p.id,
        data: { client, monthly, better },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const sign = (v: number) => {
        k.effect('income', v / 30, 365, `Contrat avec ${k.str('client')} (+${money(v)} par mois)`);
        k.energy(techPeople(k.s), -20);
        k.debt(p, 4);
      };
      if (choice === 'sign') {
        sign(k.num('monthly'));
        k.ctx.log(`Premier gros client : ${k.str('client')}`, 'milestone');
        k.say(`Contrat signé avec ${k.str('client')}.`);
      } else if (choice === 'push') {
        if (k.chance(0.5)) {
          sign(k.num('better'));
          k.ctx.log(`Premier gros client : ${k.str('client')}`, 'milestone');
          k.say(`${k.str('client')} accepte ton prix.`);
        } else k.say(`${k.str('client')} trouve ça trop cher et renonce.`);
      } else k.say(`Tu déclines l’offre de ${k.str('client')}.`);
    },
  },

  // ——— the first host lets you down ———
  {
    id: 'g-host-down',
    tone: 'bad',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    weight: (s) => (daysLive(s) >= 40 && liveProducts(s).some((p) => !p.host && p.users >= 300) ? 1 : 0),
    make(s, ctx) {
      const p = liveProducts(s).find((x) => !x.host && x.users >= 300);
      if (!p) return null;
      const host = ctx.rng.pick(HOSTS);
      const move = roundMoney(ctx.rng.range(300, 600));
      const lost = Math.round(p.users * 0.06);
      return {
        title: `${host} lâche ${p.name}`,
        body: `Ton hébergeur, ${host}, est en panne depuis ce matin et ne répond plus au téléphone. La rumeur parle de faillite. ${p.name} est coupé.`,
        responses: [
          response('move', `Déménager chez un hébergeur sérieux (${money(move)})`, `−${money(move)}, une journée de coupure, énergie −10 pour toi.`, move),
          response('night', 'Tout réinstaller toi-même cette nuit', `Gratuit : une journée de coupure, énergie −30 pour ${techLabel(s)}.`),
          response('wait', 'Attendre que ça revienne', `Trois jours de coupure, environ −${users(lost)} utilisateurs, satisfaction −6.`, 0, { lasting: 3 }),
        ],
        fallback: 'wait',
        days: 2,
        productId: p.id,
        data: { host, move, lost },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const f = founderOf(k.s);
      if (choice === 'move') {
        k.pay(k.num('move'), 'servers');
        k.effect('down', 1, 1, `${p?.name ?? 'Ton produit'} coupé le temps du déménagement`);
        if (f) k.energy([f], -10);
        k.say(`${p?.name ?? 'Ton produit'} repart chez un nouvel hébergeur.`);
      } else if (choice === 'night') {
        k.effect('down', 1, 1, `${p?.name ?? 'Ton produit'} coupé une journée`);
        k.energy(techPeople(k.s), -30);
        k.say('Nuit blanche, mais tout remarche au matin.');
      } else {
        k.effect('down', 1, 3, `${p?.name ?? 'Ton produit'} coupé trois jours`);
        k.users(p, -k.num('lost'));
        k.satisfaction(p, -6);
        k.say(`${k.str('host')} revient au bout de trois jours ; des membres sont partis.`);
      }
    },
  },

  // ——— a business angel ———
  {
    id: 'g-angel',
    tone: 'good',
    severity: 'minor',
    moment: true,
    cooldown: 100_000,
    // only a product with traction and a company short of cash, and then before any other moment: the crash froze the
    // angels' networks, not this one, and the garage's player who did well gets a way out
    weight: (s, data) => {
      if (s.company.offers.some((o) => o.status === 'pending')) return 0;
      const p = liveProducts(s)[0];
      if (daysLive(s) < 90 || (p?.users ?? 0) < 2000) return 0;
      return runwayMonths(s, data) < ANGEL_RUNWAY ? 8 : 0;
    },
    make(s, ctx) {
      const v = valuation(s, ctx.data);
      const angel = ctx.rng.pick(ANGELS);
      const amount = roundMoney(clamp(v * 0.2, 40_000, 150_000));
      const preMoney = roundMoney(Math.max(v * 1.15, amount * 3));
      const stake = amount / (preMoney + amount);
      return {
        title: `${angel}, business angel, s’intéresse à toi`,
        body: `${angel} a vendu sa société juste avant le krach et cherche des projets : ${s.company.name} l’intéresse, il faudrait se voir.`,
        responses: [
          response('meet', 'Dîner ensemble', `Une soirée de discussion (énergie −5 pour toi). Son offre arrive dans Finances : ${money(amount)} pour ${Math.round(stake * 100)} % du capital, à accepter ou non.`),
          response('decline', 'Garder tout ton capital', 'Rien ne change.'),
        ],
        fallback: 'decline',
        days: 8,
        data: { angel, amount, preMoney },
      };
    },
    apply(k, choice) {
      if (choice !== 'meet') {
        k.say(`Tu gardes ton capital : ${k.str('angel')} ira voir ailleurs.`);
        return;
      }
      const f = founderOf(k.s);
      if (f) k.energy([f], -5);
      const offer: FundingOffer = { id: k.ctx.id('o'), investor: k.str('angel'), kind: 'angel', amount: k.num('amount'), preMoney: k.num('preMoney'), rate: null, months: null, conditions: ['Un regard sur les grandes décisions'], expiresDay: k.s.clock.day + 30, status: 'pending' };
      k.s.company.offers.push(offer);
      k.ctx.notify(`${offer.investor} te propose ${formatMoney(offer.amount)}`, 'money', { tab: 'finances', id: `offer:${offer.id}` }, { level: 'act', key: `offer:${offer.id}` });
      k.say(`${k.str('angel')} te fait une offre de ${money(offer.amount)}, valable un mois.`);
    },
  },
];

// ——— the first hire ———

/** the first person who joins the company: a moment of its own (how to welcome them) */
export const FIRST_HIRE: CrisisDef = {
  id: 'g-first-hire',
  tone: 'good',
  severity: 'minor',
  moment: true,
  cooldown: 100_000,
  weight: () => 0,
  make(s) {
    const p = employees(s)[0];
    const product = mainProduct(s);
    if (!p) return null;
    const first = p.name.split(' ')[0];
    return {
      title: `Premier jour de ${first}`,
      body: `${p.name} pousse la porte du garage : ta première recrue. Jusqu’ici tu faisais tout ; désormais il faut partager le travail, et la façon dont tu l’accueilles comptera longtemps.`,
      responses: [
        response('train', `Passer la semaine à former ${first}`, `Énergie −15 pour toi. ${first} gagne un point dans son métier et maîtrise mieux la technologie de ${product?.name ?? 'ton produit'} ; moral +15.`),
        response('trust', 'Lui confier un morceau du produit', `${first} prend ses marques seul : moral +10, et toi tu gardes ton énergie.`),
        response('party', 'Fêter ça au restaurant (150 €)', `−150 €, moral +20 pour ${first}, énergie +10 pour toi.`, 150),
      ],
      fallback: 'trust',
      days: 4,
      productId: product?.id,
      data: { personId: p.id, first, lang: product?.stack.lang ?? '' },
    };
  },
  apply(k, choice) {
    const p = k.s.people.find((x) => x.id === k.str('personId'));
    const f = founderOf(k.s);
    k.ctx.log(`Premier recrutement : ${p?.name ?? k.str('first')}`, 'milestone');
    if (!p) {
      k.say('La recrue n’est plus là.');
      return;
    }
    if (choice === 'train') {
      if (f) k.energy([f], -15);
      const main = mainSkillOf(p);
      p.skills[main] = Math.min(10, p.skills[main] + 1);
      const lang = k.str('lang');
      if (lang) p.tech[lang] = Math.min(10, (p.tech[lang] ?? 0) + 2);
      k.morale([p], 15);
      k.say(`Une semaine côte à côte : ${k.str('first')} démarre vite.`);
    } else if (choice === 'party') {
      k.pay(150, 'other');
      k.morale([p], 20);
      if (f) k.energy([f], 10);
      k.say(`Un dîner pour fêter le premier salarié de ${k.s.company.name}.`);
    } else {
      k.morale([p], 10);
      k.say(`${k.str('first')} prend ses marques sur le produit.`);
    }
  },
};

function mainSkillOf(p: Person): keyof Person['skills'] {
  const s = p.skills;
  return (Object.keys(s) as (keyof Person['skills'])[]).sort((a, b) => s[b] - s[a])[0];
}

// ——— pace ———

/** the last day something asked for the player's attention: a world event, a crisis, a moment, a crash */
export function lastAttention(s: GameState): number {
  const fired = s.crises?.fired ?? {};
  return Math.max(s.company.foundedDay, s.fired[LAST_EVENT] ?? -Infinity, fired.last ?? -Infinity, fired[LAST_MOMENT] ?? -Infinity, fired['crash-2000'] ?? -Infinity);
}

/** once a day (crises system, after the random crises): the first hire's moment, else a garage moment when nothing
 *  happened for a while */
export function maybeMoment(s: GameState, ctx: Ctx, open: (def: CrisisDef) => Crisis | null): Crisis | null {
  if (s.event || s.crises?.focus || isWeekend(s.clock.day) || (s.crises?.flags.calm ?? -1) >= s.clock.day) return null;
  if (openCrises(s).length >= MAX_OPEN) return null;
  const played = (id: string) => momentPlayed(s, id);
  // the first hire: in the first week of the first employee
  const staff = employees(s);
  if (!played(FIRST_HIRE.id) && staff.length && s.clock.day - Math.min(...staff.map((p) => p.hiredDay)) <= 7) return mark(s, open(FIRST_HIRE));
  if (!garageTime(s) || !s.products.length) return null;
  const quiet = s.clock.day - lastAttention(s);
  if (quiet < GARAGE_GAP) return null;
  const list = GARAGE_MOMENTS.filter((d) => !played(d.id)).map((def) => ({ def, w: def.weight(s, ctx.data) })).filter((x) => x.w > 0);
  // nothing left to play: no draw (the game's random sequence stays the same)
  if (!list.length) return null;
  if (quiet < GARAGE_DUE && !ctx.rng.chance(GARAGE_CHANCE)) return null;
  let r = ctx.rng.next() * list.reduce((a, x) => a + x.w, 0);
  for (const x of list) {
    r -= x.w;
    if (r < 0) return mark(s, open(x.def));
  }
  return mark(s, open(list[list.length - 1].def));
}

function mark(s: GameState, c: Crisis | null): Crisis | null {
  if (c) crisesOf(s).fired[LAST_MOMENT] = s.clock.day;
  return c;
}
