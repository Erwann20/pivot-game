import { describe, expect, it } from 'vitest';
import type { Curve, FeatureDef } from '../core/types';
import { curveAt } from '../core/util';
import { COMMON_FEATURES, DATA, HISTORY, WORLD_FACTORS } from './index';

const unique = (ids: string[]) => new Set(ids).size === ids.length;
const sorted = (c: Curve) => c.every((p, i) => i === 0 || p[0] > c[i - 1][0]);
/** the consumer catalogue: platform bricks (data/platforms.ts, own rules) are checked in systems/platforms */
const CONSUMER = DATA.productTypes.filter((t) => t.category !== 'platform');

describe('content', () => {
  it('keeps the stable ids of docs/v1.md', () => {
    const fr = DATA.countries.find((c) => c.id === 'fr');
    expect(fr?.regions.map((r) => r.id)).toEqual(expect.arrayContaining(['idf', 'ara']));
    const cl = DATA.productTypes.find((t) => t.id === 'classifieds');
    expect(cl?.features.map((f) => f.id)).toEqual(expect.arrayContaining(['listings', 'search']));
    expect(DATA.techs.map((t) => t.id)).toEqual(expect.arrayContaining(['php4', 'mysql', 'own-servers', 'shared-hosting']));
    expect(DATA.offices.map((o) => o.id)).toEqual(expect.arrayContaining(['garage', 'small-office', 'floor']));
    expect(DATA.revenueModels.map((m) => m.id)).toEqual(expect.arrayContaining(['ads', 'options']));
    expect(DATA.jobChannels.map((c) => c.id)).toEqual(expect.arrayContaining(['word', 'press', 'agency']));
    expect(DATA.investors.find((i) => i.id === 'confluent')?.kind).toBe('bank');
    expect(DATA.investors.find((i) => i.id === 'rhone-angels')?.kind).toBe('angel');
    expect(DATA.offices[0].id).toBe('garage');
  });

  it('has unique ids in every list', () => {
    for (const list of [DATA.techs, DATA.productTypes, DATA.revenueModels, DATA.countries, DATA.offices, DATA.roles, DATA.traits, DATA.jobChannels, DATA.investors, HISTORY])
      expect(unique(list.map((x) => x.id))).toBe(true);
    for (const t of DATA.productTypes) {
      expect(unique(t.features.map((f) => f.id)), t.id).toBe(true);
      expect(unique(t.segments.map((g) => g.id)), t.id).toBe(true);
    }
    for (const c of DATA.countries) expect(unique(c.regions.map((r) => r.id)), c.id).toBe(true);
  });

  it('has technologies with sorted curves and sane characteristics', () => {
    for (const t of DATA.techs) {
      expect(sorted(t.curve), t.id).toBe(true);
      for (const [, v] of t.curve) expect(v >= 0 && v <= 1, t.id).toBe(true);
      expect(t.uncertainty >= 0 && t.uncertainty <= 1, t.id).toBe(true);
      expect(t.devSpeed > 0 && t.capacity > 0 && t.setupCost >= 0 && t.monthlyCost >= 0, t.id).toBe(true);
      // a technology that dies must end below the availability threshold, not on a flat tail
      const last = t.curve[t.curve.length - 1];
      if (last[0] < 2026) expect(last[1] < 0.02 || last[1] >= 0.05, t.id).toBe(true);
    }
    // every category has choices in 2000, and the stack of docs/v1.md is there
    for (const cat of ['lang', 'db', 'hosting'] as const) expect(DATA.techs.filter((t) => t.category === cat && curveAt(t.curve, 2000) >= 0.02).length).toBeGreaterThanOrEqual(2);
    // later waves exist
    for (const id of ['rails', 'cloud', 'nocode', 'node']) expect(DATA.techs.some((t) => t.id === id)).toBe(true);
  });

  it('makes every product type launchable with its core features', () => {
    const models = new Set(DATA.revenueModels.map((m) => m.id));
    const techs = new Map(DATA.techs.map((t) => [t.id, t]));
    for (const t of CONSUMER) {
      expect(sorted(t.reach), t.id).toBe(true);
      for (const [, v] of t.reach) expect(v >= 0 && v <= 1, t.id).toBe(true);
      const own = t.features.filter((f) => !f.common);
      expect(own.length >= 18 && own.length <= 30, `${t.id}: ${own.length} features of its own`).toBe(true);
      expect(t.segments.length >= 2 && t.segments.length <= 4, t.id).toBe(true);
      const share = t.segments.reduce((a, g) => a + g.share, 0);
      expect(share).toBeCloseTo(1, 5);
      const ids = new Set(t.features.map((f) => f.id));
      const core = t.features.filter((f) => f.core);
      expect(core.length, t.id).toBeGreaterThan(0);
      for (const f of t.features) {
        for (const r of f.requires ?? []) {
          expect(ids.has(r), `${t.id}/${f.id} requires ${r}`).toBe(true);
          const req = t.features.find((x) => x.id === r)!;
          expect((req.fromYear ?? 0) <= (f.fromYear ?? 0), `${t.id}/${f.id}`).toBe(true);
          if (f.core) expect(req.core, `${t.id}/${f.id}: a core feature only requires core features`).toBe(true);
        }
        for (const g of t.segments) expect(f.value[g.id], `${t.id}/${f.id}/${g.id}`).toBeTypeOf('number');
        expect(Object.keys(f.value).length).toBe(t.segments.length);
        if (f.core) expect((f.fromYear ?? 0) <= t.fromYear, `${t.id}/${f.id}`).toBe(true);
        expect(Object.values(f.work).every((w) => (w ?? 0) > 0)).toBe(true);
        for (const v of Object.values(f.value)) expect(v >= 0 && v <= 10, `${t.id}/${f.id}`).toBe(true);
        if (f.toYear !== undefined) expect(f.toYear, `${t.id}/${f.id}`).toBeGreaterThan(f.fromYear ?? 0);
        expect(f.common || !f.id.startsWith('x-'), `${t.id}/${f.id}: x- is kept for the common features`).toBe(true);
      }
      // no cycle in the requirements
      const done = new Set<string>();
      let progress = true;
      while (progress) {
        progress = false;
        for (const f of t.features) if (!done.has(f.id) && (f.requires ?? []).every((r) => done.has(r))) (done.add(f.id), (progress = true));
      }
      expect(done.size, t.id).toBe(t.features.length);
      // a founder alone launches a web-era product in 2 to 3 months
      const dev = core.reduce((a, f) => a + (f.work.dev ?? 0), 0);
      if (t.fromYear <= 2000) expect(dev >= 200 && dev <= 420, `${t.id}: ${dev}`).toBe(true);
      expect(t.revenueModels.length).toBeGreaterThan(0);
      for (const m of t.revenueModels) expect(models.has(m), `${t.id}/${m}`).toBe(true);
      expect(t.competitors.length >= 2 && t.competitors.length <= 4, t.id).toBe(true);
      for (const c of t.competitors) {
        const tech = techs.get(c.techId);
        expect(tech, `${t.id}/${c.name}`).toBeDefined();
        const year = Math.max(2000, c.fromYear ?? 2000, t.fromYear);
        expect(curveAt(tech!.curve, year), `${c.name} on ${c.techId} in ${year}`).toBeGreaterThanOrEqual(0.02);
        expect(c.fromYear === undefined ? t.fromYear <= 2000 : c.fromYear >= t.fromYear, c.name).toBe(true);
      }
    }
    expect(unique(DATA.productTypes.flatMap((t) => t.competitors.map((c) => c.name)))).toBe(true);
    // the eras of the spec: a rich choice for the first product, new markets with every wave
    const open = (y: number) => CONSUMER.filter((t) => t.fromYear <= y && (t.toYear === undefined || y < t.toYear)).length;
    expect(open(2000)).toBeGreaterThanOrEqual(20);
    expect(open(2002.99)).toBeGreaterThanOrEqual(20);
    expect(open(2006)).toBeGreaterThan(open(2002));
    for (const y of [2010, 2015, 2020, 2025]) expect(DATA.productTypes.some((t) => t.fromYear > y - 5 && t.fromYear <= y), String(y)).toBe(true);
    expect(CONSUMER.length >= 45 && CONSUMER.length <= 65).toBe(true);
  });

  it('sorts every product type into a known category', () => {
    const cats = DATA.productCategories ?? [];
    expect(cats.length >= 10 && cats.length <= 15).toBe(true);
    expect(unique(cats.map((c) => c.id))).toBe(true);
    for (const c of cats) expect(c.name.length, c.id).toBeGreaterThan(0);
    const known = new Set(cats.map((c) => c.id));
    for (const t of DATA.productTypes) expect(known.has(t.category ?? ''), `${t.id}: ${t.category}`).toBe(true);
    // no empty category, and every category but the latest waves has something to start early on
    for (const c of cats) {
      const types = DATA.productTypes.filter((t) => t.category === c.id);
      expect(types.length, c.id).toBeGreaterThanOrEqual(2);
    }
    expect(cats.filter((c) => DATA.productTypes.some((t) => t.category === c.id && t.fromYear <= 2000)).length).toBeGreaterThanOrEqual(10);
  });

  it('closes fading markets only after they had time to live, and keeps reach believable', () => {
    for (const t of DATA.productTypes) {
      if (t.toYear !== undefined) {
        expect(t.toYear - Math.max(2000, t.fromYear), t.id).toBeGreaterThanOrEqual(5);
        // the market is already small when no one starts a product of this type any more
        expect(curveAt(t.reach, t.toYear), t.id).toBeLessThanOrEqual(0.1);
      }
      // nothing reaches every internet user; a type open in 2000 starts below half of them
      for (const [, v] of t.reach) expect(v, t.id).toBeLessThanOrEqual(0.8);
      if (t.fromYear <= 2000) expect(curveAt(t.reach, 2000), t.id).toBeLessThanOrEqual(0.6);
    }
  });

  it('keeps the first types comparable: reach × revenue per user within a band, big markets come with big incumbents', () => {
    const arpu = (id: string) => DATA.revenueModels.find((m) => m.id === id)!.arpu;
    for (const t of CONSUMER.filter((x) => x.fromYear <= 2000)) {
      const value = curveAt(t.reach, 2000) * Math.max(...t.revenueModels.map(arpu));
      expect(value, t.id).toBeGreaterThanOrEqual(0.005);
      expect(value, t.id).toBeLessThanOrEqual(0.08);
      // the widest markets of 2000 are already held by big players
      const incumbents = t.competitors.filter((c) => c.fromYear === undefined).reduce((a, c) => a + c.users, 0);
      if (value > 0.04) expect(incumbents, t.id).toBeGreaterThanOrEqual(200000);
    }
  });

  it('has the playable countries, complete', () => {
    const ids = DATA.countries.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['be', 'ca', 'ch', 'fr', 'us']));
    expect(ids.length).toBeGreaterThanOrEqual(30);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(DATA.countries.flatMap((c) => c.regions.map((r) => r.id))).size).toBe(DATA.countries.reduce((a, c) => a + c.regions.length, 0));
    const fr = DATA.countries.find((c) => c.id === 'fr')!;
    expect(curveAt(fr.internetUsers, 2000)).toBe(8.5);
    expect(curveAt(fr.internetUsers, 2004)).toBe(23);
    for (const c of DATA.countries) {
      expect(c.salaryIndex > 0 && c.rentIndex > 0 && c.savings > 0, c.id).toBe(true);
      expect(sorted(c.internetUsers), c.id).toBe(true);
      expect(c.internetUsers[0][0]).toBeLessThanOrEqual(2000);
      expect(c.continent, c.id).toBeDefined();
      expect(c.regions.length).toBeGreaterThanOrEqual(2);
      for (const r of c.regions) expect(r.costIndex > 0 && r.investors >= 0 && r.investors <= 1, r.id).toBe(true);
      expect(c.names!.first.length).toBeGreaterThanOrEqual(20);
      expect(c.names!.last.length).toBeGreaterThanOrEqual(20);
      const here = DATA.investors.filter((i) => !i.country || i.country === c.id);
      for (const kind of ['bank', 'angel', 'fund'] as const) expect(here.some((i) => i.kind === kind), `${c.id}/${kind}`).toBe(true);
    }
  });

  it('has sane offices, roles, traits, channels and investors', () => {
    const offices = DATA.offices;
    for (let i = 1; i < offices.length; i++) expect(offices[i].desks).toBeGreaterThan(offices[i - 1].desks);
    expect(DATA.traits.length >= 8 && DATA.traits.length <= 12).toBe(true);
    for (const r of DATA.roles) expect(r.salary.junior <= r.salary.confirmed && r.salary.confirmed <= r.salary.senior, r.id).toBe(true);
    for (const c of DATA.jobChannels) expect(c.candidates[0] <= c.candidates[1] && c.quality >= -1 && c.quality <= 1, c.id).toBe(true);
    const countries = new Set(DATA.countries.map((c) => c.id));
    for (const i of DATA.investors) {
      expect(i.ticket[0] < i.ticket[1], i.id).toBe(true);
      if (i.country) expect(countries.has(i.country), i.id).toBe(true);
    }
    expect(DATA.names.first.length).toBeGreaterThanOrEqual(40);
    for (const m of DATA.revenueModels) expect(m.minPrice <= m.defaultPrice && m.defaultPrice <= m.maxPrice && m.arpu > 0, m.id).toBe(true);
  });

  it('has dated news from 2000 to 2006 at least, sorted', () => {
    const years = new Set(HISTORY.map((n) => n.date[0]));
    for (let y = 2000; y <= 2006; y++) expect(years.has(y), String(y)).toBe(true);
    const key = (d: [number, number, number]) => d[0] * 10000 + d[1] * 100 + d[2];
    expect(HISTORY.every((n, i) => i === 0 || key(n.date) >= key(HISTORY[i - 1].date))).toBe(true);
    for (const n of HISTORY) expect(n.effect.length, n.id).toBeGreaterThan(0);
    for (const id of ['nasdaq-crash', 'sept-11', 'euro', 'adsl', 'web-2-0']) expect(HISTORY.some((n) => n.id === id), id).toBe(true);
    for (const c of Object.values(WORLD_FACTORS)) expect(sorted(c)).toBe(true);
  });

  it('writes player texts with the French apostrophe', () => {
    const texts: string[] = [];
    const walk = (v: unknown, key = '') => {
      if (typeof v === 'string') {
        if (!['id', 'techId', 'color', 'country', 'code', 'category', 'tag', 'mainSkill'].includes(key)) texts.push(v);
      } else if (Array.isArray(v)) v.forEach((x) => walk(x, key));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, k);
    };
    walk(DATA);
    walk(HISTORY);
    expect(texts.length).toBeGreaterThan(300);
    const bad = texts.filter((t) => t.includes("'"));
    expect(bad).toEqual([]);
  });
});

describe('features', () => {
  const groups = new Set(['essential', 'growth', 'revenue', 'tech']);
  const total = (f: FeatureDef) => Object.values(f.work).reduce((a, w) => a + (w ?? 0), 0);

  it('has a common catalogue with unique ids, known requirements and no cycle', () => {
    const ids = COMMON_FEATURES.map((c) => c.id);
    expect(unique(ids)).toBe(true);
    expect(COMMON_FEATURES.length).toBeGreaterThanOrEqual(30);
    const byId = new Map(COMMON_FEATURES.map((c) => [c.id, c]));
    const cats = new Set((DATA.productCategories ?? []).map((c) => c.id));
    const types = new Set(DATA.productTypes.map((t) => t.id));
    for (const c of COMMON_FEATURES) {
      expect(c.id.startsWith('x-'), c.id).toBe(true);
      expect(groups.has(c.group), c.id).toBe(true);
      expect(c.value >= 0 && c.value <= 10, c.id).toBe(true);
      for (const r of c.requires ?? []) {
        expect(byId.has(r), `${c.id} requires ${r}`).toBe(true);
        expect(byId.get(r)!.fromYear ?? 0, `${c.id} requires ${r}`).toBeLessThanOrEqual(c.fromYear ?? 0);
      }
      for (const k of c.categories ?? []) expect(cats.has(k), `${c.id}: ${k}`).toBe(true);
      for (const id of [...(c.types ?? []), ...(c.exclude ?? []), ...Object.keys(c.sameIn ?? {})]) expect(types.has(id), `${c.id}: ${id}`).toBe(true);
      // useful to several kinds of products
      expect(DATA.productTypes.filter((t) => t.features.some((f) => f.id === c.id)).length, c.id).toBeGreaterThanOrEqual(3);
    }
    const done = new Set<string>();
    let progress = true;
    while (progress) {
      progress = false;
      for (const c of COMMON_FEATURES) if (!done.has(c.id) && (c.requires ?? []).every((r) => done.has(r))) (done.add(c.id), (progress = true));
    }
    expect(done.size).toBe(COMMON_FEATURES.length);
  });

  it('gives every type common features without doubling its own', () => {
    for (const t of CONSUMER) {
      const common = t.features.filter((f) => f.common);
      expect(common.length, t.id).toBeGreaterThanOrEqual(12);
      // no two features of a type with the same name
      const names = t.features.map((f) => f.name.toLowerCase());
      expect(names.filter((n, i) => names.indexOf(n) !== i), t.id).toEqual([]);
      for (const f of t.features) {
        expect(groups.has(f.group ?? ''), `${t.id}/${f.id}: group`).toBe(true);
        expect(f.name.length, `${t.id}/${f.id}`).toBeLessThanOrEqual(42);
        expect(f.blurb.length, `${t.id}/${f.id}`).toBeLessThanOrEqual(140);
      }
    }
  });

  it('keeps every type growing: new features in every 5 years of its life, dearer later', () => {
    for (const t of CONSUMER) {
      const start = Math.max(2000, t.fromYear);
      const end = Math.min(t.toYear ?? 2026, 2026);
      const open = (f: FeatureDef, y: number) => f.toYear === undefined || f.toYear > y;
      // the first years: what is there at the start or comes soon after
      expect(t.features.filter((f) => (f.fromYear ?? 0) < start + 5 && open(f, start)).length, t.id).toBeGreaterThanOrEqual(5);
      // then at least 5 new ones in every 5 years (a last stretch of 2 years or more counts too)
      for (let w = start + 5; w <= end - 2; w += 5) {
        const fresh = t.features.filter((f) => (f.fromYear ?? 0) >= w && (f.fromYear ?? 0) < w + 5 && open(f, f.fromYear ?? 0));
        expect(fresh.length, `${t.id}: ${w} to ${w + 5}`).toBeGreaterThanOrEqual(5);
      }
      // features of later eras cost more than the first ones
      const own = t.features.filter((f) => !f.common && !f.core);
      const early = own.filter((f) => (f.fromYear ?? 0) <= start + 2);
      const late = own.filter((f) => (f.fromYear ?? 0) >= start + 8);
      const avg = (l: FeatureDef[]) => l.reduce((a, f) => a + total(f), 0) / l.length;
      if (early.length && late.length) expect(avg(late), t.id).toBeGreaterThan(avg(early));
    }
  });
});
