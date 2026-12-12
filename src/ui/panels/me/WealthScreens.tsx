// The founder's personal money in the « moi » tab: overview cards on the main screen, and the screens
// lifestyle · invest · angels · angel:<id> · company · giving (docs/v1.md section 6).
import type { ReactNode } from 'react';
import type { GameState } from '../../../engine/core/types';

/** cards of the main « Moi » screen: what the personal money can do */
export function WealthOverview(_props: { g: GameState }) {
  return null;
}

/** the secondary screen of the « moi » tab for this sub, or null */
export function wealthScreen(_g: GameState, _sub: string | null): ReactNode | null {
  return null;
}
