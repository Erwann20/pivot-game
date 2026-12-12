// Job post: role (with what it would change today), seniority, technology, maximum salary and channel; for a named
// team (`hire:team:<id>`), the hire joins it and starts on its product.
import { useState } from 'react';
import { availableTechs } from '../../../engine/core/techs';
import type { GameState, Id, Role, Seniority } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { freeDesks, hireOutlook, ROLE_INFO, teamById, teamProduct, teamsOf } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Btn, Seg } from '../../kit';
import { usualSalary } from '../common/derive';
import { plural, ROLE_LABEL } from '../common/labels';
import { Alert, Header, Option, Screen, Section, Stepper, useCommand } from '../common/ui';

const ROLES = DATA.roles.filter((r) => r.id !== 'founder');

export function HireForm({ g, initialRole, initialTeam }: { g: GameState; initialRole?: Role; initialTeam?: Id }) {
  const first: Role = initialRole && ROLES.some((r) => r.id === initialRole) ? initialRole : 'developer';
  const [role, setRole] = useState<Role>(first);
  const [seniority, setSeniority] = useState<Seniority>('confirmed');
  const [techId, setTechId] = useState<Id | null>(null);
  const [salaryMax, setSalaryMax] = useState(() => usualSalary(g, first, 'confirmed'));
  const [channel, setChannel] = useState<Id>(DATA.jobChannels[0]?.id ?? 'word');
  const [teamId, setTeamId] = useState<Id | null>(teamById(g, initialTeam)?.id ?? null);
  const team = teamById(g, teamId);
  const teamProd = teamProduct(g, team);
  const { run, error } = useCommand();
  const usual = usualSalary(g, role, seniority);
  const techs = availableTechs(g, DATA).filter((t) => t.category !== 'hosting');
  const free = freeDesks(g, DATA).length;
  const ch = DATA.jobChannels.find((c) => c.id === channel);

  const pickRole = (r: Role) => {
    setRole(r);
    setSalaryMax(usualSalary(g, r, seniority));
  };
  const pickSeniority = (s: Seniority) => {
    setSeniority(s);
    setSalaryMax(usualSalary(g, role, s));
  };

  return (
    <Screen>
      <Header title="Recruter" sub={team ? `Pour ${team.name}` : 'Publier une annonce'} onBack={() => store.open('equipe', null)} />
      {free === 0 && <Alert>Aucun poste libre dans ton bureau. Tu pourras recevoir des candidats, mais il faudra déménager pour les embaucher.</Alert>}
      {teamsOf(g).length > 0 && (
        <Section title="Pour quelle équipe">
          <select aria-label="Équipe de la recrue" className="pn-input pn-select" value={teamId ?? ''} onChange={(e) => setTeamId(e.target.value || null)}>
            <option value="">Aucune équipe en particulier</option>
            {teamsOf(g).map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
          {team && <span className="k-muted">La recrue rejoint {team.name}{teamProd ? ` et commence sur ${teamProd.name}` : ''}.</span>}
        </Section>
      )}
      <Section title="Le poste">
        <div className="pn-field">
          <label className="pn-label" htmlFor="hire-role">Rôle</label>
          <select id="hire-role" className="pn-input pn-select" value={role} onChange={(e) => pickRole(e.target.value as Role)}>
            {ROLES.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>
        <RoleOutlook g={g} role={role} />
        <div className="pn-field">
          <span className="pn-label">Séniorité</span>
          <Seg options={[{ id: 'junior', label: 'Junior' }, { id: 'confirmed', label: 'Confirmé' }, { id: 'senior', label: 'Senior' }]} value={seniority} onChange={pickSeniority} />
        </div>
        <div className="pn-field">
          <label className="pn-label" htmlFor="hire-tech">Technologie recherchée</label>
          <select id="hire-tech" className="pn-input pn-select" value={techId ?? ''} onChange={(e) => setTechId(e.target.value || null)}>
            <option value="">Peu importe</option>
            {techs.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
        <Stepper label="Salaire maximum par mois" value={salaryMax} onChange={setSalaryMax} step={100} min={0} max={20000} suffix="€" />
        <span className="k-muted">Habituel pour {ROLE_LABEL[role].toLowerCase()} {seniority === 'junior' ? 'junior' : seniority === 'senior' ? 'senior' : 'confirmé'} ici : {formatMoney(usual)} par mois (coût pour la société).{salaryMax < usual * 0.9 ? ' En dessous, peu de bons profils répondront.' : ''}</span>
      </Section>
      <Section title="Où publier">
        <div className="pn-gap" role="radiogroup" aria-label="Canal">
          {DATA.jobChannels.map((c) => (
            <Option key={c.id} round on={channel === c.id} onClick={() => setChannel(c.id)} label={c.name}>
              <div className="k-between">
                <span className="pn-name">{c.name}</span>
                <b className="pn-num">{c.cost ? formatMoney(c.cost) : 'Gratuit'}</b>
              </div>
              <span className="pn-text">{c.blurb}</span>
              <span className="k-muted">
                Premiers candidats sous {plural(c.days, 'jour', 'jours')} · {c.candidates[0]} à {c.candidates[1]} candidats
              </span>
            </Option>
          ))}
        </div>
      </Section>
      {error && <Alert>{error}</Alert>}
      <Btn kind="primary" onClick={() => run({ type: 'team/postJob', role, seniority, techId, salaryMax, channel, ...(teamId ? { teamId } : {}) }, () => store.open('equipe', null))}>
        Publier l’annonce{ch?.cost ? ` (${formatMoney(ch.cost)})` : ''}
      </Btn>
    </Screen>
  );
}

/** what the role does, what happens without it, and what it would change today with the company's figures */
function RoleOutlook({ g, role }: { g: GameState; role: Role }) {
  const info = ROLE_INFO[role];
  const lines = hireOutlook(g, DATA, role);
  return (
    <div className="pn-col" style={{ gap: 6, padding: '10px 12px', borderRadius: 16, background: 'var(--soft)' }}>
      <span className="pn-text">{info.does}</span>
      {lines.map((l, i) => (
        <span key={i} className="pn-text"><b>{l}</b></span>
      ))}
      {info.without && <span className="k-muted">Sans : {info.without.charAt(0).toLowerCase() + info.without.slice(1)}</span>}
    </div>
  );
}
