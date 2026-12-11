// Breakthrough innovations for a product (sub « <productId>:research »): the ones within reach (a research project,
// riskier the further ahead of its time), the ones already on the market (an ordinary feature, weaker), the product's
// own, and those not possible yet. Exact years are never shown: « très en avance sur son temps ».
import { useState } from 'react';
import type { GameState, Person, Product, SkillMap } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { effectLines, innovationsFor, MAX_ADVANCE, PATENT_MONTHS, type InnovationView } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Bar, Btn, Chip } from '../../kit';
import { featureProgress, hourlyRate, HOURS_PER_DAY, referenceDays, sumWork } from '../common/derive';
import { pct, workDuration } from '../common/labels';
import { Alert, Empty, Header, Pills, Screen, Section, useCommand } from '../common/ui';
import { workText } from './CreateProduct';

type Tab = 'reach' | 'market' | 'mine' | 'later';
type Run = ReturnType<typeof useCommand>['run'];

/** where an innovation stands in time, never with its year */
function timing(v: InventionLike): { text: string; tone?: 'ok' | 'warn' | 'accent' } {
  if (v.status === 'player') return { text: 'Ton invention', tone: 'ok' };
  if (v.status === 'copied') return { text: 'Copiée par les concurrents' };
  if (v.status === 'world') return { text: 'Déjà sur le marché' };
  if (v.advance > 4) return { text: 'Très en avance sur son temps', tone: 'accent' };
  if (v.advance > 2) return { text: 'En avance sur son temps', tone: 'accent' };
  if (v.advance > 0.75) return { text: 'Un peu en avance' };
  return { text: 'Dans l’air du temps', tone: 'ok' };
}
type InventionLike = Pick<InnovationView, 'status' | 'advance'>;

function risk(chance: number): { text: string; tone?: 'ok' | 'warn' | 'bad' } {
  if (chance >= 0.75) return { text: 'Risque faible', tone: 'ok' };
  if (chance >= 0.5) return { text: 'Risque moyen' };
  if (chance >= 0.3) return { text: 'Risque élevé', tone: 'warn' };
  return { text: 'Risque très élevé', tone: 'bad' };
}

/** people on the product's board (the founder when nobody) */
function boardTeam(g: GameState, p: Product): Person[] {
  const team = g.people.filter((x) => x.task?.kind === 'board' && x.task.productId === p.id && x.hiredDay <= g.clock.day);
  return team.length ? team : g.people.filter((x) => x.founder);
}

/** « environ 2 mois avec l’équipe du tableau (3 personnes) », « environ 7 mois avec toi seul » */
function durationText(g: GameState, p: Product, work: Partial<SkillMap>): string {
  const pts = sumWork(work);
  const team = boardTeam(g, p);
  const rate = team.reduce((a, x) => a + hourlyRate(x, work, p.stack.lang), 0);
  if (rate <= 0) return `environ ${workDuration(referenceDays(pts))} pour une personne`;
  const days = pts / rate / HOURS_PER_DAY;
  const who = team.length === 1 && team[0].founder ? 'toi seul' : `l’équipe du tableau (${team.length} personne${team.length > 1 ? 's' : ''})`;
  return `environ ${workDuration(days)} avec ${who}`;
}

export function Research({ g, product: p }: { g: GameState; product: Product }) {
  const { run, error } = useCommand();
  const views = innovationsFor(g, DATA, p);
  const groups: Record<Tab, InnovationView[]> = {
    reach: views.filter((v) => v.mode === 'research'),
    market: views.filter((v) => v.mode === 'catchup'),
    mine: views.filter((v) => v.mode === 'mine' || v.mode === 'running'),
    later: views.filter((v) => v.mode === 'blocked' && v.advance <= MAX_ADVANCE),
  };
  const unthinkable = views.filter((v) => v.mode === 'blocked' && v.advance > MAX_ADVANCE).length;
  const first: Tab = groups.mine.some((v) => v.mode === 'running') ? 'mine' : groups.reach.length ? 'reach' : groups.market.length ? 'market' : 'mine';
  const [tab, setTab] = useState<Tab>(first);
  const tabs: { id: Tab; label: string }[] = [
    { id: 'reach', label: `À ta portée (${groups.reach.length})` },
    { id: 'market', label: `Sur le marché (${groups.market.length})` },
    { id: 'mine', label: `Sur ${p.name} (${groups.mine.length})` },
    { id: 'later', label: `Pas encore (${groups.later.length})` },
  ];
  const closed = p.stage === 'closed';
  const list = groups[tab];
  return (
    <Screen>
      <Header title="Innovations" sub={p.name} onBack={() => store.open('produits', `${p.id}:board`)} />
      <Section>
        <span className="pn-text">
          Les grandes inventions qui changent un marché. En avance sur son temps, une innovation demande un projet de recherche long et risqué ; réussie, elle fait parler de toi et les concurrents mettent des mois à la copier. Une fois sur le marché, tout le monde peut l’ajouter, en moins puissant.
        </span>
      </Section>
      {!views.length && <Section><Empty>Aucune grande innovation connue ne concerne ce type de produit.</Empty></Section>}
      {views.length > 0 && <Pills label="Innovations" options={tabs} value={tab} onChange={setTab} />}
      {error && <Alert>{error}</Alert>}
      {views.length > 0 && !list.length && (
        <Section>
          <Empty>
            {tab === 'reach' && 'Rien à chercher pour l’instant : les innovations de ce marché sont déjà là, ou encore impossibles.'}
            {tab === 'market' && 'Aucune innovation de ce marché n’est encore sortie.'}
            {tab === 'mine' && `${p.name} n’a encore aucune grande innovation. Lance une recherche ou ajoute une innovation déjà sur le marché.`}
            {tab === 'later' && 'Rien de bloqué : tout ce qui est imaginable aujourd’hui est à ta portée.'}
          </Empty>
        </Section>
      )}
      {list.map((v) => (
        <InnovationCard key={v.def.id} g={g} product={p} v={v} run={run} closed={closed} />
      ))}
      {tab === 'later' && unthinkable > 0 && <p className="k-muted">Et {unthinkable === 1 ? 'une autre idée encore impensable' : `${unthinkable} autres idées encore impensables`} aujourd’hui.</p>}
    </Screen>
  );
}

function InnovationCard({ g, product: p, v, run, closed }: { g: GameState; product: Product; v: InnovationView; run: Run; closed: boolean }) {
  const t = timing(v);
  const r = risk(v.chance);
  const effects = effectLines(v.def, v.strength);
  const progress = v.feature && v.feature.status !== 'live' ? featureProgress(v.feature) : null;
  return (
    <Section title={v.def.name}>
      <div className="pn-wrap">
        <Chip tone={t.tone}>{t.text}</Chip>
        {v.mode === 'research' && <Chip tone={r.tone}>{r.text}</Chip>}
        {v.mode === 'running' && <Chip tone="accent">{v.invention?.research ? 'Recherche en cours' : 'Sur le tableau'}</Chip>}
      </div>
      <span className="pn-text">{v.def.blurb}</span>
      <div className="pn-wrap" aria-label="Effet promis">
        {effects.map((e) => (
          <Chip key={e} tone={e.startsWith('Serveurs') ? 'warn' : undefined}>{e}</Chip>
        ))}
      </div>
      {v.mode === 'catchup' && <span className="k-muted">D’autres l’ont déjà : ajoutée maintenant, elle n’apporte qu’une partie de l’effet ({pct(Math.round(v.strength * 100))}).</span>}
      {v.opens && v.mode !== 'catchup' && <Alert tone="info">Réussie, elle t’ouvre avant tout le monde le marché « {v.opens.name} ».</Alert>}
      {v.missing.length > 0 && v.mode !== 'catchup' && (
        <span className="k-muted">
          Il manque encore {v.missing.map((m) => m.enabler.name.toLowerCase()).join(' et ')} : {v.mode === 'blocked' ? 'impossible pour l’instant.' : 'la recherche sera bien plus longue et plus risquée.'}
        </span>
      )}
      {(v.mode === 'research' || v.mode === 'catchup') && (
        <>
          <span className="k-muted">{workText(v.work)}</span>
          <span className="k-muted">Durée : {durationText(g, p, v.work)}.</span>
        </>
      )}
      {v.mode === 'research' && <span className="k-muted">Une recherche peut échouer : une partie du travail est perdue, le reste sert au prochain essai.</span>}
      {v.mode === 'blocked' && v.reason && <span className="k-muted pn-warn">{v.reason}</span>}
      {progress !== null && (
        <div className="k-row">
          <div className="pn-grow"><Bar pct={progress} height={6} /></div>
          <b className="pn-accent pn-num" style={{ fontSize: 13 }}>{pct(Math.round(progress))}</b>
        </div>
      )}
      {v.mode === 'mine' && <MineStatus g={g} product={p} v={v} run={run} />}
      {!closed && v.mode === 'research' && (
        <Btn kind="primary" icon="techno" disabled={!!v.reason} onClick={() => run({ type: 'product/research', productId: p.id, innovationId: v.def.id }, () => store.open('produits', `${p.id}:board`))}>
          Lancer la recherche
        </Btn>
      )}
      {v.mode === 'research' && v.reason && <span className="k-muted">{v.reason}</span>}
      {!closed && v.mode === 'catchup' && (
        <Btn icon="add" onClick={() => run({ type: 'product/research', productId: p.id, innovationId: v.def.id }, () => store.open('produits', `${p.id}:board`))}>
          Ajouter au tableau
        </Btn>
      )}
      {v.mode === 'running' && <Btn onClick={() => store.open('produits', `${p.id}:board`)}>Voir le tableau</Btn>}
    </Section>
  );
}

function MineStatus({ g, product: p, v, run }: { g: GameState; product: Product; v: InnovationView; run: Run }) {
  const st = g.lab?.states[v.def.id];
  const own = st?.by === 'player' && st.productId === p.id;
  return (
    <>
      {own && !st?.copied && <span className="k-muted">Les concurrents cherchent à la copier : ils y arriveront dans quelques mois{st?.patent ? ', bien plus tard grâce au brevet' : ''}.</span>}
      {own && st?.copied && <span className="k-muted">Les concurrents l’ont copiée : ton avance s’est réduite.</span>}
      {!own && <span className="k-muted">En ligne sur {p.name}, avec {pct(Math.round(v.strength * 100))} de l’effet d’origine.</span>}
      {v.patent?.filed && <Chip tone="ok">Brevet déposé</Chip>}
      {v.patent?.possible && (
        <>
          <span className="k-muted">Un brevet retarde les copies d’environ {PATENT_MONTHS} mois.</span>
          <Btn onClick={() => run({ type: 'product/patent', productId: p.id, innovationId: v.def.id })}>Déposer un brevet ({formatMoney(v.patent.cost)})</Btn>
        </>
      )}
    </>
  );
}
