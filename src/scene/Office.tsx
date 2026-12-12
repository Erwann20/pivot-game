// The office content: merged static meshes (room, desks, screens), the cat, the people and candidates, the labels and
// the « + Recruter » buttons of the free desks.
import { Html } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { memo, useContext, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Id } from '../engine/core/types';
import { Figure } from './Figure';
import { Builder, MAT, box, cap, cyl, lightDetail, ring, sph, staticMesh } from './geo';
import { workstation, workstationScreen } from './furniture';
import type { Layout } from './layouts';
import type { Detail } from './Camera';
import type { Actor, DeskInfo } from './people';
import { D, DESK_Z, P, STYLE } from './style';
import { LabelsCtx } from './labels';

const MUGS = [P.mug, '#ff9db0', '#ffcf4a', '#8ed8ff', '#a6e36e'];

// ——— static meshes ———

/** colours of the walls and the floor chosen by the player (decoration), absent = the office's own */
export interface RoomPaint { wall?: string; trim?: string; floor?: string; floorLine?: string }

const ROOMS = new Map<string, THREE.BufferGeometry>();
function roomGeometry(layout: Layout, paint: RoomPaint) {
  const key = `${layout.id}|${layout.desks.length}|${paint.wall ?? ''}|${paint.floor ?? ''}`;
  let g = ROOMS.get(key);
  if (!g) {
    const b = new Builder();
    const room = { ...layout.room, ...Object.fromEntries(Object.entries(paint).filter(([, v]) => v)) };
    const painted = { ...layout, room };
    if (layout.desks.length > 8) lightDetail(() => layout.build.call(painted, b));
    else layout.build.call(painted, b);
    g = b.build();
    ROOMS.set(key, g);
  }
  return g;
}

function Static({ geometry, own }: { geometry: THREE.BufferGeometry; own: boolean }) {
  const mesh = useMemo(() => staticMesh(geometry), [geometry]);
  useEffect(() => () => { if (own) geometry.dispose(); }, [geometry, own]);
  return <primitive object={mesh} />;
}

export function Room({ layout, paint = {} }: { layout: Layout; paint?: RoomPaint }) {
  return <Static geometry={roomGeometry(layout, paint)} own={false} />;
}

/** desks, chairs and computers (or cartons on free desks), rebuilt only when a desk gets or loses its owner */
export function Desks({ layout, desks }: { layout: Layout; desks: DeskInfo[] }) {
  const sig = desks.map((d) => (d.owner ? 1 : 0)).join('');
  const geometry = useMemo(() => {
    const b = new Builder();
    const faded = '#' + new THREE.Color(STYLE.accent).lerp(new THREE.Color(layout.room.floor), 0.5).getHexString();
    const all = () => sig.split('').forEach((o, i) => {
      const s = layout.desks[i];
      b.group([s.x, 0, s.z], [0, s.yaw, 0], () => {
        workstation(b, o === '1', layout.extras[i % layout.extras.length], MUGS[i % MUGS.length]);
        if (o !== '1') b.add(ring(0.98, 1.03, 64), faded, { glow: true, p: [0, 0.012, 0.25] });
      });
    });
    if (layout.desks.length > 8) lightDetail(all);
    else all();
    return b.build();
  }, [layout, sig]);
  return <Static geometry={geometry} own />;
}

/** screens of the owned desks: lit when the owner is there */
export function Screens({ layout, desks }: { layout: Layout; desks: DeskInfo[] }) {
  const sig = desks.map((d) => (d.owner ? (d.present ? 2 : 1) : 0)).join('');
  const geometry = useMemo(() => {
    const b = new Builder();
    sig.split('').forEach((o, i) => {
      if (o === '0') return;
      const s = layout.desks[i];
      b.group([s.x, 0, s.z], [0, s.yaw, 0], () => workstationScreen(b, i * 3 + 1, o === '2'));
    });
    return b.count ? b.build() : null;
  }, [layout, sig]);
  return geometry ? <Static geometry={geometry} own /> : null;
}

// ——— the cat (asleep, breathing, the tail flicks now and then) ———

const CAT = (() => {
  const c = P.cat;
  const body = new Builder();
  body.add(sph(1, 18, 0.22, 0.12, 0.15), c, { p: [0, 0.12, 0] });
  const head = new Builder();
  head.add(sph(0.105, 18), c, { p: [0.2, 0.15, 0.04] });
  for (const s of [-1, 1]) head.add(cyl(0, 0.04, 0.075, 8), c, { p: [0.2, 0.26, 0.04 + s * 0.06] });
  head.add(sph(0.02, 8, 1, 0.8, 1), '#ff9fa8', { p: [0.302, 0.14, 0.04] });
  head.add(box(0.004, 0.006, 0.03), P.eye, { p: [0.292, 0.175, -0.003] });
  head.add(box(0.004, 0.006, 0.03), P.eye, { p: [0.285, 0.175, 0.085] });
  const tail = new Builder();
  tail.add(cap(0.028, 0.24, 12), c, { p: [-0.06, 0, 0.08], r: [Math.PI / 2, 0, 0.9] });
  return { body: body.build(), head: head.build(), tail: tail.build() };
})();

export function Cat({ layout }: { layout: Layout }) {
  const meshes = useMemo(() => ({ body: staticMesh(CAT.body), head: staticMesh(CAT.head), tail: staticMesh(CAT.tail) }), []);
  const body = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.04;
    if (tail.current) tail.current.rotation.y = Math.sin(t * 2.2) * 0.25 * (t % 6 < 2 ? 1 : 0.15);
  });
  const s = layout.cat;
  return (
    <group position={[s.x, 0.016, s.z]} rotation={[0, s.yaw, 0]}>
      <group ref={body}><primitive object={meshes.body} /></group>
      <primitive object={meshes.head} />
      <group ref={tail} position={[-0.16, 0.05, 0.04]}><primitive object={meshes.tail} /></group>
    </group>
  );
}

// ——— picking ———

const HIT_SEATED = cyl(0.42, 0.42, 1.35, 10);
const HIT_STANDING = cyl(0.34, 0.34, 1.65, 10);
const HIT_DESK = box(1.55, 0.9, 1.25);
const SEL_SEATED = ring(0.98, 1.06, 64);
const SEL_STANDING = ring(0.44, 0.5, 48);

function usePick(onPick: (() => void) | null) {
  const dom = useThree((s) => s.gl.domElement);
  return useMemo(() => (onPick ? {
    // a drag that turns the camera is not a tap (R3F still reports it as a click on the object hit at the start)
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); if (e.delta <= 8) onPick(); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); dom.style.cursor = 'pointer'; },
    onPointerOut: () => { dom.style.cursor = ''; },
  } : {}), [onPick, dom]);
}

// ——— labels ———

function Bubble({ y, text, selected, onClick }: { y: number; text: string; selected: boolean; onClick?: () => void }) {
  const layer = useContext(LabelsCtx);
  return (
    <Html portal={layer as React.RefObject<HTMLElement>} position={[0, y, 0]} center zIndexRange={[selected ? 6 : 5, 0]}>
      <div className={selected ? 'sc-bub on' : 'sc-bub'} onClick={onClick}>{text}</div>
    </Html>
  );
}

// ——— people ———

function labelText(a: Actor, detail: Detail) {
  if (detail <= 1) return a.short;
  return `${a.short} · ${detail === 2 ? a.taskShort : a.task}`;
}

interface ActorProps {
  actor: Actor;
  lod: number;
  selected: boolean;
  detail: Detail;
  onPick: (id: Id, kind: Actor['kind']) => void;
}

/** same values (the view is rebuilt from the state at every store change, so objects are always new) */
function shallowSame<T extends object>(a: T, b: T): boolean {
  if (a === b) return true;
  const ka = Object.keys(a) as Array<keyof T>;
  return ka.length === Object.keys(b).length && ka.every((k) => {
    const x = a[k], y = b[k];
    if (x === y) return true;
    // spots and looks: compare one level down
    return !!x && !!y && typeof x === 'object' && typeof y === 'object' && shallowSame(x as object, y as object);
  });
}

export const ActorView = memo(function ActorView({ actor, lod, selected, detail, onPick }: ActorProps) {
  const pick = useMemo(() => () => onPick(actor.id, actor.kind), [onPick, actor.id, actor.kind]);
  const handlers = usePick(pick);
  const seated = actor.pose !== 'stand';
  const s = actor.spot;
  const headY = seated ? D.headY : D.standHeadY;
  return (
    <group position={[s.x, 0, s.z]} rotation={[0, s.yaw, 0]}>
      <Figure look={actor.look} pose={actor.pose} mood={actor.mood} tired={actor.tired} phase={actor.phase} lod={lod} />
      <mesh visible={false} geometry={seated ? HIT_SEATED : HIT_STANDING} position={[0, seated ? 0.67 : 0.82, seated ? 0.1 : 0]} {...handlers} />
      {selected && <mesh geometry={seated ? SEL_SEATED : SEL_STANDING} material={MAT.accent} position={seated ? [0, 0.014, 0.25] : [0, 0.014, 0]} raycast={() => {}} />}
      {(detail > 0 || selected) && <Bubble y={headY + D.headR * 1.75} text={labelText(actor, selected ? 3 : detail)} selected={selected} onClick={pick} />}
    </group>
  );
}, shallowSame);

// ——— desks: picking the owner, labels of absent owners, recruiting ———

interface DeskProps {
  desk: DeskInfo;
  selected: boolean;
  detail: Detail;
  onSelect: (id: Id | null) => void;
  onRecruit?: (desk: number) => void;
}

export const DeskView = memo(function DeskView({ desk, selected, detail, onSelect, onRecruit }: DeskProps) {
  const layer = useContext(LabelsCtx);
  const owner = desk.owner;
  const pick = useMemo(() => (owner ? () => onSelect(owner) : onRecruit ? () => onRecruit(desk.index) : null), [owner, onSelect, onRecruit, desk.index]);
  const handlers = usePick(pick);
  const s = desk.spot;
  return (
    <group position={[s.x, 0, s.z]} rotation={[0, s.yaw, 0]}>
      {/* the person's own capsule wins when they are seated; the desk catches the rest */}
      {pick && <mesh visible={false} geometry={HIT_DESK} position={[0.18, 0.45, DESK_Z - 0.2]} {...handlers} />}
      {owner && !desk.present && selected && (
        <>
          <mesh geometry={SEL_SEATED} material={MAT.accent} position={[0, 0.014, 0.25]} raycast={() => {}} />
          <Bubble y={D.headY + D.headR * 1.2} text={desk.awayLabel ?? ''} selected />
        </>
      )}
      {!owner && (
        <Html portal={layer as React.RefObject<HTMLElement>} position={[0.1, D.deskY + 0.62, DESK_Z]} center zIndexRange={[4, 0]}>
          <button type="button" className={detail < 2 ? 'sc-recruit sc-small' : 'sc-recruit'} aria-label="Recruter" onClick={() => onRecruit?.(desk.index)}>
            {detail < 2 ? '+' : '+ Recruter'}
          </button>
        </Html>
      )}
    </group>
  );
}, shallowSame);
