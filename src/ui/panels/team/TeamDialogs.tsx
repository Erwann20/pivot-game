// The small forms of the team screens, opened from any menu (team list, person sheet, product sheet, creation of a
// product) and shown by <TeamDialogHost /> (rendered by the game screen):
// - a job title: the titles offered for the role and seniority, or free text, with what it would change;
// - a new team: its name, its lead, its people (the selection), the product it is dedicated to;
// - a team's new name.
import { useState, useSyncExternalStore } from 'react';
import type { GameState, Id, Person } from '../../../engine/core/types';
import { isLead, teamById, teamLedBy, teamOfPerson, titleConsequence, titleOf, titleSuggestions, TEAM_NAME_MAX, TITLE_MAX } from '../../../engine/systems/team';
import { isBrick } from '../../../engine/systems/platforms/rules';
import { store, useStore } from '../../../game/store';
import { Modal, toast } from '../../kit';
import { initial, personColor, shortName } from '../common/derive';
import { ROLE_LABEL } from '../common/labels';

type Open =
  | { kind: 'title'; personId: Id }
  | { kind: 'team'; memberIds: Id[]; leadId?: Id | null; productId?: Id | null; name?: string }
  | { kind: 'rename'; teamId: Id };

let open: Open | null = null;
const listeners = new Set<() => void>();
const set = (v: Open | null) => {
  open = v;
  listeners.forEach((l) => l());
};

export const openTitle = (personId: Id) => set({ kind: 'title', personId });
export const openCreateTeam = (o: { memberIds?: Id[]; leadId?: Id | null; productId?: Id | null; name?: string } = {}) => set({ kind: 'team', memberIds: o.memberIds ?? [], leadId: o.leadId, productId: o.productId, name: o.name });
export const openRenameTeam = (teamId: Id) => set({ kind: 'rename', teamId });
const close = () => set(null);

export function TeamDialogHost() {
  const o = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => null,
  );
  const g = useStore().game;
  if (!o || !g) return null;
  if (o.kind === 'title') {
    const p = g.people.find((x) => x.id === o.personId);
    return p ? <TitleDialog key={p.id} g={g} p={p} /> : null;
  }
  if (o.kind === 'rename') {
    const t = teamById(g, o.teamId);
    return t ? <RenameDialog key={t.id} teamId={t.id} name={t.name} /> : null;
  }
  return <TeamDialog g={g} o={o} />;
}

function run(cmd: Parameters<typeof store.dispatch>[0], ok: string): boolean {
  const r = store.dispatch(cmd);
  toast(r.ok ? ok : r.reason, r.ok ? 'ok' : 'bad');
  return r.ok;
}

function TitleDialog({ g, p }: { g: GameState; p: Person }) {
  const now = titleOf(g, p);
  const [value, setValue] = useState(now ?? '');
  const offers = titleSuggestions(p);
  const name = shortName(p);
  const v = value.trim();
  const save = (t: string | null) => run({ type: 'team/setTitle', personId: p.id, title: t }, t ? `${name} : ${t}.` : `${name} n’a plus d’intitulé.`) && close();
  return (
    <Modal label={`Intitulé de ${name}`} onClose={close}>
      <h2 className="k-modal-title">Intitulé de {name}</h2>
      <p className="k-modal-body">{ROLE_LABEL[p.role]} · {now ? `aujourd’hui : ${now}` : 'pas encore d’intitulé'}</p>
      <div className="tm-offers" role="list" aria-label="Intitulés proposés">
        {offers.map((t) => (
          <button key={t.label} role="listitem" className={`tm-offer ${v === t.label ? 'on' : ''} p${t.prestige}`} onClick={() => setValue(t.label)}>
            {t.label}
          </button>
        ))}
      </div>
      <label className="k-field">
        <span>Ou écris le tien</span>
        <input value={value} onChange={(e) => setValue(e.target.value)} maxLength={TITLE_MAX} placeholder="Head of Growth, Lead mobile…" autoComplete="off" spellCheck={false} onKeyDown={(e) => e.key === 'Enter' && v && save(v)} />
      </label>
      {v && <p className="tm-effect">{titleConsequence(g, p, v)}</p>}
      <div className="k-modal-actions">
        {now && <button className="k-btn flex" onClick={() => save(null)}>Retirer</button>}
        <button className="k-btn flex" onClick={close}>Annuler</button>
        <button className="k-btn flex primary" disabled={!v || v === now} onClick={() => save(v)}>Valider</button>
      </div>
    </Modal>
  );
}

function RenameDialog({ teamId, name: initialName }: { teamId: Id; name: string }) {
  const [name, setName] = useState(initialName);
  const save = () => run({ type: 'team/renameTeam', teamId, name }, `L’équipe s’appelle maintenant ${name.trim()}.`) && close();
  return (
    <Modal label="Renommer l’équipe" onClose={close}>
      <h2 className="k-modal-title">Renommer l’équipe</h2>
      <label className="k-field">
        <span>Nom</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={TEAM_NAME_MAX} autoComplete="off" spellCheck={false} onKeyDown={(e) => e.key === 'Enter' && save()} />
      </label>
      <div className="k-modal-actions">
        <button className="k-btn flex" onClick={close}>Annuler</button>
        <button className="k-btn flex primary" disabled={!name.trim()} onClick={save}>Renommer</button>
      </div>
    </Modal>
  );
}

/** the people who can lead: whoever leads a team, then the selection, then the others (the founder last) */
function leadChoices(g: GameState, members: Set<Id>): Person[] {
  const here = (p: Person) => p.hiredDay <= g.clock.day || members.has(p.id);
  const rank = (p: Person) => (members.has(p.id) ? 0 : 2) + (isLead(p) && !p.founder ? 0 : 1) + (p.founder ? 2 : 0);
  return g.people.filter(here).sort((a, b) => rank(a) - rank(b));
}

function TeamDialog({ g, o }: { g: GameState; o: Extract<Open, { kind: 'team' }> }) {
  const products = g.products.filter((p) => p.stage !== 'closed' && !isBrick(p)).concat(g.products.filter((p) => p.stage !== 'closed' && isBrick(p)));
  const product = o.productId ? g.products.find((p) => p.id === o.productId) : undefined;
  const [members, setMembers] = useState<Set<Id>>(new Set(o.memberIds));
  const choices = leadChoices(g, members);
  const firstLead = o.leadId !== undefined ? o.leadId : (choices.find((p) => members.has(p.id) && isLead(p) && !p.founder) ?? choices.find((p) => members.has(p.id) && !p.founder))?.id ?? null;
  const [lead, setLead] = useState<Id | null>(firstLead);
  const [productId, setProductId] = useState<Id | null>(o.productId ?? null);
  const [name, setName] = useState(o.name ?? (product ? `Équipe ${product.name}` : ''));
  const toggle = (id: Id) => {
    const next = new Set(members);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setMembers(next);
  };
  const leadP = lead ? g.people.find((p) => p.id === lead) : undefined;
  const leading = leadP ? teamLedBy(g, leadP) : undefined;
  const create = () => {
    const ids = [...members].filter((id) => id !== lead);
    run({ type: 'team/createTeam', name, leadId: lead, memberIds: ids, productId }, `${name.trim()} est créée.`) && close();
  };
  return (
    <Modal label="Nouvelle équipe" onClose={close} className="tm-dialog">
      <h2 className="k-modal-title">Nouvelle équipe</h2>
      <label className="k-field">
        <span>Nom</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={TEAM_NAME_MAX} placeholder="Équipe Troczone, Infra, Croissance…" autoComplete="off" spellCheck={false} />
      </label>
      <div className="tm-dialog-row">
        <label className="tm-filter">
          <span className="k-muted">Responsable</span>
          <select value={lead ?? ''} onChange={(e) => setLead(e.target.value || null)} aria-label="Responsable de l’équipe">
            <option value="">Pas encore de responsable</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>{shortName(p)} · {titleOf(g, p) ?? ROLE_LABEL[p.role]}</option>
            ))}
          </select>
        </label>
        <label className="tm-filter">
          <span className="k-muted">Produit attitré</span>
          <select value={productId ?? ''} onChange={(e) => setProductId(e.target.value || null)} aria-label="Produit de l’équipe">
            <option value="">Aucun</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      </div>
      {leading && <p className="tm-effect">{shortName(leadP!)} mène déjà {leading.name} : elle gardera ses membres, sans responsable.</p>}
      {productId && <p className="tm-effect">Ses développeurs et designers passent sur le tableau du produit, son support et son marketing aussi une fois en ligne. Les recrues de l’équipe y commencent.</p>}
      <span className="k-muted">Membres ({members.size})</span>
      <div className="tm-picklist">
        {g.people.filter((p) => p.id !== lead).sort((a, b) => Number(o.memberIds.includes(b.id)) - Number(o.memberIds.includes(a.id))).map((p) => {
          const t = teamOfPerson(g, p);
          return (
            <label key={p.id} className="tm-pick">
              <input type="checkbox" checked={members.has(p.id)} onChange={() => toggle(p.id)} />
              <span className="k-tile" aria-hidden="true" style={{ background: personColor(p), width: 28, height: 28, borderRadius: 9, fontSize: 13 }}>{initial(shortName(p))}</span>
              <span className="pn-col pn-min0" style={{ gap: 0 }}>
                <b className="pn-ellipsis">{shortName(p)}</b>
                <span className="k-muted pn-ellipsis">{titleOf(g, p) ?? ROLE_LABEL[p.role]}{t ? ` · ${t.name}` : ''}</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="k-modal-actions">
        <button className="k-btn flex" onClick={close}>Annuler</button>
        <button className="k-btn flex primary" disabled={!name.trim()} onClick={create}>Créer l’équipe</button>
      </div>
    </Modal>
  );
}
