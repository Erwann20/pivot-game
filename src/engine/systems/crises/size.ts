// Crises of the big companies (ambition system): the competition authority past a dominant market share, class
// actions against a product used by millions, and the investors' pressure (board or stock market) that asks for money
// or cuts. Their weight grows with the exposure of the stage (index.ts, sizeWeight); lobbying calms the regulators.
import type { GameState } from '../../core/types';
import { clamp, formatDay } from '../../core/util';
import { founderShare, monthlyRevenue } from '../finance/selectors';
import { antitrustRisk, endgameOf } from '../ambition/pressure';
import { lobbyFactor } from '../ambition/perks';
import { atLeast } from '../ambition/stages';
import { DIVIDEND_TAX, spareCash } from '../ambition/payouts';
import { employees, liveProducts, money, monthScale, pct, response, roundMoney, users, type CrisisDef } from './rules';

const AUTHORITIES = ['l’Autorité de la concurrence', 'la Commission européenne'];
const LAW_FIRMS = ['le cabinet Moreau & Associés', 'l’association Consommateurs unis', 'un collectif d’utilisateurs'];
const ACTIVISTS = ['Corsaire Capital', 'Halberd Partners', 'Fonds Vigie'];

/** years acquisitions stay frozen after an antitrust decision */
const FREEZE_DAYS = 730;

function freeze(s: GameState, days = FREEZE_DAYS): number {
  const e = endgameOf(s.ambition!);
  e.antitrustUntil = Math.max(e.antitrustUntil ?? 0, s.clock.day + days);
  return e.antitrustUntil;
}

export const SIZE_CRISES: CrisisDef[] = [
  // ——— the competition authority looks at a dominant market ———
  {
    id: 'antitrust',
    tone: 'bad',
    severity: 'grave',
    cooldown: 720,
    weight: (s) => {
      if (!s.ambition || !atLeast(s.ambition, 'scaleup')) return 0;
      if ((s.ambition.endgame?.antitrustUntil ?? -1) > s.clock.day) return 0;
      const risk = antitrustRisk(s);
      return risk ? (risk.share - 0.4) * 4 : 0;
    },
    make(s, ctx) {
      const risk = antitrustRisk(s);
      if (!risk) return null;
      const p = liveProducts(s).find((x) => x.typeId === risk.typeId);
      if (!p) return null;
      const type = ctx.data.productTypes.find((t) => t.id === risk.typeId);
      const who = ctx.rng.pick(AUTHORITIES);
      const annual = monthlyRevenue(s) * 12;
      const lobby = lobbyFactor(s);
      const fine = roundMoney(Math.max(100_000, annual * 0.06 * lobby.fine));
      const lawyers = roundMoney(clamp(monthScale(s, ctx.data) * 0.05, 20_000, 2_000_000));
      const lose = clamp(0.5 * (lobby.weight < 1 ? 0.7 : 1), 0.2, 0.6);
      const divest = Math.round(p.users * 0.15);
      const proceeds = roundMoney(Math.max(50_000, (p.monthRevenue ?? 0) * 0.15 * 24));
      const until = formatDay(s.clock.day + FREEZE_DAYS);
      return {
        title: `${who.charAt(0).toUpperCase()}${who.slice(1)} enquête sur ${s.company.name}`,
        body: `Avec ${pct(risk.share)} du marché « ${type?.name ?? risk.typeId} », ${s.company.name} est soupçonnée d’abuser de sa position dominante. ${who.charAt(0).toUpperCase()}${who.slice(1)} ouvre une enquête.`,
        responses: [
          response('commit', 'Prendre des engagements', `Pas d’amende. Tu freines ta conquête : nouveaux utilisateurs de ${p.name} −30 % pendant un an, et aucun rachat jusqu’au ${until}.`, 0, { lasting: 365 }),
          response('divest', `Céder une partie de ${p.name}`, `Environ ${users(divest)} membres passent chez un concurrent ; la cession rapporte ${money(proceeds)}. L’enquête est close.`),
          response('fight', 'Contester', `Avocats : ${money(lawyers)} par mois pendant six mois. ${pct(lose)} de risque d’être condamné : ${money(fine)} d’amende et aucun rachat pendant deux ans.`, 0, { risky: true, lasting: 180 }),
        ],
        fallback: response('none', 'Laisser l’enquête suivre son cours', `Condamnation : ${money(Math.round(fine * 1.3))} d’amende, réputation −4 et aucun rachat pendant deux ans.`),
        days: 14,
        productId: p.id,
        data: { fine, lawyers, lose, divest, proceeds, who },
      };
    },
    apply(k, choice) {
      const p = k.product;
      const name = p?.name ?? 'ton produit';
      if (choice === 'commit') {
        k.effect('acquisition', -0.3, 365, `Nouveaux utilisateurs −30 % sur ${name} (engagements pris)`);
        freeze(k.s);
        k.say('Tu prends des engagements : l’enquête est close, ta croissance ralentit.');
      } else if (choice === 'divest') {
        const n = Math.min(p?.users ?? 0, k.num('divest'));
        k.users(p, -n);
        const rival = k.s.competitors.filter((c) => c.alive && c.typeId === p?.typeId && !k.s.ambition?.subsidiaries.some((x) => x.competitorId === c.id)).sort((a, b) => b.users - a.users)[0];
        if (rival) {
          rival.users += n;
          rival.lastMove = `reprend des membres de ${name}`;
          rival.lastMoveDay = k.s.clock.day;
        }
        k.earn(k.num('proceeds'));
        k.say(`Une partie de ${name} est cédée${rival ? ` à ${rival.name}` : ''} : l’enquête est close.`);
      } else if (choice === 'fight') {
        k.effect('cost', k.num('lawyers') / 30, 180, 'Avocats face à l’autorité de la concurrence');
        k.later(180, 'verdict', 'L’autorité rend sa décision');
        k.say('Tes avocats contestent les accusations.');
      } else {
        k.pay(Math.round(k.num('fine') * 1.3));
        k.reputation(-4);
        freeze(k.s);
        k.ctx.news({ title: `${k.s.company.name} condamnée pour abus de position dominante`, body: `Amende de ${money(Math.round(k.num('fine') * 1.3))}.`, effect: 'Ta réputation en souffre et tes rachats sont gelés deux ans.', tag: 'company' });
        k.say('Condamnation par défaut.');
      }
    },
    later(k) {
      if (k.chance(k.num('lose'))) {
        k.pay(k.num('fine'));
        k.reputation(-3);
        freeze(k.s);
        k.ctx.news({ title: `${k.s.company.name} condamnée pour abus de position dominante`, body: `Amende de ${money(k.num('fine'))}.`, effect: 'Tes rachats sont gelés deux ans.', tag: 'company' });
        k.say(`Condamnation : ${money(k.num('fine'))} d’amende, rachats gelés deux ans.`);
      } else {
        k.reputation(2);
        k.say('L’autorité classe l’affaire.');
      }
      k.ctx.notify('L’autorité de la concurrence a rendu sa décision', 'world', { tab: 'actus', id: `crise:${k.c.id}` });
    },
  },

  // ——— a class action against a product used by millions ———
  {
    id: 'class-action',
    tone: 'bad',
    severity: 'minor',
    cooldown: 540,
    weight: (s) => {
      if (!s.ambition || !atLeast(s.ambition, 'group')) return 0;
      const p = liveProducts(s, 1_000_000)[0];
      if (!p) return 0;
      const sat = p.ops?.satisfaction ?? 60;
      return 0.25 + (sat < 55 ? 0.5 : 0) + (p.bugs > 30 ? 0.3 : 0);
    },
    make(s, ctx) {
      const p = liveProducts(s, 1_000_000)[0];
      if (!p) return null;
      const firm = ctx.rng.pick(LAW_FIRMS);
      const M = monthScale(s, ctx.data);
      const claim = roundMoney(clamp(M * 1.2 * lobbyFactor(s).fine, 200_000, 200_000_000));
      const settle = roundMoney(claim * 0.4);
      const lawyers = roundMoney(clamp(M * 0.03, 10_000, 1_000_000));
      return {
        title: `Action collective contre ${p.name}`,
        body: `${firm.charAt(0).toUpperCase()}${firm.slice(1)} réunit des milliers de membres de ${p.name} : pannes, frais cachés, promesses non tenues. Ils réclament ${money(claim)}.`,
        responses: [
          response('settle', `Transiger (${money(settle)})`, `−${money(settle)}, réputation −1, l’affaire est close.`, settle),
          response('credit', 'Offrir des mois gratuits', `Revenus de ${p.name} −15 % pendant trois mois, satisfaction +5. L’affaire est close.`, 0, { lasting: 90 }),
          response('fight', 'Plaider', `Avocats : ${money(lawyers)} par mois pendant quatre mois. 45 % de risque de perdre : ${money(claim)} et réputation −4.`, 0, { risky: true, lasting: 120 }),
        ],
        fallback: response('none', 'Ignorer la plainte', `Le tribunal tranche sans toi : ${money(claim)} et réputation −4.`),
        days: 12,
        productId: p.id,
        data: { claim, settle, lawyers, firm },
      };
    },
    apply(k, choice) {
      const p = k.product;
      if (choice === 'settle') {
        k.pay(k.num('settle'));
        k.reputation(-1);
        k.say('Un accord est signé.');
      } else if (choice === 'credit') {
        k.effect('revenueCut', 0.15, 90, `Revenus de ${p?.name ?? 'ton produit'} −15 % (mois offerts)`);
        k.satisfaction(p, 5);
        k.say('Les plaignants acceptent des mois gratuits.');
      } else if (choice === 'fight') {
        k.effect('cost', k.num('lawyers') / 30, 120, 'Avocats face à l’action collective');
        k.later(120, 'verdict', 'Le tribunal rend son jugement');
        k.say('Tes avocats plaident.');
      } else {
        k.pay(k.num('claim'));
        k.reputation(-4);
        k.say(`Condamnation : ${money(k.num('claim'))}.`);
      }
    },
    later(k) {
      if (k.chance(0.45)) {
        k.pay(k.num('claim'));
        k.reputation(-4);
        k.say(`Le tribunal donne raison aux plaignants : ${money(k.num('claim'))}.`);
      } else k.say('Les plaignants sont déboutés.');
      k.ctx.notify('Jugement de l’action collective', 'world', { tab: 'actus', id: `crise:${k.c.id}` });
    },
  },

  // ——— the investors want money back, or cuts ———
  {
    id: 'activist',
    tone: 'bad',
    severity: 'minor',
    cooldown: 365,
    weight: (s) => {
      const a = s.ambition;
      if (!a || (!a.board && a.ipo?.status !== 'listed')) return 0;
      return a.pressure >= 0.35 ? (a.pressure - 0.3) * 3 : 0;
    },
    make(s, ctx) {
      const a = s.ambition;
      if (!a) return null;
      const listed = a.ipo?.status === 'listed';
      const who = listed ? ctx.rng.pick(ACTIVISTS) : 'Ton conseil';
      const spare = spareCash(s, ctx.data);
      const amount = roundMoney(Math.min(spare, Math.max(monthScale(s, ctx.data) * 2, s.company.cash * 0.15)));
      const net = Math.round(amount * founderShare(s) * (1 - DIVIDEND_TAX));
      const responses = [
        response('cuts', 'Un plan d’économies', `Marketing de tes produits divisé par deux, moral −12 pour l’équipe. ${listed ? 'L’action reprend 5 %' : 'Confiance du conseil +12'}.`),
        response('resist', 'Tenir bon', listed ? 'L’action recule de 8 % et la presse parle de bras de fer.' : 'Confiance du conseil −15.'),
      ];
      if (amount >= 10_000) responses.unshift(response('payout', `Rendre ${money(amount)} aux actionnaires`, `Un dividende exceptionnel : ${money(net)} pour toi après impôt, le reste aux autres actionnaires. ${listed ? 'L’action prend 4 %' : 'Confiance du conseil +15'}.`, amount));
      return {
        title: listed ? `${who} entre au capital et hausse le ton` : 'Ton conseil s’impatiente',
        body: listed
          ? `Le fonds ${who} a acheté des actions de ${s.company.name} et exige publiquement que tu rendes de l’argent aux actionnaires ou que tu coupes dans les dépenses.`
          : `Les fonds au capital trouvent que ${s.company.name} dépense trop pour ce qu’elle rapporte et demandent des gestes.`,
        responses,
        fallback: 'resist',
        days: 10,
        data: { amount, net, who },
      };
    },
    apply(k, choice) {
      const a = k.s.ambition!;
      const listed = a.ipo?.status === 'listed';
      if (choice === 'payout') {
        const amount = Math.min(k.num('amount'), Math.max(0, k.s.company.cash));
        k.pay(amount, 'dividends');
        k.s.founder.cash += Math.round(amount * founderShare(k.s) * (1 - DIVIDEND_TAX));
        (a.payouts ??= []).unshift({ kind: 'dividend', day: k.s.clock.day, amount: Math.round(amount), founder: Math.round(amount * founderShare(k.s) * (1 - DIVIDEND_TAX)) });
        if (listed && a.ipo) a.ipo.price *= 1.04;
        if (a.board) a.board.confidence = clamp(a.board.confidence + 15, 0, 100);
        k.say('Un dividende exceptionnel calme les actionnaires.');
      } else if (choice === 'cuts') {
        for (const p of k.s.products) p.marketing = Math.round(p.marketing / 2);
        k.morale(employees(k.s), -12);
        if (listed && a.ipo) a.ipo.price *= 1.05;
        if (a.board) a.board.confidence = clamp(a.board.confidence + 12, 0, 100);
        k.say('Un plan d’économies est annoncé.');
      } else {
        if (listed && a.ipo) a.ipo.price *= 0.92;
        if (a.board) a.board.confidence = clamp(a.board.confidence - 15, 0, 100);
        k.say('Tu tiens bon face aux actionnaires.');
      }
    },
  },
];
