// State of the office's edit mode (bureau, sub `decor`), shared by the 3D office (taps on the floor and the furniture)
// and the editor panel (src/ui/panels/decor): what is being placed or moved, where its ghost stands, what is selected.
// Plain module state with listeners: nothing here is saved, the game itself only changes through decor/* commands.
import { useSyncExternalStore } from 'react';

export interface DecorGhost { x: number; z: number; rot: number }

export interface DecorEdit {
  /** place: a new item (or one from the store room) waits for a spot; move: an item in place is being moved */
  mode: 'idle' | 'place' | 'move';
  /** DecorDef id being placed */
  def: string | null;
  fromStock: boolean;
  /** DecorItem id selected (and being moved in « move » mode) */
  item: string | null;
  /** where the item would go (anchor cell, quarter turns), null until the player touches the floor */
  ghost: DecorGhost | null;
}

const IDLE: DecorEdit = { mode: 'idle', def: null, fromStock: false, item: null, ghost: null };
let state: DecorEdit = IDLE;
const listeners = new Set<() => void>();

export const decorEdit = {
  get: () => state,
  set(patch: Partial<DecorEdit>) {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  },
  reset() {
    state = IDLE;
    listeners.forEach((l) => l());
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
};

export function useDecorEdit(): DecorEdit {
  return useSyncExternalStore(decorEdit.subscribe, decorEdit.get);
}
