// Pace of a card: « Normal » or « Au plus vite » (stored as 'careful' | 'fast'). Going fast cuts the time a card takes,
// but leaves bugs and technical debt that slow everything after and cause outages: it never pays by itself. It pays when
// the date matters: a competitor prepares the same feature (a race) and ships it on a given day; whoever ships first
// wins users from the other. Whether going fast makes the difference depends on the queue in front of the card and on
// who works on the board, so the board shows both delivery dates, the race's date and what speed costs.
import type { Ctx } from '../../core/ctx';
import type { BoardCard, BoardIdea, GameData, GameState, Person, Product, Race, Skill } from '../../core/types';
import { formatNumber } from '../../core/util';
import { boardCards, cardMode, cardWork, competentSkills, remainingOf } from './board';
import { BUG_RATE, DEBT_RATE, debtSlowdown, FAST_BUGS, FAST_SPEED } from './work';
import { debtMul } from './crafts';
import { addAwareness } from './ops';
import { featureDef } from './rules';
import { founderLoad } from '../team/load';
import { leadEffect, orgShare } from '../team/org';

// ——— tuning ———


/** shipping first: users won (share of the product's users, plus a flat part) and notoriety */
export const RACE_WIN_USERS = 0.04;
export const RACE_WIN_FLAT = 150;
export const RACE_WIN_AWARENESS = 6;
/** shipping after the competitor a card that was on the board: share of the users who leave for it (an idea left
 *  aside costs nothing) */
export const RACE_LOSS_USERS = 0.012;
/** a delivery date estimated within this share of the days left is safe; beyond, a sick day or an outage can lose the
 *  race, so a careful lead goes fast (if the debt allows) */
export const RACE_MARGIN = 0.75;
/** above this debt, nobody sensible adds more by going fast */
export const DEBT_LIMIT = 60;
/** a work day has 9 hours; 5 work days a week */
const HOURS = 9;

export const PACE_NAME = { careful: 'normal', fast: 'au plus vite' } as const;


// ——— delivery dates ———

function stackSpeed(data: GameData, p: Product): number {
  return Object.values(p.stack).reduce((m, id) => m * (data.techs.find((t) => t.id === id)?.devSpeed ?? 1), 1);
}

/** points a day a person brings to the board of a product, by skill (an estimate: a person in shape) */
function personRates(s: GameState, data: GameData, x: Person, p: Product): Partial<Record<Skill, number>> {
  const share = x.founder ? founderLoad(s).production : 1 - orgShare(s, x);
  const k = share * leadEffect(s, x).speed * HOURS * (x.energy < 50 ? 0.5 + x.energy / 100 : 1);
  const skills = competentSkills(x).filter((sk) => sk === 'dev' || sk === 'design');
  if (!skills.length) return {};
  const out: Partial<Record<Skill, number>> = {};
  for (const sk of skills) {
    let r = (x.skills[sk] / 5) * k / skills.length;
    if (sk === 'dev') {
      const m = 0.65 * (x.tech[p.stack.lang] ?? 0) + 0.35 * (x.tech[p.stack.db] ?? 0);
      r *= (0.45 + 0.55 * Math.min(1, m / 6)) * stackSpeed(data, p);
    }
    out[sk] = r;
  }
  return out;
}

/** work points a day the board of a product gets, by skill: the people on the board and those put on one of its cards */
export function boardRates(s: GameState, data: GameData, p: Product): Partial<Record<Skill, number>> {
  const out: Partial<Record<Skill, number>> = {};
  for (const x of s.people) {
    const t = x.task;
    if (!t || x.hiredDay > s.clock.day || !('productId' in t) || t.productId !== p.id) continue;
    if (t.kind !== 'board' && t.kind !== 'card' && t.kind !== 'feature') continue;
    for (const [k, v] of Object.entries(personRates(s, data, x, p))) out[k as Skill] = (out[k as Skill] ?? 0) + (v ?? 0);
  }
  return out;
}

const hasPace = (c: Pick<BoardCard, 'kind'>) => c.kind === 'feature' || c.kind === 'improve' || c.kind === 'perf';

/** calendar days until a card is done at a pace (the cards in front of it are done first), null when nobody works on
 *  the board. Work days are turned into calendar days (5 out of 7). */
export function cardEta(s: GameState, data: GameData, p: Product, card: BoardCard, mode?: 'careful' | 'fast'): number | null {
  const rates = boardRates(s, data, p);
  const all = Object.values(rates).reduce((a, v) => a + (v ?? 0), 0);
  if (all <= 0) return null;
  const slow = debtSlowdown(p);
  const cum: Partial<Record<Skill, number>> = {};
  for (const c of boardCards(p)) {
    const m = c.id === card.id && mode ? mode : cardMode(p, c);
    const speed = (hasPace(c) && m === 'fast' ? FAST_SPEED : 1) * slow;
    for (const [k, v] of Object.entries(remainingOf(cardWork(p, c)))) cum[k as Skill] = (cum[k as Skill] ?? 0) + (v ?? 0) / speed;
    if (c.id === card.id) break;
  }
  const need = Object.keys(remainingOf(cardWork(p, card))) as Skill[];
  if (!need.length) return 0;
  let days = 0;
  for (const k of need) {
    // a skill nobody on the board has: the others help at half speed
    const r = (rates[k] ?? 0) > 0 ? rates[k]! : all * 0.5;
    days = Math.max(days, (cum[k] ?? 0) / r);
  }
  return Math.max(1, Math.ceil((days * 7) / 5));
}

// ——— the choice ———

export interface PaceView {
  /** calendar days to deliver at each pace (null: nobody on the board) */
  normal: number | null;
  fast: number | null;
  /** the race, with the days left before the competitor ships */
  race?: Race & { left: number };
  /** what going fast adds over the normal pace, for the work left: debt points, bugs */
  debt: number;
  bugs: number;
  /** what a careful lead would choose, and why (French) */
  pick: 'careful' | 'fast';
  why: string;
}

/** the two paces of a card side by side, and the sensible choice; null for cards without a pace */
export function paceView(s: GameState, data: GameData, p: Product, c: BoardCard): PaceView | null {
  if (!hasPace(c)) return null;
  const normal = cardEta(s, data, p, c, 'careful');
  const fast = cardEta(s, data, p, c, 'fast');
  const left = Object.values(remainingOf(cardWork(p, c))).reduce((a, v) => a + (v ?? 0), 0);
  const people = s.people.filter((x) => x.task && 'productId' in x.task && x.task.productId === p.id && x.task.kind === 'board');
  const dm = people.length ? people.reduce((a, x) => a + debtMul(x), 0) / people.length : 1.2;
  const debt = left * (DEBT_RATE.fast - DEBT_RATE.careful) * dm;
  const bugs = left * BUG_RATE * (FAST_BUGS - 1) * (1 + p.debt / 60);
  const race = c.race && c.race.day > s.clock.day ? { ...c.race, left: c.race.day - s.clock.day } : undefined;
  let pick: 'careful' | 'fast' = 'careful';
  let why: string;
  if (!race) why = 'Rien ne presse : au rythme normal, le code reste propre.';
  else if (normal === null) why = `Personne ne travaille sur le tableau : ${race.rival} sortira la sienne avant.`;
  else if (normal <= race.left * RACE_MARGIN) why = `Au rythme normal, tu sors avant ${race.rival} avec de la marge, sans abîmer le code.`;
  else if (fast !== null && fast <= race.left && p.debt < DEBT_LIMIT) {
    pick = 'fast';
    why = normal <= race.left
      ? `Ça se jouerait à quelques jours au rythme normal : au plus vite, tu prends de l’avance sur ${race.rival}, et la dette se rembourse plus tard.`
      : `Seul moyen de sortir avant ${race.rival} : la dette se rembourse plus tard.`;
  } else if (fast !== null && fast <= race.left) why = `Tu pourrais passer avant ${race.rival}, mais la dette est déjà trop lourde pour forcer.`;
  else if (normal <= race.left) why = `Ça se jouera à quelques jours contre ${race.rival}, et la dette est trop lourde pour forcer.`;
  else why = `Même au plus vite, ${race.rival} sortira la sienne avant : monte la carte en tête ou garde un code propre.`;
  return { normal, fast, race, debt, bugs, pick, why };
}

/** the pace a careful lead picks for a card (normal, unless only going fast wins a race) */
export function pickPace(s: GameState, data: GameData, p: Product, c: BoardCard): 'careful' | 'fast' {
  return paceView(s, data, p, c)?.pick ?? 'careful';
}

/** sets the pace a careful lead would pick on the race cards of a board (unstarted, or started at a normal pace);
 *  returns the decisions in French */
export function steerPaces(s: GameState, data: GameData, p: Product, onlyBy?: BoardCard['by']): string[] {
  const out: string[] = [];
  for (const c of boardCards(p)) {
    if (!c.race || (onlyBy && c.by !== onlyBy)) continue;
    const want = pickPace(s, data, p, c);
    const now = cardMode(p, c);
    if (!now || now === want) continue;
    setPace(p, c, want);
    const name = c.featureId ? featureDef(data, p, c.featureId)?.name ?? c.featureId : '';
    out.push(want === 'fast' ? `passe « ${name} » au plus vite pour sortir avant ${c.race.rival}` : `repasse « ${name} » au rythme normal`);
  }
  return out;
}

/** changes a card's pace */
export function setPace(p: Product, c: BoardCard, mode: 'careful' | 'fast'): void {
  if (c.kind === 'feature') {
    const f = p.features.find((x) => x.id === c.featureId);
    if (f) f.mode = mode;
  } else c.mode = mode;
}

// ——— races ———

function rivalOf(s: GameState, p: Product, name: string) {
  return s.competitors.find((x) => x.alive && x.typeId === p.typeId && x.name === name);
}

/** a feature in a race went live: first, the product wins users from the competitor; else nothing more */
export function raceFinished(s: GameState, ctx: Ctx, p: Product, featureId: string): void {
  const c = p.board?.cards.find((x) => x.kind === 'feature' && x.featureId === featureId && x.race);
  if (!c?.race) return;
  const race = c.race;
  c.race = undefined;
  if (s.clock.day >= race.day || p.stage !== 'live') return;
  const gain = Math.round(p.users * RACE_WIN_USERS + RACE_WIN_FLAT);
  p.users += gain;
  addAwareness(p, RACE_WIN_AWARENESS);
  const rival = rivalOf(s, p, race.rival);
  if (rival) rival.users = Math.max(0, Math.round(rival.users - gain / 2));
  const name = featureDef(ctx.data, p, featureId)?.name ?? featureId;
  ctx.notify(`Tu sors « ${name} » avant ${race.rival} : ${formatNumber(gain)} utilisateurs de plus et de la notoriété pour ${p.name}.`, 'product', { tab: 'produits', id: `${p.id}:board` });
  ctx.log(`${p.name} : « ${name} » sort avant ${race.rival}, +${formatNumber(gain)} utilisateurs`, 'product');
}

/** every day: the competitors ship their version of the features in a race the player has not finished */
export function racesDay(s: GameState, ctx: Ctx, p: Product): void {
  const b = p.board;
  if (!b || p.stage !== 'live') return;
  const due = (r?: Race) => !!r && s.clock.day >= r.day;
  const lose = (race: Race, featureId: string | undefined, share: number) => {
    const lost = Math.round(p.users * share);
    p.users = Math.max(0, p.users - lost);
    const rival = rivalOf(s, p, race.rival);
    if (rival) rival.users += lost;
    const name = featureId ? featureDef(ctx.data, p, featureId)?.name ?? featureId : '';
    ctx.notify(`${race.rival} sort « ${name} » avant toi : ${formatNumber(lost)} utilisateurs de ${p.name} partent chez lui.`, 'product', { tab: 'produits', id: `${p.id}:board` });
    ctx.log(`${race.rival} sort « ${name} » avant ${p.name}, ${formatNumber(lost)} utilisateurs perdus`, 'product');
  };
  for (const c of b.cards) {
    if (!due(c.race)) continue;
    const race = c.race!;
    c.race = undefined;
    lose(race, c.featureId, RACE_LOSS_USERS);
  }
  for (const i of b.ideas as BoardIdea[]) {
    if (!due(i.race)) continue;
    const race = i.race!;
    i.race = undefined;
    // an idea left aside: the competitor has it first, nothing more (the users who wanted it were never promised it)
    const name = i.featureId ? featureDef(ctx.data, p, i.featureId)?.name ?? i.featureId : '';
    ctx.log(`${race.rival} sort « ${name} », une idée que ${p.name} n’a pas reprise`, 'product');
  }
}

/** « dans 12 jours », « aujourd’hui » */
export function inDaysText(days: number): string {
  if (days <= 0) return 'aujourd’hui';
  if (days === 1) return 'demain';
  if (days < 14) return `dans ${days} jours`;
  if (days < 60) return `dans ${Math.round(days / 7)} semaines`;
  return `dans ${Math.round(days / 30)} mois`;
}
