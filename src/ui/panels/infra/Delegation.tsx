// Delegation of the infrastructure (sub « infra:delegation »): who runs the machines for the player and how well, the
// mode (manual, approval of the big spending, autonomous), the reliability asked, the monthly envelope, the proposals
// waiting for an answer, the monthly reports and the manager's last decisions (engine: systems/infra/steward.ts).
import type { DelegationMode, Reliability } from '../../../engine/core/infraTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate, formatMonth, formatNumber } from '../../../engine/core/util';
import { DATA } from '../../../engine/data';
import { judgementWord, MODE_NAME, MODE_TEXT, RELIABILITY_NAME, RELIABILITY_TEXT, stewardView } from '../../../engine/systems/infra';
import { store } from '../../../game/store';
import { Bar, Btn, Chip } from '../../kit';
import { plural } from '../common/labels';
import { Alert, Header, Option, Screen, Section, Stat, Stepper, useCommand } from '../common/ui';
import { money } from './shared';

const MODES: DelegationMode[] = ['manual', 'approve', 'auto'];
const LEVELS: Reliability[] = ['lean', 'balanced', 'solid'];

/** the card of the Infrastructure screen: who runs it, in one line */
export function DelegationCard({ g }: { g: GameState }) {
  const v = stewardView(g, DATA);
  const on = v.manager && v.mode !== 'manual';
  const waiting = v.proposals.length;
  return (
    <button className="k-card" style={{ textAlign: 'left' }} onClick={() => store.open('produits', 'infra:delegation')} aria-label="Ouvrir la délégation de l’infrastructure">
      <div className="k-between">
        <div className="pn-col pn-min0" style={{ gap: 2 }}>
          <span className="pn-name">Délégation</span>
          <span className="k-muted pn-ellipsis">
            {on ? `${v.manager!.person.name} gère, ${MODE_NAME[v.mode].toLowerCase()} · ${RELIABILITY_NAME[v.reliability].toLowerCase()}` : v.manager ? 'Tu gères toi-même les machines' : 'Personne pour gérer les machines à ta place'}
          </span>
        </div>
        {waiting > 0 ? <Chip tone="warn">{plural(waiting, 'décision', 'décisions')}</Chip> : on ? <Chip tone="ok">{judgementWord(v.judgement)}</Chip> : null}
      </div>
    </button>
  );
}

export function DelegationScreen({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  const v = stewardView(g, DATA);
  const m = v.manager;
  const last = v.reports[0];
  return (
    <Screen>
      <Header title="Délégation" sub="Qui gère les machines à ta place" onBack={() => store.open('produits', 'infra')} />
      {error && <Alert>{error}</Alert>}
      <Section title="Responsable">
        {m ? (
          <div className="pn-col" style={{ gap: 6 }}>
            <div className="k-between">
              <span className="pn-name">{m.person.name}</span>
              <Chip tone={v.judgement >= 0.6 ? 'ok' : v.judgement >= 0.45 ? undefined : 'warn'}>{judgementWord(v.judgement)}</Chip>
            </div>
            <Bar pct={v.judgement * 100} height={7} />
            <span className="k-muted">
              {m.as === 'head' ? 'Responsable technique' : 'Administrateur système'} · {v.team > 0 ? `${formatNumber(Math.round(v.team * 10) / 10)} personne${v.team >= 2 ? 's' : ''} sur les machines` : 'personne sur les machines'}. Son jugement dépend de ses compétences et de l’équipe sur les machines : un responsable faible réagit tard, oublie le refroidissement et achète trop.
            </span>
          </div>
        ) : (
          <span className="k-muted">Nomme un responsable technique ou embauche un administrateur système : il achètera, refroidira, réparera et changera de palier à ta place.</span>
        )}
        <div className="pn-btns">
          <Btn onClick={() => store.open('equipe', 'org')}>Responsables</Btn>
          {!g.people.some((x) => x.role === 'sysadmin') && <Btn onClick={() => store.open('equipe', 'hire:sysadmin')}>Recruter un admin système</Btn>}
        </div>
      </Section>

      {v.proposals.length > 0 && (
        <Section title="À décider" right={plural(v.proposals.length, 'proposition', 'propositions')}>
          {v.proposals.map((q) => (
            <div key={q.id} className="pn-col" style={{ gap: 6 }}>
              <span className="pn-text">{q.text}</span>
              <span className="k-muted">{q.cost ? `${money(q.cost)} tout de suite` : 'Rien à payer d’avance'}{q.monthly ? ` · ${money(q.monthly)} par mois` : ''} · proposé le {formatDate(q.day)}</span>
              <div className="pn-btns">
                <Btn onClick={() => run({ type: 'infra/proposal', proposalId: q.id, accept: false })}>Refuser</Btn>
                <Btn kind="primary" onClick={() => run({ type: 'infra/proposal', proposalId: q.id, accept: true })}>Accepter</Btn>
              </div>
            </div>
          ))}
        </Section>
      )}

      <Section title="Mode">
        <div className="pn-col" style={{ gap: 6 }} role="radiogroup" aria-label="Mode de gestion">
          {MODES.map((mode) => (
            <Option key={mode} round on={v.mode === mode} disabled={mode !== 'manual' && !m} onClick={() => run({ type: 'infra/delegate', mode })} label={MODE_NAME[mode]}>
              <span className="pn-name">{MODE_NAME[mode]}</span>
              <span className="k-muted">{MODE_TEXT[mode]}</span>
            </Option>
          ))}
        </div>
      </Section>

      <Section title="Fiabilité">
        <div className="pn-col" style={{ gap: 6 }} role="radiogroup" aria-label="Fiabilité">
          {LEVELS.map((r) => (
            <Option key={r} round on={v.reliability === r} onClick={() => run({ type: 'infra/delegate', reliability: r })} label={RELIABILITY_NAME[r]}>
              <span className="pn-name">{RELIABILITY_NAME[r]}</span>
              <span className="k-muted">{RELIABILITY_TEXT[r]}</span>
            </Option>
          ))}
        </div>
      </Section>

      <Section title="Enveloppe" right={v.custom ? 'Fixée par toi' : 'Estimée par le responsable'}>
        <span className="k-muted">Ce que le responsable peut dépenser chaque mois en machines, équipements et travaux. Ce qui n’est pas dépensé se reporte, jusqu’à trois mois.</span>
        <Stepper label="Enveloppe mensuelle" value={v.budget} step={500} max={1_000_000} suffix="€" onChange={(amount) => run({ type: 'infra/delegate', budget: amount })} />
        <div className="pn-btns">
          {v.custom && <Btn onClick={() => run({ type: 'infra/delegate', budget: null })}>Revenir à l’estimation ({money(v.suggested)})</Btn>}
        </div>
        <div className="pn-stats">
          <Stat label="Disponible" value={money(v.bank)} tone={v.bank < 0 ? 'warn' : undefined} />
          <Stat label="Dépensé ce mois" value={money(v.month.spent)} sub={v.month.deferred ? plural(v.month.deferred, 'achat repoussé', 'achats repoussés') : undefined} tone={v.month.deferred ? 'warn' : undefined} />
        </div>
      </Section>

      {last && (
        <Section title="Rapports" right={formatMonth(last.month)}>
          <div className="pn-stats">
            <Stat label="Disponibilité" value={`${(Math.floor(last.uptime * 1000) / 10).toLocaleString('fr-FR')} %`} tone={last.uptime >= 0.995 ? 'ok' : 'warn'} />
            <Stat label="Pannes" value={formatNumber(last.failures)} sub={last.outage ? `${plural(last.outage, 'utilisateur perdu', 'utilisateurs perdus')}` : 'Aucun utilisateur perdu'} tone={last.outage ? 'warn' : 'ok'} />
            <Stat label="Dépensé" value={money(last.spent)} sub={`sur ${money(last.budget)}${last.waste ? ` · ${money(last.waste)} gaspillés` : ''}`} />
            <Stat label="Facture" value={money(last.bill)} sub="Locations, électricité, cloud" />
          </div>
          <div className="pn-list">
            {v.reports.slice(0, 6).map((r) => (
              <div key={r.month} className="pn-col" style={{ gap: 0 }}>
                <span className="pn-text">{formatMonth(r.month)}{r.manager ? ` · ${r.manager.split(' ')[0]}` : ''}</span>
                <span className="k-muted">{plural(r.failures, 'panne', 'pannes')} · {plural(r.bought + r.replaced + r.upgraded, 'machine', 'machines')} · {money(r.spent)}</span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {v.log.length > 0 && (
        <Section title="Dernières décisions">
          <div className="pn-col" style={{ gap: 4 }}>
            {v.log.slice(0, 8).map((l, i) => (
              <span key={i} className="pn-text"><span className="k-muted">{formatDate(l.day)} · </span>{l.text.charAt(0).toUpperCase() + l.text.slice(1)}</span>
            ))}
          </div>
        </Section>
      )}
    </Screen>
  );
}
