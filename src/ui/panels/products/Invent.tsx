// « Inventer une fonctionnalité » (sub « <productId>:invent »): a name (or one proposed), an angle, the publics aimed
// at and an ambition. The work follows from them; the outcome stays uncertain until the users see it.
import { useState } from 'react';
import type { Ambition, GameState, InventionAngle, Product } from '../../../engine/core/types';
import { yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { AMBITION_NAME, AMBITIONS, ANGLE_NAME, ANGLES, inventionOdds, inventionWork, managerOf, nextReturn, suggestName } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Btn, Chip, Field, Seg } from '../../kit';
import { productType, referenceDays, shortName, sumWork } from '../common/derive';
import { pct, workDuration } from '../common/labels';
import { Alert, Header, Option, Screen, Section, useCommand } from '../common/ui';
import { workText } from './CreateProduct';

export const ANGLE_HINT: Record<InventionAngle, string> = {
  attract: 'Rend le produit plus attirant pour les publics visés : plus de nouveaux venus.',
  retain: 'Les utilisateurs restent plus longtemps : moins de départs chaque mois.',
  monetize: 'Chaque utilisateur rapporte davantage.',
  segment: 'Le produit parle à des gens qu’il ne touchait pas : un public plus large.',
  reliability: 'Meilleure qualité perçue, et chaque serveur tient plus d’utilisateurs.',
};

const AMBITION_HINT: Record<Ambition, string> = {
  small: 'Vite faite, peu risquée, effet modeste.',
  medium: 'Un vrai chantier, un vrai effet.',
  large: 'Long et risqué, mais l’effet est fort et ne compte qu’une fois dans les rendements.',
};

/** « Bonnes chances de succès », « Pari risqué »… from the odds */
export function oddsText(o: { hit: number; flop: number }): { text: string; tone?: 'ok' | 'warn' } {
  if (o.hit >= 0.45) return { text: 'Bonnes chances de succès', tone: 'ok' };
  if (o.flop >= 0.35) return { text: 'Pari risqué', tone: 'warn' };
  if (o.hit >= 0.3) return { text: 'Chances correctes' };
  return { text: 'Issue incertaine', tone: 'warn' };
}

/** a stable number from the product id, so the first proposed name doesn't change at each render */
function seedOf(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function Invent({ g, product: p }: { g: GameState; product: Product }) {
  const type = productType(p.typeId);
  const segs = type?.segments ?? [];
  const year = yearOf(g.clock.day);
  const seed = seedOf(p.id) + (p.inventions?.length ?? 0);
  const [angle, setAngle] = useState<InventionAngle>('attract');
  const [segments, setSegments] = useState<string[]>(() => (segs[0] ? [segs[0].id] : []));
  const [ambition, setAmbition] = useState<Ambition>('medium');
  const [mode, setMode] = useState<'careful' | 'fast'>('careful');
  const [n, setN] = useState(0);
  const [name, setName] = useState(() => suggestName(DATA, p, 'attract', year, seed));
  const [typed, setTyped] = useState(false);
  const { run, error } = useCommand();
  const targeted = angle === 'attract' || angle === 'segment';
  const aimed = targeted ? segments : [];
  const work = inventionWork(angle, ambition, Math.max(1, aimed.length), year);
  const odds = inventionOdds(g, DATA, p, { ambition, angle, segments: aimed }, mode === 'fast');
  const chance = oddsText(odds);
  const ret = nextReturn(DATA, p, angle, aimed);
  const closed = p.stage === 'closed';
  const pm = managerOf(g, p);
  const lead = pm ? `de ${shortName(pm)} qui mène le tableau` : 'de toi qui mènes le tableau (management, réputation)';

  const pickAngle = (a: InventionAngle) => {
    setAngle(a);
    if (!typed) setName(suggestName(DATA, p, a, year, seed + n));
  };
  const propose = () => {
    setN(n + 1);
    setTyped(false);
    setName(suggestName(DATA, p, angle, year, seed + n + 1));
  };
  const toggle = (id: string) => setSegments(segments.includes(id) ? segments.filter((x) => x !== id) : [...segments, id]);
  const invent = () => run({ type: 'product/invent', productId: p.id, name, angle, ambition, segments: aimed, mode }, () => store.open('produits', `${p.id}:board`));

  return (
    <Screen>
      <Header title="Inventer une fonctionnalité" sub={p.name} onBack={() => store.open('produits', `${p.id}:board`)} />
      <Section title="Nom">
        <Field label="Nom de la fonctionnalité" value={name} onChange={(v) => { setName(v); setTyped(true); }} maxLength={60} placeholder="Ex. : Parrainage entre membres" />
        <Btn icon="dice" onClick={propose}>Proposer un nom</Btn>
      </Section>

      <Section title="Angle">
        <div className="pn-gap" role="radiogroup" aria-label="Angle de la fonctionnalité">
          {ANGLES.map((a) => {
            const r = nextReturn(DATA, p, a, a === 'attract' || a === 'segment' ? segments : []);
            return (
              <Option key={a} round on={angle === a} onClick={() => pickAngle(a)} label={ANGLE_NAME[a]}>
                <div className="k-between">
                  <span className="pn-name">{ANGLE_NAME[a]}</span>
                  {r < 0.99 && <Chip tone={r < 0.4 ? 'warn' : undefined}>Rendement {pct(Math.round(r * 100))}</Chip>}
                </div>
                <span className="k-muted">{ANGLE_HINT[a]}</span>
              </Option>
            );
          })}
        </div>
      </Section>

      {targeted && (
        <Section title="Publics visés" right={aimed.length > 1 ? 'Chaque public en plus alourdit le travail' : undefined}>
          <div className="pn-gap" aria-label="Publics visés">
            {segs.map((x) => {
              const r = nextReturn(DATA, p, angle, [x.id]);
              return (
                <Option key={x.id} on={segments.includes(x.id)} onClick={() => toggle(x.id)} label={x.name}>
                  <div className="k-between">
                    <span className="pn-name">{x.name}</span>
                    <Chip>{pct(Math.round(x.share * 100))} du marché</Chip>
                  </div>
                  <span className="k-muted">{r < 0.99 ? `Déjà travaillé : rendement ${pct(Math.round(r * 100))}` : 'Rien d’inventé pour eux encore : plein rendement'}</span>
                </Option>
              );
            })}
          </div>
        </Section>
      )}

      <Section title="Ambition">
        <Seg options={AMBITIONS.map((a) => ({ id: a, label: AMBITION_NAME[a] }))} value={ambition} onChange={setAmbition} />
        <span className="k-muted">{AMBITION_HINT[ambition]}</span>
      </Section>

      <Section title="Façon de travailler">
        <Seg options={[{ id: 'careful', label: 'Soigné' }, { id: 'fast', label: 'Rapide' }]} value={mode} onChange={setMode} />
        <span className="k-muted">{mode === 'careful' ? 'Peu de bugs, meilleures chances de réussite.' : 'Plus vite, mais plus de bugs, de dette, et un résultat moins sûr.'}</span>
      </Section>

      <Section title="Estimation">
        <span className="pn-text">{workText(work)}</span>
        <span className="k-muted">Environ {workDuration(referenceDays(sumWork(work)))} pour une personne de niveau moyen.</span>
        <div className="pn-wrap">
          <Chip tone={chance.tone}>{chance.text}</Chip>
          {ret < 0.99 && <Chip tone={ret < 0.4 ? 'warn' : undefined}>Rendement {pct(Math.round(ret * 100))}</Chip>}
        </div>
        <span className="k-muted">
          Le résultat (raté, correct ou succès) se révèle quand les utilisateurs la découvrent. Il dépend du talent de ceux qui la construisent, {lead} et de la demande.
          {ret < 0.99 ? ' Plusieurs inventions du même genre se marchent dessus : chacune rapporte moins que la précédente.' : ''}
        </span>
      </Section>

      {error && <Alert>{error}</Alert>}
      {!closed && (
        <Btn kind="primary" icon="techno" disabled={!name.trim() || (targeted && !segments.length)} onClick={invent}>
          Inventer et mettre à faire
        </Btn>
      )}
    </Screen>
  );
}
