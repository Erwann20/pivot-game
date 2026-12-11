// Good surprises, and the dated crashes of history.
// Good surprises carry a choice too: ride the wave or not, a partnership that costs some effort, an investor to meet.
// Crashes (the dot-com bubble in 2000, the financial crisis in 2008, the tech correction in 2022) open once, in their
// window; the economic climate itself already follows history (systems/world), the card asks how the company reacts.
import type { FundingOffer } from '../../core/types';
import { clamp, dateToDay, formatMoney, yearOf } from '../../core/util';
import { worldFactor } from '../world/news';
import { revenueGrowth, valuation } from '../finance/selectors';
import { productType } from '../market/model';
import { employees, founderOf, liveProducts, money, monthScale, pct, response, roundMoney, techLabel, techPeople, type CrisisDef } from './rules';

const PARTNERS = ['Télécité', 'Portail Azur', 'Hexanet', 'le groupe Médianord', 'Mobilis Télécom', 'Kiosque Plus'];
const FUNDS = ['Capital Horizon', 'Rive Gauche Partenaires', 'Atlas Ventures', 'Fonds Lumen', 'Boréal Capital'];
const MEDIA = ['Netactu', 'L’Hebdo du Net', 'Écran libre', 'Le Courrier numérique', 'Octets & Cie', 'La Lettre du Web'];
const AWARDS = ['Trophées du Net', 'Prix de l’innovation numérique', 'Grand Prix des start-up', 'Palmarès du Web'];

function lowerName(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

export const GOOD_SURPRISES: CrisisDef[] = [
  // ——— a trend carries the product's category ———
  {
    id: 'trend',
    tone: 'good',
    severity: 'minor',
    cooldown: 300,
    weight: (s) => {
      const p = liveProducts(s, 800)[0];
      return p ? 0.7 + ((p.gain ?? 0) > 0 ? 0.3 : 0) : 0;
    },
    make(s, ctx) {
      const p = ctx.rng.pick(liveProducts(s, 800).slice(0, 3));
      if (!p) return null;
      const type = lowerName(productType(ctx.data, p.typeId)?.name ?? 'services en ligne');
      const M = monthScale(s, ctx.data);
      const ride = roundMoney(clamp(M * 0.2, 1000, 1_000_000));
      const where = yearOf(s.clock.day) < 2006 ? 'un reportage au journal de 20 h, des articles partout' : 'une vidéo partagée des millions de fois, des articles partout';
      return {
        title: `Les ${type} ont le vent en poupe`,
        body: `${where.charAt(0).toUpperCase() + where.slice(1)} : tout le monde parle des ${type}. ${p.name} peut en profiter.`,
        responses: [
          response('ride', `Doubler la mise en publicité (${money(ride)})`, `−${money(ride)} : nouveaux utilisateurs +70 % pendant six semaines, notoriété +6.`, ride, { lasting: 42 }),
          response('team', 'Mobiliser l’équipe pour la vague', 'Nouveaux utilisateurs +40 % pendant six semaines ; énergie −10 pour toute l’équipe.', 0, { lasting: 42 }),
          response('steady', 'Laisser venir', 'Nouveaux utilisateurs +20 % pendant un mois.', 0, { lasting: 30 }),
        ],
        fallback: 'steady',
        days: 5,
        productId: p.id,
        data: { ride, type },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      if (choice === 'ride') {
        k.pay(k.num('ride'), 'marketing');
        k.effect('acquisition', 0.7, 42, `Nouveaux utilisateurs +70 % sur ${name} (tendance)`);
        k.awareness(p, 6);
        k.say('Tu mets le paquet pendant que la vague passe.');
      } else if (choice === 'team') {
        k.energy(k.s.people, -10);
        k.effect('acquisition', 0.4, 42, `Nouveaux utilisateurs +40 % sur ${name} (tendance)`);
        k.say('Toute l’équipe se mobilise pour accueillir la vague.');
      } else {
        k.effect('acquisition', 0.2, 30, `Nouveaux utilisateurs +20 % sur ${name} (tendance)`);
        k.say('La tendance t’amène des membres sans effort.');
      }
    },
  },

  // ——— a glowing article ———
  {
    id: 'rave',
    tone: 'good',
    severity: 'minor',
    cooldown: 240,
    weight: (s) => (liveProducts(s, 2000).some((p) => p.quality >= 62 && (p.ops?.satisfaction ?? 0) >= 60) ? 0.6 : 0),
    make(s, ctx) {
      const p = liveProducts(s, 2000).find((x) => x.quality >= 62 && (x.ops?.satisfaction ?? 0) >= 60);
      if (!p) return null;
      const media = ctx.rng.pick(MEDIA);
      const M = monthScale(s, ctx.data);
      const quote = roundMoney(clamp(M * 0.05, 500, 300_000));
      return {
        title: `${media} encense ${p.name}`,
        body: `Dans son dernier numéro, ${media} classe ${p.name} parmi les meilleurs services de l’année et voudrait en savoir plus sur toi.`,
        responses: [
          response('interview', 'Accorder une longue interview', 'Énergie −15 pour toi, notoriété +12, réputation +3.'),
          response('quote', `Citer l’article dans ta publicité (${money(quote)})`, `−${money(quote)} : nouveaux utilisateurs +40 % pendant trois semaines.`, quote, { lasting: 21 }),
          response('thanks', 'Remercier et continuer', 'Notoriété +5, réputation +1.'),
        ],
        fallback: 'thanks',
        days: 4,
        productId: p.id,
        data: { media, quote },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice === 'interview') {
        const f = founderOf(k.s);
        if (f) k.energy([f], -15);
        k.awareness(p, 12);
        k.reputation(3);
        k.say(`${k.str('media')} publie ton portrait.`);
      } else if (choice === 'quote') {
        k.pay(k.num('quote'), 'marketing');
        k.effect('acquisition', 0.4, 21, `Nouveaux utilisateurs +40 % sur ${p?.name ?? 'ton produit'} (article élogieux)`);
        k.say('Ta publicité cite l’article : les curieux affluent.');
      } else {
        k.awareness(p, 5);
        k.reputation(1);
        k.say('L’article fait son effet tout seul.');
      }
    },
  },

  // ——— a partnership offer ———
  {
    id: 'partnership',
    tone: 'good',
    severity: 'minor',
    cooldown: 300,
    weight: (s) => (liveProducts(s, 5000).length ? 0.5 : 0),
    make(s, ctx) {
      const p = liveProducts(s, 5000)[0];
      if (!p) return null;
      const partner = ctx.rng.pick(PARTNERS);
      const M = monthScale(s, ctx.data);
      const income = roundMoney(clamp(M * 0.12, 300, 2_000_000));
      const better = roundMoney(income * 1.4);
      const who = techLabel(s);
      return {
        title: `${partner} veut intégrer ${p.name}`,
        body: `${partner} propose d’intégrer ${p.name} à son offre et de te reverser ${money(income)} par mois pendant un an. Il faudra adapter ton produit à ses outils.`,
        responses: [
          response('accept', 'Accepter le partenariat', `+${money(income)} par mois pendant un an. L’intégration demande un effort : énergie −20 pour ${who}, dette technique +5.`, 0, { lasting: 365 }),
          response('negotiate', 'Négocier de meilleures conditions', `Une chance sur deux d’obtenir ${money(better)} par mois (même effort) ; sinon ${partner} va voir ailleurs.`, 0, { risky: true, lasting: 365 }),
          response('decline', 'Décliner', 'Rien ne change ; ton équipe reste concentrée sur ton produit.'),
        ],
        fallback: 'decline',
        days: 7,
        productId: p.id,
        data: { partner, income, better },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const sign = (monthly: number) => {
        k.effect('income', monthly / 30, 365, `Partenariat avec ${k.str('partner')} (+${money(monthly)} par mois)`);
        k.energy(techPeople(k.s), -20);
        k.debt(p, 5);
      };
      if (choice === 'accept') {
        sign(k.num('income'));
        k.say(`Partenariat signé avec ${k.str('partner')}.`);
      } else if (choice === 'negotiate') {
        if (k.chance(0.5)) {
          sign(k.num('better'));
          k.say(`${k.str('partner')} accepte tes conditions.`);
        } else k.say(`${k.str('partner')} préfère signer avec un autre.`);
      } else k.say(`Tu déclines l’offre de ${k.str('partner')}.`);
    },
  },

  // ——— an investor is interested ———
  {
    id: 'investor',
    tone: 'good',
    severity: 'minor',
    cooldown: 365,
    weight: (s) => {
      if (worldFactor('investors', s.clock.day) < 0.6) return 0;
      if (s.company.offers.some((o) => o.status === 'pending') || s.company.requests.length) return 0;
      const big = liveProducts(s)[0];
      return revenueGrowth(s) > 0.05 || (big?.users ?? 0) >= 30_000 ? 0.4 : 0;
    },
    make(s, ctx) {
      const v = valuation(s, ctx.data);
      if (v < 100_000) return null;
      const fund = ctx.rng.pick(FUNDS);
      const amount = roundMoney(clamp(v * 0.15, 50_000, 50_000_000));
      const preMoney = roundMoney(v * 1.1);
      const stake = amount / (preMoney + amount);
      return {
        title: `${fund} s’intéresse à toi`,
        body: `${fund} suit la croissance de ${s.company.name} et voudrait te rencontrer pour te proposer d’investir.`,
        responses: [
          response('meet', 'Le rencontrer', `Une journée de rendez-vous (énergie −10 pour toi). ${fund} te fera une offre : ${money(amount)} pour environ ${pct(stake)} du capital, à accepter ou non dans Finances.`),
          response('decline', 'Pas maintenant', `Rien ne change ; ${fund} reviendra peut-être.`),
        ],
        fallback: 'decline',
        days: 10,
        data: { fund, amount, preMoney },
      };
    },
    apply(k, choice) {
      if (choice !== 'meet') {
        k.say(`Tu remercies ${k.str('fund')}, mais pas maintenant.`);
        return;
      }
      const f = founderOf(k.s);
      if (f) k.energy([f], -10);
      const offer: FundingOffer = {
        id: k.ctx.id('o'),
        investor: k.str('fund'),
        kind: 'angel',
        amount: k.num('amount'),
        preMoney: k.num('preMoney'),
        rate: null,
        months: null,
        conditions: ['Un siège d’observateur au conseil'],
        expiresDay: k.s.clock.day + 30,
        status: 'pending',
      };
      k.s.company.offers.push(offer);
      k.ctx.notify(`${offer.investor} te propose ${formatMoney(offer.amount)}`, 'money', { tab: 'finances', id: `offer:${offer.id}` });
      k.say(`${offer.investor} te fait une offre de ${money(offer.amount)}, valable un mois.`);
    },
  },

  // ——— an award ———
  {
    id: 'award',
    tone: 'good',
    severity: 'minor',
    cooldown: 365,
    weight: (s) => (liveProducts(s, 3000).some((p) => p.quality >= 55) ? 0.3 : 0),
    make(s, ctx) {
      const p = liveProducts(s, 3000).find((x) => x.quality >= 55);
      if (!p) return null;
      const award = ctx.rng.pick(AWARDS);
      const fee = roundMoney(clamp(monthScale(s, ctx.data) * 0.03, 400, 100_000));
      return {
        title: `${p.name} est nommé aux ${award}`,
        body: `Le jury des ${award} a retenu ${p.name}. La cérémonie a lieu dans quelques jours, il faut présenter ton produit devant le jury.`,
        responses: [
          response('go', `Concourir (${money(fee)})`, `−${money(fee)} et une journée de préparation (énergie −10 pour toi). Une chance sur deux de gagner : réputation +4 et notoriété +10 ; sinon notoriété +3.`, fee, { risky: true }),
          response('skip', 'Ne pas concourir', 'Rien ne change.'),
        ],
        fallback: 'skip',
        days: 5,
        productId: p.id,
        data: { award, fee },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice !== 'go') {
        k.say(`Tu ne vas pas aux ${k.str('award')}.`);
        return;
      }
      k.pay(k.num('fee'), 'marketing');
      const f = founderOf(k.s);
      if (f) k.energy([f], -10);
      if (k.chance(0.5)) {
        k.reputation(4);
        k.awareness(p, 10);
        k.ctx.news({ title: `${p?.name ?? 'Ton produit'} remporte les ${k.str('award')}`, body: `Le jury a salué ${p?.name ?? 'ton produit'}, de ${k.s.company.name}.`, effect: 'Ta réputation et la notoriété du produit montent.', tag: 'company' });
        k.say(`${p?.name ?? 'Ton produit'} remporte le prix.`);
      } else {
        k.awareness(p, 3);
        k.say('Pas de prix cette fois, mais on a vu ton produit.');
      }
    },
  },
];

// ——— crashes ———

interface CrashText {
  id: string;
  window: [number, number];
  title: string;
  body: string;
}

const CRASHES: CrashText[] = [
  {
    id: 'crash-2000',
    window: [dateToDay(2000, 4, 14), dateToDay(2000, 6, 30)],
    title: 'La bulle internet éclate',
    body: 'Les valeurs technologiques ont perdu plus d’un tiers en quelques semaines. Les investisseurs ferment le robinet, les annonceurs coupent leurs budgets, et autour de toi des start-up licencient.',
  },
  {
    id: 'crash-2008',
    window: [dateToDay(2008, 9, 16), dateToDay(2008, 11, 30)],
    title: 'La crise financière gagne tout',
    body: 'Une grande banque américaine a fait faillite et les marchés s’effondrent. Les banques ne prêtent plus, les annonceurs réduisent leurs dépenses et les clients se serrent la ceinture.',
  },
  {
    id: 'crash-2022',
    window: [dateToDay(2022, 5, 9), dateToDay(2022, 8, 31)],
    title: 'Les valeurs tech dévissent',
    body: 'Hausse des taux, fin de l’argent facile : les valeurs technologiques chutent, les fonds gèlent leurs investissements et les grandes sociétés du secteur licencient.',
  },
];

function crash(def: CrashText): CrisisDef {
  return {
    id: def.id,
    tone: 'bad',
    severity: 'grave',
    cooldown: 100_000,
    window: def.window,
    weight: (s) => (s.products.some((p) => p.stage !== 'closed') ? 1 : 0),
    make(s, ctx) {
      const M = monthScale(s, ctx.data);
      const ads = s.products.reduce((a, p) => a + (p.stage === 'live' ? p.marketing : 0), 0);
      const staff = employees(s).filter((p) => p.salary > 0);
      const payCut = Math.round(staff.reduce((a, p) => a + p.salary, 0) * 0.1);
      const attack = roundMoney(clamp(M * 0.25, 2000, 3_000_000));
      const responses = [
        response('hold', 'Garder le cap', 'Rien ne change dans tes comptes ; l’équipe s’inquiète : moral −3.'),
        response('cut', 'Réduire la voilure', `Budget de publicité divisé par deux${ads ? ` (environ ${money(ads / 2)} économisés par mois)` : ''}. Moral −6 pour l’équipe, nouveaux utilisateurs −15 % pendant trois mois.`, 0, { lasting: 90 }),
        response('attack', `Profiter de la crise pour avancer (${money(attack)})`, `−${money(attack)} de publicité pendant que tes concurrents se terrent : nouveaux utilisateurs +35 % pendant quatre mois, notoriété +6.`, attack, { lasting: 120 }),
      ];
      if (staff.length >= 3) responses.push(response('paycut', 'Baisser les salaires de 10 %', `Masse salariale −${money(payCut)} par mois. Moral −15 pour chacun : certains pourraient partir.`));
      return {
        title: def.title,
        body: `${def.body} Comment ${s.company.name} traverse-t-elle la tempête ?`,
        responses,
        fallback: 'hold',
        days: 5,
        productId: liveProducts(s)[0]?.id,
        data: { attack },
      };
    },
    apply(k, choice) {
      const live = liveProducts(k.s);
      const p = k.product;
      if (choice === 'cut') {
        for (const x of live) x.marketing = Math.round(x.marketing / 2);
        k.morale(employees(k.s), -6);
        for (const x of live) k.effect('acquisition', -0.15, 90, `Nouveaux utilisateurs −15 % sur ${x.name} (moins de publicité)`, x);
        k.say('Tu réduis la voilure : moins de dépenses, moins de croissance.');
      } else if (choice === 'attack') {
        k.pay(k.num('attack'), 'marketing');
        k.effect('acquisition', 0.35, 120, `Nouveaux utilisateurs +35 % sur ${p?.name ?? 'ton produit'} (offensive pendant la crise)`);
        k.awareness(p, 6);
        k.say('Tu avances pendant que les autres reculent.');
      } else if (choice === 'paycut') {
        for (const x of employees(k.s)) x.salary = Math.round((x.salary * 0.9) / 10) * 10;
        k.morale(employees(k.s), -15);
        k.say('Les salaires baissent de 10 % : l’équipe encaisse mal.');
      } else {
        k.morale(employees(k.s), -3);
        k.say('Tu gardes le cap.');
      }
    },
  };
}

export const CRASH_CRISES: CrisisDef[] = CRASHES.map(crash);
