// Ambition: what gives the game a course. Growth stages (garage -> tech giant) with visible conditions, what they
// unlock and what they expect; objectives of the moment; the ranking of the tech fortunes; decisions that commit the
// company for years (funds and their board, acquisitions and subsidiaries, foreign countries, stock market, buyouts);
// and the end of the career with its summary. The crises read AmbitionState.stage and .exposure.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type AmbitionCommand, type Command, type CommandResult } from '../../core/commands';
import type { AmbitionState } from '../../core/ambitionTypes';
import type { GameData, GameState } from '../../core/types';
import { formatMoney } from '../../core/util';
import { valuation } from '../finance/selectors';
import { ambitionOf } from './state';
import { companyMetrics, nextStage, OFFICE_STAGE, STAGE_DEFS, stageReady, atLeast } from './stages';
import { objectivesDay } from './objectives';
import { acceptSheet, answerRound, boardMonth, boardPressure, requestRound } from './funds';
import { ipoRefusal, saleRefusal, sellShares, startIpo, stockDay, stockMonth } from './market';
import { buyoutMonth, completeSale, endCareer, exitsDay, giantsMonth, rejectOffer, retire, seekRefusal } from './exits';
import { acquire, acquisitionRefusal, countryRefusal, groupMonth, openCountry, refreshCourse, strategyRefusal, subsidiariesDay, subsidiaryAction, STRATEGY_INFO } from './group';
import { projectDef, projectRefusal, projectsDay, projectsMonth, startProject, stopProject } from './projects';
import { buyBack, buyOutHolder, holderBuyout, payDividend, payoutRefusal, placeCash, placeRefusal, treasuryDay, treasuryMonth, withdrawCash, withdrawRefusal } from './payouts';
import { pressureDay, pressureMonth } from './pressure';

export { ambitionOf, readAmbition } from './state';
export * from './stages';
export * from './objectives';
export * from './rivals';
export * from './funds';
export * from './market';
export * from './exits';
export * from './group';
export * from './expansion';
export * from './projects';
export * from './payouts';
export * from './pressure';
export * from './perks';
export * from './career';

/** reaches every stage whose conditions are met (one at a time, in order) */
function climb(s: GameState, ctx: Ctx, a: AmbitionState): void {
  const m = companyMetrics(s);
  for (let next = nextStage(a.stage); next && stageReady(s, ctx.data, next, m); next = nextStage(a.stage)) {
    a.stage = next;
    a.reached[next] = s.clock.day;
    const def = STAGE_DEFS[next];
    s.founder.reputation = Math.min(100, s.founder.reputation + 3);
    const article = next === 'group' || next === 'giant' ? 'un' : 'une';
    const opens = def.unlocks.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(', ');
    ctx.notify(`Nouvelle étape : ${s.company.name} devient ${article} ${def.name.toLowerCase()}. ${opens}.`, 'world', { tab: 'ambitions' });
    ctx.log(`${s.company.name} passe à l’étape ${def.name}`, 'milestone');
    ctx.news({ title: `${s.company.name} passe un cap`, body: `${def.blurb} ${s.company.name} entre dans l’étape « ${def.name} ».`, effect: def.expectations.join('. ') + '.', tag: 'company' });
  }
}

export const ambitionSystem: System = {
  id: 'ambition',
  start(s) {
    ambitionOf(s);
  },
  day(s, ctx) {
    if (s.status !== 'playing') return;
    const a = ambitionOf(s);
    subsidiariesDay(s, ctx, a);
    climb(s, ctx, a);
    refreshCourse(s, a);
    objectivesDay(s, ctx, a);
    if (a.request && s.clock.day >= a.request.readyDay) answerRound(s, ctx, a);
    for (const t of a.sheets) {
      if (t.status === 'pending' && t.expiresDay < s.clock.day) {
        t.status = 'expired';
        ctx.notify(`L’offre de ${t.fund} a expiré`, 'money', { tab: 'finances', id: 'rounds' });
      }
    }
    stockDay(s, ctx, a);
    a.pressure = boardPressure(s, a);
    exitsDay(s, ctx, a);
    // big company spending, placed money, the pressure of the end of the game
    projectsDay(s, ctx, a);
    treasuryDay(s, ctx, a);
    pressureDay(s, ctx, a);
  },
  month(s, ctx) {
    const a = ambitionOf(s);
    if (s.status === 'over' && !a.end) {
      // the finance system just ended the game (bankruptcy in hard mode)
      endCareer(s, ctx, a, 'bankrupt');
      return;
    }
    if (s.status !== 'playing') return;
    groupMonth(s, ctx, a);
    boardMonth(s, ctx, a);
    stockMonth(s, ctx, a);
    buyoutMonth(s, ctx, a);
    giantsMonth(s, ctx, a);
    projectsMonth(s, ctx, a);
    treasuryMonth(s, ctx, a);
    pressureMonth(s, ctx, a);
  },
};

const AMBITION_TYPES = new Set<string>([
  'finance/requestRound',
  'finance/acceptSheet',
  'finance/rejectSheet',
  'finance/ipo',
  'finance/sellShares',
  'finance/acceptBuyout',
  'finance/rejectBuyout',
  'finance/retire',
  'finance/seekBuyer',
  'finance/acquire',
  'finance/subsidiary',
  'finance/openCountry',
  'finance/closeCountry',
  'finance/setStrategy',
  'finance/startProject',
  'finance/stopProject',
  'finance/payout',
  'finance/buyOutHolder',
  'finance/placeCash',
  'finance/withdrawCash',
]);

export function isAmbitionCommand(cmd: Command): cmd is AmbitionCommand {
  return AMBITION_TYPES.has(cmd.type);
}

/** commands of other systems the stage forbids (offices of a later stage), or null */
export function ambitionGate(s: GameState, data: GameData, cmd: Command): CommandResult | null {
  if (cmd.type === 'team/moveOffice') {
    const need = OFFICE_STAGE[cmd.officeId];
    if (need && !atLeast(s.ambition, need)) {
      const office = data.offices.find((o) => o.id === cmd.officeId);
      return fail(`${office?.name ?? 'Ces locaux'} : ils s’ouvrent à l’étape ${STAGE_DEFS[need].name}.`);
    }
  }
  return null;
}

export function handleAmbitionCommand(s: GameState, ctx: Ctx, cmd: AmbitionCommand): CommandResult {
  const a = ambitionOf(s);
  const data = ctx.data;
  switch (cmd.type) {
    case 'finance/requestRound': {
      const why = requestRound(s, ctx, a, cmd.amount);
      return why ? fail(why) : ok();
    }
    case 'finance/acceptSheet':
    case 'finance/rejectSheet': {
      const t = a.sheets.find((x) => x.id === cmd.sheetId);
      if (!t) return fail('Cette offre n’existe pas.');
      if (t.status !== 'pending' || t.expiresDay < s.clock.day) return fail('Cette offre n’est plus valable.');
      if (cmd.type === 'finance/rejectSheet') {
        t.status = 'rejected';
        ctx.log(`Offre de ${t.fund} refusée`, 'money');
        return ok(t.id);
      }
      acceptSheet(s, ctx, a, t);
      return ok(t.id);
    }
    case 'finance/ipo': {
      const why = ipoRefusal(s, a);
      if (why) return fail(why);
      startIpo(s, ctx, a);
      return ok();
    }
    case 'finance/sellShares': {
      const why = saleRefusal(s, a, cmd.fraction);
      if (why) return fail(why);
      sellShares(s, ctx, a, cmd.fraction);
      return ok();
    }
    case 'finance/acceptBuyout':
    case 'finance/rejectBuyout': {
      const o = a.buyouts.find((x) => x.id === cmd.offerId);
      if (!o) return fail('Cette offre n’existe pas.');
      if (o.status !== 'pending' || o.expiresDay < s.clock.day) return fail('Cette offre n’est plus valable.');
      if (cmd.type === 'finance/rejectBuyout') {
        if (o.forced) return fail('Ton conseil a décidé : tu ne peux pas refuser cette vente.');
        rejectOffer(s, ctx, a, o);
        return ok(o.id);
      }
      completeSale(s, ctx, a, o);
      return ok(o.id);
    }
    case 'finance/retire': {
      if (s.status !== 'sold') return fail('Ta société est toujours à toi : vends-la d’abord pour prendre ta retraite.');
      retire(s, ctx, a);
      return ok();
    }
    case 'finance/seekBuyer': {
      const why = seekRefusal(s, a);
      if (why) return fail(why);
      a.saleSearch = s.clock.day + ctx.rng.int(45, 90);
      ctx.log(`Des banquiers cherchent un acheteur pour ${s.company.name} (valeur estimée ${formatMoney(valuation(s, data))})`, 'money');
      return ok();
    }
    case 'finance/acquire': {
      const c = s.competitors.find((x) => x.id === cmd.competitorId);
      const why = acquisitionRefusal(s, data, a, c, cmd.pay, cmd.mode);
      if (why) return fail(why);
      acquire(s, ctx, a, c!, cmd.pay, cmd.mode);
      return ok(c!.id);
    }
    case 'finance/subsidiary': {
      const sub = a.subsidiaries.find((x) => x.competitorId === cmd.competitorId);
      if (!sub) return fail('Ce n’est pas une de tes filiales.');
      const why = subsidiaryAction(s, ctx, a, sub, cmd.action);
      return why ? fail(why) : ok(sub.competitorId);
    }
    case 'finance/openCountry': {
      const why = countryRefusal(s, data, a, cmd.country);
      if (why) return fail(why);
      openCountry(s, ctx, a, cmd.country);
      return ok(cmd.country);
    }
    case 'finance/closeCountry': {
      const m = a.markets.find((x) => x.country === cmd.country);
      if (!m) return fail('Tu n’es pas présent dans ce pays.');
      a.markets = a.markets.filter((x) => x !== m);
      ctx.log(`${s.company.name} ferme son bureau : ${data.countries.find((c) => c.id === cmd.country)?.name ?? cmd.country}`, 'money');
      return ok(cmd.country);
    }
    case 'finance/setStrategy': {
      const why = strategyRefusal(s, a, cmd.strategy);
      if (why) return fail(why);
      a.strategy = cmd.strategy;
      a.strategyDay = s.clock.day;
      refreshCourse(s, a);
      ctx.log(`Nouveau cap : ${STRATEGY_INFO[cmd.strategy].name}`, 'milestone');
      return ok();
    }
    case 'finance/startProject': {
      const def = projectDef(cmd.projectId);
      const why = projectRefusal(s, data, a, def);
      if (why) return fail(why);
      return ok(startProject(s, ctx, a, def!).id);
    }
    case 'finance/stopProject': {
      const run = (a.projects ?? []).find((r) => r.id === cmd.runId);
      if (!run) return fail('Ce projet n’existe pas.');
      const why = stopProject(s, ctx, run);
      return why ? fail(why) : ok(run.id);
    }
    case 'finance/buyOutHolder': {
      const q = holderBuyout(s, data, a, cmd.holderId, cmd.fraction);
      if (q.refusal) return fail(q.refusal);
      buyOutHolder(s, ctx, a, cmd.holderId, cmd.fraction);
      return ok(cmd.holderId);
    }
    case 'finance/payout': {
      const amount = Math.round(cmd.amount);
      const why = payoutRefusal(s, data, a, cmd.kind, amount);
      if (why) return fail(why);
      if (cmd.kind === 'dividend') payDividend(s, ctx, a, amount);
      else buyBack(s, ctx, a, amount);
      return ok();
    }
    case 'finance/placeCash': {
      const amount = Math.round(cmd.amount);
      const why = placeRefusal(s, data, a, amount);
      if (why) return fail(why);
      placeCash(s, ctx, a, amount);
      return ok();
    }
    case 'finance/withdrawCash': {
      const amount = Math.round(cmd.amount);
      const why = withdrawRefusal(a, amount);
      if (why) return fail(why);
      withdrawCash(s, ctx, a, amount);
      return ok();
    }
  }
}
