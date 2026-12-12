// The company's logo on the back wall of the office, with the logos of its live products (identity system, brand.ts):
// a small cream board drawn on a canvas texture, rebuilt only when a logo or a name changes. Touching it opens the
// company's identity screen.
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { LogoSpec } from '../engine/core/identityTypes';
import { brandOf } from '../engine/systems/identity/brand';
import { store, useStore } from '../game/store';
import { drawLogo, FONT_FAMILY } from '../ui/panels/brand/logoGeo';
import type { Layout } from './layouts';

/** where the sign hangs on the back wall of each office: centre x and y, width and height (m) */
interface Spot { x: number; y: number; w: number; h: number }

const SPOTS: Record<string, Spot> = {
  // between the poster and the window, under the clock
  garage: { x: -0.45, y: 1.28, w: 1.0, h: 0.46 },
  // between the two windows, above the bookcase
  'small-office': { x: -0.75, y: 1.68, w: 1.2, h: 0.52 },
  // right of the clock, above the water cooler
  floor: { x: 5.75, y: 2.25, w: 1.4, h: 0.6 },
};

function spotOf(layout: Layout): Spot {
  const known = SPOTS[layout.id];
  if (known) return known;
  const { W, H } = layout.room;
  const w = Math.min(2.2, Math.max(1.1, W * 0.16));
  const h = w * 0.44;
  return { x: Math.max(-W / 2 + w / 2 + 0.3, -W / 4 - 0.6), y: Math.min(H - h / 2 - 0.25, 1.8), w, h };
}

interface SignContent { name: string; logo: LogoSpec; products: LogoSpec[] }

const PX = 512;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSign(c: SignContent, aspect: number): HTMLCanvasElement {
  const W = PX * 2;
  const H = Math.round(W / aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = '#e7d8c6';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fffaf2';
  roundRect(ctx, 0, 0, W, H, H * 0.14);
  ctx.fill();
  const pad = H * 0.12;
  const logo = H - pad * 2;
  drawLogo(ctx, c.logo, pad, pad, logo);
  const left = pad * 2 + logo;
  const room = W - left - pad;
  const f = FONT_FAMILY[c.logo.font];
  let size = H * 0.3;
  ctx.font = `${f.weight} ${size}px ${f.family}`;
  const width = ctx.measureText(c.name).width;
  if (width > room) {
    size *= room / width;
    ctx.font = `${f.weight} ${size}px ${f.family}`;
  }
  ctx.fillStyle = '#33284a';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(c.name, left, c.products.length ? H * 0.36 : H / 2);
  const small = H * 0.26;
  c.products.slice(0, 5).forEach((p, i) => drawLogo(ctx, p, left + i * (small + pad * 0.6), H * 0.58, small));
  return canvas;
}

const BACK_MAT = new THREE.MeshStandardMaterial({ color: '#e7d8c6', roughness: 0.92 });

export function BrandSigns({ layout }: { layout: Layout }) {
  const g = useStore().game;
  const spot = spotOf(layout);
  // what the sign shows, as a key: the texture is redrawn only when it changes
  const content: SignContent | null = g
    ? {
        name: g.company.name,
        logo: brandOf(g, 'company')!.logo,
        products: g.products.filter((p) => p.stage === 'live').map((p) => brandOf(g, p.id)!.logo),
      }
    : null;
  const key = JSON.stringify(content);
  const aspect = spot.w / spot.h;
  const texture = useMemo(() => {
    if (!content || typeof document === 'undefined') return null;
    const t = new THREE.CanvasTexture(drawSign(content, aspect));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [key, aspect]); // content is read through its key
  useEffect(() => () => texture?.dispose(), [texture]);
  const material = useMemo(() => (texture ? new THREE.MeshStandardMaterial({ map: texture, roughness: 0.88 }) : null), [texture]);
  useEffect(() => () => material?.dispose(), [material]);

  const dom = useThree((s) => s.gl.domElement);
  const handlers = useMemo(() => ({
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta <= 8) store.open('moi', 'brand'); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); dom.style.cursor = 'pointer'; },
    onPointerOut: () => { dom.style.cursor = ''; },
  }), [dom]);

  if (!material) return null;
  const z = -layout.room.D / 2;
  return (
    <group position={[spot.x, spot.y, z + 0.025]}>
      <mesh material={BACK_MAT} receiveShadow>
        <boxGeometry args={[spot.w + 0.05, spot.h + 0.05, 0.035]} />
      </mesh>
      <mesh material={material} position={[0, 0, 0.019]} receiveShadow {...handlers}>
        <planeGeometry args={[spot.w, spot.h]} />
      </mesh>
    </group>
  );
}
