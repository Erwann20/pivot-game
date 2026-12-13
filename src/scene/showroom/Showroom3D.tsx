// The 3D parts of the « Train de vie » showroom, loaded lazily with the screen:
// - Diorama: « Ta vie », a floating island with the founder's home, his car in front, his pleasures around it (boats
//   on a lagoon, the helicopter on its pad, the private island and the stadium floating nearby). Drawn on demand only;
//   a new purchase drops in with a little bounce. A horizontal drag turns it.
// - Spotlight: the one object in the middle of the catalogue, turning slowly. Only one live canvas for the catalogue.
// - Thumb: the picture of a model (rendered once, thumbs.ts).
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type CSSProperties } from 'react';
import * as THREE from 'three';
import { Builder, cyl, rbox, sph, staticMesh, torus, type V3 } from '../geo';
import { modelGeometry } from './models';
import { applyEnvironment, createStage, fitShadow, frameBox, studioEnvironment, turningBox, VIEW_DIR } from './stage';
import { useThumb } from './thumbs';

const COARSE = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const MAX_DPR = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, COARSE ? 1.75 : 2) : 1;

/** studio light, reflections and shadow catcher of a canvas; fits the shadow and the camera around `box` */
function Studio({ box, dir, fill, shadowSize, floor }: { box: THREE.Box3; dir: THREE.Vector3; fill: number; shadowSize: number; floor?: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const stage = useMemo(() => createStage(shadowSize), [shadowSize]);
  useEffect(() => {
    const env = studioEnvironment(gl);
    applyEnvironment(scene, env);
    return () => { env.dispose(); scene.environment = null; };
  }, [gl, scene]);
  useEffect(() => {
    fitShadow(stage, box, floor);
    camera.aspect = size.width / Math.max(1, size.height);
    frameBox(camera, box, dir, fill);
    invalidate();
  }, [stage, box, camera, size.width, size.height, dir, fill, floor, invalidate]);
  return <primitive object={stage.group} />;
}

// ——— spotlight ———

function Turning({ id, onReady }: { id: string; onReady?: (id: string) => void }) {
  const ref = useRef<THREE.Group>(null);
  const shown = useRef<string | null>(null);
  const mesh = useMemo(() => {
    const m = staticMesh(modelGeometry(id));
    m.matrixAutoUpdate = true;
    return m;
  }, [id]);
  const pivot = useMemo(() => {
    const c = modelGeometry(id).boundingBox!.getCenter(new THREE.Vector3());
    return new THREE.Vector3(-c.x, 0, -c.z);
  }, [id]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += Math.min(dt, 0.05) * 0.55;
    // tell the card once this object has been drawn, so it can hide its picture without a blink
    if (shown.current !== id) {
      shown.current = id;
      requestAnimationFrame(() => onReady?.(id));
    }
  });
  return (
    <group ref={ref} rotation={[0, -0.35, 0]}>
      <primitive object={mesh} position={pivot} />
    </group>
  );
}

/** the object in the middle of the catalogue, turning (one canvas kept for the whole catalogue: only its object
 *  changes; no frame is drawn while paused) */
export function Spotlight({ id, paused, onReady, style, className }: { id: string; paused?: boolean; onReady?: (id: string) => void; style?: CSSProperties; className?: string }) {
  const box = useMemo(() => {
    const b = modelGeometry(id).boundingBox!.clone();
    const c = b.getCenter(new THREE.Vector3());
    b.translate(new THREE.Vector3(-c.x, 0, -c.z));
    return turningBox(b);
  }, [id]);
  return (
    <div className={className} style={style}>
      <Canvas
        frameloop={paused ? 'never' : 'always'}
        shadows="percentage"
        dpr={[1, MAX_DPR]}
        camera={{ fov: 26, position: [3, 2, 4] }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, powerPreference: 'low-power' }}
      >
        <Studio box={box} dir={VIEW_DIR} fill={0.9} shadowSize={1024} />
        <Turning id={id} onReady={onReady} />
      </Canvas>
    </div>
  );
}

// ——— thumbnail ———

/** the picture of a model; a silhouette for what is not on sale yet */
export function Thumb({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const pic = useThumb(id);
  return pic ? <img className={className} src={pic} alt={alt} draggable={false} /> : <span className={`${className ?? ''} loading`} role="img" aria-label={alt} />;
}

// ——— diorama ———

export interface DioramaLife {
  home: string;
  car: string | null;
  luxuries: string[];
  /** a trip taken lately (its object stands by the door) */
  trip: string | null;
}

interface Placement { id: string; p: V3; ry: number; size: number; float?: boolean }

const BOATS = ['sailboat', 'motoryacht'];
/** spots on the island for the small pleasures, in the order they fill */
const SPOTS: [number, number][] = [[-1.05, 1.55], [0.05, 2.3], [-1.95, -1.55], [1.95, -2.15], [-0.95, 2.45], [2.2, 2.1], [-3.0, -0.8], [3.15, 0.35], [-2.0, 2.3], [1.05, 2.65], [0.0, -2.55], [-1.0, -2.45]];
const SMALL_SIZE: Record<string, number> = { watch: 0.6, cinema: 0.95, wine: 0.75, moto: 0.9, gym: 0.95, art: 0.7, phone: 0.45, drone: 0.6, vr: 0.5, robot: 0.6 };

export function dioramaLayout(life: DioramaLife): Placement[] {
  const out: Placement[] = [{ id: life.home, p: [0, 0, -0.85], ry: 0, size: 2.5 }];
  if (life.car) out.push({ id: life.car, p: [1.25, 0, 1.35], ry: -0.55, size: 1.3 });
  const has = new Set(life.luxuries);
  const boats = BOATS.filter((b) => has.has(b));
  if (boats.length === 1) out.push({ id: boats[0], p: [-2.65, 0.02, 0.7], ry: 0.35, size: boats[0] === 'sailboat' ? 1.2 : 1.6 });
  if (boats.length === 2) out.push({ id: 'sailboat', p: [-3.05, 0.02, 0.25], ry: 0.45, size: 1.05 }, { id: 'motoryacht', p: [-2.4, 0.02, 1.15], ry: 0.25, size: 1.45 });
  if (has.has('helicopter')) out.push({ id: 'helicopter', p: [2.85, 0.03, -0.95], ry: 0.7, size: 1.25 });
  if (has.has('jet')) out.push({ id: 'jet', p: [3.2, 0, 1.25], ry: -0.35, size: 1.7 });
  if (has.has('island')) out.push({ id: 'island', p: [-3.5, 2.1, -3.3], ry: 0.3, size: 2.0, float: true });
  if (has.has('club')) out.push({ id: 'club', p: [3.5, 2.0, -3.4], ry: -0.3, size: 2.2, float: true });
  let spot = 0;
  for (const id of life.luxuries) {
    if (!(id in SMALL_SIZE) || spot >= SPOTS.length) continue;
    const [x, z] = SPOTS[spot++];
    out.push({ id, p: [x, 0, z], ry: -Math.atan2(x, z + 6) * 0.8, size: SMALL_SIZE[id] });
  }
  if (life.trip) out.push({ id: life.trip, p: [-0.9, 0, 0.45], ry: 0.4, size: 0.8 });
  return out;
}

function islandGeo(lagoon: boolean, pad: boolean, strip: boolean): THREE.BufferGeometry {
  const b = new Builder();
  b.group([0, 0, 0], undefined, () => {
    b.add(cyl(3.2, 3.2, 0.16, 64), '#93d69c', { p: [0, -0.08, 0], matte: true });
    b.add(cyl(3.22, 3.05, 0.32, 64), '#f0c39a', { p: [0, -0.32, 0] });
    b.add(cyl(3.02, 1.7, 0.7, 48), '#e3ab84', { p: [0, -0.83, 0] });
    b.add(cyl(1.68, 0.5, 0.6, 32), '#d89c78', { p: [0.2, -1.45, 0.1] });
    b.add(sph(0.5, 16), '#e3ab84', { p: [-1.4, -1.05, 0.6] });
  }, [1.36, 1, 1]);
  // a sandy path from the door
  b.add(rbox(0.5, 0.02, 1.7, 0.01), '#f6deb0', { p: [0.1, 0.004, 1.35], matte: true });
  // flowers and tufts
  for (let i = 0; i < 18; i++) {
    const a = i * 2.39, r = 2.4 + (i % 3) * 0.3;
    const x = Math.cos(a) * r * 1.3, z = Math.sin(a) * r;
    if (Math.abs(x) < 1.6 && z < 0) continue;
    b.add(sph(0.07, 8), ['#ffb3b8', '#ffcf4a', '#c9b8f0', '#ffffff'][i % 4], { p: [x, 0.04, z] });
  }
  if (lagoon) {
    b.add(cyl(1.3, 1.3, 0.04, 48), '#f6deb0', { p: [-2.65, 0.0, 0.7], s: [1.0, 1, 0.75] });
    b.add(cyl(1.15, 1.15, 0.04, 48), '#8fdcf2', { glow: true, p: [-2.65, 0.015, 0.7], s: [1.0, 1, 0.72] });
  }
  if (pad) {
    b.add(cyl(0.72, 0.72, 0.05, 40), '#e9e4f2', { p: [2.85, 0.0, -0.95] });
    b.add(torus(0.6, 0.025, 40), '#ffcf4a', { p: [2.85, 0.03, -0.95], r: [Math.PI / 2, 0, 0] });
  }
  if (strip) b.add(rbox(2.4, 0.03, 0.7, 0.02), '#e9e4f2', { p: [3.15, 0.0, 1.25], r: [0, -0.35, 0] });
  return b.build();
}

/** a piece of the diorama, scaled to its spot; `fresh`: it has just been bought and drops in */
function Piece({ at, fresh }: { at: Placement; fresh: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const invalidate = useThree((s) => s.invalidate);
  const mesh = useMemo(() => {
    const geo = modelGeometry(at.id);
    const bb = geo.boundingBox!;
    const s = at.size / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 0.01);
    const c = bb.getCenter(new THREE.Vector3());
    const m = staticMesh(geo);
    m.matrixAutoUpdate = true;
    m.position.set(-c.x * s, -bb.min.y * s, -c.z * s);
    m.scale.setScalar(s);
    return m;
  }, [at.id, at.size]);
  // start of the drop: -1 until its first frame; NaN when there is nothing to play
  const start = useRef(fresh ? -1 : NaN);
  useFrame((st) => {
    const g = ref.current;
    if (!g || Number.isNaN(start.current)) return;
    if (start.current < 0) start.current = st.clock.elapsedTime;
    const t = Math.min(1, (st.clock.elapsedTime - start.current) / 0.9);
    // drop from above with a soft bounce, and grow from small
    const back = 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
    g.position.y = at.p[1] + (1 - Math.min(1, t * 1.4)) * 2.2;
    g.scale.setScalar(t >= 1 ? 1 : Math.max(0.01, back));
    if (t < 1) invalidate();
    else start.current = NaN;
  });
  return (
    <group ref={ref} position={at.p} rotation={[0, at.ry, 0]}>
      {at.float && <primitive object={floatBase(at.size)} />}
      <primitive object={mesh} />
    </group>
  );
}

const BASES = new Map<number, THREE.Mesh>();
/** a little floating rock under the pieces that float beside the island */
function floatBase(size: number): THREE.Mesh {
  let m = BASES.get(size);
  if (!m) {
    const b = new Builder();
    b.add(cyl(size * 0.5, size * 0.3, size * 0.16, 32), '#f0c39a', { p: [0, -size * 0.08, 0] });
    b.add(cyl(size * 0.3, size * 0.06, size * 0.3, 24), '#e3ab84', { p: [0, -size * 0.31, 0] });
    m = staticMesh(b.build());
    BASES.set(size, m);
  }
  return m.clone();
}

const DIORAMA_DIR = new THREE.Vector3(0.3, 0.62, 1.3).normalize();

function DioramaScene({ life, fresh }: { life: DioramaLife; fresh: string | null }) {
  const spin = useRef<THREE.Group>(null);
  const layout = useMemo(() => dioramaLayout(life), [life]);
  const has = new Set(life.luxuries);
  const lagoon = BOATS.some((x) => has.has(x));
  const pad = has.has('helicopter');
  const strip = has.has('jet');
  const island = useMemo(() => staticMesh(islandGeo(lagoon, pad, strip)), [lagoon, pad, strip]);
  // framing box: the island and every piece on it (a purchase may widen it a little)
  const box = useMemo(() => {
    const b = new THREE.Box3(new THREE.Vector3(-4.35, -0.7, -3.2), new THREE.Vector3(4.35, 0.2, 3.25));
    for (const at of layout) {
      const bb = modelGeometry(at.id).boundingBox!;
      const s = at.size / Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z, 0.01);
      const h = (bb.max.y - bb.min.y) * s;
      const r = at.size / 2;
      b.expandByPoint(new THREE.Vector3(at.p[0] - r, at.p[1] + h, at.p[2] - r));
      b.expandByPoint(new THREE.Vector3(at.p[0] + r, at.p[1] - (at.float ? at.size * 0.45 : 0), at.p[2] + r));
    }
    return b;
  }, [layout]);
  useDrag(spin);
  return (
    <>
      <Studio box={box} dir={DIORAMA_DIR} fill={0.96} shadowSize={COARSE ? 1024 : 2048} floor={-2.2} />
      <group ref={spin}>
        <primitive object={island} />
        {layout.map((at) => <Piece key={at.id} at={at} fresh={at.id === fresh} />)}
      </group>
    </>
  );
}

/** a horizontal drag on the canvas turns the island a little (vertical moves keep scrolling the page) */
function useDrag(spin: React.RefObject<THREE.Group | null>) {
  const el = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let x0 = 0, a0 = 0, on = false;
    const down = (e: PointerEvent) => { on = true; x0 = e.clientX; a0 = spin.current?.rotation.y ?? 0; };
    const move = (e: PointerEvent) => {
      if (!on || !spin.current) return;
      spin.current.rotation.y = THREE.MathUtils.clamp(a0 + (e.clientX - x0) * 0.008, -0.9, 0.9);
      invalidate();
    };
    const up = () => { on = false; };
    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [el, spin, invalidate]);
}

/** « Ta vie »: the home, the car and the pleasures of the founder on a floating island */
export function Diorama({ life, fresh, className }: { life: DioramaLife; fresh: string | null; className?: string }) {
  return (
    <div className={className}>
      <Canvas
        frameloop="demand"
        shadows="percentage"
        dpr={[1, MAX_DPR]}
        camera={{ fov: 30, position: [3, 6, 10] }}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.NeutralToneMapping, powerPreference: 'low-power' }}
      >
        <DioramaScene life={life} fresh={fresh} />
      </Canvas>
    </div>
  );
}
