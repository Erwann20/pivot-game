// The UI store: holds the running game, drives the real-time loop, autosaves, and re-renders React on change.
// The engine mutates the GameState in place; `version` changes after every update so hooks re-render.
import { useSyncExternalStore } from 'react';
import type { Command, CommandResult } from '../engine/core/commands';
import type { GameState, Id } from '../engine/core/types';
import { isWeekend } from '../engine/core/util';
import { DATA } from '../engine/data';
import { dispatch as engineDispatch, newGame, step, type NewGameSetup } from '../engine/game';
import { fortune } from '../engine/systems/finance';
import { readPrefs } from '../save/prefs';
import { readSave, writeSave } from '../save/storage';
import { resolveRoute, type UiTab } from './routes';

export type { UiTab } from './routes';

export type Speed = 0 | 1 | 2 | 3;

/** screens shown when no game runs */
export type StartScreen = 'title' | 'new' | 'saves' | 'settings';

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
  /** open screen: an engine tab (Tab, the targets of the notifications) or a screen of the interface only (« accueil ») */
  tab: UiTab;
  /** person selected in the office (opens their card) */
  selected: Id | null;
  /** secondary screen inside a tab (e.g. a product id or 'new'), interpreted by the panel */
  sub: string | null;
  version: number;
  /** screen shown when no game runs */
  start: StartScreen;
  /** > 0 while a mounted panel asks for the wide layout (see useWidePanel in src/ui/kit) */
  panelWide: number;
  /** > 0 while a mounted panel shows a list and a sheet side by side (see useSplitPanel in src/ui/kit) */
  panelSplit: number;
  /** the last automatic save failed (device storage full or unavailable) */
  saveFailed: boolean;
  /** the clock was stopped by a decision (not by the player): it resumes once the decision is taken */
  autoPaused: boolean;
}

const state: UiState = {
  game: null,
  slot: null,
  speed: 0,
  lastSpeed: 1,
  tab: 'bureau',
  selected: null,
  sub: null,
  version: 0,
  start: 'title',
  panelWide: 0,
  panelSplit: 0,
  saveFailed: false,
  autoPaused: false,
};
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
  const ok = writeSave(
    { slot: state.slot, company: g.company.name, founder: g.founder.name, day: g.clock.day, fortune: fortune(g, DATA), difficulty: g.difficulty, headcount: g.people.length, status: g.status },
    g,
  );
  if (ok === state.saveFailed) {
    state.saveFailed = !ok;
    emit();
  }
}

if (typeof window !== 'undefined') {
  // keep the progress made since the last end of day when the tab is closed or hidden
  window.addEventListener('pagehide', autosave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') autosave();
  });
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
    const status = g.status;
    step(g, DATA);
    changed = true;
    if (g.clock.day !== day || g.status !== status) autosave();
    // a grave crisis (opened with the automatic pause on) stops the clock until it is answered or put off
    if (g.crises?.focus && g.status === 'playing') {
      state.autoPaused = true;
      state.speed = 0;
      acc = 0;
      break;
    }
    if (g.event || g.status !== 'playing') {
      // without automatic pause the clock keeps its speed and resumes as soon as the decision is taken
      if (g.event && g.status === 'playing' && !g.settings.autoPause) {
        acc = 0;
        break;
      }
      state.autoPaused = !!g.event && g.status === 'playing';
      state.speed = 0;
      acc = 0;
      break;
    }
  }
  if (changed) emit();
}

function startLoop() {
  if (!raf) raf = requestAnimationFrame(frame);
}

function resetView() {
  state.speed = 0;
  state.tab = 'bureau';
  state.selected = null;
  state.sub = null;
  state.panelWide = 0;
  state.panelSplit = 0;
  state.autoPaused = false;
  acc = 0;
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
    if (!readPrefs().autoPause) engineDispatch(state.game, { type: 'world/setAutoPause', on: false }, DATA);
    resetView();
    autosave();
    startLoop();
    emit();
  },

  load(slot: string): boolean {
    const g = readSave(slot);
    if (!g) return false;
    if (state.game) autosave();
    state.game = g;
    state.slot = slot;
    resetView();
    startLoop();
    emit();
    return true;
  },

  /** back to the start screens (the game is saved first) */
  quit(start: StartScreen = 'title') {
    autosave();
    state.game = null;
    state.slot = null;
    resetView();
    state.start = start;
    emit();
  },

  /** switches between the start screens (title, new game, saves, settings) */
  showStart(start: StartScreen) {
    state.start = start;
    emit();
  },

  save: autosave,

  setSpeed(speed: Speed) {
    const g = state.game;
    if (!g) return;
    if (speed > 0 && (g.event || g.crises?.focus || g.status !== 'playing')) return;
    state.speed = speed;
    state.autoPaused = false;
    if (speed !== 0) state.lastSpeed = speed;
    emit();
  },

  togglePause() {
    store.setSpeed(state.speed === 0 ? state.lastSpeed : 0);
  },

  dispatch(cmd: Command): CommandResult {
    if (!state.game) return { ok: false, reason: 'Aucune partie en cours.' };
    const g = state.game;
    const status = g.status;
    const r = engineDispatch(g, cmd, DATA);
    if (g.status !== status) autosave();
    // a decision that stopped the clock is answered: time goes on at the speed it had
    const answered = cmd.type === 'world/choose' || cmd.type === 'world/respond' || cmd.type === 'world/crisisLater';
    if (r.ok && answered && state.autoPaused && !g.event && !g.crises?.focus && g.status === 'playing') {
      state.autoPaused = false;
      state.speed = state.lastSpeed;
    }
    emit();
    return r;
  },

  /** opens a screen; old routes (notifications of saved games, links of other screens) are redirected to their place in
   *  the navigation (see routes.ts and docs/v1.md section 6) */
  open(tab: UiTab, sub: string | null = null) {
    const r = resolveRoute(tab, sub);
    state.tab = r.tab;
    state.sub = r.sub;
    if (tab !== 'bureau') state.selected = null;
    emit();
  },

  select(id: Id | null) {
    state.selected = id;
    emit();
  },

  /** a panel asks for (or releases) the wide layout on large screens */
  setPanelWide(on: boolean) {
    state.panelWide = Math.max(0, state.panelWide + (on ? 1 : -1));
    emit();
  },

  /** a panel asks for (or releases) the full workspace on large screens: list and sheet side by side */
  setPanelSplit(on: boolean) {
    state.panelSplit = Math.max(0, state.panelSplit + (on ? 1 : -1));
    emit();
  },
};
