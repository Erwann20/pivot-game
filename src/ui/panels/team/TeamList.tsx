// Recruitment, on top of the team list (the old « Recrutement » page is merged there): quick job posts (one touch per
// role, usual terms, « Annuler » to withdraw) or a detailed post, the candidates with their next step on the row
// (interview, hire), the posts running, the office when it is full. Also the summary shown beside the team list on large
// screens (the founder's load, last month by role).
import type { Candidate, GameState, Role } from '../../../engine/core/types';
import { formatDate, formatMoney, formatMonth } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { freeDesks, ROLE_PLURAL } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Btn, Tile, toast, type MenuGroup } from '../../kit';
import { initial, personColor, usualSalary } from '../common/derive';
import { inDays, ROLE_LABEL, SENIORITY_LABEL } from '../common/labels';
import { Alert, Header, Screen, Section, useCommand } from '../common/ui';
import { LoadCard } from './LoadCard';

export function candidateStatus(g: GameState, c: Candidate): string {
  const today = g.clock.day;
  if (c.interviewDay !== null && !c.interviewed) return c.interviewDay <= today ? 'Entretien aujourd’hui' : `Entretien ${inDays(c.interviewDay - today)}`;
  if (c.availableDay <= today) return 'Disponible tout de suite';
  return `Disponible ${inDays(c.availableDay - today)}`;
}

const HIRE_ROLES = DATA.roles.filter((r) => r.id !== 'founder').map((r) => r.id as Role);

/** a post with the usual terms: confirmed, usual salary, first channel; « Annuler » withdraws it */
export function quickPost(g: GameState, role: Role, teamId?: string) {
  const r = store.dispatch({ type: 'team/postJob', role, seniority: 'confirmed', techId: null, salaryMax: usualSalary(g, role, 'confirmed'), channel: DATA.jobChannels[0]?.id ?? 'word', ...(teamId ? { teamId } : {}) });
  if (!r.ok) return toast(r.reason, 'bad');
  toast(`Annonce publiée : ${ROLE_LABEL[role].toLowerCase()} confirmé, jusqu’à ${formatMoney(usualSalary(g, role, 'confirmed'))} par mois.`, 'ok', () => store.dispatch({ type: 'team/cancelJob', jobId: r.id! }));
}

export function quickPostMenu(g: GameState): MenuGroup[] {
  return [
    {
      title: 'Annonce rapide (confirmé, salaire habituel)',
      items: HIRE_ROLES.map((role) => ({ label: ROLE_LABEL[role], detail: `Jusqu’à ${formatMoney(usualSalary(g, role, 'confirmed'))} par mois`, onSelect: () => quickPost(g, role) })),
    },
    { items: [{ label: 'Annonce sur mesure…', detail: 'Niveau, technologie, salaire, canal', onSelect: () => store.open('equipe', 'hire') }] },
  ];
}

/** on top of the team list: the candidates (interview, hire in one touch) and the posts running, only when there are
 *  some; the office when it is full */
export function RecruitStrip({ g }: { g: GameState }) {
  const free = freeDesks(g, DATA).length;
  if (!g.candidates.length && !g.jobs.length && free > 0) {
    // alone at the start: say where recruiting begins
    if (g.people.length > 1) return null;
    return (
      <Section title="Recrutement" right={`${free} poste${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}`}>
        <span className="pn-text">Publie une annonce : « Recruter » en haut, ou le « + » d’un bureau libre dans le bureau.</span>
      </Section>
    );
  }
  return (
    <Section title="Recrutement" right={`${free} poste${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}`}>
      {free === 0 && (
        <div className="k-between">
          <span className="pn-warn pn-strong">Plus de poste libre : déménage avant d’embaucher.</span>
          <Btn onClick={() => store.open('equipe', 'office')}>Déménager</Btn>
        </div>
      )}
      <Candidates g={g} />
      <Jobs g={g} />
    </Section>
  );
}

/** beside the team list on large screens, when nobody is selected */
export function TeamSummary({ g }: { g: GameState }) {
  return (
    <Screen>
      <Header title="En bref" sub="Touche une personne pour sa fiche" />
      <LoadCard g={g} compact />
      <Report g={g} />
    </Screen>
  );
}

/** last month, one line per role: what the team produced */
export function Report({ g }: { g: GameState }) {
  const r = g.teamReport;
  if (!r || !r.lines.length || g.people.length < 2) return null;
  return (
    <Section title={`Bilan de ${formatMonth(r.month)}`}>
      {r.lines.map((l) => (
        <div key={l.role} className="pn-col" style={{ gap: 0 }}>
          <span className="pn-name">{ROLE_PLURAL[l.role]}{l.role !== 'founder' && l.people > 1 ? ` (${l.people})` : ''}</span>
          <span className="k-muted">{l.text.charAt(0).toUpperCase() + l.text.slice(1)}</span>
        </div>
      ))}
    </Section>
  );
}

function Candidates({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  if (!g.candidates.length) return null;
  return (
    <>
      {error && <Alert>{error}</Alert>}
      <div className="pn-list">
        {g.candidates.map((c) => {
          const canInterview = !c.interviewed && c.interviewDay === null;
          return (
            <div key={c.id} className="pn-item">
              <button className="k-row pn-grow" style={{ textAlign: 'left', minHeight: 44 }} onClick={() => store.open('equipe', `candidate:${c.id}`)} aria-label={`Fiche de ${c.name}`}>
                <Tile letter={initial(c.name)} color={personColor(c)} size={44} />
                <div className="pn-grow pn-col" style={{ gap: 1 }}>
                  <b className="pn-name pn-ellipsis">{c.name}</b>
                  <span className="k-muted pn-ellipsis">{ROLE_LABEL[c.role]} {SENIORITY_LABEL[c.seniority].toLowerCase()} · {formatMoney(c.ask)} par mois</span>
                  <span className="pn-ellipsis" style={{ fontSize: 13, fontWeight: 700 }}>{candidateStatus(g, c)}</span>
                </div>
              </button>
              {canInterview ? (
                <Btn onClick={() => run({ type: 'team/interview', candidateId: c.id })}>Entretien</Btn>
              ) : c.interviewed ? (
                <Btn kind="primary" onClick={() => run({ type: 'team/hire', candidateId: c.id, salary: c.ask }, () => toast(`${c.name} rejoint l’équipe.`, 'ok'))}>Embaucher</Btn>
              ) : (
                <Btn onClick={() => store.open('equipe', `candidate:${c.id}`)}>Voir</Btn>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Jobs({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  if (!g.jobs.length) return null;
  return (
    <>
      <span className="k-kicker">Annonces en cours</span>
      {error && <Alert>{error}</Alert>}
      <div className="pn-list">
        {g.jobs.map((j) => {
          const ch = DATA.jobChannels.find((c) => c.id === j.channel);
          const first = j.createdDay + (ch?.days ?? 0);
          return (
            <div key={j.id} className="pn-item">
              <div className="pn-grow pn-col" style={{ gap: 1 }}>
                <b className="pn-name">{ROLE_LABEL[j.role]} {SENIORITY_LABEL[j.seniority].toLowerCase()}</b>
                <span className="k-muted">{ch?.name ?? j.channel} · jusqu’à {formatMoney(j.salaryMax)} par mois</span>
                <span className="k-muted">{first > g.clock.day ? `Premiers candidats ${inDays(first - g.clock.day)}` : `Se termine le ${formatDate(j.endsDay)}`}</span>
              </div>
              <Btn kind="plain" onClick={() => run({ type: 'team/cancelJob', jobId: j.id })}>Retirer</Btn>
            </div>
          );
        })}
      </div>
    </>
  );
}
