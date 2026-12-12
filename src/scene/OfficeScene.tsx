// The 3D office of the running game, in the « Figurine douce » art direction (ported from src/proto). Driven by the
// GameState read from the store: one figurine per person at their desk (or standing when they have none), candidates
// of the day standing in the room, free desks with a carton and « + Recruter ». Full screen behind the interface.
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Id } from '../engine/core/types';
import { DATA } from '../engine/data';
import { useStore } from '../game/store';
import { CameraRig, cameraInfo, FOV, type Detail } from './Camera';
import { LabelsCtx } from './labels';
import { layoutFor } from './layouts';
import { eveningOf, Lights } from './Lights';
import { ActorView, Cat, Desks, DeskView, Room, Screens } from './Office';
import { officeView, type Actor } from './people';
import { ServerRoom } from './serverRoom';
import { BrandSigns } from './brandSign';
import { DecorEditLayer, DecorItems } from './decor';
import { FLOOR_COLORS, readDecor, WALL_COLORS } from '../engine/systems/identity/decor';
import './scene.css';

export interface OfficeSceneProps {
  /** person selected in the UI store */
  selected: Id | null;
  onSelect: (id: Id | null) => void;
  /** pixels hidden on the right by an open panel (wide screens) or at the bottom by a sheet (phone), so the camera shifts */
  inset: { right: number; bottom: number };
  /** « + Recruter » on a free desk (desk index). The button is shown on every free desk; without a handler it does nothing */
  onRecruit?: (desk: number) => void;
  /** touching a candidate of the day; without it, candidates are selected with onSelect(candidateId) */
  onCandidate?: (id: Id) => void;
  /** false when the office is fully hidden (another full-screen tab on a phone): stops drawing frames */
  active?: boolean;
}

/** device class, read once: phones and tablets get a lighter setup */
const COARSE = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
const MAX_DPR = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, COARSE ? 1.75 : 2) : 1;
const SHADOW_SIZE = COARSE ? 1024 : 2048;

export interface SceneStats { dpr: number; fps: number; calls: number; triangles: number; geometries: number; programs: number; ppm: number }
declare global {
  interface Window { __sceneStats?: SceneStats }
}

export default function OfficeScene({ selected, onSelect, inset, onRecruit, onCandidate, active = true }: OfficeSceneProps) {
  const ui = useStore();
  const g = ui.game;
  const labels = useRef<HTMLDivElement>(null);
  const [detail, setDetail] = useState<Detail>(3);

  const officeId = g?.company.office ?? 'garage';
  const deskCount = DATA.offices.find((o) => o.id === officeId)?.desks ?? 4;
  const layout = layoutFor(officeId, deskCount);
  // recomputed at every store change (one per game hour at most): cheap, and the 3D parts below are memoised
  const view = g ? officeView(g, DATA, layout, deskCount) : { actors: [], desks: [] };
  // decoration (identity system): furniture in place, colours, edit mode (bureau, sub `decor`)
  const decor = g ? readDecor(g) : null;
  const items = decor?.items ?? [];
  const wall = WALL_COLORS.find((c) => c.id === decor?.wall);
  const floor = FLOOR_COLORS.find((c) => c.id === decor?.floor);
  const paint = useMemo(() => ({ wall: wall?.wall, trim: wall?.trim, floor: floor?.floor, floorLine: floor?.line }), [wall, floor]);
  const editing = ui.tab === 'bureau' && ui.sub === 'decor';
  const hour = g?.clock.hour ?? 14;
  const evening = eveningOf(hour);

  const pickActor = useCallback((id: Id, kind: Actor['kind']) => {
    if (kind === 'candidate' && onCandidate) onCandidate(id);
    else onSelect(id);
  }, [onSelect, onCandidate]);
  const right = Math.max(0, Math.round(inset.right)), bottom = Math.max(0, Math.round(inset.bottom));
  const insetMemo = useMemo(() => ({ right, bottom }), [right, bottom]);

  return (
    <div className="sc-root">
      <div className="sc-evening" style={{ opacity: evening * 0.9 }} />
      <Canvas
        frameloop="demand"
        shadows="percentage"
        dpr={[1, MAX_DPR]}
        camera={{ fov: FOV, position: [8, 8, 9], near: 0.3, far: 160 }}
        gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping, powerPreference: 'high-performance' }}
        onPointerMissed={() => onSelect(null)}
      >
        <LabelsCtx.Provider value={labels}>
          <Lights hour={hour} layout={layout} shadowSize={SHADOW_SIZE} />
          <Room layout={layout} paint={paint} />
          <DecorItems layout={layout} items={items} />
          {editing && <DecorEditLayer layout={layout} items={items} />}
          <Desks layout={layout} desks={view.desks} />
          <Screens layout={layout} desks={view.desks} />
          <Cat layout={layout} />
          <ServerRoom layout={layout} />
          <BrandSigns layout={layout} />
          {!editing && view.desks.map((d) => (
            <DeskView key={`${layout.id}:${d.index}`} desk={d} selected={!!d.owner && d.owner === selected} detail={detail} onSelect={onSelect} onRecruit={onRecruit} />
          ))}
          {view.actors.map((a) => (
            <ActorView key={a.id} actor={a} lod={layout.desks.length > 8 ? 1 : 0} selected={a.id === selected} detail={detail} onPick={pickActor} />
          ))}
          <CameraRig layout={layout} inset={insetMemo} onDetail={setDetail} />
          <Ticker busy={view.actors.length > 0} active={active} />
          <Adaptive busy={view.actors.length > 0 && active} />
        </LabelsCtx.Provider>
      </Canvas>
      <div ref={labels} className="sc-labels" style={active ? undefined : { display: 'none' }} />
    </div>
  );
}

/** frames on demand: every display frame while someone moves, a few per second for the sleeping cat, none when hidden */
function Ticker({ busy, active }: { busy: boolean; active: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!active) return;
    let raf = 0, last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (busy || t - last > 80) { last = t; invalidate(); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [busy, active, invalidate]);
  return null;
}

/** lowers the pixel ratio when frames take too long (slow phones), and publishes a few numbers for the test page.
 *  Only measured while frames run continuously, after a warm-up (shader compilation), and on two slow windows in a row. */
function Adaptive({ busy }: { busy: boolean }) {
  const setDpr = useThree((s) => s.setDpr);
  const gl = useThree((s) => s.gl);
  const dpr = useRef(MAX_DPR);
  const acc = useRef({ n: 0, sum: 0, last: 0, fps: 0, warm: 150, slow: 0 });
  useFrame(() => {
    const a = acc.current;
    const info = gl.info;
    window.__sceneStats = { dpr: dpr.current, fps: a.fps, calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, programs: info.programs?.length ?? 0, ppm: cameraInfo.ppm };
    const t = performance.now();
    const dt = t - a.last;
    a.last = t;
    if (!busy || dt > 120) return;
    if (a.warm > 0) { a.warm--; return; }
    a.sum += dt;
    a.n++;
    if (a.n >= 90) {
      const avg = a.sum / a.n;
      a.fps = Math.round(1000 / avg);
      a.n = 0;
      a.sum = 0;
      a.slow = avg > 22 ? a.slow + 1 : 0;
      if (a.slow >= 2 && dpr.current > 1) {
        a.slow = 0;
        dpr.current = Math.max(1, Math.round((dpr.current - 0.25) * 4) / 4);
        setDpr(dpr.current);
      }
    }
  });
  return null;
}
