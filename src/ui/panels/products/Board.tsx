// Product board (sub « <productId>:board »): Idées → À faire (priority order) → En cours → En ligne, who decides
// (the founder, or a product manager on autopilot with a heading) and who works on it. Columns as pills on phones,
// side by side on large screens.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { BoardCard, BoardIdea, CardKind, GameState, Heading, InventedFeature, Person, Product, SkillMap } from '../../../engine/core/types';
import { SKILLS } from '../../../engine/core/types';
import { formatDate, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  boardCards,
  boardTaskFor,
  cardBlocked,
  cardMode,
  cardRefusal,
  cardStarted,
  cardTitle,
  cardValue,
  cardWork,
  featureLevel,
  featureView,
  featureWeights,
  AMBITION_NAME,
  ANGLE_NAME,
  improveWork,
  inDaysText,
  inventionOdds,
  inventionOf,
  judgement,
  MANAGER_PRODUCTS,
  managerOf,
  managerOnDuty,
  MAX_LEVEL,
  MAX_PERF,
  MAX_REDESIGN,
  REDESIGN_CONVERSION,
  REDESIGN_WORK,
  OUTCOME_NAME,
  paceView,
  pilotOf,
  productHeadFor,
  PERF_CAPACITY,
  PERF_WORK,
  remainingOf,
} from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, IconBtn, Seg, useIsPhone, useWidePanel } from '../../kit';
import { AssignPicker } from '../common/AssignPicker';
import { firstName, productFeature, productType, referenceDays, shortName, sumWork } from '../common/derive';
import { pct, SENIORITY_LABEL, SKILL_SHORT, workDuration } from '../common/labels';
import { Alert, Confirm, Empty, Header, Option, Pills, Screen, Section, useCommand } from '../common/ui';
import { usageText } from './FeatureSheet';
import { oddsText } from './Invent';
import './board.css';

type Col = 'ideas' | 'todo' | 'doing' | 'live';
type Run = ReturnType<typeof useCommand>['run'];

export const KIND_LABEL: Record<CardKind, string> = { feature: 'Nouveauté', improve: 'Amélioration', bugs: 'Bugs', debt: 'Refonte du code', perf: 'Performances', design: 'Refonte visuelle' };

/** chip of a card: « Nouveauté », or « Invention », « Recherche », « Innovation » for an invented feature */
export function kindLabel(p: Product, c: Pick<BoardCard, 'kind' | 'featureId' | 'rework'>): string {
  if (c.rework) return 'Refonte';
  const inv = c.kind === 'feature' && c.featureId ? inventionOf(p, c.featureId) : undefined;
  if (inv) return inv.research ? 'Recherche' : inv.innovationId ? 'Innovation' : 'Invention';
  return KIND_LABEL[c.kind];
}

export const HEADING_LABEL: Record<Heading, string> = { growth: 'Utilisateurs', revenue: 'Revenus', quality: 'Qualité', debt: 'Dette' };

const HEADING_HINT: Record<Heading, string> = {
  growth: 'Les nouveautés que les utilisateurs attendent d’abord, livrées vite quand le code le permet.',
  revenue: 'Ce qui rapporte le plus : fonctionnalités prisées des segments qui paient et serveurs qui tiennent la charge.',
  quality: 'Bugs et améliorations avant les nouveautés.',
  debt: 'La refonte du code d’abord, pour aller plus vite ensuite.',
};

/** « ≈ 4 jours de dév. · 1 jour de design » for a person of level 5 */
export function leftText(rem: Partial<SkillMap>): string {
  const parts = SKILLS.filter((k) => (rem[k] ?? 0) > 0.5).map((k) => `${workDuration(referenceDays(rem[k] ?? 0))} de ${SKILL_SHORT[k]}`);
  return parts.length ? `≈ ${parts.join(' · ')}` : 'Presque fini';
}

/** 0..100 */
export function cardProgress(p: Product, c: BoardCard): number {
  const w = cardWork(p, c);
  const total = sumWork(w.total);
  return total ? (100 * Math.min(total, sumWork(w.done))) / total : 0;
}

/** who works on each card right now: people on the board (by priority) and people put on a card directly */
export function boardWorkers(g: GameState, p: Product): Map<string, Person[]> {
  const out = new Map<string, Person[]>();
  const add = (id: string, x: Person) => out.set(id, [...(out.get(id) ?? []), x]);
  for (const x of g.people) {
    let t = x.task;
    if (!t || !('productId' in t) || t.productId !== p.id || x.hiredDay > g.clock.day) continue;
    if (t.kind === 'board') t = boardTaskFor(g, DATA, x, p.id);
    if (t?.kind === 'feature') add(`f:${t.featureId}`, x);
    else if (t?.kind === 'card') add(t.cardId, x);
  }
  return out;
}

/** panel width (px) from which the columns go side by side */
const COLUMNS_MIN = 620;

/** width of an element, kept up to date (0 until mounted, and on the server) */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function judgementLabel(v: number): string {
  if (v >= 0.7) return 'Très bon jugement';
  if (v >= 0.5) return 'Bon jugement';
  if (v >= 0.35) return 'Se trompe parfois';
  return 'Se trompe souvent';
}

export function Board({ g, product: p }: { g: GameState; product: Product }) {
  const phone = useIsPhone();
  useWidePanel(!phone);
  const [box, width] = useWidth();
  // columns side by side once the panel has room for them (large screens, wide panel); one at a time otherwise
  const side = width >= COLUMNS_MIN;
  const [col, setCol] = useState<Col>('todo');
  const { run, error } = useCommand();
  const cards = boardCards(p);
  const doing = cards.filter((c) => cardStarted(p, c));
  const todo = cards.filter((c) => !cardStarted(p, c));
  const ideas = [...(p.board?.ideas ?? [])].sort((a, b) => b.demand - a.demand || b.day - a.day);
  const live = p.features.filter((f) => f.status === 'live');
  const workers = boardWorkers(g, p);
  const pm = pilotOf(g, p);
  const auto = !!p.board?.auto && !!pm;
  const closed = p.stage === 'closed';

  /** moves a card above (or below) its neighbour of the same column, whatever lies between them in the list */
  const move = (c: BoardCard, list: BoardCard[], dir: 'up' | 'down') => {
    const i = list.indexOf(c);
    const other = list[dir === 'up' ? i - 1 : i + 1];
    if (!other) return;
    const steps = Math.abs(cards.indexOf(c) - cards.indexOf(other));
    for (let k = 0; k < steps; k++) if (!run({ type: 'product/moveCard', productId: p.id, cardId: c.id, to: dir }).ok) break;
  };

  const column = (id: Col): ReactNode => {
    switch (id) {
      case 'ideas':
        return ideas.length ? (
          ideas.map((i) => <IdeaView key={i.id} g={g} product={p} idea={i} run={run} />)
        ) : (
          <Empty>{p.stage === 'live' ? 'Les idées des utilisateurs, les bugs signalés et ce que font les concurrents arrivent ici de temps en temps.' : 'Les idées arriveront une fois le produit en ligne.'}</Empty>
        );
      case 'todo':
        return (
          <>
            {todo.length ? todo.map((c, i) => <CardView key={c.id} g={g} product={p} card={c} rank={cards.indexOf(c) + 1} workers={workers.get(c.id) ?? []} run={run} first={i === 0} last={i === todo.length - 1} onMove={(d) => move(c, todo, d)} />) : <Empty>Rien à faire pour l’instant.</Empty>}
            {!closed && <AddCards g={g} product={p} run={run} />}
          </>
        );
      case 'doing':
        return doing.length ? (
          doing.map((c, i) => <CardView key={c.id} g={g} product={p} card={c} rank={cards.indexOf(c) + 1} workers={workers.get(c.id) ?? []} run={run} first={i === 0} last={i === doing.length - 1} onMove={(d) => move(c, doing, d)} />)
        ) : (
          <Empty>Aucune carte commencée. L’équipe du tableau prend les cartes « À faire » dans l’ordre.</Empty>
        );
      case 'live':
        return <LiveColumn g={g} product={p} run={run} />;
    }
  };

  const cols: { id: Col; label: string; count: number }[] = [
    { id: 'ideas', label: 'Idées', count: ideas.length },
    { id: 'todo', label: 'À faire', count: todo.length },
    { id: 'doing', label: 'En cours', count: doing.length },
    { id: 'live', label: 'En ligne', count: live.length },
  ];

  return (
    <Screen>
      <Header
        title={`Tableau de ${p.name}`}
        sub={auto && pm ? `Piloté par ${shortName(pm)} · cap ${HEADING_LABEL[p.board!.heading].toLowerCase()}` : 'Manuel : tu fixes les priorités'}
        onBack={() => store.open('produits', p.id)}
      />
      <div ref={box} className={`pb-root ${side ? 'side' : ''}`}>
        {error && <Alert>{error}</Alert>}
        {!closed && (
          <div className="pb-top">
            <PilotCard g={g} product={p} />
            <TeamCard g={g} product={p} />
          </div>
        )}
        {!side ? (
          <>
            <Pills label="Colonnes du tableau" options={cols.map((c) => ({ id: c.id, label: `${c.label} (${c.count})` }))} value={col} onChange={setCol} />
            <div className="pb-colbody">{column(col)}</div>
          </>
        ) : (
          <>
            <section className="pb-col" aria-label="Idées">
              <ColHead label="Idées" count={ideas.length} />
              <div className="pb-ideas">{column('ideas')}</div>
            </section>
            <div className="pb-cols">
              {cols
                .filter((c) => c.id !== 'ideas')
                .map((c) => (
                  <section key={c.id} className="pb-col" aria-label={c.label}>
                    <ColHead label={c.label} count={c.count} />
                    {column(c.id)}
                  </section>
                ))}
            </div>
          </>
        )}
      </div>
    </Screen>
  );
}

// ——— cards ———

function ColHead({ label, count }: { label: string; count: number }) {
  return (
    <div className="k-between pb-colhead">
      <span className="k-kicker">{label}</span>
      <span className="k-chip">{count}</span>
    </div>
  );
}

function ValueChips({ product: p, value }: { product: Product; value: Record<string, number> }) {
  const type = productType(p.typeId);
  const entries = Object.entries(value).filter(([, v]) => v > 0);
  if (!entries.length) return null;
  return (
    <div className="pn-wrap">
      {entries.map(([seg, v]) => (
        <Chip key={seg} tone={v >= 7 ? 'ok' : undefined}>
          {type?.segments.find((s) => s.id === seg)?.name ?? seg} +{v.toLocaleString('fr-FR')}
        </Chip>
      ))}
    </div>
  );
}

function effectText(p: Product, c: Pick<BoardCard, 'kind' | 'level' | 'amount'>): string | null {
  switch (c.kind) {
    case 'bugs':
      return `${formatNumber(Math.round(p.bugs))} bug${p.bugs >= 2 ? 's' : ''} ouvert${p.bugs >= 2 ? 's' : ''} : la qualité remonte à chaque correction.`;
    case 'debt':
      return `Dette ${Math.round(p.debt)} sur 100 : tout se développe plus vite une fois remboursée.`;
    case 'perf':
      return `Chaque serveur tient ${pct(Math.round(PERF_CAPACITY * 100))} d’utilisateurs de plus.`;
    default:
      return null;
  }
}

function CardView({ g, product: p, card: c, rank, workers, run, first, last, onMove }: { g: GameState; product: Product; card: BoardCard; rank: number; workers: Person[]; run: Run; first: boolean; last: boolean; onMove: (d: 'up' | 'down') => void }) {
  const [asking, setAsking] = useState(false);
  const title = cardTitle(DATA, p, c);
  const blocked = cardBlocked(DATA, p, c);
  const started = cardStarted(p, c);
  const mode = cardMode(p, c);
  const prog = cardProgress(p, c);
  const effect = effectText(p, c);
  const closed = p.stage === 'closed';
  const inv = c.kind === 'feature' && c.featureId ? inventionOf(p, c.featureId) : undefined;
  return (
    <article className="pb-card" aria-label={title}>
      <div className="k-between">
        <span className="pn-wrap">
          <Chip tone={c.kind === 'feature' ? 'accent' : undefined}>{kindLabel(p, c)}</Chip>
          {c.by === 'pm' && p.board?.auto && <span className="pn-tag">{pilotOf(g, p)?.role === 'product' ? 'Chef de produit' : 'Pilote'}</span>}
        </span>
        <span className="pn-tag pn-num" style={{ whiteSpace: 'nowrap', alignSelf: 'flex-start' }}>Priorité {rank}</span>
      </div>
      <span className="pn-name">{title}</span>
      {blocked && <span className="k-muted pn-warn">{blocked}</span>}
      {(c.demand ?? 0) > 0 && <span className="k-muted">Demandée par {formatNumber(c.demand!)} utilisateur{(c.demand ?? 0) > 1 ? 's' : ''}</span>}
      {inv ? <InventionInfo g={g} product={p} inv={inv} fast={mode === 'fast'} /> : <ValueChips product={p} value={cardValue(DATA, p, c)} />}
      {effect && <span className="k-muted">{effect}</span>}
      {started && (
        <div className="k-row">
          <div className="pn-grow"><Bar pct={prog} height={6} /></div>
          <b className="pn-accent pn-num" style={{ fontSize: 13 }}>{pct(Math.round(prog))}</b>
        </div>
      )}
      <span className="k-muted">Reste {leftText(remainingOf(cardWork(p, c)))}</span>
      <span className="k-muted">{workers.length ? `Dessus : ${workers.map(shortName).join(', ')}` : 'Personne dessus pour l’instant'}</span>
      {mode && !closed && <PaceBlock g={g} product={p} card={c} mode={mode} run={run} />}
      {!closed &&
        (asking ? (
          <Confirm question={`Retirer « ${title} » ? Le travail déjà fait est perdu.`} confirm="Retirer" onCancel={() => setAsking(false)} onConfirm={() => run({ type: 'product/removeCard', productId: p.id, cardId: c.id }, () => setAsking(false))} />
        ) : (
          <div className="pb-actions">
            <IconBtn icon="up" kind="soft" label={`Monter « ${title} »`} disabled={first} onClick={() => onMove('up')} />
            <IconBtn icon="down" kind="soft" label={`Descendre « ${title} »`} disabled={last} onClick={() => onMove('down')} />
            <IconBtn icon="trash" kind="soft" label={`Retirer « ${title} »`} onClick={() => (started ? setAsking(true) : run({ type: 'product/removeCard', productId: p.id, cardId: c.id }))} />
            <Btn kind="soft" label={`Renvoyer « ${title} » vers les idées`} onClick={() => run({ type: 'product/moveCard', productId: p.id, cardId: c.id, to: 'ideas' })}>Vers idées</Btn>
          </div>
        ))}
    </article>
  );
}

function ideaSource(p: Product, i: BoardIdea): string {
  const seg = productType(p.typeId)?.segments.find((s) => s.id === i.segment)?.name;
  const inv = i.kind === 'feature' && i.featureId ? inventionOf(p, i.featureId) : undefined;
  if (inv && i.source !== 'player') {
    if (inv.author === 'founder') return 'Une idée qui t’est venue';
    if (inv.author === 'player') return 'Ton invention';
    if (inv.author === 'team') return 'Inventée par l’équipe';
    return `Inventée par ${firstName(inv.author)}`;
  }
  switch (i.source) {
    case 'users':
      return `Demandée par environ ${formatNumber(i.demand)} utilisateur${i.demand > 1 ? 's' : ''}${seg ? ` (${seg.toLowerCase()})` : ''}`;
    case 'reports':
      return `Signalés par ${formatNumber(i.demand)} utilisateur${i.demand > 1 ? 's' : ''}`;
    case 'competitor':
      return i.competitor ? `Vue chez ${i.competitor}` : 'Vue chez un concurrent';
    case 'team':
      return 'Proposée par l’équipe';
    case 'player':
      return i.demand > 0 ? `Mise de côté · demandée par ${formatNumber(i.demand)} utilisateurs` : 'Mise de côté';
  }
}

/** demand compared with the product's users: forte, moyenne, faible */
function demandLevel(p: Product, i: BoardIdea): { text: string; tone?: 'ok' | 'warn' } | null {
  if (i.demand <= 0) return null;
  const r = i.demand / Math.max(5, p.users * 0.005);
  if (r >= 1) return { text: 'Demande forte', tone: 'ok' };
  if (r >= 0.4) return { text: 'Demande moyenne' };
  return { text: 'Demande faible' };
}

function IdeaView({ g, product: p, idea: i, run }: { g: GameState; product: Product; idea: BoardIdea; run: Run }) {
  const title = cardTitle(DATA, p, i);
  const level = demandLevel(p, i);
  const def = i.featureId ? productFeature(p, i.featureId) : undefined;
  const inv = i.kind === 'feature' && i.featureId ? inventionOf(p, i.featureId) : undefined;
  const work = i.kind === 'feature' ? def?.work : i.kind === 'improve' && def ? improveWork(def, i.level ?? 2) : i.kind === 'perf' ? { dev: PERF_WORK[i.level ?? 1] } : undefined;
  const kept = i.done && sumWork(i.done) > 0;
  return (
    <article className="pb-card idea" aria-label={title}>
      <div className="k-between">
        <Chip tone={i.kind === 'feature' ? 'accent' : undefined}>{kindLabel(p, i)}</Chip>
        {level && <Chip tone={level.tone}>{level.text}</Chip>}
      </div>
      <span className="pn-name">{title}</span>
      <span className="k-muted">{ideaSource(p, i)} · le {formatDate(i.day)}</span>
      {i.race && i.race.day > g.clock.day && <Chip tone="warn">{i.race.rival} la sort {inDaysText(i.race.day - g.clock.day)}</Chip>}
      {i.race && i.race.day <= g.clock.day && <span className="k-muted">{i.race.rival} l’a déjà sortie.</span>}
      {inv ? <InventionInfo g={g} product={p} inv={inv} fast={i.mode === 'fast'} /> : <ValueChips product={p} value={cardValue(DATA, p, i)} />}
      {effectText(p, i) && <span className="k-muted">{effectText(p, i)}</span>}
      {work && <span className="k-muted">{kept ? 'Travail déjà commencé, gardé · ' : ''}{leftText(work)}</span>}
      {p.stage !== 'closed' && (
        <div className="pn-btns">
          <Btn kind="plain" label={`Écarter « ${title} »`} onClick={() => run({ type: 'product/dismissIdea', productId: p.id, ideaId: i.id })}>Écarter</Btn>
          <Btn label={`Mettre « ${title} » à faire`} onClick={() => run({ type: 'product/promoteIdea', productId: p.id, ideaId: i.id })}>À faire</Btn>
        </div>
      )}
    </article>
  );
}

// ——— adding cards ———

function AddCards({ g, product: p, run }: { g: GameState; product: Product; run: Run }) {
  const [open, setOpen] = useState(false);
  const cards = boardCards(p);
  const improvable = p.features.filter((f) => f.status === 'live' && featureLevel(f) < MAX_LEVEL && !cards.some((c) => c.kind === 'improve' && c.featureId === f.id));
  const extra: { kind: CardKind; label: string; hint: string }[] = [
    { kind: 'bugs', label: p.bugs >= 1 ? `Corriger les bugs (${formatNumber(Math.round(p.bugs))})` : 'Corriger les bugs', hint: 'Remonte la qualité perçue.' },
    { kind: 'debt', label: p.debt >= 1 ? `Refonte du code (dette ${Math.round(p.debt)})` : 'Refonte du code', hint: 'Rembourse la dette qui ralentit l’équipe.' },
    { kind: 'perf', label: (p.perf ?? 0) >= MAX_PERF ? 'Performances au plus haut' : `Performances, niveau ${(p.perf ?? 0) + 1}`, hint: `Chaque serveur tient ${pct(Math.round(PERF_CAPACITY * 100))} d’utilisateurs de plus.` },
    { kind: 'design', label: (p.redesign ?? 0) >= MAX_REDESIGN ? 'Refontes visuelles faites' : `Refonte visuelle, niveau ${(p.redesign ?? 0) + 1}`, hint: `+${Math.round(REDESIGN_CONVERSION * 100)} % de nouveaux utilisateurs. Un designer la fait 2,5 fois plus vite que les autres.` },
  ];
  return (
    <div className="pb-add">
      <Btn kind="primary" icon="add" onClick={() => store.open('produits', `${p.id}:features`)}>Nouvelle fonctionnalité</Btn>
      <Btn icon="techno" onClick={() => store.open('produits', `${p.id}:invent`)}>Inventer une fonctionnalité</Btn>
      <Btn icon="flag" onClick={() => store.open('produits', `${p.id}:research`)}>Innovations de rupture</Btn>
      {open ? (
        <>
          {improvable.map((f) => {
            const def = productFeature(p, f.id);
            if (!def) return null;
            const level = featureLevel(f) + 1;
            return (
              <div key={f.id} className="pb-addrow">
                <div className="pn-col pn-min0">
                  <span className="pn-name">{def.name}, niveau {level}</span>
                  <span className="k-muted">{leftText(improveWork(def, level))}</span>
                </div>
                <Btn label={`Améliorer ${def.name}`} onClick={() => run({ type: 'product/planCard', productId: p.id, kind: 'improve', featureId: f.id })}>Améliorer</Btn>
              </div>
            );
          })}
          {p.stage === 'live' &&
            extra.map((x) => {
              const refusal = cardRefusal(g, DATA, p, x.kind);
              const work = x.kind === 'perf' && (p.perf ?? 0) < MAX_PERF ? { dev: PERF_WORK[(p.perf ?? 0) + 1] } : x.kind === 'design' && (p.redesign ?? 0) < MAX_REDESIGN ? { design: REDESIGN_WORK[(p.redesign ?? 0) + 1] } : null;
              return (
                <div key={x.kind} className="pb-addrow">
                  <div className="pn-col pn-min0">
                    <span className="pn-name">{x.label}</span>
                    <span className="k-muted">{refusal ?? (work ? `${x.hint} ${leftText(work)}` : x.hint)}</span>
                  </div>
                  <Btn disabled={!!refusal} label={x.label} onClick={() => run({ type: 'product/planCard', productId: p.id, kind: x.kind })}>Ajouter</Btn>
                </div>
              );
            })}
          {!improvable.length && p.stage !== 'live' && <span className="k-muted">Les améliorations, corrections et refontes viendront une fois le produit en ligne.</span>}
          <Btn kind="plain" onClick={() => setOpen(false)}>Fermer</Btn>
        </>
      ) : (
        <Btn onClick={() => setOpen(true)}>Améliorer, corriger, accélérer</Btn>
      )}
    </div>
  );
}

function LiveColumn({ g, product: p, run }: { g: GameState; product: Product; run: Run }) {
  const live = p.features.filter((f) => f.status === 'live');
  const cards = boardCards(p);
  const done = p.board?.done ?? [];
  if (!live.length) return <Empty>Les fonctionnalités terminées s’affichent ici.</Empty>;
  const w = featureWeights(g, p);
  return (
    <>
      {live.map((f) => {
        const def = productFeature(p, f.id);
        const v = featureView(g, DATA, p, f, w);
        const level = featureLevel(f);
        const plannedCard = cards.find((c) => c.kind === 'improve' && c.featureId === f.id);
        const canImprove = level < MAX_LEVEL && !plannedCard && p.stage !== 'closed';
        return (
          <div key={f.id} className="pb-card live">
            <div className="k-between">
              <button type="button" className="pb-featlink pn-name pn-min0" onClick={() => store.open('produits', `${p.id}:feature:${f.id}`)}>
                {v?.name ?? def?.name ?? f.id}
              </button>
              <Chip tone={level > 1 ? 'ok' : undefined}>Niveau {level}</Chip>
            </div>
            {v && p.stage === 'live' && <span className="k-muted">Utilisée par {usageText(v.useShown)} des utilisateurs</span>}
            {inventionOf(p, f.id) && <LiveInvention inv={inventionOf(p, f.id)!} />}
            {plannedCard && <span className="k-muted">{plannedCard.rework ? 'Refonte prévue' : 'Amélioration prévue'}</span>}
            {canImprove && (
              <Btn label={`Améliorer ${def?.name ?? f.id}`} onClick={() => run({ type: 'product/planCard', productId: p.id, kind: 'improve', featureId: f.id })}>
                Améliorer au niveau {level + 1}
              </Btn>
            )}
          </div>
        );
      })}
      {(p.perf ?? 0) > 0 && <span className="k-muted">Performances niveau {p.perf} : serveurs {pct(Math.round(PERF_CAPACITY * 100 * (p.perf ?? 0)))} plus efficaces.</span>}
      {done.length > 0 && (
        <div className="pn-col">
          <span className="k-kicker">Terminé récemment</span>
          {done.slice(0, 6).map((d, k) => (
            <span key={k} className="k-muted">
              {formatDate(d.day)} · {cardTitle(DATA, p, d)}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

// ——— who decides ———

function PilotCard({ g, product: p }: { g: GameState; product: Product }) {
  const { run, error } = useCommand();
  const [choosing, setChoosing] = useState(false);
  const pms = g.people.filter((x) => x.role === 'product');
  const pm = managerOf(g, p);
  const head = pm ? undefined : productHeadFor(g, p);
  const pilot = pm ?? head;
  const b = p.board;
  const auto = !!b?.auto && !!pilot;
  const headLine = head && (
    <div className="k-between">
      <div className="pn-col pn-min0" style={{ gap: 0 }}>
        <span className="pn-name">{shortName(head)}, responsable produit</span>
        <span className="k-muted">{judgementLabel(judgement(head))} · pilote le tableau en plus de son travail</span>
      </div>
      <Btn kind="plain" onClick={() => store.open('equipe', `org:${head.id}`)}>Organisation</Btn>
    </div>
  );
  if (!pms.length)
    return (
      <Section title="Pilotage" right={auto ? 'Automatique' : 'Manuel'}>
        {error && <Alert>{error}</Alert>}
        {head ? (
          <>
            {headLine}
            <AutoControls g={g} product={p} pilot={head} auto={auto} run={run} />
          </>
        ) : (
          <>
            <span className="pn-text">Tu tries les idées et tu fixes les priorités. Un chef de produit peut piloter ce tableau à ta place, avec le cap que tu lui donnes ; un responsable produit nommé dans l’organigramme aussi, en plus de son travail.</span>
            <div className="pn-btns">
              <Btn icon="hire" onClick={() => store.open('equipe', 'hire:product')}>Recruter un chef de produit</Btn>
              {g.people.length > 1 && <Btn kind="plain" onClick={() => store.open('equipe', 'org')}>Organisation</Btn>}
            </div>
          </>
        )}
      </Section>
    );
  const led = (x: Person) => g.products.filter((q) => q.id !== p.id && q.stage !== 'closed' && q.board?.managerId === x.id).length;
  const choose = (personId: string | null) => run({ type: 'product/setManager', productId: p.id, personId }, () => setChoosing(false));
  return (
    <Section title="Pilotage" right={auto ? 'Automatique' : 'Manuel'}>
      {error && <Alert>{error}</Alert>}
      {pm && !choosing ? (
        <div className="k-between">
          <div className="pn-col pn-min0" style={{ gap: 0 }}>
            <span className="pn-name">{shortName(pm)}, chef de produit {SENIORITY_LABEL[pm.seniority].toLowerCase()}</span>
            <span className="k-muted">{judgementLabel(judgement(pm))} · {led(pm) + 1} produit{led(pm) > 0 ? 's' : ''} sur {MANAGER_PRODUCTS[pm.seniority]}</span>
          </div>
          <Btn kind="plain" onClick={() => setChoosing(true)}>Changer</Btn>
        </div>
      ) : (
        <>
          {headLine}
          <div className="pn-gap" role="radiogroup" aria-label="Qui mène le tableau">
            <Option round on={!pm} onClick={() => choose(null)} label={head ? `Laisser ${shortName(head)}, responsable produit, mener le tableau` : 'Toi : tu gères le tableau'}>
              <span className="pn-name">{head ? `${shortName(head)}, responsable produit` : 'Toi'}</span>
              <span className="k-muted">{head ? 'Pilote en plus de son travail.' : 'Tu tries les idées et tu fixes les priorités.'}</span>
            </Option>
            {pms.map((x) => {
              const n = led(x);
              const max = MANAGER_PRODUCTS[x.seniority];
              return (
                <Option key={x.id} round on={pm?.id === x.id} disabled={pm?.id !== x.id && n >= max} onClick={() => choose(x.id)} label={`Confier le tableau à ${shortName(x)}`}>
                  <div className="k-between">
                    <span className="pn-name">{shortName(x)}</span>
                    <Chip>{SENIORITY_LABEL[x.seniority]}</Chip>
                  </div>
                  <span className="k-muted">{judgementLabel(judgement(x))} · mène déjà {n} produit{n > 1 ? 's' : ''} sur {max}</span>
                </Option>
              );
            })}
          </div>
        </>
      )}
      {pilot && <AutoControls g={g} product={p} pilot={pilot} auto={auto} run={run} />}
    </Section>
  );
}

/** manual or automatic, the heading, and the last decisions of whoever pilots the board */
function AutoControls({ g, product: p, pilot, auto, run }: { g: GameState; product: Product; pilot: Person; auto: boolean; run: Run }) {
  const b = p.board;
  const heading: Heading = b?.heading ?? 'growth';
  const isPm = pilot.role === 'product' && b?.managerId === pilot.id;
  return (
    <>
      <Seg options={[{ id: 'manual', label: 'Manuel' }, { id: 'auto', label: 'Automatique' }]} value={auto ? 'auto' : 'manual'} onChange={(v) => run({ type: 'product/setAutopilot', productId: p.id, on: v === 'auto' })} />
      {!auto && <span className="k-muted">{shortName(pilot)} attend tes consignes : passe en automatique pour lui confier le tri des idées et l’ordre des cartes.</span>}
      {auto && (
        <>
          <Pills label="Cap du pilote" options={(Object.keys(HEADING_LABEL) as Heading[]).map((h) => ({ id: h, label: HEADING_LABEL[h] }))} value={heading} onChange={(h) => run({ type: 'product/setAutopilot', productId: p.id, on: true, heading: h })} />
          <span className="k-muted">Cap : {HEADING_HINT[heading].charAt(0).toLowerCase() + HEADING_HINT[heading].slice(1)} Les cartes que tu déplaces restent où tu les mets.</span>
        </>
      )}
      {auto && !managerOnDuty(g, pilot) && (
        <>
          <Alert>{pilot.hiredDay > g.clock.day ? `${shortName(pilot)} n’est pas encore arrivé.` : isPm ? `${shortName(pilot)} n’est pas sur le pilotage des produits : le tableau n’avance pas.` : `${shortName(pilot)} se repose : le tableau attend son retour.`}</Alert>
          {isPm && pilot.hiredDay <= g.clock.day && <Btn onClick={() => run({ type: 'team/assign', personId: pilot.id, task: { kind: 'pm' } })}>Mettre {shortName(pilot)} au pilotage</Btn>}
        </>
      )}
      {auto && !!b?.decisions?.length && (
        <div className="pn-col">
          <span className="k-kicker">Dernières décisions</span>
          {b.decisions.slice(-3).reverse().map((d, k) => (
            <span key={k} className="k-muted">
              {formatDate(d.day)} · {d.text}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/** the pace of a card: normal or as fast as possible, both delivery dates, what speed costs, and the race if a
 *  competitor prepares the same thing */
function PaceBlock({ g, product: p, card: c, mode, run }: { g: GameState; product: Product; card: BoardCard; mode: 'careful' | 'fast'; run: Run }) {
  const v = paceView(g, DATA, p, c);
  if (!v) return null;
  const set = (m: 'careful' | 'fast') => run({ type: 'product/setCardMode', productId: p.id, cardId: c.id, mode: m });
  const eta = (d: number | null) => (d === null ? 'personne dessus' : inDaysText(d));
  // nothing at stake: one line, going fast stays one tap away
  if (!v.race && mode === 'careful')
    return (
      <div className="k-between pb-pace-line">
        <span className="k-muted">Rythme normal{v.normal !== null ? ` · en ligne ${inDaysText(v.normal)}` : ''}</span>
        <Btn kind="plain" label={`Passer « ${cardTitle(DATA, p, c)} » au plus vite`} onClick={() => set('fast')}>Au plus vite</Btn>
      </div>
    );
  const gain = v.normal !== null && v.fast !== null ? v.normal - v.fast : 0;
  return (
    <div className="pb-pace">
      <span className="k-kicker">Cadence</span>
      {v.race && <span className="pn-wrap"><Chip tone={v.pick === 'fast' || (v.normal !== null && v.normal <= v.race.left) ? 'warn' : 'bad'}>Course contre {v.race.rival}</Chip></span>}
      <Seg options={[{ id: 'careful', label: 'Normal' }, { id: 'fast', label: 'Au plus vite' }]} value={mode} onChange={set} />
      <span className="k-muted">
        Normal : en ligne {eta(v.normal)} · au plus vite : {eta(v.fast)}{gain > 0 ? ` (${gain} jour${gain > 1 ? 's' : ''} de gagnés)` : ''}
      </span>
      <span className="k-muted">Au plus vite : environ {Math.max(1, Math.round(v.debt))} point{Math.round(v.debt) > 1 ? 's' : ''} de dette et {Math.max(1, Math.round(v.bugs))} bug{Math.round(v.bugs) > 1 ? 's' : ''} de plus, qui ralentiront la suite et feront tomber les serveurs plus souvent.</span>
      {v.race && <span className="pn-text" style={{ fontSize: 14 }}>{v.race.rival} sort la sienne {inDaysText(v.race.left)}. {v.why}</span>}
    </div>
  );
}

function TeamCard({ g, product: p }: { g: GameState; product: Product }) {
  const [picking, setPicking] = useState(false);
  const on = g.people.filter((x) => x.task?.kind === 'board' && x.task.productId === p.id);
  const rem: Partial<SkillMap> = {};
  for (const c of boardCards(p)) for (const [k, v] of Object.entries(remainingOf(cardWork(p, c)))) rem[k as keyof SkillMap] = (rem[k as keyof SkillMap] ?? 0) + (v ?? 0);
  const work = sumWork(rem) ? rem : { dev: 1 };
  return (
    <Section title="Équipe du tableau" right={on.length ? `${on.length} personne${on.length > 1 ? 's' : ''}` : undefined}>
      <span className="k-muted">
        {on.length
          ? `${on.map(shortName).join(', ')} : chacun prend la première carte « À faire » qui demande ses compétences.`
          : 'Personne ne travaille sur le tableau. Les personnes affectées prennent les cartes dans l’ordre des priorités, chacune selon ses compétences.'}
      </span>
      {picking ? <AssignPicker g={g} task={{ kind: 'board', productId: p.id }} work={work} techId={p.stack.lang} onDone={() => setPicking(false)} /> : <Btn onClick={() => setPicking(true)}>Affecter au tableau</Btn>}
    </Section>
  );
}

// ——— invented features ———

/** what an invented card is about: its angle and ambition, its odds (research: it may fail) */
function InventionInfo({ g, product: p, inv, fast }: { g: GameState; product: Product; inv: InventedFeature; fast: boolean }) {
  if (inv.innovationId) {
    return (
      <div className="pn-col">
        <span className="k-muted">{inv.research ? 'Projet de recherche : il peut échouer, une partie du travail serait alors perdue.' : 'Innovation déjà sur le marché : moins puissante pour qui arrive après.'}</span>
        <Btn kind="plain" onClick={() => store.open('produits', `${p.id}:research`)}>Voir les innovations</Btn>
      </div>
    );
  }
  const odds = oddsText(inventionOdds(g, DATA, p, inv, fast));
  const segs = productType(p.typeId)?.segments.filter((x) => inv.segments.includes(x.id)).map((x) => x.name.toLowerCase()) ?? [];
  return (
    <>
      <div className="pn-wrap">
        <Chip>{ANGLE_NAME[inv.angle]}</Chip>
        <Chip>Ambition {AMBITION_NAME[inv.ambition].toLowerCase()}</Chip>
        <Chip tone={odds.tone}>{odds.text}</Chip>
      </div>
      {segs.length > 0 && <span className="k-muted">Pour : {segs.join(', ')}</span>}
    </>
  );
}

/** an invented feature online: how the users took it (or that they will see it at launch) */
function LiveInvention({ inv }: { inv: InventedFeature }) {
  if (inv.innovationId) return <span className="pn-wrap"><Chip tone="accent">{inv.research ? 'Ton invention' : 'Innovation'}</Chip></span>;
  if (!inv.revealed || !inv.outcome) return <span className="k-muted">Invention : les utilisateurs la découvriront au lancement.</span>;
  const tone = inv.outcome === 'hit' ? 'ok' : inv.outcome === 'flop' ? 'bad' : undefined;
  return (
    <span className="pn-wrap">
      <Chip tone={tone}>{OUTCOME_NAME[inv.outcome]}</Chip>
      <span className="k-muted">{ANGLE_NAME[inv.angle]}</span>
    </span>
  );
}
