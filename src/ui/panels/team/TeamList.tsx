// « Recrutement » (equipe › recrutement): quick job posts (one click per role, usual terms) or a detailed post, the
// candidates with their next step on the row (interview, hire), the posts running, the office and its free desks.
// Also the summary shown beside the team list on large screens (the founder's load, last month by role).
import type { Candidate, GameState, Role } from '../../../engine/core/types';
import { formatDate, formatMoney, formatMonth } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { freeDesks, officeOf, ROLE_PLURAL } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Btn, MenuButton, ScreenHelp, Tile, toast, type MenuGroup } from '../../kit';
import { initial, officeRent, personColor, usualSalary } from '../common/derive';
import { inDays, ROLE_LABEL, SENIORITY_LABEL } from '../common/labels';
import { Alert, Empty, Header, Screen, Section, useCommand } from '../common/ui';
import { LoadCard } from './LoadCard';

export function candidateStatus(g: GameState, c: Candidate): string {
  const today = g.clock.day;
  if (c.interviewDay !== null && !c.interviewed) return c.interviewDay <= today ? 'Entretien aujourd’hui' : `Entretien ${inDays(c.interviewDay - today)}`;
  if (c.availableDay <= today) return 'Disponible tout de suite';
  return `Disponible ${inDays(c.availableDay - today)}`;
}

const HIRE_ROLES = DATA.roles.filter((r) => r.id !== 'founder').map((r) => r.id as Role);

/** a post with the usual terms: confirmed, usual salary, first channel */
function quickPost(g: GameState, role: Role) {
  const r = store.dispatch({ type: 'team/postJob', role, seniority: 'confirmed', techId: null, salaryMax: usualSalary(g, role, 'confirmed'), channel: DATA.jobChannels[0]?.id ?? 'word' });
  toast(r.ok ? `Annonce publiée : ${ROLE_LABEL[role].toLowerCase()} confirmé, jusqu’à ${formatMoney(usualSalary(g, role, 'confirmed'))} par mois.` : r.reason, r.ok ? 'ok' : 'bad');
}

export function quickPostMenu(g: GameState): MenuGroup[] {
  return [
    {
      title: 'Annonce rapide (confirmé, salaire habituel)',
      items: HIRE_ROLES.map((role) => ({ label: ROLE_LABEL[role], detail: `Jusqu’à ${formatMoney(usualSalary(g, role, 'confirmed'))} par mois`, onSelect: () => quickPost(g, role) })),
    },
    { items: [{ label: 'Annonce détaillée…', detail: 'Niveau, technologie, salaire, canal', onSelect: () => store.open('equipe', 'hire') }] },
  ];
}

export function Recruitment({ g }: { g: GameState }) {
  const office = officeOf(g, DATA);
  const free = freeDesks(g, DATA).length;
  return (
    <Screen>
      <Header
        title="Recrutement"
        sub={`${g.candidates.length} candidat${g.candidates.length > 1 ? 's' : ''} · ${free} poste${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}`}
        action={
          <MenuButton kind="primary" label="Publier une annonce" groups={() => quickPostMenu(g)} width={320}>
            Publier une annonce
          </MenuButton>
        }
      />
      <ScreenHelp id="recrutement" title="Recruter en trois temps">
        Publie une annonce, fais passer l’entretien aux candidats qui arrivent (il révèle leurs vraies compétences), puis embauche. Chaque personne a besoin d’un poste libre dans tes bureaux.
      </ScreenHelp>
      {free === 0 && <Alert>Plus aucun poste libre : déménage avant d’embaucher.</Alert>}
      <Candidates g={g} />
      <Jobs g={g} />
      <Section>
        <div className="k-between">
          <div className="pn-col pn-min0">
            <span className="pn-title">{office.name}</span>
            <span className="k-muted">
              {office.desks} postes, {free} libre{free > 1 ? 's' : ''} · {formatMoney(officeRent(g, office.rent))} par mois
            </span>
          </div>
          <Btn onClick={() => store.open('equipe', 'office')}>Déménager</Btn>
        </div>
      </Section>
    </Screen>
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
  const job = g.jobs[0];
  return (
    <Section title="Candidats" right={job ? `Annonce « ${ROLE_LABEL[job.role].toLowerCase()} » en cours` : undefined}>
      {error && <Alert>{error}</Alert>}
      {!g.candidates.length && <Empty>{g.jobs.length ? 'Les premiers candidats arrivent bientôt.' : 'Pas de candidat pour l’instant. Publie une annonce pour en recevoir.'}</Empty>}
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
    </Section>
  );
}

function Jobs({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  if (!g.jobs.length) return null;
  return (
    <Section title="Annonces en cours">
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
    </Section>
  );
}
