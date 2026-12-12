// Edit mode of the office (bureau, sub `decor`): a card on the right (wide screens) or a sheet at the bottom (phones) over
// the 3D office. Buy furniture and decoration, take it out of the store room, paint the walls and the floor; then touch
// the floor (or a wall) to choose the spot, turn it, and confirm. Touching an item in the office selects it: move it,
// turn it or put it away. The 3D side is src/scene/decor.tsx; both share src/scene/decorEdit.ts.
import { forwardRef, useEffect, useState } from 'react';
import type { GameState } from '../../../engine/core/types';
import { formatMoney } from '../../../engine/core/util';
import {
  DECOR_BY_ID, DECOR_DEFS, decorEffects, decorGain, decorUpkeep, FLOOR_COLORS, itemPrice, lockedReason, paintCost, placeRefusal, planOf, readDecor, WALL_COLORS,
  type DecorDef, type DecorEffects,
} from '../../../engine/systems/identity/decor';
import { store, useStore } from '../../../game/store';
import { decorEdit, useDecorEdit } from '../../../scene/decorEdit';
import { act, Btn, Chip, Seg } from '../../kit';
import './decor.css';

const num = (v: number, d = 1) => v.toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const signed = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), d)}`;

/** « moral +0,4 · énergie +0,1 par nuit · candidats +1 point », the tiny parts left out */
export function effectsText(e: DecorEffects): string {
  const out: string[] = [];
  // only what still shows once rounded: a lamp adds a little energy, not « moral +0 »
  const shows = (v: number, d: number) => Math.round(Math.abs(v) * 10 ** d) > 0;
  const att = e.attract * 100;
  if (shows(e.morale, 1)) out.push(`moral ${signed(e.morale)}`);
  if (shows(e.energy, 2)) out.push(`énergie ${signed(e.energy, 2)} par nuit`);
  if (shows(att, 1)) out.push(`candidats ${signed(att)} point${Math.abs(att) >= 2 ? 's' : ''}`);
  return out.join(' · ');
}

type Tab = 'buy' | 'stock' | 'paint';

export const DecorEditor = forwardRef<HTMLElement, { phone: boolean }>(function DecorEditor({ phone }, ref) {
  const ui = useStore();
  const g = ui.game!;
  const edit = useDecorEdit();
  const [tab, setTab] = useState<Tab>('buy');
  // leaving the edit mode forgets what was being placed
  useEffect(() => () => decorEdit.reset(), []);
  const decor = readDecor(g);
  const fx = decorEffects(g);
  const upkeep = decorUpkeep(g);
  const summary = effectsText(fx);

  let body;
  if (edit.mode !== 'idle') body = <Placing g={g} />;
  else if (edit.item && decor.items.some((i) => i.id === edit.item)) body = <Selected g={g} itemId={edit.item} />;
  else {
    body = (
      <>
        <Seg
          options={[
            { id: 'buy', label: 'Acheter' },
            { id: 'stock', label: decor.stock.length ? `Réserve (${decor.stock.length})` : 'Réserve' },
            { id: 'paint', label: 'Couleurs' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="dc-scroll">{tab === 'buy' ? <Catalogue g={g} /> : tab === 'stock' ? <Stock g={g} /> : <Paint g={g} />}</div>
      </>
    );
  }

  return (
    <aside ref={ref} className={`${phone ? 'g-sheet' : 'g-card'} dc-panel`} aria-label="Aménager le bureau">
      <div className="dc-head">
        <div className="dc-title">
          <b>Aménager le bureau</b>
          <span>{summary ? `Par rapport au bureau livré : ${summary}` : 'Comme à la livraison des locaux'}{upkeep > 0 ? ` · entretien ${formatMoney(upkeep)} par mois` : ''}</span>
        </div>
        <Btn kind="primary" onClick={() => store.open('bureau', null)}>Terminer</Btn>
      </div>
      {body}
    </aside>
  );
});

function DefLine({ g, def }: { g: GameState; def: DecorDef }) {
  const gain = effectsText(decorGain(g, def));
  return <span className="dc-fx">{gain || 'Effet négligeable ici'}</span>;
}

function Catalogue({ g }: { g: GameState }) {
  const list = [...DECOR_DEFS].sort((a, b) => Number(!!lockedReason(g, a)) - Number(!!lockedReason(g, b)));
  return (
    <div className="dc-grid">
      {list.map((def) => {
        const locked = lockedReason(g, def);
        const price = itemPrice(g, def);
        return (
          <button key={def.id} className="dc-item" disabled={!!locked} onClick={() => decorEdit.set({ mode: 'place', def: def.id, fromStock: false, item: null, ghost: null })}>
            <span className="dc-name">{def.name}</span>
            <span className="dc-price">{formatMoney(price)}{def.upkeep ? ` · ${formatMoney(def.upkeep)} par mois` : ''}</span>
            {locked ? <span className="dc-lock">{locked}</span> : <DefLine g={g} def={def} />}
          </button>
        );
      })}
    </div>
  );
}

function Stock({ g }: { g: GameState }) {
  const stock = readDecor(g).stock;
  if (!stock.length) return <p className="dc-empty">Rien en réserve. Ce que tu ranges ou ce qui vient de tes anciens locaux attend ici, et se replace gratuitement.</p>;
  const counts = new Map<string, number>();
  for (const id of stock) counts.set(id, (counts.get(id) ?? 0) + 1);
  return (
    <div className="dc-grid">
      {[...counts.entries()].map(([id, n]) => {
        const def = DECOR_BY_ID[id];
        if (!def) return null;
        return (
          <button key={id} className="dc-item" onClick={() => decorEdit.set({ mode: 'place', def: id, fromStock: true, item: null, ghost: null })}>
            <span className="dc-name">{def.name}{n > 1 ? ` ×${n}` : ''}</span>
            <span className="dc-price">Gratuit</span>
            <DefLine g={g} def={def} />
          </button>
        );
      })}
    </div>
  );
}

function Paint({ g }: { g: GameState }) {
  const d = readDecor(g);
  const wallCost = paintCost(g, 'wall');
  const floorCost = paintCost(g, 'floor');
  return (
    <div className="dc-paint">
      <span className="dc-label">Murs · {formatMoney(wallCost)} les travaux</span>
      <div className="dc-swatches" role="radiogroup" aria-label="Couleur des murs">
        {WALL_COLORS.map((c) => (
          <button key={c.id} role="radio" aria-checked={d.wall === c.id} aria-label={c.name} title={c.name} className={`dc-swatch ${d.wall === c.id ? 'on' : ''}`} style={{ background: c.wall, borderColor: c.trim }} onClick={() => act({ type: 'decor/paint', part: 'wall', color: c.id }, `Murs repeints : ${c.name.toLowerCase()}`)} />
        ))}
      </div>
      <span className="dc-label">Sol · {formatMoney(floorCost)} les travaux</span>
      <div className="dc-swatches" role="radiogroup" aria-label="Couleur du sol">
        {FLOOR_COLORS.map((c) => (
          <button key={c.id} role="radio" aria-checked={d.floor === c.id} aria-label={c.name} title={c.name} className={`dc-swatch ${d.floor === c.id ? 'on' : ''}`} style={{ background: c.floor, borderColor: c.line }} onClick={() => act({ type: 'decor/paint', part: 'floor', color: c.id }, `Nouveau sol : ${c.name.toLowerCase()}`)} />
        ))}
      </div>
      {(d.wall || d.floor) && (
        <div className="dc-row">
          {d.wall && <Btn onClick={() => act({ type: 'decor/paint', part: 'wall', color: null }, 'Murs remis d’origine')}>Murs d’origine</Btn>}
          {d.floor && <Btn onClick={() => act({ type: 'decor/paint', part: 'floor', color: null }, 'Sol remis d’origine')}>Sol d’origine</Btn>}
        </div>
      )}
      <span className="dc-empty">Les couleurs sont pour le plaisir des yeux : elles ne changent pas le moral.</span>
    </div>
  );
}

/** an item waits for its spot: touch the floor, turn it, confirm */
function Placing({ g }: { g: GameState }) {
  const edit = useDecorEdit();
  const decor = readDecor(g);
  const moving = edit.mode === 'move' ? decor.items.find((i) => i.id === edit.item) : undefined;
  const def = DECOR_BY_ID[moving?.def ?? edit.def ?? ''];
  if (!def) return null;
  const ghost = edit.ghost;
  const why = ghost ? placeRefusal(planOf(g), decor.items, def, ghost.x, ghost.z, ghost.rot, moving?.id) : null;
  const price = edit.mode === 'move' || edit.fromStock ? 0 : itemPrice(g, def);
  const wall = def.layer === 'wall';
  const turn = () => {
    if (!ghost || wall) return;
    decorEdit.set({ ghost: { ...ghost, rot: (ghost.rot + 1) % 4 } });
  };
  const confirm = () => {
    if (!ghost) return;
    const r = moving
      ? act({ type: 'decor/move', itemId: moving.id, x: ghost.x, z: ghost.z, rot: ghost.rot })
      : act({ type: 'decor/place', def: def.id, x: ghost.x, z: ghost.z, rot: ghost.rot, fromStock: edit.fromStock }, price ? `${def.name} installé : ${formatMoney(price)}` : `${def.name} installé`);
    if (r.ok) decorEdit.set({ mode: 'idle', def: null, fromStock: false, item: moving ? moving.id : null, ghost: null });
  };
  const hint = !ghost
    ? wall
      ? 'Touche le mur du fond ou celui de gauche pour l’accrocher.'
      : 'Touche le sol pour choisir l’emplacement.'
    : why ?? (wall ? 'Touche ailleurs sur un mur pour le décaler.' : 'Touche ailleurs pour le décaler, ou tourne-le.');
  return (
    <div className="dc-placing">
      <div className="k-between">
        <b className="dc-name">{moving ? `Déplacer : ${def.name.toLowerCase()}` : def.name}</b>
        <Chip tone={price ? undefined : 'ok'}>{moving ? 'Gratuit' : edit.fromStock ? 'Depuis la réserve' : formatMoney(price)}</Chip>
      </div>
      <span className={`dc-hint ${ghost && why ? 'bad' : ''}`}>{hint}</span>
      <div className="dc-row">
        {!wall && <Btn onClick={turn} disabled={!ghost}>Tourner</Btn>}
        <Btn kind="primary" flex onClick={confirm} disabled={!ghost || !!why}>{moving ? 'Déplacer ici' : price ? `Poser ici · ${formatMoney(price)}` : 'Poser ici'}</Btn>
        <Btn onClick={() => decorEdit.set({ mode: 'idle', def: null, fromStock: false, ghost: null })}>Annuler</Btn>
      </div>
    </div>
  );
}

/** an item of the office is selected */
function Selected({ g, itemId }: { g: GameState; itemId: string }) {
  const item = readDecor(g).items.find((i) => i.id === itemId)!;
  const def = DECOR_BY_ID[item.def];
  if (!def) return null;
  const turn = () => act({ type: 'decor/move', itemId: item.id, x: item.x, z: item.z, rot: def.layer === 'wall' ? item.rot : (item.rot + 1) % 4 });
  const put = () => {
    const r = act({ type: 'decor/remove', itemId: item.id }, `${def.name} rangé dans la réserve`);
    if (r.ok) decorEdit.set({ item: null });
  };
  return (
    <div className="dc-placing">
      <div className="k-between">
        <b className="dc-name">{def.name}</b>
        {item.base ? <Chip>Livré avec les locaux</Chip> : def.upkeep ? <Chip>{formatMoney(def.upkeep)} par mois</Chip> : null}
      </div>
      <span className="dc-hint">{def.blurb}</span>
      <div className="dc-row">
        <Btn flex onClick={() => decorEdit.set({ mode: 'move', item: item.id, ghost: { x: item.x, z: item.z, rot: item.rot } })}>Déplacer</Btn>
        {def.layer !== 'wall' && <Btn flex onClick={turn}>Tourner</Btn>}
        <Btn flex onClick={put}>Ranger</Btn>
        <Btn onClick={() => decorEdit.set({ item: null })}>Fermer</Btn>
      </div>
    </div>
  );
}

/** the button that opens the edit mode, on the office when nothing else is shown */
export function DecorButton({ phone }: { phone: boolean }) {
  return (
    <button className={`dc-open ${phone ? 'phone' : ''}`} onClick={() => store.open('bureau', 'decor')} aria-label="Aménager le bureau">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 11V8a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v3M4 12a2 2 0 0 1 2 2v1h12v-1a2 2 0 0 1 4 0v4H2v-4a2 2 0 0 1 2-2zM5 18v2M19 18v2" />
      </svg>
      {!phone && <span>Aménager</span>}
    </button>
  );
}
