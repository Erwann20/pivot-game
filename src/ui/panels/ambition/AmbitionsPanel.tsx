// Panel « ambitions »: null (stage, next stage, objectives, ranking, what is expected) · stages (every stage) ·
// ranking (the whole ranking of the tech fortunes) · career (career summary so far) · projects (big projects) ·
// pressure (what weighs on a big company). See docs/v1.md section 6.
import type { Objective, StageId } from '../../../engine/core/ambitionTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate, formatMoney, yearOf } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import {
  readAmbition,
  formatSharePrice,
  careerSummary,
  companyMetrics,
  nextStage,
  objectiveProgress,
  ranking,
  rewardText,
  STAGE_DEFS,
  stageIndex,
  stageProgress,
  stageRequirements,
  STAGES,
  structureCost,
  type RankRow,
  readCareer,
  serialBonus,
  activeNonCompete,
} from '../../../engine/systems/ambition';
import { readWealth } from '../../../engine/systems/wealth';
import { store, useStore } from '../../../game/store';
import { Bar, Chip } from '../../kit';
import { pct } from '../common/labels';
import { Alert, Empty, Header, Icon, Item, Screen, Section, Stat } from '../common/ui';
import './ambition.css';
import { PressureScreen, ProjectsCard, ProjectsScreen } from './ProjectScreens';

const SHORT: Record<StageId, string> = { garage: 'Garage', startup: 'Startup', scaleup: 'Scale-up', group: 'Groupe', giant: 'Géant' };

/** the five stages in a row: done, current, to come */
export function StageLadder({ stage }: { stage: StageId }) {
  const at = stageIndex(stage);
  return (
    <div className="am-ladder" role="list" aria-label={`Étape ${at + 1} sur ${STAGES.length} : ${STAGE_DEFS[stage].name}`}>
      {STAGES.map((id, i) => (
        <div key={id} role="listitem" className={`am-step ${i < at ? 'done' : i === at ? 'now' : ''}`}>
          <span className="am-dot" aria-hidden="true">{i < at ? <Icon name="check" size={14} /> : i + 1}</span>
          <span>{SHORT[id]}</span>
        </div>
      ))}
    </div>
  );
}

/** the conditions of a stage, ticked when met */
export function Requirements({ g, stage }: { g: GameState; stage: StageId }) {
  const list = stageRequirements(g, DATA, stage, companyMetrics(g));
  return (
    <div className="pn-col" style={{ gap: 8 }}>
      {list.map((r) => (
        <div key={r.id} className={`am-req ${r.ok ? 'ok' : ''}`}>
          <span className="am-mark" aria-hidden="true">{r.ok ? <Icon name="check" size={13} /> : null}</span>
          <span>{r.label}</span>
          <em>{r.ok ? 'atteint' : r.now}</em>
        </div>
      ))}
    </div>
  );
}

function ObjectiveRow({ g, o }: { g: GameState; o: Objective }) {
  const p = objectiveProgress(g, DATA, o);
  const days = o.deadline - g.clock.day;
  return (
    <div className="am-obj">
      <b>{o.title}</b>
      <Bar pct={p.ratio * 100} />
      <div className="am-meta">
        <span>{p.text}</span>
        <span className={days < 60 ? 'pn-warn' : ''}>avant le {formatDate(o.deadline)}</span>
      </div>
      <span className="am-reward">{rewardText(o.reward)}</span>
    </div>
  );
}

/** given: what the player gave to good causes (wealth system), shown next to his name */
export function RankList({ rows, given = 0 }: { rows: RankRow[]; given?: number }) {
  return (
    <div>
      {rows.map((r, i) => (
        <div key={r.id}>
          {i > 0 && r.rank - rows[i - 1].rank > 1 && <div className="am-gap" aria-hidden="true">···</div>}
          <div className={`am-rank ${r.player ? 'me' : ''}`}>
            <span className="am-pos">{r.rank}</span>
            <span className="am-who">
              <b>{r.player ? `${r.name} (toi)` : r.name}</b>
              <span>{r.company} · {r.trade} · {r.country}{r.player && given > 0 ? ` · ${formatMoney(given)} donnés` : ''}</span>
            </span>
            <span className="am-money">{formatMoney(r.fortune)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

/** top 3, then the player and his neighbours */
function shortRanking(rows: RankRow[]): RankRow[] {
  const me = rows.findIndex((r) => r.player);
  const keep = new Set([0, 1, 2, me - 1, me, me + 1].filter((i) => i >= 0 && i < rows.length));
  return rows.filter((_, i) => keep.has(i));
}

function Overview({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const def = STAGE_DEFS[a.stage];
  const next = nextStage(a.stage);
  const rows = ranking(g, DATA);
  const me = rows.find((r) => r.player)!;
  const above = rows[me.rank - 2];
  const overheads = structureCost(g, DATA, a);
  return (
    <Screen>
      <Header title="Ambitions" sub={`${g.company.name} · étape ${def.name}`} />
      {a.end && <CareerCard g={g} />}
      <Section title="Ton étape" right={next ? `${Math.round(stageProgress(g, DATA, next) * 100)} % vers ${STAGE_DEFS[next].name}` : 'Sommet atteint'}>
        <StageLadder stage={a.stage} />
        <span className="pn-text"><b>{def.name}.</b> {def.blurb}</span>
        {next ? (
          <>
            <span className="k-kicker" style={{ marginTop: 4 }}>Pour devenir {next === 'group' || next === 'giant' ? 'un' : 'une'} {STAGE_DEFS[next].name.toLowerCase()}</span>
            <Requirements g={g} stage={next} />
            <span className="k-muted">Ce que ça débloque : {STAGE_DEFS[next].unlocks.map((u) => u.charAt(0).toLowerCase() + u.slice(1)).join(', ')}.</span>
          </>
        ) : (
          <span className="k-muted">Tu es au sommet : défends ta place face aux autres géants.</span>
        )}
        <Item onClick={() => store.open('ambitions', 'stages')} label="Voir toutes les étapes">
          <span className="pn-grow pn-name">Toutes les étapes</span>
        </Item>
      </Section>
      <Section title="Objectifs du moment" right={`${a.past.filter((o) => o.status === 'done').length} atteints`}>
        {a.objectives.length ? a.objectives.map((o) => <ObjectiveRow key={o.id} g={g} o={o} />) : <Empty>De nouveaux objectifs arrivent bientôt.</Empty>}
        {a.past.slice(0, 2).map((o) => (
          <div key={o.id} className="k-between k-muted" style={{ fontSize: 13 }}>
            <span>{o.title}</span>
            <Chip tone={o.status === 'done' ? 'ok' : 'warn'}>{o.status === 'done' ? 'Atteint' : 'Manqué'}</Chip>
          </div>
        ))}
      </Section>
      <Section title="Fortunes de la tech" right={`${me.rank}e sur ${rows.length}`}>
        <span className="pn-text">
          {above ? <>Il te manque <b>{formatMoney(above.fortune - me.fortune)}</b> pour dépasser {above.name} ({above.company}).</> : <>Tu es la plus grande fortune de la tech.</>}
        </span>
        <RankList rows={shortRanking(rows)} given={readWealth(g).given} />
        <Item onClick={() => store.open('ambitions', 'ranking')} label="Voir tout le classement">
          <span className="pn-grow pn-name">Tout le classement</span>
        </Item>
      </Section>
      <SerialCard g={g} />
      <Section title="Ce qu’on attend de toi">
        <div className="pn-stats">
          <Stat label="Exposition aux crises" value={`× ${a.exposure.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}`} sub={a.exposure > 1 ? 'Plus grand, plus exposé' : 'Encore à l’abri'} />
          <Stat label="Pression des investisseurs" value={pct(Math.round(a.pressure * 100))} sub={a.board ? `Confiance du conseil ${Math.round(a.board.confidence)} sur 100` : 'Pas de fonds au capital'} tone={a.pressure > 0.5 ? 'warn' : undefined} />
        </div>
        {overheads > 0 && <span className="k-muted">Frais de structure de l’étape : {formatMoney(overheads)} par mois.</span>}
        {a.board?.saleDay && <Alert>Ton conseil a voté la vente de la société d’ici le {formatDate(a.board.saleDay)}.</Alert>}
        {a.threat && <Alert>Un géant prépare une offensive sur ton marché.</Alert>}
      </Section>
      <ProjectsCard g={g} />
      <Section title="Décisions">
        <div className="pn-list">
          <Item onClick={() => store.open('finances', 'rounds')} label="Fonds d’investissement">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Lever une série</b>
              <span className="k-muted">Beaucoup d’argent, mais un conseil et des objectifs imposés</span>
            </div>
          </Item>
          <Item onClick={() => store.open('marche', 'group')} label="Groupe et international">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Racheter, s’étendre, choisir un cap</b>
              <span className="k-muted">Concurrents, filiales, pays étrangers</span>
            </div>
          </Item>
          <Item onClick={() => store.open('finances', 'ipo')} label="Bourse">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">{a.ipo?.status === 'listed' ? 'Ta société en Bourse' : 'Entrer en Bourse'}</b>
              <span className="k-muted">{a.ipo?.status === 'listed' ? `Action à ${formatSharePrice(a.ipo.price)}` : 'Ouvert à l’étape Groupe'}</span>
            </div>
          </Item>
          <Item onClick={() => store.open('finances', 'exit')} label="Se faire racheter">
            <div className="pn-grow pn-col" style={{ gap: 1 }}>
              <b className="pn-name">Se faire racheter</b>
              <span className="k-muted">{a.buyouts.some((o) => o.status === 'pending') ? 'Une offre t’attend' : 'Une fin de partie possible, avec un bilan'}</span>
            </div>
          </Item>
        </div>
      </Section>
    </Screen>
  );
}

function StagesScreen({ g }: { g: GameState }) {
  const a = readAmbition(g);
  const at = stageIndex(a.stage);
  return (
    <Screen>
      <Header title="Les étapes" sub="De ton garage à la cour des géants" onBack={() => store.open('ambitions', null)} />
      {STAGES.map((id, i) => {
        const def = STAGE_DEFS[id];
        const day = a.reached[id];
        return (
          <Section key={id} title={`${i + 1}. ${def.name}`} right={day !== undefined ? `Atteinte le ${formatDate(day)}` : i === at + 1 ? 'Prochaine étape' : 'À venir'}>
            <span className="pn-text">{def.blurb}</span>
            {i > at && i > 0 && <Requirements g={g} stage={id} />}
            <span className="k-kicker">Débloque</span>
            <ul className="am-list am-pros">{def.unlocks.map((u) => <li key={u}>{u}</li>)}</ul>
            <span className="k-kicker">Attentes</span>
            <ul className="am-list am-cons">{def.expectations.map((u) => <li key={u}>{u}</li>)}</ul>
          </Section>
        );
      })}
    </Screen>
  );
}

function RankingScreen({ g }: { g: GameState }) {
  const rows = ranking(g, DATA);
  return (
    <Screen>
      <Header title="Fortunes de la tech" sub={`Le classement au ${formatDate(g.clock.day)}`} onBack={() => store.open('ambitions', null)} />
      <Section>
        <span className="k-muted">Les plus grandes fortunes de la tech dans le monde, et toi. Ta fortune, c’est ton argent personnel, la valeur de tes parts et ce que tu possèdes à côté (placements, participations, biens) : devenir le plus riche, c’est le but du jeu.</span>
        <RankList rows={rows} given={readWealth(g).given} />
      </Section>
    </Screen>
  );
}

/** the founder's place in the ranking, for the « Moi » panel */
export function RankCard({ g }: { g: GameState }) {
  const rows = ranking(g, DATA);
  const me = rows.find((r) => r.player)!;
  const above = rows[me.rank - 2];
  return (
    <Section title="Fortunes de la tech" right={`${me.rank}e sur ${rows.length}`}>
      <span className="pn-text">{above ? <>Prochain à dépasser : {above.name} ({above.company}), à {formatMoney(above.fortune)}.</> : <>Tu es la plus grande fortune de la tech.</>}</span>
      <Item onClick={() => store.open('ambitions', null)} label="Voir tes ambitions">
        <span className="pn-grow pn-name">Étape, objectifs et classement</span>
      </Item>
    </Section>
  );
}

/** summary of the career (at the end of the game, or so far) */
export function CareerCard({ g }: { g: GameState }) {
  const c = careerSummary(g, DATA);
  return (
    <Section title={c.reason ? 'Bilan de ta carrière' : 'Ta carrière jusqu’ici'}>
      <span className="pn-big" style={{ fontSize: 24 }}>{c.title}</span>
      <span className="pn-text">{c.line}</span>
      <div className="am-career">
        <div><span>Fortune</span><b>{formatMoney(c.fortune)}</b></div>
        <div><span>Classement</span><b>{c.rank}e sur {c.of}</b></div>
        <div><span>Étape atteinte</span><b>{c.stage}</b></div>
        <div><span>Objectifs atteints</span><b>{c.objectives}</b></div>
        <div><span>Levées de fonds</span><b>{c.rounds}</b></div>
        <div><span>Pays</span><b>{c.countries}</b></div>
        <div><span>Filiales</span><b>{c.subsidiaries}</b></div>
        <div><span>En Bourse</span><b>{c.listed ? 'Oui' : 'Non'}</b></div>
      </div>
      {c.stages.length > 1 && <span className="k-muted">{c.stages.map((x) => `${x.name} le ${formatDate(x.day)}`).join(' · ')}</span>}
    </Section>
  );
}

/** the serial entrepreneur: the companies sold, what it does for the next one, the non-compete clauses */
export function SerialCard({ g }: { g: GameState }) {
  const c = readCareer(g);
  if (!c.exits.length) return null;
  const bonus = Math.round(serialBonus(g) * 100);
  const clauses = activeNonCompete(g);
  const marketName = (id: string) => DATA.productTypes.find((t) => t.id === id)?.name ?? id;
  return (
    <Section title="Entrepreneur en série" right={`${c.exits.length} société${c.exits.length > 1 ? 's' : ''} vendue${c.exits.length > 1 ? 's' : ''}`}>
      {c.exits.map((x, i) => (
        <div key={i} className="pn-line">
          <span>{x.name} · {Math.floor(yearOf(x.day))} · {x.reason === 'ousted' ? `vendue par ton conseil à ${x.buyer}` : `vendue à ${x.buyer}`}</span>
          <span>{formatMoney(x.price)}</span>
        </div>
      ))}
      {bonus > 0 && <span className="pn-text">Ton parcours rassure : les business angels et les fonds s’intéressent plus à toi et valorisent tes sociétés {bonus} % plus haut.</span>}
      {clauses.map((n, i) => (
        <span key={i} className="k-muted">Non-concurrence ({n.company}) : pas de produit {n.typeIds.map((id) => `« ${marketName(id)} »`).join(', ')} avant le {formatDate(n.untilDay)}.</span>
      ))}
    </Section>
  );
}

function CareerScreen({ g }: { g: GameState }) {
  return (
    <Screen>
      <Header title="Ta carrière" sub={g.founder.name} onBack={() => store.open('ambitions', null)} />
      <CareerCard g={g} />
      <SerialCard g={g} />
    </Screen>
  );
}

export function AmbitionsView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub === 'stages') return <StagesScreen g={g} />;
  if (sub === 'ranking') return <RankingScreen g={g} />;
  if (sub === 'career') return <CareerScreen g={g} />;
  if (sub === 'projects') return <ProjectsScreen g={g} />;
  if (sub === 'pressure') return <PressureScreen g={g} />;
  return <Overview g={g} />;
}

export default function AmbitionsPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <AmbitionsView key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
