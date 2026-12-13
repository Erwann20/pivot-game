// Organisation (sub « org », « org:<personId> »): the org chart first, then the founder's load and the heads of domain
// who decide in the founder's place.
// The chart is a stable outline, the same on every screen: each responsable heads a block (their people as cards, the
// teams under them indented below), people in hiring order, nothing re-centred when someone moves. To move someone:
// touch them (a bar sticks at the bottom, the page does not move), then touch the block of the responsable to put them
// under; with a mouse, drag them onto the block. Each move can be undone from its message.
import { useEffect, useState } from 'react';
import type { GameState, Person } from '../../../engine/core/types';
import { formatDate } from '../../../engine/core/util';
import {
  DEFAULT_MARKETING_BUDGET,
  DOMAIN_DOES,
  DOMAIN_NAME,
  DOMAINS,
  headedBy,
  headJudgement,
  isAbove,
  isLead,
  leadEffect,
  leadOf,
  leadQuality,
  leadTime,
  orgOrder,
  reportsOf,
  spanOf,
  teamEffect,
  teamLedBy,
  teamOf,
  titleOf,
  type LeadEffect,
} from '../../../engine/systems/team';
import { productHeadFor } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { act, Btn, Concept, ScreenHelp, Tile, toast, useIsPhone, useWidePanel } from '../../kit';
import { initial, personColor, shortName } from '../common/derive';
import { ROLE_LABEL } from '../common/labels';
import { Alert, Header, Screen, Section, Stepper, useCommand } from '../common/ui';
import { LoadCard } from './LoadCard';
import './org.css';

/** « +4 % », « −7 % » */
function signed(v: number): string {
  const n = Math.round(v * 100);
  return `${n >= 0 ? '+' : '−'}${Math.abs(n)} %`;
}

/** what a lead brings each of their people, in French */
export function effectText(e: LeadEffect): string {
  if (e.over > 0) return `trop de monde : vitesse ${signed(e.speed - 1)}, moral ${e.morale}`;
  if (e.k <= 0) return 'pas encore arrivé';
  const parts = [`vitesse ${signed(e.speed - 1)}`, `bugs ${signed(e.bugs - 1)}`, `apprentissage ${signed(e.learning - 1)}`];
  if (e.morale > 0) parts.push(`moral +${e.morale}`);
  return parts.join(', ');
}

const who = (p: Person) => (p.founder ? 'Toi' : shortName(p));
const toWhom = (l: Person) => (l.founder ? 'toi' : shortName(l));

/** the blocks folded by the player (kept while the game runs, so a re-render never reopens them) */
const folded = new Set<string>();

/** can `p` be put under `l` (a lead, not in p's own team, not already their lead) */
function canGo(g: GameState, p: Person, l: Person): boolean {
  return !p.founder && isLead(l) && l !== p && !isAbove(g, p, l) && leadOf(g, p) !== l;
}

/** moves `p` under `l`, with « Annuler » */
function moveUnder(g: GameState, p: Person, l: Person): boolean {
  const was = leadOf(g, p);
  const r = act({ type: 'team/setReportsTo', personId: p.id, leadId: l.id }, `${shortName(p)} passe sous ${toWhom(l)}.`, was ? [{ type: 'team/setReportsTo', personId: p.id, leadId: was.id }] : undefined);
  return r.ok;
}

export function OrgScreen({ g, selectedId }: { g: GameState; selectedId: string | null }) {
  const phone = useIsPhone();
  const staff = g.people.length - 1;
  // a wide panel on large screens once there is a team to draw
  useWidePanel(!phone && staff > 0);
  // the person picked: local, so picking never changes the screen nor scrolls it
  const [selId, setSel] = useState<string | null>(selectedId);
  useEffect(() => setSel(selectedId), [selectedId]);
  const founder = g.people.find((p) => p.founder);
  const sel = selId ? (g.people.find((p) => p.id === selId) ?? null) : null;
  const leads = g.people.filter((p) => !p.founder && isLead(p)).length;

  const pick = (p: Person) => {
    if (sel && sel !== p && isLead(p) && canGo(g, sel, p)) {
      if (moveUnder(g, sel, p)) setSel(null);
      return;
    }
    setSel(sel === p ? null : p.id);
  };
  const drop = (l: Person, id: string) => {
    const p = g.people.find((x) => x.id === id);
    if (!p || p === l) return;
    if (!canGo(g, p, l)) {
      if (leadOf(g, p) !== l) toast(isAbove(g, p, l) ? `${who(l)} est dans l’équipe de ${shortName(p)}.` : 'Impossible ici.', 'bad');
      return;
    }
    moveUnder(g, p, l);
    setSel(null);
  };
  const tidy = () => {
    const before = g.people.filter((p) => !p.founder && p.reportsTo).map((p) => ({ id: p.id, to: p.reportsTo! }));
    const r = store.dispatch({ type: 'team/arrangeOrg' });
    if (!r.ok) return toast(r.reason, 'bad');
    const now = store.get().game ?? g;
    const back = before.filter((b) => now.people.find((p) => p.id === b.id)?.reportsTo !== b.to);
    if (!back.length) return toast('Rien à changer : personne n’a de responsable avec de la place.', 'info');
    toast(`${back.length} personne${back.length > 1 ? 's' : ''} placée${back.length > 1 ? 's' : ''} sous un responsable qui avait de la place.`, 'ok', () =>
      back.forEach((b) => store.dispatch({ type: 'team/setReportsTo', personId: b.id, leadId: b.to })),
    );
  };

  return (
    <Screen>
      <Header
        title="Organisation"
        sub={staff ? `${staff} salarié${staff > 1 ? 's' : ''} · ${leads} responsable${leads > 1 ? 's' : ''} d’équipe` : 'Toi seul pour l’instant'}
        action={staff > 1 && leads > 0 ? <Btn onClick={tidy} title="Place sous un responsable qui a de la place les personnes restées sous toi ou en trop. Ne touche pas aux autres.">Placer les autres</Btn> : undefined}
      />
      <ScreenHelp id="org2" title="Ranger l’équipe">
        Touche une personne, puis le responsable sous qui la mettre{phone ? '' : ' (ou glisse-la dessus à la souris)'}. Pour créer une équipe, touche quelqu’un et nomme-le responsable. Chaque déplacement peut s’annuler.
      </ScreenHelp>
      <Section title={<>Organigramme <Concept id="lead" /></>}>
        {!staff && <span className="pn-text">Tu es seul : tout te remonte. Dès la première embauche, choisis qui encadre qui. N’importe qui peut devenir responsable d’équipe, même un développeur.</span>}
        {founder && staff > 0 && (
          <div className={`og-chart ${sel ? 'picking' : ''}`}>
            <Block g={g} l={founder} depth={0} sel={sel} pick={pick} drop={drop} />
          </div>
        )}
        {sel && <PickBar g={g} p={sel} close={() => setSel(null)} />}
      </Section>
      <LoadCard g={g} />
      <HeadsCard g={g} />
    </Screen>
  );
}

// ——— the chart ———

type BlockProps = { g: GameState; l: Person; depth: number; sel: Person | null; pick: (p: Person) => void; drop: (l: Person, id: string) => void };

/** a responsable and their people: the lead's card, their people as cards, the teams under them indented */
function Block({ g, l, depth, sel, pick, drop }: BlockProps) {
  const [, redraw] = useState(0);
  const [over, setOver] = useState(false);
  const phone = useIsPhone();
  const team = teamOf(g, l);
  const members = team.filter((x) => !isLead(x)).sort(orgOrder);
  const subs = team.filter(isLead).sort(orgOrder);
  const n = reportsOf(g, l).length;
  const span = spanOf(l);
  const target = !!sel && canGo(g, sel, l);
  const after = target && sel!.hiredDay <= g.clock.day ? n + 1 : n;
  const named = teamLedBy(g, l);
  const shut = depth > 0 && folded.has(l.id);
  const toggle = () => {
    if (shut) folded.delete(l.id);
    else folded.add(l.id);
    redraw((x) => x + 1);
  };
  return (
    <div
      className={`og-block ${depth === 0 ? 'top' : ''} ${target ? 'target' : ''} ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('text/x-pivot-person')) return;
        e.preventDefault();
        e.stopPropagation();
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        drop(l, e.dataTransfer.getData('text/x-pivot-person'));
      }}
    >
      <div className="og-bhead">
        {depth > 0 && (
          <button type="button" className="og-toggle" onClick={toggle} aria-expanded={!shut} aria-label={`${shut ? 'Déplier' : 'Replier'} l’équipe de ${who(l)}`}>
            {shut ? '+' : '−'}
          </button>
        )}
        <Card g={g} p={l} sel={sel} pick={pick} draggable={!phone && !l.founder} sub={named?.name} />
        <span className={`og-count ${after > span ? 'over' : ''} ${target ? 'next' : ''}`} title={`${l.founder ? 'Tu suis' : 'Suit'} bien ${span} personnes en direct`}>
          {target && after !== n ? `→ ${after}` : n} sur {span}
        </span>
      </div>
      {target && (
        <button type="button" className="og-here" onClick={() => pick(l)}>
          <b>Placer {shortName(sel!)} ici</b>
          <span>{effectText(teamEffect(g, l, after))}</span>
        </button>
      )}
      {!shut && members.length > 0 && (
        <div className="og-members">
          {members.map((x) => (
            <Card key={x.id} g={g} p={x} sel={sel} pick={pick} draggable={!phone} compact />
          ))}
        </div>
      )}
      {!shut && !members.length && !subs.length && !target && <span className="k-muted og-empty">Personne sous {toWhom(l)} pour l’instant.</span>}
      {shut && <span className="k-muted og-empty">{team.length} personne{team.length > 1 ? 's' : ''} (replié)</span>}
      {!shut && subs.length > 0 && (
        <div className="og-subs">
          {subs.map((x) => (
            <Block key={x.id} g={g} l={x} depth={depth + 1} sel={sel} pick={pick} drop={drop} />
          ))}
        </div>
      )}
    </div>
  );
}

function Card({ g, p, sel, pick, draggable, compact, sub }: { g: GameState; p: Person; sel: Person | null; pick: (p: Person) => void; draggable: boolean; compact?: boolean; sub?: string }) {
  const away = p.hiredDay > g.clock.day;
  const heads = headedBy(g, p);
  const on = sel === p;
  const title = titleOf(g, p);
  const role = away ? 'Arrive bientôt' : (title ?? ROLE_LABEL[p.role]);
  return (
    <button
      type="button"
      className={`og-node ${on ? 'on' : ''} ${isLead(p) ? 'lead' : ''} ${compact ? 'compact' : ''}`}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-pivot-person', p.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onClick={(e) => {
        e.stopPropagation();
        pick(p);
      }}
      aria-pressed={on}
      aria-label={`${who(p)}, ${role}`}
    >
      <Tile letter={initial(shortName(p))} color={personColor(p)} size={compact ? 30 : 36} />
      <span className="og-node-text">
        <b className="pn-ellipsis">{who(p)}</b>
        <span className="k-muted pn-ellipsis">
          {role}
          {sub ? ` · ${sub}` : heads.length && !title ? ` · resp. ${heads.map((d) => DOMAIN_NAME[d].toLowerCase()).join(', ')}` : ''}
        </span>
      </span>
    </button>
  );
}

// ——— the person picked: a bar stuck at the bottom, the chart does not move ———

function PickBar({ g, p, close }: { g: GameState; p: Person; close: () => void }) {
  const lead = isLead(p);
  const up = leadOf(g, p);
  const mine = reportsOf(g, p);
  const arrived = p.hiredDay <= g.clock.day;
  const span = spanOf(p);
  const promote = () => act({ type: 'team/setLead', personId: p.id, on: true }, `${shortName(p)} est responsable : place des gens sous ${shortName(p)}.`, [{ type: 'team/setLead', personId: p.id, on: false }]);
  const demote = () => {
    const back = mine.map((x) => x.id);
    act({ type: 'team/setLead', personId: p.id, on: false }, `${shortName(p)} n’encadre plus personne${back.length ? ` : ${back.length} personne${back.length > 1 ? 's' : ''} remonte${back.length > 1 ? 'nt' : ''} d’un cran` : ''}.`, [
      { type: 'team/setLead', personId: p.id, on: true },
      ...back.map((id) => ({ type: 'team/setReportsTo' as const, personId: id, leadId: p.id })),
    ]);
  };
  let line: string;
  if (p.founder) line = `Tu encadres ${mine.length} personne${mine.length > 1 ? 's' : ''} en direct et en suis bien ${span} (management ${p.skills.management}).`;
  else {
    const where = up ? `Sous ${toWhom(up)} (${reportsOf(g, up).length} sur ${spanOf(up)})` : 'Sous toi';
    const fx = arrived ? ` : ${effectText(leadEffect(g, p))}` : ' : arrive bientôt';
    const own = lead ? `. Encadre ${mine.length} sur ${span}, y passe ${Math.round(leadTime(p, mine.length) * 100)} % de son temps` : '';
    line = `${where}${fx}${own}.`;
  }
  return (
    <div className="og-bar" role="region" aria-label={`${who(p)} sélectionné`}>
      <div className="og-bar-text">
        <b className="pn-ellipsis">{p.founder ? 'Toi' : `${shortName(p)} · ${(titleOf(g, p) ?? ROLE_LABEL[p.role]).toLowerCase()}`}</b>
        {!p.founder && <span className="og-bar-hint">Touche le responsable sous qui le mettre.</span>}
        <span className="k-muted">{line}</span>
      </div>
      <div className="og-bar-actions">
        {!p.founder && !lead && (
          <Btn kind="primary" onClick={promote} title={`Pourra suivre ${span} personnes (qualité d’encadrement ${Math.round(leadQuality(p) * 100)} sur 100) ; chaque personne lui prend environ ${Math.round(leadTime(p, 1) * 100)} % de son temps.`}>
            Nommer responsable
          </Btn>
        )}
        {!p.founder && lead && <Btn onClick={demote}>Retirer responsable</Btn>}
        <Btn onClick={() => store.open('equipe', `person:${p.id}`)}>Fiche</Btn>
        <Btn kind="plain" onClick={close}>Fermer</Btn>
      </div>
    </div>
  );
}

// ——— heads of domain ———

function judgementWord(v: number): string {
  if (v >= 0.7) return 'très bon jugement';
  if (v >= 0.5) return 'bon jugement';
  if (v >= 0.35) return 'se trompe parfois';
  return 'se trompe souvent';
}

function HeadsCard({ g }: { g: GameState }) {
  const { run, error } = useCommand();
  const staff = g.people.filter((p) => !p.founder);
  const heads = g.org?.heads ?? {};
  const decisions = g.org?.decisions ?? [];
  return (
    <Section title="Responsables par domaine" right="Ils décident à ta place">
      {error && <Alert>{error}</Alert>}
      {!staff.length && <span className="pn-text">Personne à qui déléguer pour l’instant : tu décides de tout.</span>}
      {staff.length > 0 &&
        DOMAINS.map((d) => {
          const id = heads[d];
          const head = id ? g.people.find((x) => x.id === id) : undefined;
          const pilots = d === 'product' && head ? g.products.filter((x) => x.stage !== 'closed' && productHeadFor(g, x) === head) : [];
          return (
            <div key={d} className="og-head">
              <div className="k-between" style={{ gap: 8 }}>
                <label className="pn-name" htmlFor={`head-${d}`}>{DOMAIN_NAME[d]}</label>
                <select id={`head-${d}`} className="pn-input pn-select og-select" value={id ?? ''} onChange={(e) => run({ type: 'team/setHead', domain: d, personId: e.target.value || null })}>
                  <option value="">Toi</option>
                  {staff.map((x) => (
                    <option key={x.id} value={x.id}>
                      {shortName(x)} · {ROLE_LABEL[x.role].toLowerCase()} · {judgementWord(headJudgement(x, d))}
                    </option>
                  ))}
                </select>
              </div>
              <span className="k-muted">{DOMAIN_DOES[d]}</span>
              {head && <span className="k-muted">{shortName(head)} : {judgementWord(headJudgement(head, d))}, y consacre 12 % de son temps.</span>}
              {d === 'product' && head && <span className="k-muted">{pilots.length ? `Pilote ${pilots.map((x) => x.name).join(', ')}.` : 'Aucun produit à piloter : ils ont tous un chef de produit.'}</span>}
              {d === 'marketing' && head && (
                <Stepper label="Enveloppe mensuelle des campagnes" value={g.org?.marketingBudget ?? DEFAULT_MARKETING_BUDGET} step={250} max={50000} suffix="€" onChange={(v) => run({ type: 'team/setMarketingBudget', amount: v })} />
              )}
            </div>
          );
        })}
      {decisions.length > 0 && (
        <div className="pn-col" style={{ gap: 2 }}>
          <span className="k-kicker">Dernières décisions</span>
          {decisions.slice(0, 5).map((x, i) => {
            const by = g.people.find((p) => p.id === heads[x.domain]);
            return (
              <span key={i} className="k-muted">
                {formatDate(x.day)} · {DOMAIN_NAME[x.domain]}{by ? ` (${shortName(by)})` : ''} : {x.text}
              </span>
            );
          })}
        </div>
      )}
    </Section>
  );
}
