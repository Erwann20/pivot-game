// Current office and moving to another one.
import { useState } from 'react';
import type { GameState, Id } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { freeDesks, officeOf } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Btn, Chip } from '../../kit';
import { officeRent } from '../common/derive';
import { Alert, Header, Option, Screen, Section, useCommand } from '../common/ui';

export function OfficeScreen({ g }: { g: GameState }) {
  const current = officeOf(g, DATA);
  const [target, setTarget] = useState<Id | null>(null);
  const { run, error } = useCommand();
  const free = freeDesks(g, DATA).length;
  const chosen = DATA.offices.find((o) => o.id === target);
  const comfort = (c: number) => (c > 0.03 ? 'Très agréable' : c > 0 ? 'Agréable' : c < 0 ? 'Inconfortable' : 'Correct');
  return (
    <Screen>
      <Header title="Bureau" sub={`${current.name} · ${g.people.length} sur ${current.desks} postes occupés`} onBack={() => store.open('equipe', null)} />
      <Section title="Actuellement">
        <span className="pn-title">{current.name}</span>
        <span className="pn-text">{current.blurb}</span>
        <div className="pn-wrap">
          <Chip>{current.desks} postes</Chip>
          <Chip tone={free ? undefined : 'warn'}>{free} libre{free > 1 ? 's' : ''}</Chip>
          <Chip>{formatMoney(officeRent(g, current.rent))} par mois</Chip>
        </div>
        {/* identity system (decoration): furniture, decoration and colours, placed in the 3D office */}
        <Btn onClick={() => store.open('bureau', 'decor')}>Aménager le bureau</Btn>
        <span className="k-muted">Plantes, canapé, baby-foot, cuisine, tableaux, couleurs : un peu de moral, d’énergie et d’attrait pour les candidats. Tes meubles te suivent quand tu déménages.</span>
      </Section>
      <Section title="Déménager">
        <div className="pn-gap" role="radiogroup" aria-label="Bureaux">
          {DATA.offices
            .filter((o) => o.id !== current.id)
            .map((o) => {
              const tooSmall = o.desks < g.people.length;
              return (
                <Option key={o.id} round on={target === o.id} onClick={() => setTarget(o.id)} disabled={tooSmall} label={o.name}>
                  <div className="k-between">
                    <span className="pn-name">{o.name}</span>
                    <b className="pn-num">{formatMoney(officeRent(g, o.rent))} par mois</b>
                  </div>
                  <span className="pn-text">{o.blurb}</span>
                  <span className="k-muted">
                    {o.desks} postes · déménagement {o.moveCost ? formatMoney(o.moveCost) : 'gratuit'} · {comfort(o.comfort)}
                  </span>
                  {tooSmall && <span className="k-muted">Trop petit pour ton équipe.</span>}
                </Option>
              );
            })}
        </div>
      </Section>
      {error && <Alert>{error}</Alert>}
      <Btn kind="primary" disabled={!chosen} onClick={() => chosen && run({ type: 'team/moveOffice', officeId: chosen.id }, () => store.open('equipe', null))}>
        {chosen ? `Déménager pour ${formatMoney(chosen.moveCost)}` : 'Choisis un bureau'}
      </Btn>
    </Screen>
  );
}
