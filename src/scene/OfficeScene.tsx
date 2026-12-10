// The 3D office of the running game. PLACEHOLDER written by the skeleton: the 3D agent replaces it
// (port of src/proto: figurines, desks, room), driven by the GameState. Keep the props.
import type { Id } from '../engine/core/types';

export interface OfficeSceneProps {
  /** person selected in the UI store */
  selected: Id | null;
  onSelect: (id: Id | null) => void;
  /** pixels hidden on the right by an open panel (wide screens) or at the bottom by a sheet (phone), so the camera shifts */
  inset: { right: number; bottom: number };
}

export default function OfficeScene(_props: OfficeSceneProps) {
  return <div style={{ position: 'absolute', inset: 0 }} />;
}
