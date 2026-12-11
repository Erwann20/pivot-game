// Team overview: people with their task, energy and morale; last month's report by role; candidates; job posts; office.
import type { Candidate, GameState } from '../../../engine/core/types';
import { formatDate, formatMoney, formatMonth } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { freeDesks, officeOf, ROLE_PLURAL } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Bar, Btn, Tile } from '../../kit';
import { initial, officeRent, payroll, personColor, shortName, taskLabel, taskProgress } from '../common/derive';
import { inDays, pct, ROLE_LABEL, SENIORITY_LABEL } from '../common/labels';
import { Alert, Empty, Header, Icon, Meter, Screen, Section, useCommand } from '../common/ui';
import { LoadCard } from './LoadCard';

export function TeamList({ g }: { g: GameState }) {
  const office = officeOf(g, DATA);
  const free = freeDesks(g, DATA).length;
  const total = payroll(g);
  return (
    <Screen>
      <Header
        title="Équipe"
        sub={`${g.people.length} personne${g.people.length > 1 ? 's' : ''} · ${formatMoney(total)} par mois`}
        action={
          <Btn kind="primary" onClick={() => store.open('equipe', 'hire')}>
            <Icon name="plus" size={18} /> Recruter
          </Btn>
        }
      />
      <Section>
        <div className="pn-list">
          {g.people.map((p) => {
            const prog = taskProgress(g, p.task);
            return (
              <button key={p.id} className="pn-item" onClick={() => store.open('equipe', `person:${p.id}`)} aria-label={`Fiche de ${shortName(p)}`}>
                <Tile letter={initial(shortName(p))} color={personColor(p)} size={44} />
                <div className="pn-grow pn-col" style={{ gap: 3 }}>
                  <span className="pn-ellipsis"><b className="pn-name">{shortName(p)}</b> <span className="k-muted">{ROLE_LABEL[p.role]}</span></span>
                  <span style={{ display: 'flex', gap: 4, fontWeight: 700, fontSize: 13, color: p.task ? 'var(--ink)' : 'var(--warn)' }}>
                    <span className="pn-ellipsis">{taskLabel(g, p.task)}</span>
                    {prog !== null && <b className="pn-accent" style={{ flex: 'none' }}>· {pct(Math.round(prog))}</b>}
                  </span>
                  {prog !== null && <Bar pct={prog} height={6} />}
                  <span className="k-muted">{p.founder && !p.salary ? 'Ne se verse pas de salaire' : `${formatMoney(p.salary)} par mois`}</span>
                </div>
                <div className="pn-meters">
                  <Meter label="Énergie" value={p.energy} />
                  <Meter label="Moral" value={p.morale} />
                </div>
              </button>
            );
          })}
        </div>
      </Section>
      <LoadCard g={g} compact />
      <Report g={g} />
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
        {free === 0 && <Alert>Plus aucun poste libre : déménage avant d’embaucher.</Alert>}
      </Section>
    </Screen>
  );
}

/** last month, one line per role: what the team produced */
function Report({ g }: { g: GameState }) {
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

export function candidateStatus(g: GameState, c: Candidate): string {
  const today = g.clock.day;
  if (c.interviewDay !== null && !c.interviewed) return c.interviewDay <= today ? 'Entretien aujourd’hui' : `Entretien ${inDays(c.interviewDay - today)}`;
  if (c.availableDay <= today) return 'Disponible tout de suite';
  return `Disponible ${inDays(c.availableDay - today)}`;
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
                  <span className="k-muted pn-ellipsis">{ROLE_LABEL[c.role]} · {formatMoney(c.ask)} par mois</span>
                  <span className="pn-ellipsis" style={{ fontSize: 13, fontWeight: 700 }}>{candidateStatus(g, c)}</span>
                </div>
              </button>
              {canInterview ? <Btn onClick={() => run({ type: 'team/interview', candidateId: c.id })}>Entretien</Btn> : <Btn onClick={() => store.open('equipe', `candidate:${c.id}`)}>Voir</Btn>}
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
