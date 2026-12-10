// A candidate: estimated skills (true ones after the interview), salary asked, availability, traits; interview, hire, refuse.
import { useState } from 'react';
import { SKILLS, type Candidate, type GameState } from '../../../engine/core/types';
import { formatDate, formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { freeDesks } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, Tile } from '../../kit';
import { firstName, initial, personColor, shownSkills, techName, usualSalary } from '../common/derive';
import { ROLE_LABEL, SENIORITY_LABEL, SKILL_LABEL } from '../common/labels';
import { Alert, Empty, Header, Screen, Section, Stepper, useCommand } from '../common/ui';
import { candidateStatus } from './TeamList';

export function CandidateSheet({ g, candidate: c }: { g: GameState; candidate: Candidate }) {
  const [salary, setSalary] = useState(c.ask);
  const { run, error } = useCommand();
  const skills = shownSkills(c);
  const name = firstName(c.name);
  const free = freeDesks(g, DATA).length;
  const usual = usualSalary(g, c.role, c.seniority);
  const planned = !c.interviewed && c.interviewDay !== null;
  const back = () => store.open('equipe', null);
  return (
    <Screen>
      <Header title={c.name} sub={`${ROLE_LABEL[c.role]} ${SENIORITY_LABEL[c.seniority].toLowerCase()} · candidature`} onBack={back} action={<Tile letter={initial(c.name)} color={personColor(c)} size={44} />} />
      <div className="pn-stats">
        <div className="pn-stat">
          <span className="pn-stat-label">Demande par mois</span>
          <span className="pn-stat-value">{formatMoney(c.ask)}</span>
          <span className={`pn-stat-sub ${c.ask > usual * 1.1 ? 'warn' : ''}`}>Habituel : {formatMoney(usual)}</span>
        </div>
        <div className="pn-stat">
          <span className="pn-stat-label">Disponibilité</span>
          <span className="pn-stat-value" style={{ fontSize: 17 }}>{c.availableDay <= g.clock.day ? 'Tout de suite' : formatDate(c.availableDay)}</span>
          <span className="pn-stat-sub">Part ailleurs après le {formatDate(c.expiresDay)}</span>
        </div>
      </div>
      <Section title={c.interviewed ? 'Compétences' : 'Compétences estimées'} right={c.interviewed ? 'Vérifiées en entretien' : candidateStatus(g, c)}>
        {SKILLS.map((k) => (
          <div key={k} className="pn-skill">
            <span>{SKILL_LABEL[k]}</span>
            <Bar pct={skills[k] * 10} height={7} color={c.interviewed ? undefined : 'var(--muted)'} />
            <b>{c.interviewed ? skills[k] : `≈ ${skills[k]}`}</b>
          </div>
        ))}
        {!c.interviewed && <span className="k-muted">D’après son CV. Un entretien révèle ses vraies compétences.</span>}
      </Section>
      <Section title="Technologies et traits">
        {Object.keys(c.tech).length > 0 && (
          <div className="pn-wrap">
            {Object.entries(c.tech).map(([id, lvl]) => (
              <Chip key={id}>{techName(id)} {lvl} sur 10</Chip>
            ))}
          </div>
        )}
        {c.traits.map((id) => {
          const t = DATA.traits.find((x) => x.id === id);
          return (
            <div key={id} className="pn-col">
              <span className="pn-name">{t?.name ?? id}</span>
              {t && <span className="pn-text">{t.blurb}</span>}
            </div>
          );
        })}
        {!c.traits.length && !Object.keys(c.tech).length && <Empty>Rien de particulier dans son dossier.</Empty>}
      </Section>
      <Section title="Décision">
        {planned && <Alert tone="info">Entretien prévu le {formatDate(c.interviewDay!)} : {name} passera au bureau.</Alert>}
        {!c.interviewed && !planned && (
          <Btn kind="primary" onClick={() => run({ type: 'team/interview', candidateId: c.id })}>
            Faire passer un entretien
          </Btn>
        )}
        {free === 0 && <Alert>Aucun poste libre : déménage avant de l’embaucher.</Alert>}
        <Stepper label="Salaire proposé par mois" value={salary} onChange={setSalary} step={50} max={20000} suffix="€" />
        {salary < c.ask && <span className="k-muted">En dessous de sa demande, {name} risque de refuser.</span>}
        {error && <Alert>{error}</Alert>}
        <div className="pn-btns">
          <Btn kind="danger" onClick={() => run({ type: 'team/reject', candidateId: c.id }, back)}>Refuser</Btn>
          <Btn kind={c.interviewed ? 'primary' : 'soft'} onClick={() => run({ type: 'team/hire', candidateId: c.id, salary }, back)}>
            Embaucher
          </Btn>
        </div>
      </Section>
    </Screen>
  );
}
