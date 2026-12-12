// Full card of a person: task, what they produced this month and the last, energy, morale, skills, technologies, traits,
// job title and team (with the raise a title brought), place in the org chart (the founder: his load), salary, parting ways.
import { useState } from 'react';
import { techDef, techStage } from '../../../engine/core/techs';
import { SKILLS, type GameState, type Person } from '../../../engine/core/types';
import { formatDate, formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { describeOutput, DOMAIN_NAME, headedBy, isAbove, isLead, lastMonthOutput, leadEffect, leadOf, reportsOf, ROLE_INFO, spanOf, teamLead, teamOfPerson, teamProduct, thisMonthOutput, titleOf } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, Concept, MenuButton, Tile } from '../../kit';
import { personMenu, taskMenu, taskProduct, teamMenu } from './actions';
import { openCreateTeam, openTitle } from './TeamDialogs';
import { firstName, initial, personColor, shortName, taskLabel, taskProgress, techName, usualSalary } from '../common/derive';
import { pct, ROLE_LABEL, SENIORITY_LABEL, SKILL_LABEL, TECH_STAGE_LABEL, TECH_STAGE_TONE } from '../common/labels';
import { Alert, Confirm, Empty, Header, Screen, Section, Stepper, useCommand } from '../common/ui';
import { LoadCard } from './LoadCard';
import { effectText } from './OrgScreen';

export function PersonSheet({ g, person: p }: { g: GameState; person: Person }) {
  const prog = taskProgress(g, p.task);
  const title = titleOf(g, p);
  return (
    <Screen>
      <Header title={p.founder ? `${p.name} (toi)` : p.name} sub={`${title ? `${title} · ` : ''}${ROLE_LABEL[p.role]}${p.founder ? '' : ` ${SENIORITY_LABEL[p.seniority].toLowerCase()}`} · depuis le ${formatDate(p.hiredDay)}`} onBack={() => store.open('equipe', null)} action={<span className="k-row" style={{ gap: 6 }}><MenuButton label={`Actions pour ${shortName(p)}`} groups={() => personMenu(g, p)} /><Tile letter={initial(shortName(p))} color={personColor(p)} size={44} /></span>} />
      <Section title="Tâche">
        <div className="k-between">
          <span className="pn-name" style={{ color: p.task ? undefined : 'var(--warn)' }}>{taskLabel(g, p.task)}</span>
          {prog !== null && <b className="pn-accent pn-num">{pct(Math.round(prog))}</b>}
        </div>
        {prog !== null && <Bar pct={prog} />}
        <MenuButton kind="primary" label={`Changer la tâche de ${shortName(p)}`} groups={() => taskMenu(g, [p])} width={340}>
          Changer de tâche
        </MenuButton>
      </Section>
      {p.raiseAsk && <RaiseCard person={p} />}
      <TitleTeamCard g={g} person={p} />
      <OutputCard g={g} person={p} />
      {p.founder ? <LoadCard g={g} compact /> : <OrgCard g={g} person={p} />}
      <div className="pn-stats">
        <Gauge label="Énergie" value={p.energy} hint={p.energy < 30 ? 'À bout : du repos s’impose' : p.energy < 50 ? 'Fatigue' : 'En forme'} />
        <Gauge label="Moral" value={p.morale} hint={p.morale < 30 ? 'Risque de départ' : p.morale < 50 ? 'Moral en berne' : 'Bon moral'} />
      </div>
      <Section title="Compétences">
        {SKILLS.map((k) => (
          <div key={k} className="pn-skill">
            <span>{SKILL_LABEL[k]}</span>
            <Bar pct={p.skills[k] * 10} height={7} />
            <b>{p.skills[k]}</b>
          </div>
        ))}
      </Section>
      <Section title="Technologies">
        {Object.keys(p.tech).length === 0 && !p.training && <Empty>Ne maîtrise encore aucune technologie. Une formation peut y remédier.</Empty>}
        {Object.entries(p.tech)
          .sort((a, b) => b[1] - a[1])
          .map(([id, level]) => {
            const def = DATA.techs.find((t) => t.id === id);
            const stage = def ? techStage(g, def) : null;
            return (
              <div key={id} className="pn-skill">
                <span className="pn-ellipsis">
                  {techName(id)} {stage && <Chip tone={TECH_STAGE_TONE[stage]}>{TECH_STAGE_LABEL[stage]}</Chip>}
                </span>
                <Bar pct={level * 10} height={7} />
                <b>{level}</b>
              </div>
            );
          })}
        {p.training &&
          Object.entries(p.training).map(([id, points]) => (
            <span key={id} className="k-muted">
              Formation {DATA.techs.some((t) => t.id === id) ? techDef(DATA, id).name : id} en cours ({Math.round(points)} points acquis)
            </span>
          ))}
      </Section>
      <Section title="Traits">
        {!p.traits.length && <Empty>Rien de particulier à signaler.</Empty>}
        {p.traits.map((id) => {
          const t = DATA.traits.find((x) => x.id === id);
          return (
            <div key={id} className="pn-col">
              <span className="pn-name">{t?.name ?? id}</span>
              {t && <span className="pn-text">{t.blurb}</span>}
            </div>
          );
        })}
      </Section>
      <SalaryCard g={g} person={p} />
      {!p.founder && <PartCard person={p} />}
    </Screen>
  );
}

/** the job title and the team, each changed in one click */
function TitleTeamCard({ g, person: p }: { g: GameState; person: Person }) {
  const title = titleOf(g, p);
  const team = teamOfPerson(g, p);
  const lead = team ? teamLead(g, team) : undefined;
  const home = teamProduct(g, team);
  const prod = taskProduct(g, p.task);
  return (
    <Section title="Intitulé et équipe">
      <div className="k-between">
        <span className="pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-name">{title ?? 'Pas d’intitulé'}</span>
          <span className="k-muted">{title ? 'Intitulé de poste' : `${ROLE_LABEL[p.role]} : donne-lui un intitulé (CTO, Head of Design, Lead dev…)`}</span>
        </span>
        <Btn onClick={() => openTitle(p.id)}>{title ? 'Changer' : 'Choisir'}</Btn>
      </div>
      <div className="k-between">
        <span className="pn-col pn-min0" style={{ gap: 0 }}>
          <span className="pn-name pn-ellipsis">{team ? team.name : 'Sans équipe'}</span>
          <span className="k-muted pn-ellipsis">
            {team ? `${lead ? (lead === p ? 'Mène cette équipe' : `Menée par ${shortName(lead)}`) : 'Sans responsable'}${home ? ` · sur ${home.name}` : ''}${home && prod && prod.id !== home.id ? ` · prêté à ${prod.name}` : ''}` : 'Range-le dans une équipe depuis la liste ou le menu ⋯'}
          </span>
        </span>
        {team ? <MenuButton kind="soft" label={`Actions pour l’équipe ${team.name}`} groups={() => teamMenu(g, team)}>Équipe</MenuButton> : <Btn onClick={() => openCreateTeam({ memberIds: [p.id], leadId: p.founder ? null : p.id })}>Créer</Btn>}
      </div>
    </Section>
  );
}

/** the raise asked after a prestigious title: granted or refused in one click */
function RaiseCard({ person: p }: { person: Person }) {
  const { run, error } = useCommand();
  const ask = p.raiseAsk!;
  const gap = ask.salary - p.salary;
  return (
    <Section title="Demande d’augmentation">
      <span className="pn-text">{shortName(p)} demande {formatMoney(ask.salary)} par mois avec son nouveau titre ({formatMoney(gap, { sign: true })}, soit {formatMoney(gap * 12)} par an). Tant qu’elle attend, son moral baisse un peu.</span>
      {error && <Alert>{error}</Alert>}
      <div className="pn-btns">
        <Btn onClick={() => run({ type: 'team/answerRaise', personId: p.id, accept: false })}>Refuser (moral −6)</Btn>
        <Btn kind="primary" onClick={() => run({ type: 'team/answerRaise', personId: p.id, accept: true })}>Accorder</Btn>
      </div>
    </Section>
  );
}

function OutputCard({ g, person: p }: { g: GameState; person: Person }) {
  const now = describeOutput(thisMonthOutput(g, p));
  const last = describeOutput(lastMonthOutput(g, p));
  const info = ROLE_INFO[p.role];
  return (
    <Section title={p.founder ? 'Ton travail' : 'Son travail'} right={ROLE_LABEL[p.role]}>
      <span className="pn-text">{info.does}</span>
      <div className="pn-col" style={{ gap: 2 }}>
        <span className="pn-label">Ce mois-ci</span>
        <span className="pn-text">{now.length ? now.join(' · ') : 'Rien de mesurable pour l’instant.'}</span>
      </div>
      {last.length > 0 && (
        <div className="pn-col" style={{ gap: 2 }}>
          <span className="pn-label">Le mois dernier</span>
          <span className="pn-text">{last.join(' · ')}</span>
        </div>
      )}
    </Section>
  );
}

/** where the person sits in the org chart, what their lead brings them, and the moves in one click: team lead or not,
 *  under whom, head of a domain */
function OrgCard({ g, person: p }: { g: GameState; person: Person }) {
  const { run, error } = useCommand();
  const up = leadOf(g, p);
  const mine = reportsOf(g, p);
  const heads = headedBy(g, p);
  const lead = isLead(p);
  const leads = g.people.filter((l) => isLead(l) && l !== p && !isAbove(g, p, l));
  return (
    <Section title={<>Organisation <Concept id="lead" /></>}>
      {error && <Alert>{error}</Alert>}
      {up && <span className="pn-text">Remonte à {up.founder ? 'toi' : shortName(up)}{p.hiredDay <= g.clock.day ? ` : ${effectText(leadEffect(g, p))}.` : '.'}</span>}
      {lead && <span className="pn-text">Responsable d’équipe : encadre {mine.length} personne{mine.length > 1 ? 's' : ''}, en suit bien {spanOf(p)}.</span>}
      {heads.length > 0 && <span className="k-muted">Responsable {heads.map((d) => DOMAIN_NAME[d].toLowerCase()).join(' et ')}.</span>}
      <div className="pn-field">
        <label className="pn-label" htmlFor={`under-${p.id}`}>Remonte à</label>
        <select id={`under-${p.id}`} className="pn-input pn-select" value={up?.id ?? ''} onChange={(e) => run({ type: 'team/setReportsTo', personId: p.id, leadId: e.target.value })}>
          {leads.map((l) => (
            <option key={l.id} value={l.id}>{l.founder ? 'Toi' : shortName(l)} · {reportsOf(g, l).length} sur {spanOf(l)}</option>
          ))}
        </select>
      </div>
      <div className="pn-btns">
        <Btn kind={lead ? 'soft' : 'primary'} onClick={() => run({ type: 'team/setLead', personId: p.id, on: !lead })}>{lead ? 'Retirer son rôle de responsable' : 'Nommer responsable d’équipe'}</Btn>
        <Btn onClick={() => store.open('equipe', `org:${p.id}`)}>Organigramme</Btn>
      </div>
    </Section>
  );
}

function Gauge({ label, value, hint }: { label: string; value: number; hint: string }) {
  const color = value < 30 ? 'var(--bad)' : value < 50 ? 'var(--warn)' : undefined;
  return (
    <div className="pn-stat">
      <span className="pn-stat-label">{label}</span>
      <span className="pn-stat-value">{Math.round(value)}<span className="k-muted"> sur 100</span></span>
      <Bar pct={value} color={color} height={7} />
      <span className={`pn-stat-sub ${value < 50 ? 'warn' : ''}`}>{hint}</span>
    </div>
  );
}

function SalaryCard({ g, person: p }: { g: GameState; person: Person }) {
  const [salary, setSalary] = useState(p.salary);
  const { run, error } = useCommand();
  const usual = p.founder ? null : usualSalary(g, p.role, p.seniority);
  const apply = () => run(p.founder ? { type: 'finance/setFounderSalary', amount: salary } : { type: 'team/setSalary', personId: p.id, salary });
  return (
    <Section title={p.founder ? 'Ton salaire' : 'Salaire'} right={`${formatMoney(p.salary)} par mois`}>
      <Stepper label={p.founder ? 'Ce que la société te verse par mois' : 'Coût mensuel pour la société'} value={salary} onChange={setSalary} step={50} max={50000} suffix="€" />
      {usual !== null && <span className="k-muted">Habituel pour ce poste : {formatMoney(usual)} par mois. Un salaire bas pèse sur le moral.</span>}
      {p.founder && <span className="k-muted">Ce salaire passe de la trésorerie de la société à ton argent perso.</span>}
      {error && <Alert>{error}</Alert>}
      {salary !== p.salary && <Btn onClick={apply}>Passer à {formatMoney(salary)}</Btn>}
    </Section>
  );
}

function PartCard({ person: p }: { person: Person }) {
  const [asking, setAsking] = useState(false);
  const { run, error } = useCommand();
  const name = firstName(p.name);
  return (
    <Section>
      {asking ? (
        <Confirm question={`Te séparer de ${name} ? Son poste se libère et tu paies des indemnités. Le moral de l’équipe peut en pâtir.`} confirm={`Se séparer de ${name}`} onCancel={() => setAsking(false)} onConfirm={() => run({ type: 'team/fire', personId: p.id }, () => store.open('equipe', null))} />
      ) : (
        <Btn kind="danger" onClick={() => setAsking(true)}>Se séparer de {name}</Btn>
      )}
      {error && <Alert>{error}</Alert>}
    </Section>
  );
}
