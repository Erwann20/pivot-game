// Crises: the life of the game. Situations that push the player to react (outages, leaks, lawsuits, rivals that move,
// crashes...) and good surprises, each with two to four answers whose cost, risk and lasting effects are announced on
// the card. A grave crisis stops the clock (the interface shows its card); a minor one is a notice, its answer waits in
// the « Crises » screen. Without an answer, the fallback applies at the deadline. The journal keeps what each decision
// gave. Rules and toolkit in rules.ts, catalogue in company.ts, rivals.ts and good.ts.
import type { Ctx, System } from '../../core/ctx';
import { fail, ok, type CommandResult, type CrisisCommand } from '../../core/commands';
import type { Crisis, CrisisResponse } from '../../core/crisisTypes';
import type { GameData, GameState } from '../../core/types';
import { formatMoney } from '../../core/util';
import { COMPANY_CRISES } from './company';
import { CRASH_CRISES, GOOD_SURPRISES } from './good';
import { FIRST_HIRE, GARAGE_MOMENTS, maybeMoment } from './garage';
import { RIVAL_CRISES } from './rivals';
import {
  crisisById, crisesOf, crisisDay, crisisPace, effectsDay, effectsHour, EVENT_GAP, GRACE_DAYS, JOURNAL_MAX, LAST_EVENT, makeKit, MAX_OPEN, openCrises, shortRunway, sizeExposure, type CrisisDef,
} from './rules';
import { SIZE_CRISES } from './size';
import { lobbyFactor, patentShield } from '../ambition/perks';

export const CRISES: CrisisDef[] = [...COMPANY_CRISES, ...RIVAL_CRISES, ...GOOD_SURPRISES, ...CRASH_CRISES, ...GARAGE_MOMENTS, FIRST_HIRE, ...SIZE_CRISES];

const BY_ID = new Map(CRISES.map((d) => [d.id, d]));

export function crisisDef(id: string): CrisisDef | undefined {
  return BY_ID.get(id);
}

/** hour of the day a crisis may open (the world's events open at 11 h) */
export const CRISIS_HOUR = 14;

export const crisesSystem: System = {
  id: 'crises',
  hour(s, ctx) {
    if (s.status !== 'playing' || !s.crises && !s.products.length) return;
    forgetOldCompany(s);
    effectsHour(s);
    // garage moments (garage.ts) when no crisis came: the first years get a pulse
    if (s.clock.hour === CRISIS_HOUR && !maybeCrisis(s, ctx) && s.products.length) maybeMoment(s, ctx, (def) => openCrisis(s, ctx, def));
  },
  day(s, ctx) {
    if (s.status !== 'playing' || !s.crises) return;
    effectsDay(s, ctx, (c, action) => runLater(s, ctx, c, action));
    expireCrises(s, ctx);
  },
};

// ——— opening ———

/** crises that could open today (random draw: not the dated ones) */
export function eligibleCrises(s: GameState, data: GameData): { def: CrisisDef; weight: number }[] {
  const fired = s.crises?.fired ?? {};
  const out: { def: CrisisDef; weight: number }[] = [];
  for (const def of CRISES) {
    if (def.window || def.moment) continue;
    const last = fired[def.id];
    if (last !== undefined && s.clock.day - last < def.cooldown) continue;
    const weight = def.weight(s, data) * sizeWeight(s, def.id);
    if (weight > 0) out.push({ def, weight });
  }
  return out;
}

/** crises that grow with the size of the company (ambition system): the regulators and the class actions watch the
 *  big ones most (lobbying calms them), the patent trolls aim at the rich (a patent bank deters them), the press and the
 *  incidents follow the size. The good surprises do not. */
const REGULATORS = new Set(['privacy', 'antitrust', 'class-action']);
const SCRUTINY = new Set(['leak', 'outage', 'buzz', 'investigation']);
export function sizeWeight(s: GameState, id: string): number {
  const x = sizeExposure(s);
  if (REGULATORS.has(id)) return x * x * lobbyFactor(s).weight;
  if (id === 'patent') return x * patentShield(s);
  if (SCRUTINY.has(id)) return x;
  return 1;
}

/** first launch of the company's products, or null */
function firstLaunch(s: GameState): number | null {
  let first: number | null = null;
  for (const p of s.products) if (p.launchDay !== null && (first === null || p.launchDay < first)) first = p.launchDay;
  return first;
}

/** once a day: a dated crash in its window, else maybe a crisis drawn among those the state makes possible */
export function maybeCrisis(s: GameState, ctx: Ctx): Crisis | null {
  const day = s.clock.day;
  if (s.event || (s.crises?.flags.calm ?? -1) >= day) return null;
  const open = openCrises(s);
  if (open.length >= MAX_OPEN) return null;
  const graveOpen = open.some((c) => c.severity === 'grave');
  const fired = s.crises?.fired ?? {};
  // dated crashes: the first possible day of their window (no draw: the random sequence of the game stays the same)
  if (!graveOpen) {
    for (const def of CRISES) {
      if (!def.window || fired[def.id] !== undefined || day < def.window[0] || day > def.window[1]) continue;
      if (def.weight(s, ctx.data) > 0) return openCrisis(s, ctx, def);
    }
  }
  if (!crisisDay(s)) return null;
  const pace = crisisPace(s);
  if (pace.tier === 0) return null;
  const launched = firstLaunch(s);
  if (launched === null || day - launched < GRACE_DAYS) return null;
  if (day - (fired.last ?? launched) < pace.gap) return null;
  const lastEvent = s.fired[LAST_EVENT];
  if (lastEvent !== undefined && day - lastEvent < EVENT_GAP) return null;
  if (!ctx.rng.chance(pace.chance)) return null;
  const fragile = shortRunway(s, ctx.data);
  const list = eligibleCrises(s, ctx.data).filter((x) => (!graveOpen || x.def.severity !== 'grave') && (!fragile || x.def.tone === 'good'));
  if (!list.length) return null;
  let r = ctx.rng.next() * list.reduce((a, x) => a + x.weight, 0);
  for (const x of list) {
    r -= x.weight;
    if (r < 0) return openCrisis(s, ctx, x.def);
  }
  return openCrisis(s, ctx, list[list.length - 1].def);
}

/** opens a crisis now (used by maybeCrisis, and by tests); null when it cannot be built */
export function openCrisis(s: GameState, ctx: Ctx, def: CrisisDef): Crisis | null {
  const draft = def.make(s, ctx);
  if (!draft) return null;
  const state = crisesOf(s);
  const severity = draft.severity ?? def.severity;
  if (severity === 'grave' && openCrises(s).some((c) => c.severity === 'grave')) return null;
  const fallback = typeof draft.fallback === 'string' ? draft.responses.find((r) => r.id === draft.fallback) ?? draft.responses[draft.responses.length - 1] : draft.fallback;
  const c: Crisis = {
    id: ctx.id('k'),
    defId: def.id,
    tone: def.tone,
    severity,
    day: s.clock.day,
    deadline: s.clock.day + draft.days,
    title: draft.title,
    body: draft.body,
    responses: draft.responses,
    fallback,
    productId: draft.productId,
    competitorId: draft.competitorId,
    data: draft.data ?? {},
    status: 'open',
    outcome: [],
    tally: { money: 0, users: 0, reputation: 0 },
  };
  state.list.unshift(c);
  trimJournal(s);
  state.fired[def.id] = s.clock.day;
  if (!def.window) {
    state.fired.last = s.clock.day;
    // the world's events wait too: one decision at a time
    s.fired[LAST_EVENT] = s.clock.day;
  }
  if ((severity === 'grave' || def.moment) && s.settings.autoPause && !state.focus) state.focus = c.id;
  const target = { tab: 'actus' as const, id: `crise:${c.id}` };
  ctx.notify(def.tone === 'good' ? `Bonne nouvelle : ${c.title}` : severity === 'grave' ? `Crise : ${c.title}` : c.title, 'world', target, { level: 'act', key: `crisis:${c.id}` });
  return c;
}

function trimJournal(s: GameState): void {
  const state = crisesOf(s);
  let closed = 0;
  state.list = state.list.filter((c) => c.status === 'open' || ++closed <= JOURNAL_MAX || state.effects.some((e) => e.crisisId === c.id));
}

// ——— answers ———

/** applies an answer (or the fallback) and closes the crisis */
export function resolveCrisis(s: GameState, ctx: Ctx, c: Crisis, r: CrisisResponse, expired = false): void {
  const def = crisisDef(c.defId);
  c.status = expired ? 'expired' : 'answered';
  c.choice = r.id;
  c.closedDay = s.clock.day;
  const state = crisesOf(s);
  if (state.focus === c.id) state.focus = null;
  if (expired) c.outcome.push(`Sans réponse de ta part : ${r.label.charAt(0).toLowerCase()}${r.label.slice(1)}.`);
  def?.apply(makeKit(s, ctx, c), r.id);
  ctx.log(`${c.title} : ${r.label.charAt(0).toLowerCase()}${r.label.slice(1)}`, 'world');
}

function runLater(s: GameState, ctx: Ctx, c: Crisis, action: string): void {
  crisisDef(c.defId)?.later?.(makeKit(s, ctx, c), action);
}

/** every evening: the crises whose deadline has come take their fallback */
export function expireCrises(s: GameState, ctx: Ctx): void {
  for (const c of openCrises(s)) {
    if (s.clock.day < c.deadline) continue;
    resolveCrisis(s, ctx, c, c.fallback, true);
    ctx.notify(`Sans réponse, la crise « ${c.title} » s’est réglée toute seule, et pas forcément bien.`, 'world', { tab: 'actus', id: `crise:${c.id}` });
  }
}

/** after a bankruptcy and a new company: what was open for the old one is dropped */
function forgetOldCompany(s: GameState): void {
  const state = s.crises;
  if (!state) return;
  const founded = s.company.foundedDay;
  let changed = false;
  for (const c of state.list) {
    if (c.status !== 'open' || c.day >= founded) continue;
    c.status = 'expired';
    c.closedDay = s.clock.day;
    c.outcome.push('La société a fermé avant toute réponse.');
    changed = true;
  }
  if (!changed && !state.effects.some((e) => e.startDay < founded)) return;
  state.effects = state.effects.filter((e) => e.startDay >= founded);
  if (state.focus && crisisById(s, state.focus)?.status !== 'open') state.focus = null;
}

export function handleCrisisCommand(s: GameState, ctx: Ctx, cmd: CrisisCommand): CommandResult {
  const c = crisisById(s, cmd.crisisId);
  if (!c || c.status !== 'open') return fail('Cette crise est déjà réglée.');
  switch (cmd.type) {
    case 'world/respond': {
      const r = c.responses.find((x) => x.id === cmd.responseId);
      if (!r) return fail('Cette réponse n’existe pas.');
      if (r.cost > 0 && s.company.cash < r.cost) return fail(`Ta trésorerie ne suffit pas : il faut ${formatMoney(r.cost)}.`);
      resolveCrisis(s, ctx, c, r);
      return ok();
    }
    case 'world/crisisLater': {
      const state = crisesOf(s);
      if (state.focus === c.id) state.focus = null;
      return ok();
    }
  }
}

/** true for the commands of this system (routed from the world's prefix) */
export function isCrisisCommand(cmd: { type: string }): cmd is CrisisCommand {
  return cmd.type === 'world/respond' || cmd.type === 'world/crisisLater';
}

export { crisisPace, crisesOf, crisisById, daysLeft, effectsOf, monthScale, openCrises, sizeExposure, type CrisisDef, type Pace } from './rules';
export { leakRisk, outageRisk } from './company';
