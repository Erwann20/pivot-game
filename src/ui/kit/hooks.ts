// Layout hooks shared by the shell and the panels.
import { useEffect, useSyncExternalStore } from 'react';
import { store } from '../../game/store';

/** below this width the game uses the phone layout (bottom bar, full-screen panels) */
export const PHONE_MAX = 819;

const phoneQuery = typeof window !== 'undefined' ? window.matchMedia(`(max-width: ${PHONE_MAX}px)`) : null;

/** true on the phone layout (< 820 px wide), updates on resize and rotation */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    (l) => {
      phoneQuery?.addEventListener('change', l);
      return () => phoneQuery?.removeEventListener('change', l);
    },
    () => phoneQuery?.matches ?? false,
    () => false,
  );
}

/** from this width, lists and sheets are shown side by side (the panel takes the room beside the rail) */
export const SPLIT_MIN = 1100;

const splitQuery = typeof window !== 'undefined' ? window.matchMedia(`(min-width: ${SPLIT_MIN}px)`) : null;

/** true when the screen is wide enough to show a list and a sheet side by side */
export function useCanSplit(): boolean {
  return useSyncExternalStore(
    (l) => {
      splitQuery?.addEventListener('change', l);
      return () => splitQuery?.removeEventListener('change', l);
    },
    () => splitQuery?.matches ?? false,
    () => false,
  );
}

/** a panel calls this while it shows a list and a sheet side by side: on large screens the panel takes the whole room
 *  beside the rail, under the time bar */
export function useSplitPanel(on = true): void {
  useEffect(() => {
    if (!on) return;
    store.setPanelSplit(true);
    return () => store.setPanelSplit(false);
  }, [on]);
}

/** a panel calls this while it needs room (tables, two columns): on large screens the side panel widens
 *  from 440 px up to 760 px. No effect on phones (panels are full screen there). */
export function useWidePanel(on = true): void {
  useEffect(() => {
    if (!on) return;
    store.setPanelWide(true);
    return () => store.setPanelWide(false);
  }, [on]);
}
