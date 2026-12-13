// Card of the person (or candidate) selected in the office: a short sheet at the bottom on phones, a fuller card on the
// right on large screens. Quick actions right there: the likely next tasks in one touch (a product's board…), every
// task in a menu, the sheet.
import { forwardRef } from 'react';
import type { Candidate, GameState, Person } from '../../engine/core/types';
import { SKILLS } from '../../engine/core/types';
import { formatDay, formatMoney } from '../../engine/core/util';
import { founderShare } from '../../engine/systems/finance';
import { store, useStore } from '../../game/store';
import { Avatar, Bar, Btn, Dots, Gauge, IconBtn, Kicker, MenuButton, personTitle, roleName, shade, SKILL_LABEL, taskInfo } from '../kit';
import { shortName } from '../panels/common/derive';
import { assignAll, likelyTasks, personMenu, taskMenu } from '../panels/team/actions';

export const PersonCard = forwardRef<HTMLElement, { phone: boolean }>(function PersonCard({ phone }, ref) {
  const ui = useStore();
  const g = ui.game!;
  const person = g.people.find((p) => p.id === ui.selected);
  const cand = person ? undefined : g.candidates.find((c) => c.id === ui.selected);
  if (!person && !cand) return null;
  return (
    <aside ref={ref} className={phone ? 'g-sheet' : 'g-card'} aria-label={`Fiche de ${(person ?? cand)!.name}`}>
      {person ? <PersonBody g={g} p={person} phone={phone} /> : <CandidateBody g={g} c={cand!} phone={phone} />}
    </aside>
  );
});

function Head({ look, name, sub }: { look: Person['look']; name: string; sub: string }) {
  return (
    <div className="g-card-head">
      <Avatar look={look} size={50} bg={shade(look.top, 0.7)} />
      <div className="g-card-who">
        <b>{name}</b>
        <span>{sub}</span>
      </div>
      <IconBtn icon="close" kind="soft" label="Fermer la fiche" onClick={() => store.select(null)} />
    </div>
  );
}

function PersonBody({ g, p, phone }: { g: GameState; p: Person; phone: boolean }) {
  const t = taskInfo(g, p.task);
  const pay = p.founder
    ? `${p.salary > 0 ? `Se verse ${formatMoney(p.salary)} par mois` : 'Ne se verse pas de salaire'} · ${Math.round(founderShare(g) * 100)} % des parts`
    : `${formatMoney(p.salary)} par mois`;
  const sub = phone ? `${personTitle(p)} · énergie ${Math.round(p.energy)} · moral ${Math.round(p.morale)}` : personTitle(p);
  return (
    <>
      <Head look={p.look} name={p.name} sub={sub} />
      <div className={`g-task ${p.task ? '' : 'idle'}`}>
        <Kicker>{p.task ? 'En cours' : 'En attente'}</Kicker>
        <div className="k-between">
          <b>{t.title}</b>
          {t.pct !== null && <em>{Math.floor(t.pct)} %</em>}
        </div>
        {t.pct !== null && <Bar pct={t.pct} />}
        <small>{t.detail}</small>
      </div>
      {!phone && (
        <>
          <div className="g-card-gauges">
            <Gauge label="Énergie" value={p.energy} />
            <Gauge label="Moral" value={p.morale} />
          </div>
          <ul className="g-skills">
            {SKILLS.map((k) => (
              <li key={k}>
                <span>{SKILL_LABEL[k]}</span>
                <Dots value={p.skills[k]} label={`${SKILL_LABEL[k]} : ${Math.round(p.skills[k])} sur 10`} />
              </li>
            ))}
          </ul>
          <div className="g-pay">{pay}</div>
        </>
      )}
      <div className="g-quick" role="group" aria-label={`Tâches proposées pour ${p.name}`}>
        {p.hiredDay <= g.clock.day && likelyTasks(g, p).map((o) => (
          <button key={o.label} className="g-quick-task" onClick={() => assignAll([p], o.task)}>
            {o.label}
          </button>
        ))}
      </div>
      <div className="g-card-actions">
        <MenuButton kind="primary" className="flex" label={`Changer la tâche de ${shortName(p)}`} groups={() => taskMenu(g, [p])} width={340}>
          Autre tâche
        </MenuButton>
        <Btn flex onClick={() => store.open('equipe', `person:${p.id}`)}>Fiche</Btn>
        {!p.founder && <MenuButton kind="soft" label={`Actions pour ${shortName(p)}`} groups={() => personMenu(g, p)} />}
      </div>
    </>
  );
}

function CandidateBody({ g, c, phone }: { g: GameState; c: Candidate; phone: boolean }) {
  const today = c.interviewDay === g.clock.day;
  return (
    <>
      <Head look={c.look} name={c.name} sub={`Candidat · ${roleName(c.role)}`} />
      <div className="g-task">
        <Kicker>{today ? 'Aujourd’hui' : 'Candidature'}</Kicker>
        <b>{c.interviewed ? 'Entretien passé' : today ? 'Entretien prévu' : 'En attente d’un entretien'}</b>
        <small>
          Demande {formatMoney(c.ask)} par mois · répond jusqu’au {formatDay(c.expiresDay)}
        </small>
      </div>
      {!phone && (
        <ul className="g-skills">
          {!c.interviewed && <li className="k-muted">Compétences estimées avant l’entretien</li>}
          {SKILLS.map((k) => (
            <li key={k}>
              <span>{SKILL_LABEL[k]}</span>
              <Dots value={c.shown[k]} label={`${SKILL_LABEL[k]} : environ ${Math.round(c.shown[k])} sur 10`} />
            </li>
          ))}
        </ul>
      )}
      <div className="g-card-actions">
        <Btn kind="primary" flex onClick={() => store.open('equipe', `candidate:${c.id}`)}>{c.interviewed ? 'Voir le candidat' : 'Faire l’entretien'}</Btn>
      </div>
    </>
  );
}
