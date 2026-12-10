// Saves on the device (localStorage). A save is the whole GameState as JSON plus a small summary for the list.
import type { GameState } from '../engine/core/types';

const KEY = 'pivot.saves.v1';

export interface SaveMeta {
  slot: string;
  company: string;
  founder: string;
  day: number;
  fortune: number;
  difficulty: GameState['difficulty'];
  savedAt: number;
}

interface SaveFile {
  meta: SaveMeta;
  state: GameState;
}

function readAll(): Record<string, SaveFile> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, SaveFile>;
  } catch {
    return {};
  }
}

export function listSaves(): SaveMeta[] {
  return Object.values(readAll())
    .map((f) => f.meta)
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function writeSave(meta: Omit<SaveMeta, 'savedAt'>, state: GameState): void {
  const all = readAll();
  all[meta.slot] = { meta: { ...meta, savedAt: Date.now() }, state };
  localStorage.setItem(KEY, JSON.stringify(all));
}

export function readSave(slot: string): GameState | null {
  const f = readAll()[slot];
  return f ? (JSON.parse(JSON.stringify(f.state)) as GameState) : null;
}

export function deleteSave(slot: string): void {
  const all = readAll();
  delete all[slot];
  localStorage.setItem(KEY, JSON.stringify(all));
}
