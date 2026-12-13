// Creation of a product on one screen: the most promising type is already chosen, with a suggested name, the stack
// the team knows best, the indispensable features and the revenue model paying the most. « Créer » is enough; the
// type, the stack, the features and the model can still be changed on the same screen.
import { useState } from 'react';
import { techStage } from '../../../engine/core/techs';
import { SKILLS, type FeatureDef, type FeatureGroup, type GameState, type Id, type SkillMap, type TechCategory, type TechDef } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber, inCountry, yearOf } from '../../../engine/core/util';
import { activeNonCompete, nonCompeteOn, nonCompeteText } from '../../../engine/systems/ambition/career';
import { availableTechs } from '../../../engine/core/techs';
import { DATA } from '../../../engine/data';
import { featureOpen } from '../../../engine/systems/market/model';
import { openMarkets } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Btn, Chip, toast } from '../../kit';
import { competitionLevel, competitorsOf, country, founderPerson, hourlyRate, HOURS_PER_DAY, marketPotential, productType, revenueModel, shortName, sumWork, typeGroups, typeState } from '../common/derive';
import { formatPeople, SKILL_SHORT, TECH_CATEGORY_LABEL, TECH_STAGE_LABEL, TECH_STAGE_TONE, workDuration } from '../common/labels';
import { Alert, CategoryPills, Header, Option, Screen, Section, useCommand } from '../common/ui';
import { FEATURE_GROUPS, groupOf, isNew } from './featureGroups';
import { BrickNote } from '../ecosystem/Ecosystem';

const CATEGORIES: TechCategory[] = ['lang', 'db', 'hosting'];

const NAME_START = ['Clic', 'Web', 'Net', 'Pixel', 'Hop', 'Tic', 'Bulle', 'Zou', 'Mini', 'Nova', 'Echo', 'Flash'];
const NAME_END = ['zone', 'malin', 'pilote', 'galerie', 'lab', 'box', 'spot', 'line', 'hub', 'go', 'up', 'nest'];

/** a short name nobody uses yet in the company */
export function suggestProductName(g: GameState, n = 0): string {
  const taken = new Set(g.products.map((p) => p.name.toLowerCase()));
  for (let i = 0; i < NAME_START.length * NAME_END.length; i++) {
    const k = g.products.length * 5 + n + i * 7;
    const name = NAME_START[k % NAME_START.length] + NAME_END[(k * 5 + 3) % NAME_END.length];
    if (!taken.has(name.toLowerCase())) return name;
  }
  return `Produit ${g.products.length + 1}`;
}

/** the type to suggest: the best open market the company is not in yet (a wave first), else the first open type */
export function suggestedType(g: GameState): Id | null {
  const open = (id: Id) => {
    const t = productType(id);
    return !!t && typeState(g, t) === 'open' && !nonCompeteOn(g, id);
  };
  const best = openMarkets(g, DATA).find((m) => open(m.typeId));
  if (best) return best.typeId;
  for (const grp of typeGroups(g)) for (const t of grp.types) if (open(t.id)) return t.id;
  return null;
}

/** per category, the tech the team masters best (the stack of the last product on a tie), never an obsolete one */
export function suggestedStack(g: GameState): Partial<Record<TechCategory, Id>> {
  const techs = availableTechs(g, DATA);
  const last = [...g.products].reverse().find((p) => p.stage !== 'closed');
  const out: Partial<Record<TechCategory, Id>> = {};
  for (const cat of CATEGORIES) {
    const list = techs.filter((t) => t.category === cat && techStage(g, t) !== 'obsolete' && techStage(g, t) !== 'future');
    const pool = list.length ? list : techs.filter((t) => t.category === cat);
    const score = (t: TechDef) => g.people.reduce((a, p) => a + (p.tech[t.id] ?? 0), 0) + (last?.stack[cat] === t.id ? 0.5 : 0);
    const best = [...pool].sort((a, b) => score(b) - score(a))[0];
    if (best) out[cat] = best.id;
  }
  return out;
}

/** the revenue model paying the most per user */
function bestModel(typeId: Id): Id | null {
  const t = productType(typeId);
  if (!t) return null;
  return [...t.revenueModels].sort((a, b) => (revenueModel(b)?.arpu ?? 0) - (revenueModel(a)?.arpu ?? 0))[0] ?? null;
}

const coreOf = (typeId: Id | null) => (typeId ? productType(typeId)?.features.filter((f) => f.core).map((f) => f.id) ?? [] : []);

export function CreateProduct({ g }: { g: GameState }) {
  const [typeId, setTypeId] = useState<Id | null>(() => suggestedType(g));
  const [stack, setStack] = useState<Partial<Record<TechCategory, Id>>>(() => suggestedStack(g));
  const [name, setName] = useState(() => suggestProductName(g));
  const [picked, setPicked] = useState<Id[]>(() => coreOf(typeId));
  const [model, setModel] = useState<Id | null>(() => (typeId ? bestModel(typeId) : null));
  const [more, setMore] = useState(false);
  const { run, error } = useCommand();
  const type = typeId ? productType(typeId) : undefined;

  const chooseType = (id: Id) => {
    setTypeId(id);
    setPicked(coreOf(id));
    setModel(bestModel(id));
  };

  const stackDone = CATEGORIES.every((c) => stack[c]);
  const clause = type ? nonCompeteOn(g, type.id) : undefined;
  const ready = !!type && stackDone && !!model && !!name.trim() && !clause;
  const techs = availableTechs(g, DATA);
  const techName = (c: TechCategory) => techs.find((t) => t.id === stack[c])?.name ?? '?';

  const create = () => {
    if (!type || !stackDone || !model) return;
    const n = name.trim();
    run({ type: 'product/create', name: n, typeId: type.id, stack: stack as Record<TechCategory, Id>, featureIds: picked, revenueModel: model }, (id) => {
      store.open('produits', id ?? null);
      toast(`${n} est lancé en développement. Donne-lui des personnes depuis sa fiche ou depuis Équipe.`, 'ok');
    });
  };

  return (
    <Screen>
      <Header title="Nouveau produit" onBack={() => store.open('produits', null)} />
      <Section title="Ton produit">
        <input className="pn-input" value={name} maxLength={28} placeholder="Par exemple Troczone" aria-label="Nom du produit" onChange={(e) => setName(e.target.value)} />
        {type && (
          <span className="pn-text">
            <b>{type.name}</b> · {revenueModel(model ?? '')?.name ?? 'modèle à choisir'} · {picked.length} fonctionnalité{picked.length > 1 ? 's' : ''}
          </span>
        )}
        <span className="k-muted">{CATEGORIES.map(techName).join(' · ')}</span>
        {clause && type && <Alert>{nonCompeteText(type.name, clause)} Choisis un autre type de produit.</Alert>}
        {error && <Alert>{error}</Alert>}
        <div className="pn-btns">
          <Btn kind="primary" disabled={!ready} onClick={create}>
            {name.trim() ? `Créer ${name.trim()}` : 'Donne un nom'}
          </Btn>
          <Btn kind="plain" onClick={() => setMore(!more)}>
            {more ? 'Moins de réglages' : 'Technique, modèle, fonctionnalités'}
          </Btn>
        </div>
      </Section>
      {more && type && (
        <>
          <StackStep g={g} stack={stack} onPick={(c, id) => setStack({ ...stack, [c]: id })} />
          <FinalStep g={g} typeId={type.id} stack={stack as Record<TechCategory, Id>} picked={picked} setPicked={setPicked} model={model} setModel={setModel} />
        </>
      )}
      <Section title="Type de produit">
        {activeNonCompete(g).map((n, i) => (
          <Alert key={i} tone="info">Non-concurrence : en vendant {n.company}, tu as promis de ne pas revenir sur {n.typeIds.length > 1 ? 'ses marchés' : 'son marché'} ({n.typeIds.map((id) => productType(id)?.name ?? id).join(', ')}) avant le {formatDate(n.untilDay)}. Les autres marchés te sont ouverts.</Alert>
        ))}
        <TypeStep g={g} typeId={typeId} suggested={suggestedType(g)} onPick={chooseType} />
      </Section>
    </Screen>
  );
}

export function TypeStep({ g, typeId, suggested, onPick }: { g: GameState; typeId: Id | null; suggested: Id | null; onPick: (id: Id) => void }) {
  const groups = typeGroups(g);
  const picked = typeId ? groups.find((x) => x.types.some((t) => t.id === typeId)) : undefined;
  const [catId, setCatId] = useState<Id | null>(picked?.id ?? groups.find((x) => x.open > 0)?.id ?? groups[0]?.id ?? null);
  const group = groups.find((x) => x.id === catId) ?? groups[0];
  if (!group || !groups.some((x) => x.open > 0)) return <Alert tone="info">Aucun type de produit n’est encore possible à cette date.</Alert>;
  const open = group.types.filter((t) => typeState(g, t) === 'open');
  const later = group.types.filter((t) => typeState(g, t) === 'later');
  return (
    <>
      <CategoryPills label="Catégorie de produits" groups={groups} value={group.id} onChange={setCatId} />
      <div className="pn-gap" role="radiogroup" aria-label={`Type de produit : ${group.name}`}>
        {!open.length && <Alert tone="info">Rien à lancer dans cette catégorie pour l’instant.</Alert>}
        {open.map((t) => {
          const potential = marketPotential(g, t.id);
          const comps = competitorsOf(g, t.id);
          const compUsers = comps.reduce((a, c) => a + c.users, 0);
          const level = competitionLevel(compUsers, potential);
          const mine = g.products.filter((p) => p.typeId === t.id && p.stage !== 'closed').length;
          return (
            <Option key={t.id} round on={typeId === t.id} onClick={() => onPick(t.id)} label={t.name}>
              <span className="pn-name">{t.name}</span>
              <span className="pn-text">{t.blurb}</span>
              <span className="k-muted">Marché : {formatPeople(potential)} {inCountry(country(g))}</span>
              <span className="k-muted">
                {comps.length ? `${comps.length} concurrent${comps.length > 1 ? 's' : ''} · ${formatNumber(compUsers)} utilisateurs` : 'Aucun concurrent pour l’instant'}
                {mine ? ` · tu en as déjà ${mine}` : ''}
              </span>
              <div className="pn-wrap">
                {nonCompeteOn(g, t.id) && <Chip tone="warn">Non-concurrence jusqu’au {formatDate(nonCompeteOn(g, t.id)!.untilDay)}</Chip>}
                {t.id === suggested && <Chip tone="accent">Conseillé</Chip>}
                {t.fromYear > yearOf(g.clock.day) && <Chip tone="accent">Ouvert en avance pour toi</Chip>}
                <Chip tone={level.tone}>{level.text}</Chip>
                {t.revenueModels.map((m) => (
                  <Chip key={m}>{revenueModel(m)?.name ?? m}</Chip>
                ))}
              </div>
              <BrickNote g={g} typeId={t.id} />
            </Option>
          );
        })}
        {later.map((t) => (
          <div key={t.id} className="pn-later" aria-disabled="true">
            <span className="pn-name">{t.name}</span>
            <Chip>Plus tard</Chip>
          </div>
        ))}
      </div>
    </>
  );
}

function speedText(t: TechDef): string {
  const x = `×${t.devSpeed.toLocaleString('fr-FR')}`;
  if (t.devSpeed >= 1.1) return `Rapide à développer (${x})`;
  if (t.devSpeed < 0.95) return `Lent à développer (${x})`;
  return `Vitesse normale (${x})`;
}

function costText(t: TechDef): string {
  if (!t.setupCost && !t.monthlyCost) return 'Gratuit';
  const parts = [];
  if (t.setupCost) parts.push(`${formatMoney(t.setupCost)} à l’achat`);
  if (t.monthlyCost) parts.push(`${formatMoney(t.monthlyCost)} par mois`);
  return parts.join(' · ');
}

function StackStep({ g, stack, onPick }: { g: GameState; stack: Partial<Record<TechCategory, Id>>; onPick: (c: TechCategory, id: Id) => void }) {
  const techs = availableTechs(g, DATA);
  return (
    <>
      {CATEGORIES.map((cat) => (
        <Section key={cat} title={TECH_CATEGORY_LABEL[cat]}>
          <div className="pn-gap" role="radiogroup" aria-label={TECH_CATEGORY_LABEL[cat]}>
            {techs.filter((t) => t.category === cat).map((t) => {
              const stage = techStage(g, t);
              const masters = g.people.filter((p) => (p.tech[t.id] ?? 0) > 0).sort((a, b) => (b.tech[t.id] ?? 0) - (a.tech[t.id] ?? 0));
              return (
                <Option key={t.id} round on={stack[cat] === t.id} onClick={() => onPick(cat, t.id)} label={t.name}>
                  <div className="k-between">
                    <span className="pn-name">{t.name}</span>
                    <Chip tone={TECH_STAGE_TONE[stage]}>{TECH_STAGE_LABEL[stage]}</Chip>
                  </div>
                  <span className="pn-text">{t.blurb}</span>
                  <span className="k-muted">{speedText(t)}</span>
                  <span className="k-muted">Tenue en charge : {formatNumber(t.capacity * 1000)} utilisateurs par serveur</span>
                  <span className="k-muted">Coût : {costText(t)}</span>
                  <span className="k-muted">
                    {masters.length ? `Maîtrisée par ${masters.map((p) => `${shortName(p)} (${p.tech[t.id]} sur 10)`).join(', ')}` : 'Personne dans l’équipe ne la maîtrise'}
                  </span>
                </Option>
              );
            })}
          </div>
        </Section>
      ))}
    </>
  );
}

function FinalStep(props: { g: GameState; typeId: Id; stack: Record<TechCategory, Id>; picked: Id[]; setPicked: (v: Id[]) => void; model: Id | null; setModel: (v: Id) => void }) {
  const { g, typeId, stack, picked, setPicked, model, setModel } = props;
  const type = productType(typeId)!;
  const y = yearOf(g.clock.day);
  const features = type.features.filter((f) => featureOpen(f, y));
  // the optional features are sorted by family (a type has dozens of them in the later years)
  const [picked0, setGroup] = useState<FeatureGroup | null>(null);
  const extras = features.filter((f) => !f.core);
  const groups = FEATURE_GROUPS.map((x) => ({ ...x, open: extras.filter((f) => groupOf(f) === x.id).length }));
  const group = picked0 ?? groups.find((x) => x.open > 0)?.id ?? 'essential';

  const toggle = (id: Id) => {
    if (picked.includes(id)) {
      // also drop what depends on it
      const drop = new Set([id]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const f of features) if (!drop.has(f.id) && f.requires?.some((r) => drop.has(r)) && picked.includes(f.id)) (drop.add(f.id), (grew = true));
      }
      setPicked(picked.filter((x) => !drop.has(x)));
    } else setPicked([...picked, id]);
  };

  const work: Partial<SkillMap> = {};
  for (const f of features.filter((x) => picked.includes(x.id))) for (const k of SKILLS) if (f.work[k]) work[k] = (work[k] ?? 0) + f.work[k]!;
  const total = sumWork(work);
  const founder = founderPerson(g);
  const soloDays = founder ? total / hourlyRate(founder, work, stack.lang) / HOURS_PER_DAY : null;
  const team = g.people;
  const teamRate = team.reduce((a, p) => a + hourlyRate(p, work, stack.lang), 0);

  const option = (f: FeatureDef) => {
    const missing = (f.requires ?? []).filter((r) => !picked.includes(r));
    const on = picked.includes(f.id);
    return (
      <Option key={f.id} on={on} disabled={f.core || (!on && missing.length > 0)} onClick={() => toggle(f.id)} label={f.name}>
        <div className="k-between">
          <span className="pn-name">{f.name}</span>
          {f.core && <Chip>Indispensable</Chip>}
          {!f.core && isNew(f, y) && <Chip tone="accent">Nouveauté</Chip>}
        </div>
        <span className="pn-text">{f.blurb}</span>
        <span className="k-muted">{workText(f.work)}</span>
        {missing.length > 0 && !on && <span className="k-muted">Nécessite : {missing.map((r) => type.features.find((x) => x.id === r)?.name ?? r).join(', ')}</span>}
      </Option>
    );
  };

  return (
    <>
      <Section title="Fonctionnalités de départ" right={`${picked.length} choisies`}>
        <div className="pn-gap">{features.filter((f) => f.core).map(option)}</div>
      </Section>
      {extras.length > 0 && (
        <>
          <span className="k-muted">Tu peux en ajouter dès le départ, ou plus tard depuis le tableau du produit.</span>
          <CategoryPills groups={groups} value={group} onChange={(id) => setGroup(id as FeatureGroup)} label="Familles de fonctionnalités" />
          <Section>
            <div className="pn-gap">{extras.filter((f) => groupOf(f) === group).map(option)}</div>
          </Section>
        </>
      )}
      <Section title="Estimation du travail">
        <span className="pn-text">{workText(work)}</span>
        {soloDays !== null && Number.isFinite(soloDays) && <span className="pn-text">Environ <b>{workDuration(soloDays)}</b> pour toi seul.</span>}
        {team.length > 1 && teamRate > 0 && <span className="k-muted">Environ {workDuration(total / teamRate / HOURS_PER_DAY)} si toute l’équipe s’y met.</span>}
        <span className="k-muted">Un produit se lance quand ses fonctionnalités indispensables sont en ligne. Tu pourras en ajouter ensuite.</span>
      </Section>
      <Section title="Modèle de revenus">
        <div className="pn-gap" role="radiogroup" aria-label="Modèle de revenus">
          {type.revenueModels.map((id) => {
            const m = revenueModel(id);
            if (!m) return null;
            return (
              <Option key={id} round on={model === id} onClick={() => setModel(id)} label={m.name}>
                <span className="pn-name">{m.name}</span>
                <span className="pn-text">{m.blurb}</span>
                <span className="k-muted">Environ {m.arpu.toLocaleString('fr-FR')} € par utilisateur et par mois aujourd’hui</span>
              </Option>
            );
          })}
        </div>
      </Section>
    </>
  );
}

export function workText(work: Partial<SkillMap>): string {
  const parts = SKILLS.filter((k) => work[k]).map((k) => `${formatNumber(work[k]!)} h de ${SKILL_SHORT[k]}`);
  return parts.length ? parts.join(' · ') : 'Aucun travail';
}
