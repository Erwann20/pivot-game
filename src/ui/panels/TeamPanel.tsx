// Panel « equipe » (docs/v1.md section 6): null « Personnes » (the team list) · filtre:<idle|watch|company|productId> the
// list with a filter · person:<id> sheet · task:<id> every task · org, org:<id> « Organigramme » · recrutement
// « Recrutement » (posts, candidates, office) · hire, hire:<role>, hire:team:<teamId> detailed post · candidate:<id> · office.
// On large screens the list stays on the left and the sheet opens on the right (Split).
import type { GameState, Role } from '../../engine/core/types';
import { useStore } from '../../game/store';
import { useCanSplit, useIsPhone } from '../kit';
import { Split } from './common/ui';
import { CandidateSheet } from './team/CandidateSheet';
import { HireForm } from './team/HireForm';
import { OfficeScreen } from './team/OfficeScreen';
import { OrgScreen } from './team/OrgScreen';
import { PersonSheet } from './team/PersonSheet';
import { TaskPicker } from './team/TaskPicker';
import { Recruitment, TeamSummary } from './team/TeamList';
import { TeamTable } from './team/TeamTable';

/** the screen of a sub, alone (phones, or what goes on the right of a split) */
function single(g: GameState, sub: string | null) {
  if (sub === 'hire') return <HireForm g={g} />;
  if (sub === 'office') return <OfficeScreen g={g} />;
  if (sub === 'org') return <OrgScreen g={g} selectedId={null} />;
  if (sub === 'recrutement') return <Recruitment g={g} />;
  if (sub) {
    const i = sub.indexOf(':');
    const kind = sub.slice(0, i);
    const id = sub.slice(i + 1);
    if (kind === 'person' || kind === 'task') {
      const person = g.people.find((p) => p.id === id);
      if (person) return kind === 'person' ? <PersonSheet g={g} person={person} /> : <TaskPicker g={g} person={person} />;
    }
    if (kind === 'org') return <OrgScreen g={g} selectedId={g.people.some((p) => p.id === id) ? id : null} />;
    if (kind === 'hire') return id.startsWith('team:') ? <HireForm g={g} initialTeam={id.slice(5)} /> : <HireForm g={g} initialRole={id as Role} />;
    if (kind === 'candidate') {
      const c = g.candidates.find((x) => x.id === id);
      if (c) return <CandidateSheet g={g} candidate={c} />;
    }
  }
  return null;
}

const preset = (sub: string | null) => (sub?.startsWith('filtre:') ? sub.slice(7) : null);

export function TeamView({ g, sub, split = false }: { g: GameState; sub: string | null; split?: boolean }) {
  const kind = sub?.split(':')[0] ?? null;
  if (split) {
    // the list on the left, the sheet (or a summary) on the right
    if (sub === null || kind === 'filtre' || kind === 'person' || kind === 'task') {
      const selected = kind === 'person' || kind === 'task' ? sub!.slice(kind.length + 1) : null;
      return <Split list={<TeamTable g={g} preset={preset(sub)} selectedId={selected} />} detail={<div key={sub ?? ''} className="pn-split-pane">{single(g, sub) ?? <TeamSummary g={g} />}</div>} />;
    }
    if (kind === 'candidate' || kind === 'hire') {
      return <Split list={<Recruitment g={g} />} detail={<div key={sub ?? ''} className="pn-split-pane">{single(g, sub)}</div>} />;
    }
  }
  return single(g, sub) ?? <TeamTable key={sub ?? ''} g={g} preset={preset(sub)} />;
}

export default function TeamPanel() {
  const ui = useStore();
  const canSplit = useCanSplit();
  const phone = useIsPhone();
  if (!ui.game) return null;
  const split = canSplit && !phone;
  return <TeamView key={split ? 'split' : (ui.sub ?? '')} g={ui.game} sub={ui.sub} split={split} />;
}
