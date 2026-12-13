// Organisation (sub « org », « org:<personId> »): the org chart as folders, then the founder's load and the heads of
// domain who decide in the founder's place.
// A folder is a team (engine: org.ts): a name (given at once, « Équipe 3 », changed with a touch), a responsable slot,
// its people, the folders inside it. Everything slides, with a finger or a mouse: a person into a folder (joins the
// team), onto a responsable slot (leads it) or back to the top (straight under the founder); a folder by its handle into
// another folder or back to the top. Touch: hold a card a moment, then slide (a plain swipe scrolls); the handle of a
// folder slides at once. A tap on a person opens a bar at the bottom (move with a list, lead, file), nothing moves.
// Every change can be undone from its message.
import { useEffect, useRef, useState } from 'react';
import type { Command } from '../../../engine/core/commands';
import type { GameState, Id, Person, Team } from '../../../engine/core/types';
import { formatDate } from '../../../engine/core/util';
import {
  autoTeamName,
  DEFAULT_MARKETING_BUDGET,
  DOMAIN_DOES,
  DOMAIN_NAME,
  DOMAINS,
  headedBy,
  headJudgement,
  isLead,
  leadEffect,
  leadOf,
  orgOrder,
  reportsOf,
  spanOf,
  subTeams,
  teamById,
  teamLead,
  teamLedBy,
  teamMembers,
  teamProduct,
  titleOf,
  type LeadEffect,
} from '../../../engine/systems/team';
import { productHeadFor } from '../../../engine/systems/products';
import { store } from '../../../game/store';
import { Btn, Concept, confirmDialog, ScreenHelp, Tile, toast, useIsPhone, useWidePanel } from '../../kit';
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

/** the folders closed by the player (kept while the game runs: a re-render never reopens them) */
const folded = new Set<string>();

// ——— changes, each with « Annuler » ———

function snapshot(g: GameState) {
  return { teams: (g.org?.teams ?? []).map((t) => ({ ...t })), placement: g.people.map((p) => ({ id: p.id, teamId: p.teamId })) };
}

/** runs an org change; its message offers « Annuler » (the teams and everyone's team put back) */
function change(g: GameState, cmd: Command, text: string | ((id: string) => string)): string | null {
  const snap = snapshot(g);
  const r = store.dispatch(cmd);
  if (!r.ok) {
    toast(r.reason, 'bad', undefined, 'org');
    return null;
  }
  // one message at a time for the org chart: the latest change, with its « Annuler »
  toast(typeof text === 'string' ? text : text(r.id ?? ''), 'ok', () => store.dispatch({ type: 'team/restoreOrg', ...snap }), 'org');
  return r.id ?? '';
}

type Item = { kind: 'person'; id: Id } | { kind: 'team'; id: Id };

/** what a drop does: target « root », « team:<id> » (into the folder) or « lead:<id> » (its responsable) */
function dropOn(g: GameState, item: Item, target: string) {
  const [kind, id] = target.split(':') as ['root' | 'team' | 'lead', Id | undefined];
  const t = id ? teamById(g, id) : undefined;
  if (item.kind === 'person') {
    const p = g.people.find((x) => x.id === item.id);
    if (!p || p.founder) return;
    if (kind === 'lead' && t) {
      if (t.lead === p.id) return;
      change(g, { type: 'team/setTeamLead', teamId: t.id, personId: p.id }, `${shortName(p)} mène ${t.name}.`);
    } else if (kind === 'team' && t) {
      if (p.teamId === t.id && t.lead !== p.id) return;
      change(g, { type: 'team/joinTeam', personId: p.id, teamId: t.id }, `${shortName(p)} rejoint ${t.name}.`);
    } else if (kind === 'root') {
      if (!p.teamId) return;
      change(g, { type: 'team/joinTeam', personId: p.id, teamId: null }, `${shortName(p)} passe directement sous toi.`);
    }
    return;
  }
  const team = teamById(g, item.id);
  if (!team) return;
  const into = kind === 'root' ? null : t;
  if (into === team || (into?.id ?? undefined) === team.parent) return;
  change(g, { type: 'team/moveTeam', teamId: team.id, parentId: into?.id ?? null }, into ? `${team.name} passe dans ${into.name}.` : `${team.name} remonte en haut.`);
}

// ——— sliding, with a finger or a mouse (pointer events: works the same on phones, tablets and computers) ———

/** the element that scrolls around `el` */
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let x = el?.parentElement; x; x = x.parentElement) {
    const o = getComputedStyle(x).overflowY;
    if ((o === 'auto' || o === 'scroll') && x.scrollHeight > x.clientHeight) return x;
  }
  return null;
}

interface Press {
  item: Item;
  label: string;
  x0: number;
  y0: number;
  x: number;
  y: number;
  touch: boolean;
  on: boolean;
  timer?: number;
  ghost?: HTMLDivElement;
  over?: HTMLElement | null;
  raf?: number;
}

/** returns `press(e, item, label, now)`: call it on pointer down; `now` starts at once (a handle), else a touch needs a
 *  short hold and a mouse a small move. `dragged()` is true right after a slide (to ignore the click that follows). */
function useSlide(root: React.RefObject<HTMLDivElement | null>, onDrop: (item: Item, target: string) => void) {
  const cur = useRef<Press | null>(null);
  const after = useRef(0);
  const drop = useRef(onDrop);
  drop.current = onDrop;

  useEffect(() => () => end(false), []);

  function mark(el: HTMLElement | null) {
    const c = cur.current!;
    if (c.over === el) return;
    c.over?.classList.remove('drop-over');
    el?.classList.add('drop-over');
    c.over = el;
  }

  function begin() {
    const c = cur.current;
    if (!c || c.on) return;
    c.on = true;
    const g = document.createElement('div');
    g.className = 'og-ghost';
    g.textContent = c.label;
    document.body.appendChild(g);
    c.ghost = g;
    root.current?.classList.add('og-sliding');
    document.body.classList.add('og-sliding-on');
    navigator.vibrate?.(12);
    place();
    const scroller = scrollerOf(root.current);
    const tick = () => {
      const k = cur.current;
      if (!k?.on) return;
      // the list scrolls when the finger nears an edge, once it has left its starting place
      if (scroller && Math.hypot(k.x - k.x0, k.y - k.y0) > 30) {
        const r = scroller.getBoundingClientRect();
        const edge = 56;
        if (k.y < r.top + edge) scroller.scrollTop -= Math.ceil((r.top + edge - k.y) / 6);
        else if (k.y > r.bottom - edge) scroller.scrollTop += Math.ceil((k.y - (r.bottom - edge)) / 6);
      }
      place();
      k.raf = requestAnimationFrame(tick);
    };
    c.raf = requestAnimationFrame(tick);
  }

  function place() {
    const c = cur.current;
    if (!c?.on || !c.ghost) return;
    c.ghost.style.transform = `translate(${c.x + 14}px, ${c.y - 18}px)`;
    const el = document.elementFromPoint(c.x, c.y) as HTMLElement | null;
    mark((el?.closest('[data-drop]') as HTMLElement | null) ?? null);
  }

  function move(e: PointerEvent) {
    const c = cur.current;
    if (!c) return;
    c.x = e.clientX;
    c.y = e.clientY;
    const far = Math.hypot(c.x - c.x0, c.y - c.y0);
    if (!c.on) {
      // a touch that moves before the hold is a scroll; a mouse that moves is a slide
      if (c.touch && far > 8) end(false);
      else if (!c.touch && far > 5) begin();
      return;
    }
    place();
  }

  function stopScroll(e: TouchEvent) {
    if (cur.current?.on) e.preventDefault();
  }

  function end(ok: boolean) {
    const c = cur.current;
    if (!c) return;
    cur.current = null;
    clearTimeout(c.timer);
    if (c.raf) cancelAnimationFrame(c.raf);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('touchmove', stopScroll);
    c.ghost?.remove();
    c.over?.classList.remove('drop-over');
    root.current?.classList.remove('og-sliding');
    document.body.classList.remove('og-sliding-on');
    if (c.on) after.current = Date.now();
    if (ok && c.on && c.over?.dataset.drop) drop.current(c.item, c.over.dataset.drop);
  }
  function up() {
    end(true);
  }
  function cancel() {
    end(false);
  }

  function press(e: React.PointerEvent, item: Item, label: string, now = false) {
    if (e.button !== 0 || cur.current) return;
    const touch = e.pointerType !== 'mouse';
    cur.current = { item, label, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch, on: false };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('touchmove', stopScroll, { passive: false });
    if (now) {
      e.preventDefault();
      begin();
    } else if (touch) cur.current.timer = window.setTimeout(begin, 280);
  }

  return { press, dragged: () => Date.now() - after.current < 350 };
}

// ——— the screen ———

interface Ui {
  g: GameState;
  sel: Person | null;
  pick: (p: Person) => void;
  press: (e: React.PointerEvent, item: Item, label: string, now?: boolean) => void;
  editing: Id | null;
  setEditing: (id: Id | null) => void;
  redraw: () => void;
}

export function OrgScreen({ g, selectedId }: { g: GameState; selectedId: string | null }) {
  const phone = useIsPhone();
  const staff = g.people.length - 1;
  // a wide panel on large screens once there is a team to draw
  useWidePanel(!phone && staff > 0);
  const [selId, setSel] = useState<string | null>(selectedId);
  useEffect(() => setSel(selectedId), [selectedId]);
  const [editing, setEditing] = useState<Id | null>(null);
  const [, bump] = useState(0);
  const root = useRef<HTMLDivElement | null>(null);
  const { press, dragged } = useSlide(root, (item, target) => dropOn(store.get().game ?? g, item, target));
  const founder = g.people.find((p) => p.founder);
  const sel = selId ? (g.people.find((p) => p.id === selId) ?? null) : null;
  const teams = g.org?.teams ?? [];
  const loose = g.people.filter((p) => !p.founder && !p.teamId).sort(orgOrder);
  const ui: Ui = {
    g,
    sel,
    pick: (p) => {
      if (dragged()) return;
      setSel(sel === p ? null : p.id);
    },
    press,
    editing,
    setEditing,
    redraw: () => bump((x) => x + 1),
  };
  const newTeam = (parent: Team | null) => {
    const name = autoTeamName(g);
    const id = change(g, { type: 'team/createTeam', name, leadId: null, memberIds: [], parentId: parent?.id ?? null }, `${name} créée : glisse des personnes dedans.`);
    if (id) {
      if (parent) folded.delete(parent.id);
      setEditing(id);
    }
  };
  const reset = async () => {
    const yes = await confirmDialog({
      title: 'Remettre l’organigramme à zéro ?',
      body: `Les ${teams.length} équipe${teams.length > 1 ? 's' : ''} sont supprimées et tout le monde remonte directement à toi. Tu pourras annuler juste après.`,
      ok: 'Tout remettre à zéro',
      danger: true,
    });
    if (yes) change(store.get().game ?? g, { type: 'team/resetOrg' }, 'Organigramme remis à zéro : tout le monde est directement sous toi.');
  };
  const tidy = () => change(g, { type: 'team/arrangeOrg' }, 'Les personnes sans équipe ou en trop sont placées chez un responsable qui a de la place.');

  return (
    <Screen>
      <Header
        title="Organisation"
        sub={staff ? `${staff} salarié${staff > 1 ? 's' : ''} · ${teams.length} équipe${teams.length > 1 ? 's' : ''}` : 'Toi seul pour l’instant'}
        action={staff > 0 ? <Btn kind="primary" onClick={() => newTeam(null)}>+ Nouvelle équipe</Btn> : undefined}
      />
      <ScreenHelp id="org3" title="Ranger l’équipe">
        Chaque dossier est une équipe. {phone ? 'Garde le doigt une seconde sur une personne' : 'Attrape une personne'} et glisse-la dans un dossier, ou sur « Responsable » pour qu’elle mène l’équipe. Un dossier se déplace par sa poignée ⠿. Touche un nom pour le changer. Tout peut s’annuler.
      </ScreenHelp>
      <Section title={<>Organigramme <Concept id="lead" /></>} right={staff > 1 && teams.some((t) => t.lead) ? <Btn kind="plain" onClick={tidy} title="Place chez un responsable qui a de la place les personnes sans équipe ou en trop. Ne touche pas aux autres.">Placer les autres</Btn> : undefined}>
        {!staff && <span className="pn-text">Tu es seul : tout te remonte. Dès la première embauche, crée des équipes et range ton monde.</span>}
        {founder && staff > 0 && (
          <div className="og-chart" ref={root}>
            <div className="og-root" data-drop="root">
              <div className="og-bhead">
                <Card ui={ui} p={founder} />
                <span className={`og-count ${reportsOf(g, founder).length > spanOf(founder) ? 'over' : ''}`} title={`Tu suis bien ${spanOf(founder)} personnes en direct`}>
                  {reportsOf(g, founder).length} sur {spanOf(founder)}
                </span>
              </div>
              {loose.length > 0 && <span className="og-label">Directement sous toi</span>}
              {loose.length > 0 && (
                <div className="og-members">
                  {loose.map((x) => (
                    <Card key={x.id} ui={ui} p={x} compact />
                  ))}
                </div>
              )}
              {subTeams(g, null).map((t) => (
                <Folder key={t.id} ui={ui} t={t} newTeam={newTeam} />
              ))}
              <button type="button" className="og-newteam" onClick={() => newTeam(null)}>
                + Nouvelle équipe
              </button>
            </div>
            {teams.length > 0 && (
              <button type="button" className="og-reset" onClick={reset}>
                Tout remettre à zéro
              </button>
            )}
          </div>
        )}
        {sel && <PickBar g={g} p={sel} close={() => setSel(null)} />}
      </Section>
      <LoadCard g={g} />
      <HeadsCard g={g} />
    </Screen>
  );
}

// ——— a folder: a team ———

function Folder({ ui, t, newTeam }: { ui: Ui; t: Team; newTeam: (parent: Team | null) => void }) {
  const { g } = ui;
  const [tools, setTools] = useState(false);
  const lead = teamLead(g, t);
  const members = teamMembers(g, t).filter((x) => x !== lead && !x.founder);
  const subs = subTeams(g, t);
  const shut = folded.has(t.id);
  const product = teamProduct(g, t);
  const n = lead ? reportsOf(g, lead).length : 0;
  const span = lead ? spanOf(lead) : 0;
  const toggle = () => {
    if (shut) folded.delete(t.id);
    else folded.add(t.id);
    ui.redraw();
  };
  const products = g.products.filter((p) => p.stage !== 'closed');
  return (
    <div className="og-folder" data-drop={`team:${t.id}`}>
      <div className="og-fhead">
        <button type="button" className="og-grip" onPointerDown={(e) => ui.press(e, { kind: 'team', id: t.id }, t.name, true)} aria-label={`Déplacer ${t.name}`} title="Glisse pour ranger cette équipe dans une autre">
          ⠿
        </button>
        <button type="button" className="og-fold" onClick={toggle} aria-expanded={!shut} aria-label={`${shut ? 'Ouvrir' : 'Fermer'} ${t.name}`}>
          {shut ? '▸' : '▾'}
        </button>
        {ui.editing === t.id ? (
          <NameInput t={t} done={() => ui.setEditing(null)} />
        ) : (
          <button type="button" className="og-fname" onClick={() => ui.setEditing(t.id)} title="Renommer">
            <span className="pn-ellipsis">{t.name}</span>
            <span className="og-pen" aria-hidden>
              ✎
            </span>
          </button>
        )}
        {product && <span className="og-chip">{product.name}</span>}
        <span className={`og-count ${lead && n > span ? 'over' : ''}`} title={lead ? `${shortName(lead)} suit bien ${span} personnes` : undefined}>
          {lead ? `${n} sur ${span}` : `${members.length} pers.`}
        </span>
        <button type="button" className="og-more" onClick={() => setTools(!tools)} aria-expanded={tools} aria-label={`Options de ${t.name}`}>
          ⋯
        </button>
      </div>
      {tools && (
        <div className="og-tools">
          <Btn
            onClick={() => {
              setTools(false);
              newTeam(t);
            }}
          >
            + Sous-équipe
          </Btn>
          <select
            className="pn-input pn-select og-select"
            value={t.productId ?? ''}
            aria-label={`Produit de ${t.name}`}
            onChange={(e) => change(g, { type: 'team/setTeamProduct', teamId: t.id, productId: e.target.value || null }, e.target.value ? `${t.name} travaille sur ${products.find((p) => p.id === e.target.value)?.name}.` : `${t.name} n’a plus de produit attitré.`)}
          >
            <option value="">Aucun produit</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                Produit : {p.name}
              </option>
            ))}
          </select>
          <Btn
            onClick={() => {
              setTools(false);
              change(g, { type: 'team/dissolveTeam', teamId: t.id }, `${t.name} supprimée : ses personnes remontent d’un cran.`);
            }}
          >
            Supprimer
          </Btn>
        </div>
      )}
      {!shut && (
        <>
          <div className={`og-leadslot ${lead ? '' : 'empty'}`} data-drop={`lead:${t.id}`}>
            <span className="og-label">Responsable</span>
            {lead ? <Card ui={ui} p={lead} compact /> : <span className="k-muted">Personne : glisse quelqu’un ici pour qu’il mène l’équipe</span>}
          </div>
          {members.length > 0 ? (
            <div className="og-members">
              {members.map((x) => (
                <Card key={x.id} ui={ui} p={x} compact />
              ))}
            </div>
          ) : (
            !subs.length && <span className="k-muted og-empty">Glisse des personnes dans ce dossier.</span>
          )}
          {subs.length > 0 && (
            <div className="og-subs">
              {subs.map((x) => (
                <Folder key={x.id} ui={ui} t={x} newTeam={newTeam} />
              ))}
            </div>
          )}
        </>
      )}
      {shut && <span className="k-muted og-empty">{members.length + (lead ? 1 : 0)} personne{members.length + (lead ? 1 : 0) > 1 ? 's' : ''}{subs.length ? `, ${subs.length} sous-équipe${subs.length > 1 ? 's' : ''}` : ''}</span>}
    </div>
  );
}

function NameInput({ t, done }: { t: Team; done: () => void }) {
  const ref = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const commit = () => {
    const v = ref.current?.value.trim() ?? '';
    if (v && v !== t.name) {
      const r = store.dispatch({ type: 'team/renameTeam', teamId: t.id, name: v });
      if (!r.ok) toast(r.reason, 'bad');
    }
    done();
  };
  return (
    <input
      ref={ref}
      className="pn-input og-fname-input"
      defaultValue={t.name}
      maxLength={32}
      aria-label="Nom de l’équipe"
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') ref.current?.blur();
        if (e.key === 'Escape') {
          if (ref.current) ref.current.value = t.name;
          ref.current?.blur();
        }
      }}
    />
  );
}

function Card({ ui, p, compact }: { ui: Ui; p: Person; compact?: boolean }) {
  const { g } = ui;
  const away = p.hiredDay > g.clock.day;
  const heads = headedBy(g, p);
  const on = ui.sel === p;
  const title = titleOf(g, p);
  const role = away ? 'Arrive bientôt' : (title ?? ROLE_LABEL[p.role]);
  return (
    <button
      type="button"
      className={`og-node ${on ? 'on' : ''} ${isLead(p) ? 'lead' : ''} ${compact ? 'compact' : ''}`}
      onPointerDown={p.founder ? undefined : (e) => ui.press(e, { kind: 'person', id: p.id }, who(p))}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => ui.pick(p)}
      aria-pressed={on}
      aria-label={`${who(p)}, ${role}`}
    >
      <Tile letter={initial(shortName(p))} color={personColor(p)} size={compact ? 30 : 36} />
      <span className="og-node-text">
        <b className="pn-ellipsis">{who(p)}</b>
        <span className="k-muted pn-ellipsis">
          {role}
          {heads.length && !title ? ` · resp. ${heads.map((d) => DOMAIN_NAME[d].toLowerCase()).join(', ')}` : ''}
        </span>
      </span>
    </button>
  );
}

// ——— the person touched: a bar stuck at the bottom, the chart does not move ———

/** the teams as a list for a select, inside ones indented */
function teamOptions(g: GameState, parent: Team | null = null, depth = 0): { t: Team; depth: number }[] {
  return subTeams(g, parent).flatMap((t) => [{ t, depth }, ...teamOptions(g, t, depth + 1)]);
}

function PickBar({ g, p, close }: { g: GameState; p: Person; close: () => void }) {
  const team = p.teamId ? teamById(g, p.teamId) : undefined;
  const led = teamLedBy(g, p);
  const up = leadOf(g, p);
  const arrived = p.hiredDay <= g.clock.day;
  let line: string;
  if (p.founder) {
    const mine = reportsOf(g, p).length;
    line = `Tu encadres ${mine} personne${mine > 1 ? 's' : ''} en direct et en suis bien ${spanOf(p)} (management ${p.skills.management}).`;
  } else {
    const where = up ? `Remonte à ${up.founder ? 'toi' : shortName(up)} (${reportsOf(g, up).length} sur ${spanOf(up)})` : 'Remonte à toi';
    line = `${where}${arrived ? ` : ${effectText(leadEffect(g, p))}` : ' : arrive bientôt'}.${led ? ` Mène ${led.name} (${reportsOf(g, p).length} sur ${spanOf(p)}).` : ''}`;
  }
  // the messages rise above the bar
  const bar = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const set = () => document.body.style.setProperty('--og-bar', `${Math.max(0, window.innerHeight - el.getBoundingClientRect().top + 8)}px`);
    set();
    document.body.classList.add('og-bar-open');
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set);
    ro?.observe(el);
    window.addEventListener('scroll', set, true);
    window.addEventListener('resize', set);
    return () => {
      ro?.disconnect();
      window.removeEventListener('scroll', set, true);
      window.removeEventListener('resize', set);
      document.body.classList.remove('og-bar-open');
    };
  }, []);
  return (
    <div className="og-bar" ref={bar} role="region" aria-label={`${who(p)} sélectionné`}>
      <div className="og-bar-text">
        <b className="pn-ellipsis">{p.founder ? 'Toi' : `${shortName(p)} · ${(titleOf(g, p) ?? ROLE_LABEL[p.role]).toLowerCase()}`}</b>
        <span className="k-muted">{line}</span>
      </div>
      {!p.founder && (
        <div className="og-bar-actions">
          <select
            className="pn-input pn-select og-select"
            value={team?.id ?? ''}
            aria-label={`Équipe de ${shortName(p)}`}
            onChange={(e) => {
              const t = e.target.value ? teamById(g, e.target.value) : null;
              change(g, { type: 'team/joinTeam', personId: p.id, teamId: t?.id ?? null }, t ? `${shortName(p)} rejoint ${t.name}.` : `${shortName(p)} passe directement sous toi.`);
            }}
          >
            <option value="">Directement sous toi</option>
            {teamOptions(g).map(({ t, depth }) => (
              <option key={t.id} value={t.id}>
                {'  '.repeat(depth)}
                {t.name}
              </option>
            ))}
          </select>
          {team && !led && (
            <Btn kind="primary" onClick={() => change(g, { type: 'team/setTeamLead', teamId: team.id, personId: p.id }, `${shortName(p)} mène ${team.name}.`)}>
              Mener {team.name}
            </Btn>
          )}
          {led && <Btn onClick={() => change(g, { type: 'team/setTeamLead', teamId: led.id, personId: null }, `${led.name} n’a plus de responsable.`)}>Ne plus mener</Btn>}
        </div>
      )}
      <div className="og-bar-actions">
        <Btn onClick={() => store.open('equipe', `person:${p.id}`)}>Fiche</Btn>
        <Btn kind="plain" onClick={close}>
          Fermer
        </Btn>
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
