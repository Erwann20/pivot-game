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

/** a panel calls this while it needs room (tables, two columns): on large screens the side panel widens
 *  from 440 px up to 760 px. No effect on phones (panels are full screen there). */
export function useWidePanel(on = true): void {
  useEffect(() => {
    if (!on) return;
    store.setPanelWide(true);
    return () => store.setPanelWide(false);
  }, [on]);
}
