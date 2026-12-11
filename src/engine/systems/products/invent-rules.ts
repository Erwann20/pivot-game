// Pure rules of invented features: their cost, their odds, and what the live ones (and the breakthrough innovations)
// change for a product, with diminishing returns per angle and per segment. No state is changed here; the commands,
// the team's ideas and the outcomes are in invent.ts, the research of innovations in innovations.ts.
import type {
  Ambition,
  FeatureDef,
  GameData,
  Id,
  InnovationDef,
  InnovationLab,
  InventedFeature,
  InventionAngle,
  InventionOutcome,
  Product,
  SkillMap,
} from '../../core/types';
import { SKILLS } from '../../core/types';
import { clamp } from '../../core/util';
import { LEVEL_VALUE, productType } from '../market/model';

// ——— tuning ———

export const ANGLES: InventionAngle[] = ['attract', 'retain', 'monetize', 'segment', 'reliability'];
export const AMBITIONS: Ambition[] = ['small', 'medium', 'large'];

/** work of a small invention in 2000, per skill, by angle (1 point = 1 hour of a skill-5 person) */
export const ANGLE_WORK: Record<InventionAngle, Partial<SkillMap>> = {
  attract: { dev: 60, design: 35 },
  retain: { dev: 55, design: 30 },
  monetize: { dev: 50, design: 15, sales: 15 },
  segment: { dev: 70, design: 40 },
  reliability: { dev: 95 },
};
/** work multiplier and effect multiplier of each ambition (a large one is a bit less efficient and riskier, but takes
 *  only one place in the diminishing returns) */
export const AMBITION_WORK: Record<Ambition, number> = { small: 1, medium: 2, large: 3.6 };
export const AMBITION_POWER: Record<Ambition, number> = { small: 1, medium: 1.9, large: 3.2 };
/** odds offset of each ambition */
const AMBITION_RISK: Record<Ambition, number> = { small: 0.08, medium: 0, large: -0.1 };
/** products get more complex with the years: work +4 % a year after 2000 */
export const ERA_WORK = 0.04;
/** each segment aimed at beyond the first adds this share of work */
export const EXTRA_SEGMENT_WORK = 0.15;
/** diminishing returns: the n-th live invention of an angle (on a segment) brings DECAY^(n-1) of the first */
export const DECAY = 0.5;
/** share of the effect each outcome brings */
export const OUTCOME_POWER: Record<InventionOutcome, number> = { flop: 0.1, fair: 0.55, hit: 1 };
/** effect of one power unit: feature level per segment (attract; a segment's level is 0..1 for the whole catalogue),
 *  churn cut, revenue per user, extra reach, quality points and server capacity (reliability) */
export const UNIT = { attract: 0.025, retain: 0.03, monetize: 0.03, segment: 0.03, segmentAttract: 0.012, quality: 1.2, capacity: 0.05 } as const;
/** ceilings of what the invented features alone add (many small inventions never make a breakthrough) */
export const INVENTED_CAPS = { attract: 0.08, churn: 0.1, arpu: 0.12, reach: 0.1, quality: 4, capacity: 0.3 } as const;
/** ceilings of everything inventions and innovations add to a product */
export const CAPS = { attract: 0.4, churn: 0.45, arpu: 1, reach: 1.5, quality: 15, capacity: 0.6 } as const;
/** an innovation the competitors copied keeps this share of its effect for the inventor */
export const COPIED_STRENGTH = 0.6;

// ——— lookups ———

export function inventionOf(p: Product, id: Id): InventedFeature | undefined {
  return p.inventions?.find((x) => x.id === id);
}

/** the content-like definition of an invented feature, so it goes through the same paths as the catalogue's */
export function inventedDef(p: Product, id: Id): FeatureDef | undefined {
  const inv = inventionOf(p, id);
  if (!inv) return undefined;
  return { id: inv.id, name: inv.name, work: inv.work, value: {}, blurb: '' };
}

export function innovationDef(data: GameData, id: Id): InnovationDef | undefined {
  return data.innovations?.find((x) => x.id === id);
}

// ——— cost ———

const round5 = (v: number) => Math.max(5, Math.round(v / 5) * 5);

/** work of an invention: angle, ambition, segments aimed at, year */
export function inventionWork(angle: InventionAngle, ambition: Ambition, segments: number, year: number): Partial<SkillMap> {
  const k = AMBITION_WORK[ambition] * (1 + ERA_WORK * Math.max(0, year - 2000)) * (1 + EXTRA_SEGMENT_WORK * Math.max(0, segments - 1));
  const out: Partial<SkillMap> = {};
  for (const s of SKILLS) if (ANGLE_WORK[angle][s]) out[s] = round5((ANGLE_WORK[angle][s] ?? 0) * k);
  return out;
}

// ——— odds ———

export interface OddsInput {
  /** average skill (0..10) of the people who built it, weighted by their work */
  craft: number;
  /** management (0..10) of whoever leads the board: the product manager, else the founder */
  management: number;
  /** founder's reputation 0..100 */
  reputation: number;
  ambition: Ambition;
  fast: boolean;
  /** users asked for it */
  demand: boolean;
}

export interface Odds {
  hit: number;
  fair: number;
  flop: number;
}

/** chances of each outcome: skills of the team on the card, the lead, the demand; big and rushed ideas are riskier */
export function outcomeOdds(i: OddsInput): Odds {
  const z = 0.06 * (i.craft - 5) + 0.03 * (i.management - 4) + 0.002 * (i.reputation - 30) + (i.demand ? 0.08 : 0) + AMBITION_RISK[i.ambition] + (i.fast ? -0.06 : 0);
  const hit = clamp(0.3 + z, 0.05, 0.8);
  const flop = clamp(0.25 - 0.8 * z, 0.04, 0.6);
  return { hit, flop, fair: Math.max(0, 1 - hit - flop) };
}

/** the outcome of a roll drawn at conception: a better team turns the same roll into a better outcome */
export function outcomeOf(roll: number, odds: Odds): InventionOutcome {
  if (roll < odds.hit) return 'hit';
  if (roll >= 1 - odds.flop) return 'flop';
  return 'fair';
}

/** average skill of the people who built an invention so far (5 when nobody yet) */
export function craftOf(inv: InventedFeature): number {
  return inv.craft && inv.craft.pts > 0 ? inv.craft.skill / inv.craft.pts : 5;
}

// ——— effects on the product ———

export interface ProductEffects {
  /** extra feature level per segment */
  attract: Record<Id, number>;
  /** extra potential users reached (0.3 = +30 %) */
  reach: number;
  /** churn cut 0..1 */
  churn: number;
  /** revenue per user bonus */
  arpu: number;
  /** quality target points */
  quality: number;
  /** server capacity multiplier (reliability work, heavier innovations) */
  capacity: number;
}

export const NO_EFFECTS: ProductEffects = { attract: {}, reach: 0, churn: 0, arpu: 0, quality: 0, capacity: 1 };

/** the invention is live in the product */
export function inventionLive(p: Product, inv: InventedFeature): boolean {
  return p.features.some((f) => f.id === inv.id && f.status === 'live');
}

/** strength of a live innovation feature: what it was worth when it went live, less once the competitors copy the
 *  player's own invention */
export function innovationStrength(inv: InventedFeature, lab?: InnovationLab): number {
  const base = inv.strength ?? 1;
  const st = inv.innovationId ? lab?.states[inv.innovationId] : undefined;
  if (inv.research && st?.copied) return Math.min(base, COPIED_STRENGTH);
  return base;
}

/** what the live inventions and innovations of a product add: invented features fall under diminishing returns per
 *  angle (and per segment for the attract and segment angles), in the order they went live */
export function inventionEffects(data: GameData, p: Product, lab?: InnovationLab): ProductEffects {
  const list = (p.inventions ?? []).filter((inv) => inventionLive(p, inv));
  if (!list.length) return NO_EFFECTS;
  list.sort((a, z) => (a.liveDay ?? 0) - (z.liveDay ?? 0) || a.day - z.day);
  const segs = productType(data, p.typeId)?.segments.map((x) => x.id) ?? [];
  // invented features (capped on their own), then the innovations on top
  const out: ProductEffects = { attract: {}, reach: 0, churn: 0, arpu: 0, quality: 0, capacity: 1 };
  const big: ProductEffects = { attract: {}, reach: 0, churn: 0, arpu: 0, quality: 0, capacity: 1 };
  let load = 1;
  let capacity = 0;
  const ranks = new Map<string, number>();
  const rank = (key: string) => {
    const n = (ranks.get(key) ?? 0) + 1;
    ranks.set(key, n);
    return DECAY ** (n - 1);
  };
  const addAttract = (seg: Id, v: number) => (out.attract[seg] = (out.attract[seg] ?? 0) + v);
  for (const inv of list) {
    const level = LEVEL_VALUE[p.features.find((f) => f.id === inv.id)?.level ?? 1] ?? 1;
    if (inv.innovationId) {
      const def = innovationDef(data, inv.innovationId);
      if (!def) continue;
      const k = innovationStrength(inv, lab) * level;
      const e = def.effect;
      if (e.attract) for (const seg of segs) big.attract[seg] = (big.attract[seg] ?? 0) + e.attract * k;
      big.reach += (e.reach ?? 0) * k;
      big.churn += (e.churn ?? 0) * k;
      big.arpu += (e.arpu ?? 0) * k;
      big.quality += (e.quality ?? 0) * k;
      // the load of a heavy innovation doesn't fade with copies
      if (e.servers) load *= 1 + (e.servers - 1) * Math.min(1, (inv.strength ?? 1) * level);
      continue;
    }
    const base = AMBITION_POWER[inv.ambition] * OUTCOME_POWER[inv.outcome ?? 'fair'] * level;
    const targets = inv.segments.length ? inv.segments.filter((x) => segs.includes(x)) : segs;
    switch (inv.angle) {
      case 'attract':
        for (const seg of targets) addAttract(seg, UNIT.attract * base * rank(`attract:${seg}`));
        break;
      case 'segment': {
        let d = 0;
        for (const seg of targets) {
          const r = rank(`segment:${seg}`);
          d += r;
          addAttract(seg, UNIT.segmentAttract * base * r);
        }
        out.reach += targets.length ? (UNIT.segment * base * d) / targets.length : 0;
        break;
      }
      case 'retain':
        out.churn += UNIT.retain * base * rank('retain');
        break;
      case 'monetize':
        out.arpu += UNIT.monetize * base * rank('monetize');
        break;
      case 'reliability': {
        const r = rank('reliability');
        out.quality += UNIT.quality * base * r;
        capacity += UNIT.capacity * base * r;
        break;
      }
    }
  }
  for (const seg of new Set([...Object.keys(out.attract), ...Object.keys(big.attract)])) {
    out.attract[seg] = Math.min(CAPS.attract, Math.min(INVENTED_CAPS.attract, out.attract[seg] ?? 0) + (big.attract[seg] ?? 0));
  }
  out.reach = Math.min(CAPS.reach, Math.min(INVENTED_CAPS.reach, out.reach) + big.reach);
  out.churn = Math.min(CAPS.churn, Math.min(INVENTED_CAPS.churn, out.churn) + big.churn);
  out.arpu = Math.min(CAPS.arpu, Math.min(INVENTED_CAPS.arpu, out.arpu) + big.arpu);
  out.quality = Math.min(CAPS.quality, Math.min(INVENTED_CAPS.quality, out.quality) + big.quality);
  out.capacity = (1 + Math.min(INVENTED_CAPS.capacity, capacity)) / load;
  return out;
}

/** share of a full effect the next invention of this angle would bring, after the ones already live or planned
 *  (1 = the first, 0.6 = the second...); averaged over the segments aimed at */
export function nextReturn(data: GameData, p: Product, angle: InventionAngle, segments: Id[]): number {
  const segs = productType(data, p.typeId)?.segments.map((x) => x.id) ?? [];
  const mine = (p.inventions ?? []).filter((inv) => !inv.innovationId && inv.angle === angle && p.features.some((f) => f.id === inv.id));
  if (angle !== 'attract' && angle !== 'segment') return DECAY ** mine.length;
  const targets = segments.length ? segments : segs;
  if (!targets.length) return 1;
  let sum = 0;
  for (const seg of targets) {
    const n = mine.filter((inv) => (inv.segments.length ? inv.segments : segs).includes(seg)).length;
    sum += DECAY ** n;
  }
  return sum / targets.length;
}
