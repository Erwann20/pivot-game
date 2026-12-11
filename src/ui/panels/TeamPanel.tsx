// Panel « equipe »: list · person:<id> · task:<id> · hire · hire:<role> · candidate:<id> · office · org · org:<id>
// (docs/v1.md section 6).
import type { GameState, Role } from '../../engine/core/types';
import { useStore } from '../../game/store';
import { CandidateSheet } from './team/CandidateSheet';
import { HireForm } from './team/HireForm';
import { OfficeScreen } from './team/OfficeScreen';
import { OrgScreen } from './team/OrgScreen';
import { PersonSheet } from './team/PersonSheet';
import { TaskPicker } from './team/TaskPicker';
import { TeamList } from './team/TeamList';

export function TeamView({ g, sub }: { g: GameState; sub: string | null }) {
  if (sub === 'hire') return <HireForm g={g} />;
  if (sub === 'office') return <OfficeScreen g={g} />;
  if (sub === 'org') return <OrgScreen g={g} selectedId={null} />;
  if (sub) {
    const i = sub.indexOf(':');
    const kind = sub.slice(0, i);
    const id = sub.slice(i + 1);
    if (kind === 'person' || kind === 'task') {
      const person = g.people.find((p) => p.id === id);
      if (person) return kind === 'person' ? <PersonSheet g={g} person={person} /> : <TaskPicker g={g} person={person} />;
    }
    if (kind === 'org') return <OrgScreen g={g} selectedId={g.people.some((p) => p.id === id) ? id : null} />;
    if (kind === 'hire') return <HireForm g={g} initialRole={id as Role} />;
    if (kind === 'candidate') {
      const c = g.candidates.find((x) => x.id === id);
      if (c) return <CandidateSheet g={g} candidate={c} />;
    }
  }
  return <TeamList g={g} />;
}

export default function TeamPanel() {
  const ui = useStore();
  if (!ui.game) return null;
  return <TeamView key={ui.sub ?? ''} g={ui.game} sub={ui.sub} />;
}
