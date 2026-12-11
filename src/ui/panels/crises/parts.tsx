// Pieces shared by the crisis card (grave crisis, over the paused game) and the « Crises » screen: the head of a
// crisis, its deadline, and the answers with what each costs, risks and leaves behind.
import type { Crisis, CrisisResponse, CrisisTally } from '../../../engine/core/crisisTypes';
import type { GameState } from '../../../engine/core/types';
import { formatDate, formatMoney, formatNumber } from '../../../engine/core/util';
import { daysLeft } from '../../../engine/systems/crises';
import { act, Chip, Icon, IconTile } from '../../kit';
import { inDays, plural } from '../common/labels';
import './crises.css';

export function crisisKicker(c: Crisis): string {
  if (c.tone === 'good') return 'Bonne surprise';
  return c.severity === 'grave' ? 'Crise grave' : 'Imprévu';
}

export function CrisisHead({ c, size = 48 }: { c: Crisis; size?: number }) {
  return (
    <div className="k-row cr-head">
      <IconTile icon={c.tone === 'good' ? 'heart' : 'alert'} size={size} tone={c.tone === 'good' ? 'ok' : c.severity === 'grave' ? 'bad' : 'warn'} />
      <h2 className="cr-title">{c.title}</h2>
    </div>
  );
}

/** « Réponse attendue demain. Sans réponse : … » */
export function Deadline({ g, c }: { g: GameState; c: Crisis }) {
  const left = daysLeft(g, c);
  return (
    <p className="cr-deadline">
      <Icon name="clock" size={16} />
      <span>
        Réponse attendue {left <= 0 ? 'aujourd’hui' : inDays(left)} ({formatDate(c.deadline)}). Sans réponse : <b>{c.fallback.label.charAt(0).toLowerCase() + c.fallback.label.slice(1)}</b>.
      </span>
    </p>
  );
}

function lastingLabel(days: number): string {
  if (days < 14) return `Effet ${plural(days, 'jour', 'jours')}`;
  if (days < 60) return `Effet ${plural(Math.round(days / 7), 'semaine', 'semaines')}`;
  return `Effet ${plural(Math.round(days / 30), 'mois', 'mois')}`;
}

function ResponseChips({ r, short }: { r: CrisisResponse; short: boolean }) {
  return (
    <span className="cr-chips">
      {r.cost > 0 ? <Chip tone="bad">{formatMoney(-r.cost)}</Chip> : <Chip>Sans frais</Chip>}
      {r.risky && <Chip tone="warn">Risqué</Chip>}
      {r.lasting ? <Chip>{lastingLabel(r.lasting)}</Chip> : null}
      {short && <Chip tone="bad">Trésorerie insuffisante</Chip>}
    </span>
  );
}

/** the answers of an open crisis, as large buttons; those the cash cannot pay are shown but disabled */
export function Responses({ g, c, onDone }: { g: GameState; c: Crisis; onDone?: () => void }) {
  return (
    <div className="cr-choices">
      {c.responses.map((r) => {
        const short = r.cost > g.company.cash;
        return (
          <button
            key={r.id}
            className="cr-choice"
            disabled={short}
            onClick={() => {
              if (act({ type: 'world/respond', crisisId: c.id, responseId: r.id }).ok) onDone?.();
            }}
          >
            <span className="cr-choice-text">
              <b>{r.label}</b>
              <small>{r.detail}</small>
              <ResponseChips r={r} short={short} />
            </span>
            <Icon name="next" size={22} />
          </button>
        );
      })}
    </div>
  );
}

/** « −12 400 € · −1 200 utilisateurs · réputation +3 »: what a crisis gave, measured */
export function tallyText(t: CrisisTally): string {
  const parts: string[] = [];
  if (Math.round(t.money)) parts.push(formatMoney(Math.round(t.money), { sign: true }));
  if (Math.round(t.users)) parts.push(`${t.users > 0 ? '+' : '−'}${formatNumber(Math.abs(t.users))} utilisateur${Math.abs(t.users) >= 2 ? 's' : ''}`);
  if (Math.round(t.reputation)) parts.push(`réputation ${t.reputation > 0 ? '+' : '−'}${Math.abs(Math.round(t.reputation))}`);
  return parts.length ? parts.join(' · ') : 'Aucun effet mesuré';
}

export function tallyTone(t: CrisisTally): 'ok' | 'bad' | undefined {
  const score = t.money / 1000 + t.users / 200 + t.reputation;
  return score > 0.5 ? 'ok' : score < -0.5 ? 'bad' : undefined;
}
