// Inline list of people to put on a task (used from a product sheet: a feature, the bugs, the debt).
import type { GameState, SkillMap, Task } from '../../../engine/core/types';
import { Btn, Chip, Tile } from '../../kit';
import { fitLabel, fitScore, initial, personColor, sameTask, shortName, taskLabel } from './derive';
import { ROLE_LABEL } from './labels';
import { Alert, Item, useCommand } from './ui';

export function AssignPicker({ g, task, work, techId, onDone }: { g: GameState; task: Task; work: Partial<SkillMap>; techId?: string; onDone: () => void }) {
  const { run, error } = useCommand();
  const people = [...g.people].sort((a, b) => fitScore(b, work, techId) - fitScore(a, work, techId));
  return (
    <div className="pn-gap" style={{ padding: '8px 10px', borderRadius: 16, background: 'var(--soft)' }}>
      <div className="k-between">
        <span className="pn-label">Qui s’en occupe ?</span>
        <Btn kind="plain" onClick={onDone}>Fermer</Btn>
      </div>
      {error && <Alert>{error}</Alert>}
      <div className="pn-list">
        {people.map((p) => {
          const fit = fitLabel(fitScore(p, work, techId));
          const already = sameTask(p.task, task);
          return (
            <Item key={p.id} chevron={false} onClick={already ? undefined : () => run({ type: 'team/assign', personId: p.id, task }, onDone)} label={`Affecter ${shortName(p)}`}>
              <Tile letter={initial(shortName(p))} color={personColor(p)} size={36} />
              <div className="pn-grow pn-col" style={{ gap: 0 }}>
                <span className="pn-name">{shortName(p)} <span className="k-muted">{ROLE_LABEL[p.role]}</span></span>
                <span className="k-muted pn-ellipsis">{already ? 'Déjà dessus' : `Actuellement : ${taskLabel(g, p.task)}`}</span>
              </div>
              <Chip tone={fit.tone}>{fit.text}</Chip>
            </Item>
          );
        })}
      </div>
    </div>
  );
}
