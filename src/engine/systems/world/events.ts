// Random events with a decision. Each one has conditions (era, size of the company, products), a cooldown, and
// choices whose consequences are announced in `detail` and applied by applyEvent() with the same numbers.
// By exception (docs: content-and-world mission), the world may change other domains' state here: cash through
// ctx.book, energy and morale of people, users of a product, the founder's reputation, a competitor that sells out.
import type { Ctx } from '../../core/ctx';
import { techPopularity } from '../../core/techs';
import type { Choice, GameData, GameState, PendingEvent, Person, Product } from '../../core/types';
import { clamp, formatMoney, formatNumber, isWeekend, yearOf } from '../../core/util';
import { replacedByMoment } from '../crises/garage';

type EventData = Record<string, string | number>;

export interface EventDef {
  id: string;
  /** relative weight among the events that may happen */
  weight: number | ((s: GameState) => number);
  /** days before the same event can happen again */
  cooldown: number;
  when(s: GameState, data: GameData): boolean;
  /** builds the decision; null when it cannot be built after all */
  make(s: GameState, ctx: Ctx): Omit<PendingEvent, 'id' | 'day'> | null;
  /** applies the choice; returns the journal line */
  apply(s: GameState, ctx: Ctx, choiceId: string, data: EventData): string;
}

// ——— helpers ———

const DAY_EVENT_HOUR = 11;
/** minimum days between two events, then chance per weekday (small company / bigger company) */
const MIN_GAP = 20;
const MIN_GAP_BIG = 14;
const DAILY_CHANCE = 1 / 30;
const DAILY_CHANCE_BIG = 1 / 18;

const LAST_EVENT = 'event:last';

const round = (v: number, step: number) => Math.max(step, Math.round(v / step) * step);
const money = (v: number) => formatMoney(v);
const users = (v: number) => formatNumber(v);

function founderOf(s: GameState): Person | undefined {
  return s.people.find((p) => p.id === s.founder.personId);
}

function employees(s: GameState): Person[] {
  return s.people.filter((p) => !p.founder);
}

function liveProducts(s: GameState, minUsers = 0): Product[] {
  return s.products.filter((p) => p.stage === 'live' && p.users >= minUsers);
}

function productById(s: GameState, id: string | number | undefined): Product | undefined {
  return s.products.find((p) => p.id === id);
}

function personById(s: GameState, id: string | number | undefined): Person | undefined {
  return s.people.find((p) => p.id === id);
}

/** people who would fix the code: developers and the founder */
function techPeople(s: GameState): Person[] {
  return s.people.filter((p) => p.founder || p.role === 'developer');
}

function techPeopleLabel(s: GameState): string {
  return techPeople(s).length > 1 ? 'toi et tes développeurs' : 'toi';
}

function addEnergy(people: Person[], delta: number): void {
  for (const p of people) p.energy = clamp(p.energy + delta, 0, 100);
}

function addMorale(people: Person[], delta: number): void {
  for (const p of people) p.morale = clamp(p.morale + delta, 0, 100);
}

function addUsers(p: Product, delta: number): void {
  p.users = Math.max(0, Math.round(p.users + delta));
}

function addReputation(s: GameState, delta: number): void {
  s.founder.reputation = clamp(s.founder.reputation + delta, 0, 100);
}

/** removes an employee from the company (never the founder) */
function removePerson(s: GameState, id: string): void {
  const i = s.people.findIndex((p) => p.id === id && !p.founder);
  if (i >= 0) s.people.splice(i, 1);
}

function choice(id: string, label: string, detail: string): Choice {
  return { id, label, detail };
}

function pickProduct(ctx: Ctx, list: Product[]): Product {
  return ctx.rng.pick(list);
}

function age(s: GameState): number {
  return s.clock.day - s.company.foundedDay;
}

// ——— fictional names used by events ———

const RIVAL_EMPLOYERS = ['Netvision Conseil', 'Arobase Partners', 'Webforce', 'Hexagone Interactive', 'Pixel & Cie', 'Octet Services'];
const MEDIA = ['Netactu', 'L’Hebdo du Net', 'Écran libre', 'Le Courrier numérique', 'Octets & Cie', 'La Lettre du Web'];
const CLIENTS = ['les Transports Morvan', 'la Mutuelle des Artisans', 'un groupe de presse régional', 'la chambre de commerce', 'une chaîne de magasins de bricolage', 'un cabinet d’assurances'];
const AD_AGENCIES = ['Bannière Plus', 'Régie Hertz', 'Clicmédia', 'Pubnet'];
const SHOWS = ['Salon de l’Internet', 'Salon Web Expo', 'Forum des nouvelles technologies', 'Salon du commerce en ligne'];

function personName(s: GameState, ctx: Ctx): string {
  const c = ctx.data.countries.find((x) => x.id === s.country);
  const names = c?.names ?? ctx.data.names;
  return `${ctx.rng.pick(names.first)} ${ctx.rng.pick(names.last)}`;
}

function slug(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '') || 'monsite'
  );
}

// ——— events ———
// The first choice is the cautious default (simulateDays picks it when balancing).

export const EVENTS: EventDef[] = [
  {
    id: 'poached',
    weight: 3,
    cooldown: 240,
    when: (s) => employees(s).some((p) => s.clock.day - p.hiredDay >= 90 && p.salary > 0),
    make(s, ctx) {
      const pool = employees(s).filter((p) => s.clock.day - p.hiredDay >= 90 && p.salary > 0);
      const main = (p: Person) => Math.max(p.skills.dev, p.skills.design, p.skills.sales, p.skills.management);
      pool.sort((a, b) => main(b) - main(a));
      const p = ctx.rng.pick(pool.slice(0, 2));
      const rivals = s.competitors.filter((c) => c.alive).map((c) => c.name);
      const rival = ctx.rng.pick(rivals.length ? rivals : RIVAL_EMPLOYERS);
      const offer = round(p.salary * ctx.rng.range(1.15, 1.3), 50);
      const mid = round((p.salary + offer) / 2, 50);
      return {
        defId: 'poached',
        title: `${p.name} a reçu une offre`,
        body: `${rival} propose à ${p.name} un salaire de ${money(offer)} par mois, contre ${money(p.salary)} aujourd’hui. ${p.name} préférerait rester, mais attend un geste.`,
        choices: [
          choice('match', 'Aligner le salaire', `Salaire de ${p.name} : ${money(p.salary)} → ${money(offer)} par mois. Moral +15.`),
          choice('half', `Proposer ${money(mid)}`, `Salaire porté à ${money(mid)} par mois. Une chance sur deux que ${p.name} parte quand même ; sinon moral +5.`),
          choice('refuse', 'Refuser', `${p.name} quitte la société tout de suite. Moral du reste de l’équipe −5.`),
        ],
        data: { personId: p.id, rival, offer, mid },
      };
    },
    apply(s, ctx, c, d) {
      const p = personById(s, d.personId);
      if (!p) return 'La personne concernée n’était plus là.';
      const leave = () => {
        removePerson(s, p.id);
        addMorale(s.people, -5);
        ctx.notify(`${p.name} quitte l’équipe pour ${d.rival}`, 'team', { tab: 'equipe' });
        return `${p.name} quitte ${s.company.name} pour ${d.rival}.`;
      };
      if (c === 'match') {
        p.salary = Number(d.offer);
        addMorale([p], 15);
        return `${p.name} reste, avec un salaire de ${money(p.salary)} par mois.`;
      }
      if (c === 'half') {
        if (ctx.rng.chance(0.5)) return leave();
        p.salary = Number(d.mid);
        addMorale([p], 5);
        return `${p.name} accepte ${money(p.salary)} par mois et reste.`;
      }
      return leave();
    },
  },

  {
    id: 'press-good',
    weight: 3,
    cooldown: 200,
    when: (s) => liveProducts(s, 500).some((p) => p.quality >= 50),
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 500).filter((x) => x.quality >= 50));
      const media = ctx.rng.pick(MEDIA);
      const journalist = personName(s, ctx);
      const gain = round(Math.max(300, p.users * ctx.rng.range(0.08, 0.15)), 50);
      return {
        defId: 'press-good',
        title: `Un journaliste s’intéresse à ${p.name}`,
        body: `${journalist}, journaliste chez ${media}, voudrait consacrer un article à ${p.name} et te demande une interview.`,
        choices: [
          choice('interview', 'Accorder l’interview', `Environ +${users(gain)} utilisateurs et réputation +3. Tu y passes la journée : énergie −15.`),
          choice('decline', 'Décliner poliment', 'Rien ne change.'),
        ],
        data: { productId: p.id, media, gain },
      };
    },
    apply(s, _ctx, c, d) {
      const p = productById(s, d.productId);
      if (c !== 'interview' || !p) return 'Tu as décliné l’interview.';
      addUsers(p, Number(d.gain));
      addReputation(s, 3);
      const f = founderOf(s);
      if (f) addEnergy([f], -15);
      return `${d.media} publie un article élogieux sur ${p.name}.`;
    },
  },

  {
    id: 'press-bad',
    weight: 2,
    cooldown: 300,
    when: (s) => liveProducts(s, 300).some((p) => p.quality < 45 || p.bugs > 20),
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 300).filter((x) => x.quality < 45 || x.bugs > 20));
      const media = ctx.rng.pick(MEDIA);
      const small = Math.round(p.users * 0.03);
      const big = Math.round(p.users * 0.08);
      return {
        defId: 'press-bad',
        title: `Un article critique ${p.name}`,
        body: `${media} publie un comparatif sévère : ${p.name} y est décrit comme « lent et truffé de bugs ». L’article circule sur les forums.`,
        choices: [
          choice('respond', 'Répondre et promettre des correctifs', `Réputation −1 et environ −${users(small)} utilisateurs. L’équipe se sent sous pression : moral −5.`),
          choice('ignore', 'Laisser passer', `Réputation −4 et environ −${users(big)} utilisateurs.`),
        ],
        data: { productId: p.id, small, big },
      };
    },
    apply(s, _ctx, c, d) {
      const p = productById(s, d.productId);
      if (!p) return 'L’article est vite oublié.';
      if (c === 'respond') {
        addReputation(s, -1);
        addUsers(p, -Number(d.small));
        addMorale(s.people, -5);
        return `Tu réponds publiquement aux critiques sur ${p.name}.`;
      }
      addReputation(s, -4);
      addUsers(p, -Number(d.big));
      return `L’article critique sur ${p.name} fait des dégâts.`;
    },
  },

  {
    id: 'outage',
    weight: 3,
    cooldown: 150,
    when: (s) => liveProducts(s, 200).length > 0,
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 200));
      const own = p.stack.hosting === 'own-servers';
      const small = Math.round(p.users * 0.02);
      const big = Math.round(p.users * 0.07);
      const spare = 1200;
      const who = techPeopleLabel(s);
      const choices = [
        choice('night', 'Passer la nuit à réparer', `Énergie −30 pour ${who} ; environ −${users(small)} utilisateurs.`),
        choice('wait', 'Attendre que ça revienne', `Le site reste coupé deux jours : environ −${users(big)} utilisateurs et qualité −3.`),
      ];
      if (own) choices.push(choice('spare', `Acheter du matériel de secours (${money(spare)})`, `−${money(spare)}, environ −${users(small)} utilisateurs, personne ne passe la nuit.`));
      return {
        defId: 'outage',
        title: own ? `Un serveur de ${p.name} a lâché` : `Panne chez l’hébergeur de ${p.name}`,
        body: own
          ? `Un disque dur a rendu l’âme cette nuit : ${p.name} ne répond plus. Les utilisateurs commencent à se plaindre.`
          : `L’hébergeur de ${p.name} subit une panne générale et ne donne pas de délai. Les utilisateurs commencent à se plaindre.`,
        choices,
        data: { productId: p.id, small, big, spare },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      if (!p) return 'La panne est réparée.';
      if (c === 'night') {
        addEnergy(techPeople(s), -30);
        addUsers(p, -Number(d.small));
        return `Nuit blanche pour réparer ${p.name}.`;
      }
      if (c === 'spare') {
        ctx.book('servers', Number(d.spare));
        addUsers(p, -Number(d.small));
        return `Du matériel de secours remet ${p.name} en ligne.`;
      }
      addUsers(p, -Number(d.big));
      p.quality = clamp(p.quality - 3, 0, 100);
      return `${p.name} est resté coupé deux jours.`;
    },
  },

  {
    id: 'partner',
    weight: 2,
    cooldown: 365,
    when: (s) => liveProducts(s, 1000).length > 0,
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 1000));
      const portals = ctx.data.productTypes.find((t) => t.id === 'portal')?.competitors.map((c) => c.name) ?? [];
      const partner = ctx.rng.pick(portals.length && p.typeId !== 'portal' ? portals : ['Portail Azur']);
      const gain = round(Math.max(500, p.users * 0.15), 50);
      const fee = round(gain * 0.8 * (yearOf(s.clock.day) < 2004 ? 1 : 1.3), 100);
      const swap = round(gain / 3, 50);
      return {
        defId: 'partner',
        title: `${partner} propose de te mettre en avant`,
        body: `${partner} offre d’afficher ${p.name} en bonne place sur ses pages pendant un an, contre ${money(fee)}.`,
        choices: [
          choice('swap', 'Proposer un simple échange de liens', `Gratuit. Une chance sur deux que ${partner} accepte : environ +${users(swap)} utilisateurs.`),
          choice('pay', `Payer ${money(fee)}`, `−${money(fee)} tout de suite, environ +${users(gain)} utilisateurs.`),
          choice('decline', 'Refuser', 'Rien ne change.'),
        ],
        data: { productId: p.id, partner, gain, fee, swap },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      if (!p || c === 'decline') return `Tu déclines l’offre de ${d.partner}.`;
      if (c === 'pay') {
        ctx.book('marketing', Number(d.fee));
        addUsers(p, Number(d.gain));
        return `${d.partner} met ${p.name} en avant.`;
      }
      if (ctx.rng.chance(0.5)) {
        addUsers(p, Number(d.swap));
        return `${d.partner} accepte l’échange de liens avec ${p.name}.`;
      }
      return `${d.partner} refuse l’échange de liens.`;
    },
  },

  {
    id: 'custom-order',
    weight: 2,
    cooldown: 300,
    when: (s) => age(s) >= 120 && techPeople(s).some((p) => p.skills.dev >= 4),
    make(s, ctx) {
      const client = ctx.rng.pick(CLIENTS);
      const amount = round(ctx.rng.range(8000, 20000) * (yearOf(s.clock.day) < 2003 ? 1 : 1.2), 500);
      const who = techPeopleLabel(s);
      return {
        defId: 'custom-order',
        title: 'Une commande sur mesure',
        body: `Pour ${client}, il faut refaire le site internet. On te propose ${money(amount)} pour le livrer en quelques semaines, en plus de tes produits.`,
        choices: [
          choice('decline', 'Refuser et rester concentré', 'Rien ne change.'),
          choice('accept', 'Accepter la commande', `+${money(amount)} encaissés. Énergie −25 et moral −5 pour ${who} : tes produits avancent moins vite quelques jours.`),
        ],
        data: { amount, client },
      };
    },
    apply(s, ctx, c, d) {
      if (c !== 'accept') return 'Tu refuses une commande sur mesure.';
      ctx.book('revenue', Number(d.amount));
      addEnergy(techPeople(s), -25);
      addMorale(techPeople(s), -5);
      return `Commande livrée pour ${d.client} : ${money(Number(d.amount))}.`;
    },
  },

  {
    id: 'buyout',
    weight: 2,
    cooldown: 365,
    when: (s) => liveProducts(s, 2000).some((p) => p.launchDay !== null && s.clock.day - p.launchDay >= 180),
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 2000).filter((x) => x.launchDay !== null && s.clock.day - x.launchDay >= 180));
      const rivals = s.competitors.filter((c) => c.alive && c.typeId === p.typeId);
      const buyer = rivals.length ? ctx.rng.pick(rivals).name : 'Médiacom';
      const lastRevenue = p.history.length ? p.history[p.history.length - 1].revenue : 0;
      const amount = round(Math.max(p.users * ctx.rng.range(1.5, 3), lastRevenue * ctx.rng.range(18, 30)), 1000);
      const better = round(amount * 1.3, 1000);
      return {
        defId: 'buyout',
        title: `Offre de rachat pour ${p.name}`,
        body: `${buyer} propose de racheter ${p.name} pour ${money(amount)}. Les utilisateurs, le code et le nom partiraient avec.`,
        choices: [
          choice('refuse', 'Refuser', `Tu gardes ${p.name}.`),
          choice('negotiate', `Demander ${money(better)}`, `Une chance sur deux que ${buyer} accepte ; sinon l’offre est retirée.`),
          choice('sell', `Vendre pour ${money(amount)}`, `+${money(amount)} pour la société. ${p.name} ferme, ses utilisateurs partent chez ${buyer}, l’équipe qui y travaillait est libérée.`),
        ],
        data: { productId: p.id, buyer, amount, better },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      if (!p || c === 'refuse') return `Tu refuses l’offre de rachat de ${d.buyer}.`;
      let price = Number(d.amount);
      if (c === 'negotiate') {
        if (!ctx.rng.chance(0.5)) return `${d.buyer} retire son offre de rachat.`;
        price = Number(d.better);
      }
      ctx.book('revenue', price);
      const buyer = s.competitors.find((x) => x.alive && x.name === d.buyer);
      if (buyer) {
        buyer.users += p.users;
        buyer.lastMove = `A racheté ${p.name}`;
      }
      p.stage = 'closed';
      p.users = 0;
      p.marketing = 0;
      p.servers = 0;
      p.load = 0;
      for (const person of s.people) if (person.task && 'productId' in person.task && person.task.productId === p.id) person.task = null;
      ctx.notify(`${p.name} est vendu pour ${money(price)}`, 'money', { tab: 'finances' });
      return `${p.name} est vendu à ${d.buyer} pour ${money(price)}.`;
    },
  },

  {
    id: 'hack',
    weight: (s) => (yearOf(s.clock.day) >= 2003.6 ? 3 : 1.5),
    cooldown: 365,
    when: (s) => liveProducts(s, 500).length > 0,
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 500));
      const small = Math.round(p.users * 0.03);
      const big = Math.round(p.users * 0.12);
      const who = techPeopleLabel(s);
      return {
        defId: 'hack',
        title: `${p.name} a été piraté`,
        body: `Quelqu’un a exploité une faille de ${p.name} et récupéré une partie des adresses e-mail des membres. Pour l’instant, personne n’en parle.`,
        choices: [
          choice('warn', 'Corriger et prévenir les utilisateurs', `Énergie −20 pour ${who}, réputation −2, environ −${users(small)} utilisateurs.`),
          choice('quiet', 'Corriger discrètement', `Énergie −20 pour ${who}. Une chance sur trois que ça se sache : réputation −10 et environ −${users(big)} utilisateurs.`),
        ],
        data: { productId: p.id, small, big },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      addEnergy(techPeople(s), -20);
      if (!p) return 'La faille est corrigée.';
      if (c === 'warn') {
        addReputation(s, -2);
        addUsers(p, -Number(d.small));
        return `Faille corrigée sur ${p.name}, utilisateurs prévenus.`;
      }
      if (ctx.rng.chance(1 / 3)) {
        addReputation(s, -10);
        addUsers(p, -Number(d.big));
        ctx.notify(`Le piratage de ${p.name} a fuité dans la presse`, 'product', { tab: 'produits', id: p.id });
        return `Le piratage caché de ${p.name} est révélé par la presse.`;
      }
      return `Faille corrigée discrètement sur ${p.name}.`;
    },
  },

  {
    id: 'tax-audit',
    weight: 1.5,
    cooldown: 720,
    when: (s) => age(s) >= 365,
    make(s) {
      const months = s.company.months.slice(-12);
      const revenue = months.reduce((a, m) => a + (m.lines.revenue ?? 0), 0);
      const max = round(clamp(revenue * 0.04, 1500, 40000), 100);
      const fee = round(clamp(revenue * 0.01, 1200, 8000), 100);
      const maxWith = round(max * 0.3, 100);
      return {
        defId: 'tax-audit',
        title: 'Contrôle fiscal',
        body: `Un inspecteur des impôts annonce sa venue pour examiner les comptes de ${s.company.name}. Les erreurs de débutant se paient cher.`,
        choices: [
          choice('accountant', `Prendre un expert-comptable (${money(fee)})`, `−${money(fee)}, redressement probable de 0 à ${money(maxWith)}.`),
          choice('alone', 'Gérer le contrôle toi-même', `Énergie −30 pour toi, redressement de 0 à ${money(max)}.`),
        ],
        data: { fee, max, maxWith },
      };
    },
    apply(s, ctx, c, d) {
      let penalty: number;
      if (c === 'accountant') {
        ctx.book('other', Number(d.fee));
        penalty = round(ctx.rng.range(0, Number(d.maxWith)), 100);
      } else {
        const f = founderOf(s);
        if (f) addEnergy([f], -30);
        penalty = round(ctx.rng.range(0, Number(d.max)), 100);
      }
      if (ctx.rng.chance(0.25)) penalty = 0;
      if (penalty > 0) ctx.book('other', penalty);
      return penalty > 0 ? `Contrôle fiscal terminé : redressement de ${money(penalty)}.` : 'Contrôle fiscal terminé sans redressement.';
    },
  },

  {
    id: 'rescue',
    weight: 2,
    cooldown: 365,
    when: (s) => rescueTargets(s).length > 0,
    make(s, ctx) {
      const { product: p, competitor: comp } = ctx.rng.pick(rescueTargets(s));
      const price = round(comp.users * 0.6, 500);
      const gain = Math.round(comp.users * 0.6);
      return {
        defId: 'rescue',
        title: `${comp.name} cherche un repreneur`,
        body: `À court d’argent, ${comp.name} propose de te céder ses ${users(comp.users)} membres et son nom de domaine pour ${money(price)}.`,
        choices: [
          choice('decline', 'Décliner', `${comp.name} continue seul, ou disparaît.`),
          choice('buy', `Racheter ${comp.name}`, `−${money(price)}. Environ ${users(gain)} de ses utilisateurs rejoignent ${p.name}, ${comp.name} disparaît.`),
        ],
        data: { productId: p.id, competitorId: comp.id, price, gain },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      const comp = s.competitors.find((x) => x.id === d.competitorId);
      if (c !== 'buy' || !p || !comp) return 'Tu laisses passer l’occasion de racheter un concurrent.';
      ctx.book('other', Number(d.price));
      addUsers(p, Number(d.gain));
      comp.alive = false;
      comp.users = 0;
      comp.lastMove = `Racheté par ${s.company.name}`;
      return `${s.company.name} rachète ${comp.name} pour ${money(Number(d.price))}.`;
    },
  },

  {
    id: 'trade-show',
    weight: 2,
    cooldown: 300,
    when: (s) => liveProducts(s).length > 0,
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s));
      const show = ctx.rng.pick(SHOWS);
      const cost = round(ctx.rng.range(1500, 3500), 100);
      const gain = round(Math.max(200, p.users * 0.05), 50);
      return {
        defId: 'trade-show',
        title: `${show} : il reste des stands`,
        body: `Le ${show} attend des milliers de visiteurs. Un stand pour présenter ${p.name} coûte ${money(cost)}.`,
        choices: [
          choice('visit', 'Y aller en visiteur', 'Gratuit : réputation +1, énergie −5 pour toi.'),
          choice('stand', `Prendre un stand (${money(cost)})`, `−${money(cost)}, environ +${users(gain)} utilisateurs, réputation +2, énergie −15 pour toi.`),
          choice('skip', 'Ne pas y aller', 'Rien ne change.'),
        ],
        data: { productId: p.id, show, cost, gain },
      };
    },
    apply(s, ctx, c, d) {
      const f = founderOf(s);
      if (c === 'visit') {
        addReputation(s, 1);
        if (f) addEnergy([f], -5);
        return `Tu fais un tour au ${d.show}.`;
      }
      if (c !== 'stand') return `Tu ne vas pas au ${d.show}.`;
      const p = productById(s, d.productId);
      ctx.book('marketing', Number(d.cost));
      if (p) addUsers(p, Number(d.gain));
      addReputation(s, 2);
      if (f) addEnergy([f], -15);
      return `Stand au ${d.show} pour ${p?.name ?? 'ton produit'}.`;
    },
  },

  {
    id: 'domain',
    weight: 1.5,
    cooldown: 730,
    when: (s) => yearOf(s.clock.day) < 2007 && s.products.some((p) => p.stage !== 'closed'),
    make(s, ctx) {
      const p = pickProduct(ctx, s.products.filter((x) => x.stage !== 'closed'));
      const price = round(ctx.rng.range(800, 3000), 100);
      const lawyer = 1500;
      const gain = p.stage === 'live' ? round(Math.max(50, p.users * 0.04), 10) : 0;
      const plus = gain ? `environ +${users(gain)} utilisateurs` : 'tes futurs visiteurs ne se perdront pas';
      return {
        defId: 'domain',
        title: 'Ton nom de domaine en .com est pris',
        body: `Un particulier a déposé ${slug(p.name)}.com et propose de te le revendre ${money(price)}. Une partie de tes visiteurs atterrit chez lui.`,
        choices: [
          choice('ignore', 'Laisser tomber', 'Rien ne change.'),
          choice('buy', `Racheter le nom (${money(price)})`, `−${money(price)}, ${plus}.`),
          choice('lawyer', `Envoyer un avocat (${money(lawyer)})`, `−${money(lawyer)}. Deux chances sur trois de récupérer le nom : ${plus}.`),
        ],
        data: { productId: p.id, price, lawyer, gain },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      if (c === 'ignore') return 'Tu laisses le nom de domaine à son propriétaire.';
      const win = c === 'buy' || ctx.rng.chance(2 / 3);
      ctx.book('other', Number(c === 'buy' ? d.price : d.lawyer));
      if (!win) return 'L’avocat n’a pas obtenu le nom de domaine.';
      if (p) addUsers(p, Number(d.gain));
      return `Tu récupères le nom de domaine de ${p?.name ?? 'ton produit'}.`;
    },
  },

  {
    id: 'burglary',
    weight: 1,
    cooldown: 730,
    when: (s) => ['garage', 'incubator', 'small-office'].includes(s.company.office),
    make(s, ctx) {
      const n = clamp(s.people.length, 1, 4);
      const cost = round(n * ctx.rng.range(1000, 1400) * (yearOf(s.clock.day) < 2004 ? 1 : 0.8), 100);
      const where = s.company.office === 'garage' ? 'dans le garage' : 'dans les bureaux';
      return {
        defId: 'burglary',
        title: 'Cambriolage',
        body: `Cette nuit, des voleurs sont entrés ${where} et sont repartis avec ${n > 1 ? `${n} ordinateurs` : 'ton ordinateur'}. Heureusement, les sauvegardes étaient à jour.`,
        choices: [
          choice('replace', `Racheter du matériel neuf (${money(cost)})`, `−${money(cost)} ; tout le monde se remet au travail.`),
          choice('old', 'Ressortir les vieilles machines', 'Gratuit, mais moral −15 et énergie −10 pour toute l’équipe.'),
        ],
        data: { cost },
      };
    },
    apply(s, ctx, c, d) {
      if (c === 'replace') {
        ctx.book('other', Number(d.cost));
        return `Matériel volé remplacé pour ${money(Number(d.cost))}.`;
      }
      addMorale(s.people, -15);
      addEnergy(s.people, -10);
      return 'L’équipe se débrouille avec de vieilles machines.';
    },
  },

  {
    id: 'popups',
    weight: 1.5,
    cooldown: 365,
    when: (s) => yearOf(s.clock.day) < 2006 && liveProducts(s, 2000).some((p) => p.revenueModel === 'ads'),
    make(s, ctx) {
      const p = pickProduct(ctx, liveProducts(s, 2000).filter((x) => x.revenueModel === 'ads'));
      const agency = ctx.rng.pick(AD_AGENCIES);
      const amount = round(p.users * ctx.rng.range(0.3, 0.6), 500);
      const loss = Math.round(p.users * 0.08);
      return {
        defId: 'popups',
        title: `${agency} propose des fenêtres publicitaires`,
        body: `La régie ${agency} t’offre ${money(amount)} d’avance pour ouvrir des fenêtres publicitaires sur ${p.name} pendant six mois. Les visiteurs détestent ça.`,
        choices: [
          choice('decline', 'Refuser', 'Rien ne change.'),
          choice('accept', `Accepter (+${money(amount)})`, `+${money(amount)} tout de suite. Environ −${users(loss)} utilisateurs et qualité −4.`),
        ],
        data: { productId: p.id, agency, amount, loss },
      };
    },
    apply(s, ctx, c, d) {
      const p = productById(s, d.productId);
      if (c !== 'accept' || !p) return `Tu refuses les fenêtres publicitaires de ${d.agency}.`;
      ctx.book('revenue', Number(d.amount));
      addUsers(p, -Number(d.loss));
      p.quality = clamp(p.quality - 4, 0, 100);
      return `${p.name} affiche les fenêtres publicitaires de ${d.agency}.`;
    },
  },

  {
    id: 'training-request',
    weight: 2,
    cooldown: 200,
    when: (s, data) => trainingTargets(s, data).length > 0,
    make(s, ctx) {
      const { person: p, techId, techName } = ctx.rng.pick(trainingTargets(s, ctx.data));
      const cost = round(ctx.rng.range(1200, 2200), 100);
      return {
        defId: 'training-request',
        title: `${p.name} veut se former à ${techName}`,
        body: `${p.name} a lu beaucoup de bien de ${techName} et voudrait suivre une formation d’une semaine.`,
        choices: [
          choice('accept', `Payer la formation (${money(cost)})`, `−${money(cost)}, ${p.name} gagne 2 niveaux en ${techName} et moral +10.`),
          choice('decline', 'Refuser', `Moral de ${p.name} −8.`),
        ],
        data: { personId: p.id, techId, techName, cost },
      };
    },
    apply(s, ctx, c, d) {
      const p = personById(s, d.personId);
      if (!p) return 'La formation n’a pas eu lieu.';
      if (c !== 'accept') {
        addMorale([p], -8);
        return `Tu refuses la formation ${d.techName} de ${p.name}.`;
      }
      ctx.book('training', Number(d.cost));
      const id = String(d.techId);
      p.tech[id] = clamp((p.tech[id] ?? 0) + 2, 0, 10);
      addMorale([p], 10);
      return `${p.name} se forme à ${d.techName}.`;
    },
  },
];

function rescueTargets(s: GameState) {
  const out: { product: Product; competitor: GameState['competitors'][number] }[] = [];
  for (const p of liveProducts(s, 100))
    for (const c of s.competitors)
      if (c.alive && c.typeId === p.typeId && c.cash < 50000 && c.users >= 1000 && s.company.cash >= c.users * 0.6 * 1.2) out.push({ product: p, competitor: c });
  return out;
}

function trainingTargets(s: GameState, data: GameData) {
  const out: { person: Person; techId: string; techName: string }[] = [];
  const rising = data.techs.filter((t) => {
    if (t.category !== 'lang') return false;
    const now = techPopularity(s, t);
    return now >= 0.04 && now - techPopularity(s, t, s.clock.day - 365) > 0.05;
  });
  for (const p of employees(s)) {
    if (p.role !== 'developer') continue;
    for (const t of rising) if ((p.tech[t.id] ?? 0) < 3) out.push({ person: p, techId: t.id, techName: t.name });
  }
  return out;
}

const byId = new Map(EVENTS.map((e) => [e.id, e]));

export function eventDef(id: string): EventDef | undefined {
  return byId.get(id);
}

function weightOf(e: EventDef, s: GameState): number {
  return typeof e.weight === 'function' ? e.weight(s) : e.weight;
}

/** events that could happen today */
export function eligibleEvents(s: GameState, data: GameData): EventDef[] {
  return EVENTS.filter((e) => {
    const last = s.fired[e.id];
    if (last !== undefined && s.clock.day - last < e.cooldown) return false;
    return e.when(s, data);
  });
}

/** events the crises system (systems/crises) plays in a fuller form: outage, data leak, outcry, key person leaving */
const REPLACED_BY_CRISES = new Set(['outage', 'hack', 'press-bad', 'poached']);

/** opens one event with a decision, at most once a day, rarely */
export function maybeEvent(s: GameState, ctx: Ctx): void {
  if (s.event || s.clock.hour !== DAY_EVENT_HOUR || isWeekend(s.clock.day)) return;
  const big = s.people.length >= 6 || s.products.some((p) => p.users >= 50000);
  const last = s.fired[LAST_EVENT] ?? s.company.foundedDay;
  if (s.clock.day - last < (big ? MIN_GAP_BIG : MIN_GAP)) return;
  if (!ctx.rng.chance(big ? DAILY_CHANCE_BIG : DAILY_CHANCE)) return;
  // once the crises system has taken over (a first crisis came), it plays these events in their fuller form
  const replaced = s.crises?.fired.last !== undefined;
  // in the garage years, the trade show and the first article wait for their garage moment (systems/crises/garage.ts)
  const list = eligibleEvents(s, ctx.data).filter((e) => (!replaced || !REPLACED_BY_CRISES.has(e.id)) && !replacedByMoment(s, e.id));
  if (!list.length) return;
  openEvent(s, ctx, pickWeighted(ctx, list.map((e) => [e, weightOf(e, s)])));
}

/** opens a given event (used by maybeEvent, and by tests) */
export function openEvent(s: GameState, ctx: Ctx, def: EventDef): boolean {
  const ev = def.make(s, ctx);
  if (!ev || !ctx.ask(ev)) return false;
  s.fired[def.id] = s.clock.day;
  s.fired[LAST_EVENT] = s.clock.day;
  return true;
}

function pickWeighted<T>(ctx: Ctx, list: [T, number][]): T {
  const total = list.reduce((a, [, w]) => a + w, 0);
  let r = ctx.rng.next() * total;
  for (const [x, w] of list) {
    r -= w;
    if (r < 0) return x;
  }
  return list[list.length - 1][0];
}

/** applies the player's choice on the open event, then closes it */
export function applyEvent(s: GameState, ctx: Ctx, choiceId: string): void {
  const ev = s.event;
  if (!ev) return;
  s.event = null;
  const def = eventDef(ev.defId);
  if (!def) return;
  const text = def.apply(s, ctx, choiceId, ev.data ?? {});
  ctx.log(text, 'world');
}
