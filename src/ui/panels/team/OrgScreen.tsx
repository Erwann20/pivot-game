// Organisation (sub « org », « org:<personId> »): the founder's load, the org chart (who reports to whom, team leads and
// how many people each follows well), the person selected (move under another lead, promote, step down, with the
// effect of each move in figures), and the heads of domain who decide in the founder's place.
// Wide panel: a tree. Narrow panel (phones): a nested list with collapsible teams.
import { useEffect, useRef, useState } from 'react';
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
import { Btn, Chip, Concept, ScreenHelp, Tile, toast, useIsPhone, useWidePanel } from '../../kit';
import { initial, personColor, shortName } from '../common/derive';
import { ROLE_LABEL } from '../common/labels';
import { Alert, Header, Option, Screen, Section, Stepper, useCommand } from '../common/ui';
import { LoadCard } from './LoadCard';
import './org.css';

/** panel width (px) from which the chart is drawn as a tree */
const TREE_MIN = 560;

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    setW(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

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

/** label of a lead's team size: « 4 sur 5 » */
function crowdText(g: GameState, l: Person): string {
  return `${reportsOf(g, l).length} sur ${spanOf(l)}`;
}

export function OrgScreen({ g, selectedId }: { g: GameState; selectedId: string | null }) {
  const { run, error } = useCommand();
  const phone = useIsPhone();
  const staff = g.people.length - 1;
  // a wide panel on large screens once there is a team to draw
  useWidePanel(!phone && staff > 0);
  const [box, width] = useWidth();
  const tree = width >= TREE_MIN;
  const founder = g.people.find((p) => p.founder);
  const selected = selectedId ? g.people.find((p) => p.id === selectedId) : undefined;
  const leads = g.people.filter((p) => !p.founder && isLead(p)).length;
  return (
    <Screen>
      <Header
        title="Organisation"
        sub={staff ? `${staff} salarié${staff > 1 ? 's' : ''} · ${leads} responsable${leads > 1 ? 's' : ''} d’équipe` : 'Toi seul pour l’instant'}
        action={staff > 1 ? <Btn onClick={() => run({ type: 'team/arrangeOrg' })} title="Répartit l’équipe entre les responsables, au mieux">Répartir</Btn> : undefined}
      />
      {error && <Alert>{error}</Alert>}
      {selected && <PlaceCard g={g} p={selected} />}
      <LoadCard g={g} />
      <ScreenHelp id="org" title="Qui encadre qui">
        Chaque personne remonte à toi ou à un responsable d’équipe. Touche une personne pour la placer, la nommer responsable ou responsable d’un domaine{phone ? '' : ' ; avec la souris, glisse-la sur un responsable'}.
      </ScreenHelp>
      <Section title={<>Organigramme <Concept id="lead" /></>} right={staff ? (phone ? 'Touche une personne pour la placer' : 'Glisse une personne sur un responsable') : undefined}>
        {!staff && <span className="pn-text">Tu es seul : tout te remonte. Dès la première embauche, choisis qui encadre qui. N’importe qui peut devenir responsable d’équipe, même un développeur.</span>}
        <div ref={box}>
          {founder && (tree ? (
            <div className="og-tree">
              <TreeNode g={g} p={founder} selectedId={selectedId} />
            </div>
          ) : (
            <div className="og-list">
              <ListNode g={g} p={founder} selectedId={selectedId} depth={0} />
            </div>
          ))}
        </div>
        {founder && staff > 0 && (
          <span className="k-muted">
            Tu suis bien {spanOf(founder)} personnes en direct (management {founder.skills.management}) ; au-delà, l’équipe perd du temps et du moral. Un responsable d’équipe suit 2 personnes, plus environ 0,6 par point de management.
          </span>
        )}
      </Section>
      <HeadsCard g={g} />
    </Screen>
  );
}

// ——— the chart ———

/** drag a person onto a team lead to place them under him (mouse); the founder stays at the top */
function onDropOn(g: GameState, lead: Person, e: React.DragEvent) {
  e.preventDefault();
  const id = e.dataTransfer.getData('text/x-pivot-person');
  const p = g.people.find((x) => x.id === id);
  if (!p || p === lead) return;
  const r = store.dispatch({ type: 'team/setReportsTo', personId: p.id, leadId: lead.id });
  toast(r.ok ? `${shortName(p)} remonte maintenant à ${lead.founder ? 'toi' : shortName(lead)}.` : r.reason, r.ok ? 'ok' : 'bad');
}

function NodeCard({ g, p, selected, compact }: { g: GameState; p: Person; selected: boolean; compact?: boolean }) {
  const [hover, setHover] = useState(false);
  const phone = useIsPhone();
  const lead = isLead(p);
  const n = lead ? reportsOf(g, p).length : 0;
  const over = lead && n > spanOf(p);
  const away = p.hiredDay > g.clock.day;
  const heads = headedBy(g, p);
  return (
    <button
      type="button"
      className={`og-node ${selected ? 'on' : ''} ${lead ? 'lead' : ''} ${compact ? 'compact' : ''} ${hover ? 'over' : ''}`}
      draggable={!phone && !p.founder}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/x-pivot-person', p.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
      onDragOver={(e) => {
        if (!lead) return;
        e.preventDefault();
        setHover(true);
      }}
      onDragLeave={() => setHover(false)}
      onDrop={(e) => {
        setHover(false);
        if (lead) onDropOn(g, p, e);
      }}
      onClick={() => store.open('equipe', selected ? 'org' : `org:${p.id}`)}
      aria-pressed={selected}
      aria-label={`${who(p)}, ${ROLE_LABEL[p.role]}${lead ? `, encadre ${n} personne${n > 1 ? 's' : ''}` : ''}`}
    >
      <Tile letter={initial(shortName(p))} color={personColor(p)} size={compact ? 30 : 36} />
      <span className="og-node-text">
        <b className="pn-ellipsis">{who(p)}</b>
        <span className="k-muted pn-ellipsis">{away ? 'Arrive bientôt' : (titleOf(g, p) ?? ROLE_LABEL[p.role])}{teamLedBy(g, p) ? ` · ${teamLedBy(g, p)!.name}` : heads.length && !titleOf(g, p) ? ` · resp. ${heads.map((d) => DOMAIN_NAME[d].toLowerCase()).join(', ')}` : ''}</span>
      </span>
      {lead && (!p.founder || n > 0) && <span className={`og-count ${over ? 'over' : ''}`}>{crowdText(g, p)}</span>}
    </button>
  );
}

function TreeNode({ g, p, selectedId }: { g: GameState; p: Person; selectedId: string | null }) {
  const team = teamOf(g, p);
  const sub = team.filter(isLead);
  const others = team.filter((x) => !isLead(x));
  return (
    <div className="og-branch">
      <NodeCard g={g} p={p} selected={selectedId === p.id} />
      {team.length > 0 && (
        <div className="og-kids">
          {others.length > 0 && (
            <div className="og-kid">
              <div className="og-leaves">
                {others.map((x) => <NodeCard key={x.id} g={g} p={x} selected={selectedId === x.id} compact />)}
              </div>
            </div>
          )}
          {sub.map((l) => (
            <div key={l.id} className="og-kid">
              <TreeNode g={g} p={l} selectedId={selectedId} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ListNode({ g, p, selectedId, depth }: { g: GameState; p: Person; selectedId: string | null; depth: number }) {
  const [open, setOpen] = useState(true);
  const team = teamOf(g, p);
  const ordered = [...team.filter((x) => !isLead(x)), ...team.filter(isLead)];
  return (
    <div className="og-lnode">
      <div className="og-lrow">
        {team.length > 0 ? (
          <button type="button" className="og-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${open ? 'Replier' : 'Déplier'} l’équipe de ${who(p)}`}>
            {open ? '−' : '+'}
          </button>
        ) : (
          <span className="og-toggle-space" />
        )}
        <NodeCard g={g} p={p} selected={selectedId === p.id} compact={depth > 0} />
      </div>
      {open && team.length > 0 && (
        <div className="og-lkids">
          {ordered.map((x) => <ListNode key={x.id} g={g} p={x} selectedId={selectedId} depth={depth + 1} />)}
        </div>
      )}
    </div>
  );
}

// ——— the person selected ———

function PlaceCard({ g, p }: { g: GameState; p: Person }) {
  const { run, error } = useCommand();
  const lead = isLead(p);
  const up = leadOf(g, p);
  const mine = reportsOf(g, p);
  const e = leadEffect(g, p);
  const candidates = g.people.filter((l) => isLead(l) && l !== p && !isAbove(g, p, l));
  const arrived = p.hiredDay <= g.clock.day;
  const headed = headedBy(g, p);
  return (
    <Section title={p.founder ? 'Toi, en haut de l’organigramme' : `${shortName(p)}, ${ROLE_LABEL[p.role].toLowerCase()}`} right={<Btn kind="plain" onClick={() => store.open('equipe', 'org')}>Fermer</Btn>}>
      {error && <Alert>{error}</Alert>}
      {!p.founder && up && (
        <span className="pn-text">
          Remonte à {up.founder ? 'toi' : shortName(up)} ({crowdText(g, up)}). {arrived ? `Effet : ${effectText(e)}.` : 'Pas encore arrivé.'}
        </span>
      )}
      {lead && (
        <span className="pn-text">
          {p.founder ? 'Tu encadres' : 'Encadre'} {mine.length} personne{mine.length > 1 ? 's' : ''} en direct et en suit bien {spanOf(p)} (management {p.skills.management}).
          {!p.founder && ` Y consacre ${Math.round(leadTime(p, mine.length) * 100)} % de son temps.`}
          {mine.length > 0 && ` Pour chacune : ${effectText(teamEffect(g, p, mine.length))}.`}
        </span>
      )}
      {headed.length > 0 && <span className="k-muted">Responsable {headed.map((d) => DOMAIN_NAME[d].toLowerCase()).join(' et ')} : 12 % de son temps par domaine.</span>}

      {!p.founder && !lead && (
        <div className="pn-col" style={{ gap: 6 }}>
          <span className="pn-label">Nommer responsable d’équipe</span>
          <span className="k-muted">
            Pourra suivre {spanOf(p)} personnes (management {p.skills.management}, qualité d’encadrement {Math.round(leadQuality(p) * 100)} sur 100). Chaque personne lui prend environ {Math.round(leadTime(p, 1) * 100)} % de son temps : avec {Math.min(3, spanOf(p))} personnes, {Math.round(leadTime(p, Math.min(3, spanOf(p))) * 100)} % de production en moins. Pour son équipe : {effectText(teamEffect(g, p, Math.min(3, spanOf(p))))}.
          </span>
          <Btn kind="primary" onClick={() => run({ type: 'team/setLead', personId: p.id, on: true })}>Nommer {shortName(p)} responsable</Btn>
        </div>
      )}
      {!p.founder && lead && (
        <div className="pn-col" style={{ gap: 6 }}>
          <span className="k-muted">{mine.length ? `Ses ${mine.length} personne${mine.length > 1 ? 's' : ''} remonteront à ${up?.founder ? 'toi' : up ? shortName(up) : 'toi'}.` : 'Personne sous lui pour l’instant : place quelqu’un ou retire-lui ce rôle.'}</span>
          <Btn onClick={() => run({ type: 'team/setLead', personId: p.id, on: false })}>Retirer son rôle de responsable</Btn>
        </div>
      )}

      {!p.founder && (
        <div className="pn-col" style={{ gap: 8 }} role="radiogroup" aria-label={`Placer ${shortName(p)} sous`}>
          <span className="pn-label">Placer sous</span>
          {candidates.map((l) => {
            const here = up?.id === l.id;
            const crowd = reportsOf(g, l).length + (here || !arrived ? 0 : 1);
            const after = teamEffect(g, l, crowd);
            return (
              <Option key={l.id} round on={here} onClick={() => !here && run({ type: 'team/setReportsTo', personId: p.id, leadId: l.id })} label={`Placer sous ${who(l)}`}>
                <div className="k-between">
                  <span className="pn-name">{who(l)}</span>
                  <Chip tone={after.over > 0 ? 'warn' : undefined}>{crowd} sur {spanOf(l)}</Chip>
                </div>
                <span className="k-muted">{here ? 'Aujourd’hui : ' : 'Ici : '}{effectText(after)}</span>
              </Option>
            );
          })}
        </div>
      )}
      <Btn kind="plain" onClick={() => store.open('equipe', `person:${p.id}`)}>Voir la fiche</Btn>
    </Section>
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
