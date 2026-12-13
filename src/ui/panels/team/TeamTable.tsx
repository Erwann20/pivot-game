// « Personnes » (equipe, equipe › filtre:<filter>): the whole team, dense, with the recruitment on top (posts and
// candidates, hired in one touch). One row per person: who, what they do and on which product, energy and morale, how
// loaded they are; the task changes from the row (one touch on the task, one on the new task), the « ⋯ » menu holds the
// organisation and the sheet. Filters by role and by product, several people at once (tick, then one task for all, or a
// team created at once), grouped by team, by role or by product (each group: one task for all, or a team of it), and
// with the mouse: drag people onto a team to move them, onto a product to put them on its board.
import { useMemo, useState, type DragEvent } from 'react';
import type { GameState, Person, Role, Task, Team } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import { isLead, ROLE_PLURAL, teamLead, teamMembers, teamOfPerson, teamProduct, teamsOf, titleOf } from '../../../engine/systems/team';
import { store } from '../../../game/store';
import { Bar, Btn, Chip, Concept, Icon as KIcon, MenuButton, ScreenHelp, Tile, toast, useIsPhone } from '../../kit';
import { initial, payroll, personColor, shortName, taskLabel, taskProgress } from '../common/derive';
import { ROLE_LABEL, SENIORITY_LABEL, plural } from '../common/labels';
import { Header, Icon, Screen } from '../common/ui';
import { loadTone } from './LoadCard';
import { assignAll, createTeamNow, personMenu, taskMenu, taskProduct, teamMenu, teamTaskMenu, workload, workProducts } from './actions';
import { quickPostMenu, RecruitStrip } from './TeamList';
import { founderLoad } from '../../../engine/systems/team';
import './team.css';

/** the filters survive a visit to a sheet and back */
type Grouping = 'none' | 'team' | 'role' | 'product';
const kept: { role: Role | 'all'; product: string; grouped: Grouping | null } = { role: 'all', product: 'all', grouped: null };

const ROLE_ORDER: Role[] = ['founder', 'manager', 'product', 'developer', 'designer', 'sysadmin', 'support', 'marketing', 'sales'];

/** what the product filter keeps: a product id, « company » (work for the company), « idle », « watch » (to look after) */
function matches(g: GameState, p: Person, product: string): boolean {
  if (product === 'all') return true;
  if (product === 'idle') return !p.task && p.hiredDay <= g.clock.day;
  if (product === 'watch') return (!p.task && p.hiredDay <= g.clock.day) || p.energy < 30 || (!p.founder && p.morale < 35);
  const prod = taskProduct(g, p.task);
  if (product === 'company') return !!p.task && !prod;
  return prod?.id === product;
}

export function TeamTable({ g, preset, selectedId }: { g: GameState; preset?: string | null; selectedId?: string | null }) {
  const phone = useIsPhone();
  const [role, setRoleState] = useState<Role | 'all'>(kept.role);
  const [product, setProductState] = useState<string>(preset ?? kept.product);
  // grouped by team as soon as there are teams, by role before, unless the player chose otherwise
  const [grouped, setGroupedState] = useState<Grouping>(kept.grouped ?? (teamsOf(g).length ? 'team' : 'role'));
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const setRole = (v: Role | 'all') => setRoleState((kept.role = v));
  const setProduct = (v: string) => setProductState((kept.product = v));
  const setGrouped = (v: Grouping) => setGroupedState((kept.grouped = v));

  const people = useMemo(
    () => [...g.people].sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) || a.hiredDay - b.hiredDay),
    [g.people, g.people.length],
  );
  const shown = people.filter((p) => (role === 'all' || p.role === role) && matches(g, p, product));
  const roles = ROLE_ORDER.filter((r) => people.some((p) => p.role === r));
  const products = workProducts(g);
  const chosen = g.people.filter((p) => picked.has(p.id));
  const showChecks = true;
  const idle = people.filter((p) => matches(g, p, 'idle')).length;
  const watch = people.filter((p) => matches(g, p, 'watch')).length;
  const load = founderLoad(g);
  const tone = loadTone(load.total);

  const toggle = (id: string) => {
    const next = new Set(picked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPicked(next);
  };
  const allOn = shown.length > 0 && shown.every((p) => picked.has(p.id));

  const productOptions = [
    { id: 'all', label: 'Tous les produits' },
    ...products.map((p) => ({ id: p.id, label: p.name })),
    { id: 'company', label: 'Société' },
    { id: 'idle', label: `Sans tâche${idle ? ` (${idle})` : ''}` },
    { id: 'watch', label: `À surveiller${watch ? ` (${watch})` : ''}` },
  ];

  return (
    <Screen>
      <Header
        title="Équipe"
        sub={
          <>
            {plural(g.people.length, 'personne', 'personnes')} · {formatMoney(payroll(g))} par mois ·{' '}
            <button className="tm-loadlink" onClick={() => store.open('equipe', 'org')} style={{ color: tone.color }}>
              ta charge {Math.round(load.total * 100)} %
            </button>
            <Concept id="load" />
          </>
        }
        action={
          <MenuButton kind="primary" label="Recruter" groups={() => quickPostMenu(g)} width={320}>
            <Icon name="plus" size={18} /> Recruter
          </MenuButton>
        }
      />
      <ScreenHelp id="equipe" title="Qui fait quoi">
        Touche une tâche pour la changer. Coche des personnes pour agir sur toutes{phone ? '' : ', ou glisse-les sur une équipe'}.
      </ScreenHelp>
      <RecruitStrip g={g} />
      <div className="tm-tools">
        <label className="tm-filter">
          <span className="sr-only">Métier</span>
          <select value={role} onChange={(e) => setRole(e.target.value as Role | 'all')} aria-label="Filtrer par métier">
            <option value="all">Tous les métiers</option>
            {roles.map((r) => (
              <option key={r} value={r}>{ROLE_LABEL[r]} ({people.filter((p) => p.role === r).length})</option>
            ))}
          </select>
        </label>
        <label className="tm-filter">
          <span className="sr-only">Produit</span>
          <select value={product} onChange={(e) => setProduct(e.target.value)} aria-label="Filtrer par produit">
            {productOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </label>
        {!phone && <GroupSelect value={grouped} onChange={setGrouped} />}
      </div>
      {phone && (
        <div className="tm-tools">
          <GroupSelect value={grouped} onChange={setGrouped} />
        </div>
      )}
      <div className={`tm-root ${showChecks ? 'checks' : ''}`}>
        <div className="tm-head">
          <span className="tm-check">
            {showChecks && <input type="checkbox" checked={allOn} onChange={() => setPicked(allOn ? new Set() : new Set(shown.map((p) => p.id)))} aria-label="Tout sélectionner" />}
          </span>
          <span>Personne</span>
          <span>Tâche</span>
          <span>Énergie et moral <Concept id="energy" /></span>
          <span>Charge</span>
          <span />
        </div>
        {!shown.length && <p className="pn-empty">Personne ne correspond à ces filtres.</p>}
        {grouped === 'product' || grouped === 'role' ? (
          <Groups g={g} by={grouped} people={shown} picked={picked} selectedId={selectedId} showChecks={showChecks} toggle={toggle} />
        ) : grouped === 'team' ? (
          <TeamGroups g={g} people={shown} picked={picked} selectedId={selectedId} showChecks={showChecks} toggle={toggle} />
        ) : (
          shown.map((p) => <Row key={p.id} g={g} p={p} on={picked.has(p.id)} current={selectedId === p.id} showCheck={showChecks} toggle={toggle} picked={picked} showTeam />)
        )}
      </div>
      {chosen.length > 0 && (
        <div className="tm-bulk" role="region" aria-label="Personnes sélectionnées">
          <b>{plural(chosen.length, 'personne', 'personnes')}</b>
          <MenuButton kind="primary" label="Donner une tâche aux personnes sélectionnées" groups={() => taskMenu(g, chosen)} width={340}>
            Donner une tâche
          </MenuButton>
          <Btn onClick={() => createTeamNow(g, chosen, () => setPicked(new Set()))}>Créer une équipe</Btn>
          {teamsOf(g).length > 0 && (
            <MenuButton kind="soft" label="Mettre les personnes sélectionnées dans une équipe" groups={() => [{ title: 'Rejoindre', items: teamsOf(g).map((t) => ({ label: t.name, onSelect: () => joinAll(chosen, t) })) }]}>
              Dans une équipe
            </MenuButton>
          )}
          {!allOn && <Btn kind="plain" onClick={() => setPicked(new Set(shown.map((p) => p.id)))}>Tout</Btn>}
          <Btn kind="plain" onClick={() => setPicked(new Set())}>Annuler</Btn>
        </div>
      )}
    </Screen>
  );
}

/** the people dragged: the selection when the row dragged is selected, otherwise this row */
function dragIds(picked: Set<string>, id: string): string[] {
  return picked.has(id) ? [...picked] : [id];
}

function GroupSelect({ value, onChange }: { value: Grouping; onChange: (v: Grouping) => void }) {
  return (
    <label className="tm-filter">
      <span className="sr-only">Regrouper</span>
      <select value={value} onChange={(e) => onChange(e.target.value as Grouping)} aria-label="Regrouper">
        <option value="team">Par équipe</option>
        <option value="role">Par métier</option>
        <option value="product">Par produit</option>
        <option value="none">Sans regrouper</option>
      </select>
    </label>
  );
}

/** puts several people in a team, says how it went */
function joinAll(people: Person[], t: Team): void {
  let done = 0;
  let refusal = '';
  for (const p of people) {
    const r = store.dispatch({ type: 'team/joinTeam', personId: p.id, teamId: t.id });
    if (r.ok) done++;
    else refusal ||= r.reason;
  }
  const joined = `${plural(done, 'personne rejoint', 'personnes rejoignent')} ${t.name}.`;
  toast(refusal ? `${done ? `${joined} ` : ''}${refusal}` : joined, refusal ? 'bad' : 'ok');
}

function Row({ g, p, on, current, showCheck, toggle, picked, showTeam = false }: { g: GameState; p: Person; on: boolean; current: boolean; showCheck: boolean; toggle: (id: string) => void; picked: Set<string>; showTeam?: boolean }) {
  const phone = useIsPhone();
  const prod = taskProduct(g, p.task);
  const prog = taskProgress(g, p.task);
  const w = workload(g, p);
  const away = p.hiredDay > g.clock.day;
  const name = shortName(p);
  const title = titleOf(g, p);
  const team = teamOfPerson(g, p);
  const home = teamProduct(g, team);
  // lent: in a team dedicated to a product, working on another one
  const lent = !!home && !!prod && prod.id !== home.id;
  const label = p.task && prod && p.task.kind !== 'feature' && p.task.kind !== 'card' ? taskLabel(g, p.task).replace(` de ${prod.name}`, '').replace(` (${prod.name})`, '') : taskLabel(g, p.task);
  const onDrag = (e: DragEvent) => {
    e.dataTransfer.setData('text/x-pivot-people', JSON.stringify(dragIds(picked, p.id)));
    e.dataTransfer.effectAllowed = 'move';
  };
  return (
    <div className={`tm-row ${on ? 'sel' : ''} ${current ? 'current' : ''}`} draggable={!phone} onDragStart={onDrag}>
      <span className="tm-check">{showCheck && <input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={`Sélectionner ${name}`} />}</span>
      <button className="tm-who" onClick={() => store.open('equipe', `person:${p.id}`)} aria-label={`Fiche de ${name}`}>
        <Tile letter={initial(name)} color={personColor(p)} size={36} />
        <span className="pn-col pn-min0" style={{ gap: 0 }}>
          <b className="pn-ellipsis">{name}{isLead(p) && !p.founder && <span className="tm-lead" title="Responsable d’équipe">resp.</span>}</b>
          <span className="k-muted pn-ellipsis">{title ?? `${ROLE_LABEL[p.role]}${p.founder ? '' : ` ${SENIORITY_LABEL[p.seniority].toLowerCase()}`}`}{showTeam && team ? ` · ${team.name}` : ''}</span>
        </span>
      </button>
      <MenuButton kind="row" className={`tm-task ${p.task ? '' : 'idle'}`} label={`Changer la tâche de ${name}`} groups={() => taskMenu(g, [p])} width={340}>
        <span className="pn-col pn-min0" style={{ gap: 2, flex: 1 }}>
          <span className="tm-task-line">
            {prod && <Chip>{prod.name}</Chip>}
            {lent && <span className="tm-lent" title={`Prêté par ${team!.name}`}>prêté</span>}
            <b className="pn-ellipsis">{away ? 'Arrive bientôt' : label}</b>
            <span className={`tm-load-in ${w.tone ?? ''}`}>{w.text}</span>
          </span>
          {prog !== null && <Bar pct={prog} height={5} />}
        </span>
        <KIcon name="down" size={14} />
      </MenuButton>
      <span className="tm-state">
        <Mini label="Énergie" v={p.energy} />
        <Mini label="Moral" v={p.morale} />
      </span>
      <span className={`tm-load-cell ${w.tone ?? ''}`}>{w.text}</span>
      <MenuButton label={`Actions pour ${name}`} groups={() => personMenu(g, p)} />
    </div>
  );
}

function Mini({ label, v }: { label: string; v: number }) {
  const color = v < 30 ? 'var(--bad)' : v < 50 ? 'var(--warn)' : undefined;
  return (
    <span className="tm-mini" title={`${label} ${Math.round(v)} sur 100`}>
      <span>{label}</span>
      <span className="k-bar" style={{ height: 6 }} role="meter" aria-label={label} aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ display: 'block', height: '100%', borderRadius: 99, width: `${Math.max(0, Math.min(100, v))}%`, background: color ?? 'var(--accent)' }} />
      </span>
    </span>
  );
}

/** grouped by product (each product is a place to drop people onto its board) or by role; each group gives one task to
 *  all its people, or makes a team of them, in one touch */
function Groups({ g, by, people, picked, selectedId, showChecks, toggle }: { g: GameState; by: 'product' | 'role'; people: Person[]; picked: Set<string>; selectedId?: string | null; showChecks: boolean; toggle: (id: string) => void }) {
  const phone = useIsPhone();
  const [over, setOver] = useState<string | null>(null);
  const groups: { id: string; title: string; task: Task | null; list: Person[] }[] =
    by === 'role'
      ? ROLE_ORDER.map((r) => ({ id: r, title: ROLE_PLURAL[r], task: null, list: people.filter((x) => x.role === r) }))
      : [
          ...workProducts(g).map((p) => ({ id: p.id, title: p.name, task: { kind: 'board', productId: p.id } as Task, list: people.filter((x) => taskProduct(g, x.task)?.id === p.id) })),
          { id: 'company', title: 'Société', task: null, list: people.filter((x) => x.task && !taskProduct(g, x.task) && x.task.kind !== 'rest' && x.task.kind !== 'training') },
          { id: 'rest', title: 'Repos et formation', task: { kind: 'rest' }, list: people.filter((x) => x.task?.kind === 'rest' || x.task?.kind === 'training') },
          { id: 'idle', title: 'Sans tâche', task: null, list: people.filter((x) => !x.task) },
        ];
  const drop = (e: DragEvent, task: Task | null) => {
    e.preventDefault();
    setOver(null);
    if (!task) return;
    const ids = JSON.parse(e.dataTransfer.getData('text/x-pivot-people') || '[]') as string[];
    const list = g.people.filter((p) => ids.includes(p.id));
    if (list.length) assignAll(list, task);
  };
  return (
    <>
      {groups.filter((grp) => grp.list.length || grp.task).map((grp) => {
        const workers = grp.list.filter((x) => !x.founder);
        return (
          <div key={grp.id} className={`tm-group ${over === grp.id ? 'over' : ''}`}>
            <div
              className={`tm-group-head team ${grp.task && !phone ? 'drop' : ''}`}
              onDragOver={(e) => {
                if (!grp.task) return;
                e.preventDefault();
                setOver(grp.id);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => drop(e, grp.task)}
            >
              <span className="pn-grow">
                <b>{grp.title}</b>
                <span className="tm-team-sub">{plural(grp.list.length, 'personne', 'personnes')}</span>
              </span>
              {workers.length > 0 && (
                <MenuButton kind="soft" label={`Donner une tâche à tout le groupe ${grp.title}`} groups={() => taskMenu(g, workers)} width={340}>
                  {phone ? 'Tâche' : 'Tâche pour tous'}
                </MenuButton>
              )}
              {workers.length > 1 && by === 'role' && <Btn kind="plain" label={`Faire une équipe des ${grp.title.toLowerCase()}`} onClick={() => createTeamNow(g, workers)}>+ Équipe</Btn>}
            </div>
            <div
              onDragOver={(e) => {
                if (!grp.task) return;
                e.preventDefault();
                setOver(grp.id);
              }}
              onDrop={(e) => drop(e, grp.task)}
            >
              {grp.list.map((p) => <Row key={p.id} g={g} p={p} on={picked.has(p.id)} current={selectedId === p.id} showCheck={showChecks} toggle={toggle} picked={picked} showTeam={by === 'role'} />)}
            </div>
          </div>
        );
      })}
    </>
  );
}

/** grouped by team: each team with its lead, its product, its size and its menus (a task for everyone, rename, merge…);
 *  drop people on a team to move them in it (large screens) */
function TeamGroups({ g, people, picked, selectedId, showChecks, toggle }: { g: GameState; people: Person[]; picked: Set<string>; selectedId?: string | null; showChecks: boolean; toggle: (id: string) => void }) {
  const phone = useIsPhone();
  const [over, setOver] = useState<string | null>(null);
  const shownIds = new Set(people.map((p) => p.id));
  const groups: { id: string; team: Team | null; list: Person[] }[] = [
    ...teamsOf(g).map((t) => ({ id: t.id, team: t, list: teamMembers(g, t).filter((p) => shownIds.has(p.id)) })),
    { id: 'none', team: null, list: people.filter((p) => !teamOfPerson(g, p)) },
  ];
  const drop = (e: DragEvent, t: Team) => {
    e.preventDefault();
    setOver(null);
    const ids = JSON.parse(e.dataTransfer.getData('text/x-pivot-people') || '[]') as string[];
    const list = g.people.filter((p) => ids.includes(p.id) && p.teamId !== t.id);
    if (list.length) joinAll(list, t);
  };
  return (
    <>
      {groups.map(({ id, team: t, list }) => {
        if (!t && !list.length) return null;
        const lead = t ? teamLead(g, t) : undefined;
        const prod = t ? teamProduct(g, t) : undefined;
        const size = t ? teamMembers(g, t).length : list.length;
        const lent = t && prod ? teamMembers(g, t).filter((p) => { const x = taskProduct(g, p.task); return !!x && x.id !== prod.id; }).length : 0;
        const dnd = t && !phone
          ? {
              onDragOver: (e: DragEvent) => {
                e.preventDefault();
                setOver(t.id);
              },
              onDragLeave: () => setOver(null),
              onDrop: (e: DragEvent) => drop(e, t),
            }
          : {};
        return (
          <div key={id} className={`tm-group ${over === id ? 'over' : ''}`} {...dnd}>
            <div className={`tm-group-head team ${t && !phone ? 'drop' : ''}`}>
              <span className="pn-grow">
                <b>{t ? t.name : 'Sans équipe'}</b> {prod && <Chip tone="accent">{prod.name}</Chip>}
                <span className="tm-team-sub">
                  {plural(size, 'personne', 'personnes')}
                  {t ? ` · ${lead ? `menée par ${shortName(lead)}` : 'sans responsable'}` : ''}
                  {lent ? ` · ${plural(lent, 'prêtée', 'prêtées')} ailleurs` : ''}
                </span>
              </span>
              {t && size > 0 && (
                <MenuButton kind="soft" label={`Donner une tâche à toute l’équipe ${t.name}`} groups={() => teamTaskMenu(g, t)} width={340}>
                  {phone ? 'Tâche' : 'Tâche pour tous'}
                </MenuButton>
              )}
              {t && <MenuButton label={`Actions pour l’équipe ${t.name}`} groups={() => teamMenu(g, t)} />}
              {!t && list.filter((p) => !p.founder).length > 1 && <Btn kind="plain" label="Faire une équipe des personnes sans équipe" onClick={() => createTeamNow(g, list.filter((p) => !p.founder))}>+ Équipe</Btn>}
            </div>
            <div>
              {list.map((p) => <Row key={p.id} g={g} p={p} on={picked.has(p.id)} current={selectedId === p.id} showCheck={showChecks} toggle={toggle} picked={picked} />)}
              {t && !list.length && <p className="pn-empty">{phone ? 'Personne pour l’instant : coche des gens puis « Dans une équipe ».' : 'Glisse des personnes ici, ou coche-les puis « Dans une équipe ».'}</p>}
            </div>
          </div>
        );
      })}
    </>
  );
}
