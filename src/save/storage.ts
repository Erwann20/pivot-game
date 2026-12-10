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
  /** people in the company when saved (older saves may not have it) */
  headcount?: number;
  status?: GameState['status'];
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

function writeAll(all: Record<string, SaveFile>): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
    return true;
  } catch {
    // storage full or unavailable (private browsing): the game keeps running, the save is lost
    return false;
  }
}

export function listSaves(): SaveMeta[] {
  return Object.values(readAll())
    .map((f) => f.meta)
    .sort((a, b) => b.savedAt - a.savedAt);
}

/** most recent save, or null */
export function lastSave(): SaveMeta | null {
  return listSaves()[0] ?? null;
}

/** returns false when the device refused to store it */
export function writeSave(meta: Omit<SaveMeta, 'savedAt'>, state: GameState): boolean {
  const all = readAll();
  all[meta.slot] = { meta: { ...meta, savedAt: Date.now() }, state };
  return writeAll(all);
}

export function readSave(slot: string): GameState | null {
  const f = readAll()[slot];
  return f ? (JSON.parse(JSON.stringify(f.state)) as GameState) : null;
}

export function deleteSave(slot: string): void {
  const all = readAll();
  delete all[slot];
  writeAll(all);
}

export function deleteAllSaves(): void {
  writeAll({});
}
