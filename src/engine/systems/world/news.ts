// News of the world: dated real events, new markets opening, and signals on the technologies of this game.
import type { Ctx } from '../../core/ctx';
import { techPopularity } from '../../core/techs';
import type { GameState, TechDef } from '../../core/types';
import { clamp, curveAt, dateToDay, yearOf } from '../../core/util';
import { HISTORY, WORLD_FACTORS, type HistoryNewsDef, type WorldFactorId } from '../../data/history';

// ——— climate ———

/** economic climate on a day (1 = normal), see WORLD_FACTORS. Meant to be read by finance (investors, credit),
 *  products (ads) and team (talent). */
export function worldFactor(id: WorldFactorId, day: number): number {
  return curveAt(WORLD_FACTORS[id], yearOf(day));
}

// ——— technology variation ———

/** draws this game's variation of every technology: a shift of its life cycle in years and a scale of its popularity,
 *  both wider for uncertain technologies (uncertainty 0 = exactly history). */
export function rollTechVariation(s: GameState, ctx: Ctx): void {
  for (const t of ctx.data.techs) {
    const u = t.uncertainty;
    const shift = clamp(ctx.rng.gauss() * u * 1.2, -u, 2 * u);
    const scale = clamp(Math.exp(ctx.rng.gauss() * u * 0.6), 0.35, 1.8);
    s.techs[t.id] = { shift: Math.round(shift * 100) / 100 || 0, scale: Math.round(scale * 1000) / 1000 };
  }
}

// ——— dated news ———

interface DatedNews {
  def: HistoryNewsDef;
  day: number;
  hour: number;
}

const DATED: DatedNews[] = HISTORY.map((def) => ({ def, day: dateToDay(def.date[0], def.date[1], def.date[2]), hour: def.hour ?? 8 }));

const newsKey = (id: string) => `news:${id}`;
const typeKey = (id: string) => `type:${id}`;

function publishHistory(s: GameState, ctx: Ctx, n: DatedNews): void {
  s.fired[newsKey(n.def.id)] = s.clock.day;
  if (n.def.countries && !n.def.countries.includes(s.country)) return;
  ctx.news({ title: n.def.title, body: n.def.body, effect: n.def.effect, tag: n.def.tag });
}

/** at the creation of a game: the news of the days before the start become the first news, product types already
 *  open are not announced */
export function startNews(s: GameState, ctx: Ctx): void {
  for (const n of DATED) if (n.day <= s.clock.day) publishHistory(s, ctx, n);
  const year = yearOf(s.clock.day);
  for (const t of ctx.data.productTypes) if (t.fromYear <= year) s.fired[typeKey(t.id)] = s.clock.day;
}

/** publishes what is due at this hour: dated news, and new product types at the start of their day */
export function publishDueNews(s: GameState, ctx: Ctx): void {
  const { day, hour } = s.clock;
  for (const n of DATED) {
    if (n.day > day) break;
    if (s.fired[newsKey(n.def.id)] !== undefined) continue;
    if (n.day < day || hour >= n.hour) publishHistory(s, ctx, n);
  }
  const year = yearOf(day);
  for (const t of ctx.data.productTypes) {
    if (t.fromYear > year || s.fired[typeKey(t.id)] !== undefined) continue;
    s.fired[typeKey(t.id)] = day;
    ctx.news({ title: `Nouveau marché : ${lower(t.name)}`, body: t.blurb, effect: 'Tu peux désormais créer un produit de ce type.', tag: 'market' });
  }
}

function lower(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

// ——— technology signals ———

export type TechSignal = 'appear' | 'rising' | 'leading' | 'declining' | 'fading';

/** what the press notices about a technology today, from its popularity now and a month or a year ago (never the future) */
export function techSignal(s: GameState, t: TechDef, day = s.clock.day): TechSignal | null {
  const now = techPopularity(s, t, day);
  const month = techPopularity(s, t, day - 30);
  const year = techPopularity(s, t, day - 365);
  if (now >= 0.02 && month < 0.02 && year < 0.02) return 'appear';
  if (now >= 0.4 && year < 0.4 && now > month) return 'leading';
  if (now >= 0.12 && now - year > 0.08) return 'rising';
  if (now < 0.04 && year >= 0.04) return 'fading';
  if (year >= 0.15 && year - now > 0.05) return 'declining';
  return null;
}

const SIGNAL_ORDER: TechSignal[] = ['appear', 'leading', 'declining', 'rising', 'fading'];
/** a signal on the same technology is not repeated within this many days ('appear' never is) */
const SIGNAL_REPEAT = 3 * 365;
const MAX_TECH_NEWS_PER_MONTH = 2;

const techKey = (id: string, sig: TechSignal) => `tech:${id}:${sig}`;

interface TechNewsText {
  title: string;
  body: string;
  effect: string;
}

function techText(t: TechDef, sig: TechSignal, variant: number): TechNewsText {
  const n = t.name;
  switch (sig) {
    case 'appear':
      return {
        title: t.category === 'hosting' ? `Nouvelle façon d’héberger : ${n}` : `On commence à parler de ${n}`,
        body: `${t.blurb} Quelques pionniers s’y essaient déjà ; impossible de dire si ça prendra.`,
        effect: `${n} est disponible pour tes nouveaux produits ; presque personne ne le maîtrise encore.`,
      };
    case 'rising':
      return {
        title: variant ? `${n} gagne du terrain` : `${n} a le vent en poupe`,
        body:
          t.category === 'lang'
            ? 'Les offres d’emploi qui le mentionnent se multiplient et les conférences font salle comble. Certains y voient l’avenir, d’autres une mode passagère.'
            : t.category === 'db'
              ? 'De plus en plus d’équipes le choisissent pour leurs nouveaux projets. Les avis restent partagés sur sa tenue à long terme.'
              : 'De plus en plus de sites y passent. Les uns vantent les économies, les autres s’inquiètent de dépendre d’un seul fournisseur.',
        effect:
          t.category === 'hosting'
            ? `De plus en plus d’équipes savent l’exploiter : un choix moderne pour tes produits.`
            : `Les profils qui maîtrisent ${n} sont plus nombreux, et un produit qui l’utilise paraît moderne.`,
      };
    case 'leading':
      return {
        title: `${n} s’impose`,
        body: 'C’est devenu le choix par défaut d’une bonne partie des nouveaux projets. Reste à savoir pour combien de temps.',
        effect: t.category === 'hosting' ? 'Un choix sûr : la plupart des équipes savent l’exploiter.' : `Recruter des profils ${n} est facile, même s’ils sont très demandés.`,
      };
    case 'declining':
      return {
        title: variant ? `Moins de projets choisissent ${n}` : `${n} perd du terrain`,
        body:
          t.category === 'lang'
            ? 'Les nouveaux projets s’en détournent et les développeurs qui le maîtrisent commencent à regarder ailleurs.'
            : 'Les nouveaux projets s’en détournent peu à peu, au profit d’offres plus récentes.',
        effect:
          t.category === 'hosting'
            ? 'Moins d’équipes savent l’exploiter, et un produit hébergé ainsi commence à paraître daté.'
            : `Recruter sur ${n} devient plus difficile, et un produit qui l’utilise commence à vieillir.`,
      };
    case 'fading':
      return {
        title: `${n} appartient au passé`,
        body: 'Presque plus personne ne le choisit pour un nouveau projet. Les derniers spécialistes se font rares.',
        effect: `Il sera bientôt impossible de choisir ${n} pour un nouveau produit, et le maintenir coûte de plus en plus cher.`,
      };
  }
}

/** monthly: publishes at most two signals on the technologies of this game */
export function techNews(s: GameState, ctx: Ctx): void {
  const day = s.clock.day;
  const found: { t: TechDef; sig: TechSignal }[] = [];
  for (const t of ctx.data.techs) {
    const sig = techSignal(s, t, day);
    if (!sig) continue;
    const last = s.fired[techKey(t.id, sig)];
    if (last !== undefined && (sig === 'appear' || day - last < SIGNAL_REPEAT)) continue;
    found.push({ t, sig });
  }
  found.sort((a, b) => SIGNAL_ORDER.indexOf(a.sig) - SIGNAL_ORDER.indexOf(b.sig));
  for (const { t, sig } of found.slice(0, MAX_TECH_NEWS_PER_MONTH)) {
    s.fired[techKey(t.id, sig)] = day;
    ctx.news({ ...techText(t, sig, ctx.rng.int(0, 1)), tag: 'tech' });
  }
}
