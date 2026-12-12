// Shapes of the identity system (systems/identity): logos and brand of the products and of the company (brand.ts),
// furniture and decoration of the office (decor.ts). Plain JSON, saved with the game; absent in older saves (defaults).
import type { Id } from './types';

// ——— brand ———

export type LogoShape = 'circle' | 'square' | 'squircle' | 'hexagon' | 'diamond' | 'shield' | 'blob' | 'none';
export type LogoMark = 'initial' | 'spark' | 'wave' | 'bolt' | 'leaf' | 'orbit' | 'grid' | 'arrow' | 'drop' | 'peak' | 'ring' | 'dots';
export type LogoFont = 'sans' | 'serif' | 'mono' | 'rounded' | 'heavy';

/** a logo made from simple choices, drawn in SVG (interface) and on a canvas (3D office) */
export interface LogoSpec {
  shape: LogoShape;
  mark: LogoMark;
  /** background colour (the brand colour), CSS hex */
  bg: string;
  /** colour of the mark and the letters, CSS hex */
  fg: string;
  font: LogoFont;
  /** 1 or 2 letters shown with the « initial » mark and in the word mark */
  text: string;
}

/** a redesign of the identity by a designer of the team, in progress */
export interface BrandProject {
  /** Person id of the designer (their task is { kind: 'brand', target }) */
  personId: Id;
  /** design work points needed, and done */
  work: number;
  done: number;
  /** design skill × work put in (the craft behind the outcome) */
  craft: number;
  /** morale × work put in (a designer with the blues does duller work) */
  mood?: number;
  /** name of the designer (kept when they leave) */
  name?: string;
  day: number;
  /** € spent on the production (printing, sign, files), booked at the start */
  budget: number;
}

export interface Brand {
  logo: LogoSpec;
  /** 0..100: how good the identity is (start: about 45; home-made: from the founder's design skill; a designer's: from their talent) */
  score: number;
  by: 'start' | 'player' | 'designer';
  day: number;
  /** name of the designer who made it */
  designer?: string;
  /** a designer's identity: how it was received (failed below 40, great from 70) */
  outcome?: 'failed' | 'fair' | 'great';
  project?: BrandProject;
}

/** commands of the identity system: logos, routed by game.ts */
export type BrandCommand =
  /** the player draws the logo himself (target: a Product id or 'company') */
  | { type: 'brand/set'; target: Id; logo: LogoSpec }
  /** a designer of the team redesigns the identity (takes some days of their work) */
  | { type: 'brand/redesign'; target: Id; personId: Id }
  /** stops a redesign in progress */
  | { type: 'brand/cancel'; target: Id };

// ——— office decoration ———

/** a piece of furniture or decoration placed in the office, on the grid of the floor (cells of DECOR_CELL metres) */
export interface DecorItem {
  id: Id;
  /** DecorDef id */
  def: Id;
  /** cell of its centre on the grid (0, 0 = the back-left corner of the room) */
  x: number;
  z: number;
  /** quarter turns 0..3 */
  rot: number;
  /** true for what came with the office (it is free and gives no bonus of its own) */
  base?: boolean;
}

export interface DecorState {
  /** OfficeDef id the items stand in (a move puts the bought items back in the store room) */
  office: Id;
  items: DecorItem[];
  /** DecorDef ids bought and put away (placed again for free) */
  stock: Id[];
  /** colour ids of the walls and the floor (absent = the office's own) */
  wall?: Id;
  floor?: Id;
}

export type DecorCommand =
  /** places an item (bought, or taken from the store room when fromStock) on a free cell */
  | { type: 'decor/place'; def: Id; x: number; z: number; rot: number; fromStock?: boolean }
  | { type: 'decor/move'; itemId: Id; x: number; z: number; rot: number }
  /** puts an item away in the store room */
  | { type: 'decor/remove'; itemId: Id }
  /** paints the walls or the floor (colour id; null = the office's own) */
  | { type: 'decor/paint'; part: 'wall' | 'floor'; color: Id | null };
