// Art direction of Pivot, chosen on 10 Dec 2026: "Figurine douce". Matte rounded figurines, warm light, soft shadows,
// no outline, a pastel room floating in the void.
export interface Palette {
  bgTop: string; bgBottom: string;
  floor: string; floorLine: string; slab: string; wall: string; trim: string; window: string;
  wood: string; woodDark: string; crt: string; crtDark: string; screen: string; code: string[];
  metal: string; plant: string; plantLight: string; pot: string; rug: string; rugEdge: string; chair: string;
  poster: string; cardboard: string; cat: string; mug: string; books: string[];
  eye: string; blush: string; accent: string;
}

export interface StyleDef {
  /** Body proportions: total height (m) and height in heads */
  height: number;
  heads: number;
  /** Arm and leg thickness factor */
  limb: number;
  /** Geometry segments */
  seg: number;
  /** Rounded edges of the furniture (m) */
  bevel: number;
  sun: number;
  sunColor: string;
  ambient: number;
  skyColor: string;
  groundColor: string;
  /** Strength of the studio reflections */
  env: number;
  /** Interface colours */
  ui: { ink: string; card: string; accent: string; accentInk: string; soft: string };
  palette: Palette;
}

export const STYLE: StyleDef = {
  height: 1.5, heads: 3.4, limb: 1.25, seg: 28, bevel: 0.045,
  sun: 2.7, sunColor: '#fff1dc', ambient: 0.5, skyColor: '#fff3ea', groundColor: '#c9b2ea', env: 0.22,
  ui: { ink: '#33284a', card: '#fffbf5', accent: '#6247d9', accentInk: '#ffffff', soft: '#f1e8fb' },
  palette: {
    bgTop: '#ffe4d2', bgBottom: '#e2d8ff',
    floor: '#f1d0a6', floorLine: '#e3bc8d', slab: '#d6a676', wall: '#fff3e6', trim: '#f0d6c2', window: '#cfeeff',
    wood: '#e6b47a', woodDark: '#c58f58', crt: '#efe7d6', crtDark: '#d3c9b2', screen: '#8fe6ff', code: ['#ffffff', '#ffe08a', '#b6f5c8'],
    metal: '#b9bfd0', plant: '#58b873', plantLight: '#86d394', pot: '#e08460', rug: '#8e7be8', rugEdge: '#fff3e6', chair: '#5b4fa0',
    poster: '#6247d9', cardboard: '#dfb07a', cat: '#f3a04c', mug: '#ffffff', books: ['#e8667a', '#3f6fe0', '#ffcf4a', '#2fa67f', '#8e7be8'],
    eye: '#2c2236', blush: '#ff9fa8', accent: '#6247d9',
  },
};
