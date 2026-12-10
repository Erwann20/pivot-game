// The UI store: holds the running game, drives the real-time loop, autosaves, and re-renders React on change.
// The engine mutates the GameState in place; `version` changes after every update so hooks re-render.
import { useSyncExternalStore } from 'react';
import type { Command, CommandResult } from '../engine/core/commands';
import type { GameState, Id, Tab } from '../engine/core/types';
import { isWeekend } from '../engine/core/util';
import { DATA } from '../engine/data';
import { dispatch as engineDispatch, newGame, step, type NewGameSetup } from '../engine/game';
import { fortune } from '../engine/systems/finance';
import { readSave, writeSave } from '../save/storage';

export type Speed = 0 | 1 | 2 | 3;

/** real milliseconds per in-game hour at each speed (12 hours shown per day: ×1 = 12 s per day, as in the spec) */
const MS_PER_HOUR: Record<Exclude<Speed, 0>, number> = { 1: 1000, 2: 500, 3: 170 };
/** weekends go this much faster (nobody works) */
const WEEKEND_FACTOR = 4;

export interface UiState {
  game: GameState | null;
  slot: string | null;
  speed: Speed;
  /** speed to restore after an automatic pause */
  lastSpeed: Exclude<Speed, 0>;
  tab: Tab;
  /** person selected in the office (opens their card) */
  selected: Id | null;
  /** secondary screen inside a tab (e.g. a product id or 'new'), interpreted by the panel */
  sub: string | null;
  version: number;
}

const state: UiState = { game: null, slot: null, speed: 0, lastSpeed: 1, tab: 'bureau', selected: null, sub: null, version: 0 };
const listeners = new Set<() => void>();

function emit() {
  state.version++;
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** re-renders the component whenever the store changes; returns the UI state */
export function useStore(): UiState {
  useSyncExternalStore(subscribe, () => state.version);
  return state;
}

/** the running game (throws if none: only use under the game screen) */
export function useGame(): GameState {
  const s = useStore();
  if (!s.game) throw new Error('no game running');
  return s.game;
}

function autosave() {
  const g = state.game;
  if (!g || !state.slot) return;
  writeSave({ slot: state.slot, company: g.company.name, founder: g.founder.name, day: g.clock.day, fortune: fortune(g, DATA), difficulty: g.difficulty }, g);
}

// ——— real-time loop ———

let raf = 0;
let last = 0;
let acc = 0;

function frame(t: number) {
  raf = requestAnimationFrame(frame);
  const g = state.game;
  const dt = Math.min(250, t - (last || t));
  last = t;
  if (!g || state.speed === 0) return;
  acc += dt * (isWeekend(g.clock.day) ? WEEKEND_FACTOR : 1);
  const per = MS_PER_HOUR[state.speed];
  let changed = false;
  while (acc >= per) {
    acc -= per;
    const day = g.clock.day;
    step(g, DATA);
    changed = true;
    if (g.clock.day !== day) autosave();
    if (g.event || g.status !== 'playing') {
      if (g.event && !g.settings.autoPause) continue;
      state.speed = 0;
      acc = 0;
      break;
    }
  }
  if (changed) emit();
}

/** fraction 0..1 of the current in-game hour already elapsed (for smooth clocks and animations) */
export function hourProgress(): number {
  return state.speed === 0 ? 0 : Math.min(1, acc / MS_PER_HOUR[state.speed]);
}

// ——— actions ———

export const store = {
  get: () => state,

  newGame(setup: NewGameSetup) {
    state.game = newGame(setup, DATA);
    state.slot = `partie-${Date.now()}`;
    state.speed = 0;
    state.tab = 'bureau';
    state.selected = null;
    state.sub = null;
    autosave();
    if (!raf) raf = requestAnimationFrame(frame);
    emit();
  },

  load(slot: string): boolean {
    const g = readSave(slot);
    if (!g) return false;
    state.game = g;
    state.slot = slot;
    state.speed = 0;
    state.tab = 'bureau';
    state.selected = null;
    state.sub = null;
    if (!raf) raf = requestAnimationFrame(frame);
    emit();
    return true;
  },

  quit() {
    autosave();
    state.game = null;
    state.slot = null;
    state.speed = 0;
    emit();
  },

  save: autosave,

  setSpeed(speed: Speed) {
    if (state.game?.event && speed > 0) return;
    state.speed = speed;
    if (speed !== 0) state.lastSpeed = speed;
    emit();
  },

  togglePause() {
    store.setSpeed(state.speed === 0 ? state.lastSpeed : 0);
  },

  dispatch(cmd: Command): CommandResult {
    if (!state.game) return { ok: false, reason: 'Aucune partie en cours.' };
    const r = engineDispatch(state.game, cmd, DATA);
    emit();
    return r;
  },

  open(tab: Tab, sub: string | null = null) {
    state.tab = tab;
    state.sub = sub;
    if (tab !== 'bureau') state.selected = null;
    emit();
  },

  select(id: Id | null) {
    state.selected = id;
    emit();
  },
};
