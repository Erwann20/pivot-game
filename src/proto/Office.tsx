// The garage office of May 2000: room, workstations with CRT monitors, a free desk, a candidate waiting by the coffee
// machine, and a few props. Clicking a person selects them.
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useContext, useRef } from 'react';
import * as THREE from 'three';
import { LabelsCtx, M, box, cap, cyl, rbox, sph, torus, useStyle, type V3 } from './kit';
import { Person, dims } from './Person';
import { FREE_SEAT, TEAM, type Member, type PersonId } from './team';

export const ROOM = { W: 6.2, D: 5.4, H: 2.3 };

function Bubble({ y, text, selected }: { y: number; text: string; selected?: boolean }) {
  const layer = useContext(LabelsCtx);
  return (
    <Html portal={layer as React.RefObject<HTMLElement>} position={[0, y, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
      <div className={selected ? 'bub on' : 'bub'}>{text}</div>
    </Html>
  );
}

/** Flat ring on the floor: selection, or a free spot when faded */
function Ring({ r, z = 0, faded }: { r: number; z?: number; faded?: boolean }) {
  const st = useStyle();
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, z]}>
      <ringGeometry args={[r - (faded ? 0.05 : 0.08), r, 64]} />
      <meshBasicMaterial color={st.ui.accent} toneMapped={false} transparent={faded} opacity={faded ? 0.55 : 1} />
    </mesh>
  );
}

function Mug({ c }: { c: string }) {
  return (
    <group>
      <M g={cyl(0.042, 0.036, 0.09, 18)} c={c} p={[0, 0.045, 0]} />
      <M g={cyl(0.034, 0.034, 0.004, 18)} c="#6e4522" p={[0, 0.089, 0]} shadow={false} matte />
      <M g={torus(0.026, 0.008, 12)} c={c} p={[0.046, 0.045, 0]} />
    </group>
  );
}

function Chair() {
  const st = useStyle();
  const P = st.palette;
  const d = dims(st);
  const b = st.bevel;
  return (
    <group>
      <M g={cyl(0.24, 0.26, 0.035, st.seg)} c={P.metal} p={[0, 0.018, 0]} />
      <M g={cyl(0.03, 0.03, Math.max(0.02, d.seatY - 0.09), 10)} c={P.metal} p={[0, (d.seatY - 0.09) / 2 + 0.03, 0]} />
      <M g={rbox(0.46, 0.075, 0.44, b)} c={P.chair} p={[0, d.seatY - 0.0375, 0]} />
      <M g={rbox(0.05, 0.3, 0.05, 0.02)} c={P.metal} p={[0, d.seatY + 0.1, -0.24]} />
      <M g={rbox(0.44, 0.4, 0.07, b)} c={P.chair} p={[0, d.seatY + 0.36, -0.25]} />
    </group>
  );
}

function Desk({ cz }: { cz: number }) {
  const st = useStyle();
  const P = st.palette;
  const d = dims(st);
  const W = 1.5, D = 0.74, T = 0.045;
  const legH = d.deskY - T;
  return (
    <group position={[0.18, 0, cz]}>
      <M g={rbox(W, T, D, st.bevel * 0.4)} c={P.wood} p={[0, d.deskY - T / 2, 0]} />
      <M g={rbox(0.05, legH, D - 0.08, 0.012)} c={P.woodDark} p={[-W / 2 + 0.06, legH / 2, 0]} />
      <M g={rbox(0.38, legH * 0.86, D - 0.1, 0.012)} c={P.woodDark} p={[W / 2 - 0.23, legH - legH * 0.43, 0]} />
      {[0.32, 0.64].map((f) => <M key={f} g={box(0.2, 0.018, 0.012)} c={P.wood} p={[W / 2 - 0.23, legH * f, -(D - 0.1) / 2 - 0.006]} shadow={false} />)}
      <M g={rbox(W - 0.5, legH * 0.5, 0.03, 0.01)} c={P.woodDark} p={[-0.2, legH * 0.72, D / 2 - 0.08]} />
    </group>
  );
}

/** CRT monitor: the screen faces -z (towards the person), with a blinking cursor after the last line of code */
function Crt({ lines }: { lines: number }) {
  const st = useStyle();
  const P = st.palette;
  const b = st.bevel;
  const cursor = useRef<THREE.Group>(null);
  useFrame(({ clock }) => { if (cursor.current) cursor.current.visible = (clock.elapsedTime + lines) % 1 < 0.55; });
  const rows: React.ReactNode[] = [];
  let last = { x: 0, y: 0 };
  for (let i = 0; i < 7; i++) {
    const w = 0.06 + ((i * 37 + lines * 13) % 17) / 100;
    const indent = ((i + lines) % 3) * 0.03;
    last = { x: 0.14 - indent - w - 0.02, y: 0.36 - i * 0.034 };
    rows.push(<M key={i} g={box(w, 0.016, 0.004)} c={P.code[(i + lines) % P.code.length]} glow p={[0.14 - indent - w / 2, last.y, -0.176]} />);
  }
  return (
    <group>
      <M g={cyl(0.11, 0.14, 0.05, st.seg)} c={P.crtDark} p={[0, 0.025, 0]} />
      <M g={rbox(0.5, 0.42, 0.16, b)} c={P.crt} p={[0, 0.26, -0.09]} />
      <M g={rbox(0.38, 0.32, 0.26, b)} c={P.crtDark} p={[0, 0.25, 0.1]} />
      <M g={rbox(0.4, 0.3, 0.012, 0.02)} c="#1c2a44" glow p={[0, 0.27, -0.168]} />
      <M g={box(0.36, 0.26, 0.004)} c={P.screen} glow p={[0, 0.27, -0.173]} />
      <M g={box(0.36, 0.26, 0.004)} c="#17324f" glow p={[0, 0.27, -0.1735]} s={[0.94, 0.9, 1]} />
      {rows}
      <group ref={cursor}><M g={box(0.012, 0.02, 0.004)} c="#ffffff" glow p={[last.x, last.y, -0.176]} /></group>
      <M g={sph(0.012, 8)} c="#5dff8f" glow p={[-0.2, 0.08, -0.172]} />
    </group>
  );
}

/** Pointer handlers that make a group of meshes selectable */
function pick(onPick: () => void) {
  return {
    onClick: (e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); onPick(); },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { document.body.style.cursor = ''; },
  };
}

/** One workstation; the person's hips are at the local origin, facing +z. Without a member, it is the free desk */
function Workstation({ member, offset = 0, selected, onPick }: { member?: Member; offset?: number; selected?: boolean; onPick?: () => void }) {
  const st = useStyle();
  const layer = useContext(LabelsCtx);
  const P = st.palette;
  const d = dims(st);
  const cz = d.handZ - 0.17 + 0.37;
  const y = d.deskY;
  const extra = member?.desk?.extra;
  return (
    <group {...(onPick ? pick(onPick) : {})}>
      <Chair />
      {member && <Person look={member.look} offset={offset} />}
      <Desk cz={cz} />
      {member ? (
        <>
          <group position={[0, y, cz + 0.1]}><Crt lines={member.desk?.lines ?? 0} /></group>
          <M g={rbox(0.42, 0.026, 0.16, 0.01)} c={P.crt} p={[0, y + 0.013, d.handZ]} />
          <M g={box(0.38, 0.006, 0.12)} c={P.crtDark} p={[0, y + 0.028, d.handZ]} shadow={false} />
          <M g={box(0.2, 0.005, 0.2)} c={P.chair} p={[0.36, y + 0.003, d.handZ]} shadow={false} matte />
          <M g={rbox(0.06, 0.03, 0.1, 0.014)} c={P.crt} p={[0.36, y + 0.02, d.handZ]} />
          <group position={[-0.42, y, d.handZ + 0.16]}><Mug c={extra === 'tablet' ? '#ff9db0' : P.mug} /></group>
          <M g={rbox(0.19, 0.42, 0.44, st.bevel * 0.6)} c={P.crt} p={[-0.38, 0.21, cz + 0.05]} />
          <M g={sph(0.012, 8)} c="#5dff8f" glow p={[-0.38, 0.34, cz - 0.172]} />
          <M g={box(0.12, 0.012, 0.004)} c={P.crtDark} p={[-0.38, 0.28, cz - 0.171]} shadow={false} />
        </>
      ) : (
        <group position={[0.1, y, cz]} rotation={[0, 0.2, 0]}>
          <M g={rbox(0.52, 0.4, 0.44, 0.012)} c={P.cardboard} p={[0, 0.2, 0]} />
          <M g={box(0.08, 0.402, 0.442)} c="#f3d9ae" p={[0, 0.2, 0]} shadow={false} matte />
        </group>
      )}
      {extra === 'notes' && [0, 1, 2].map((i) => <M key={i} g={box(0.09, 0.004, 0.09)} c={['#ffd84a', '#ff9db0', '#8ed8ff'][i]} p={[0.62 + (i % 2) * 0.1, y + 0.003, cz - 0.05 + i * 0.11]} r={[0, i * 0.3, 0]} shadow={false} matte />)}
      {extra === 'tablet' && <M g={rbox(0.26, 0.012, 0.2, 0.008)} c="#2b3350" p={[0.66, y + 0.006, cz + 0.02]} r={[0, -0.25, 0]} />}
      {extra === 'pizza' && (
        <group position={[0.66, y, cz + 0.04]} rotation={[0, 0.3, 0]}>
          <M g={rbox(0.3, 0.035, 0.3, 0.008)} c={P.cardboard} p={[0, 0.018, 0]} />
          <M g={cyl(0.11, 0.11, 0.008, 20)} c="#f2c14e" p={[0, 0.04, 0]} shadow={false} matte />
        </group>
      )}
      {selected && <Ring r={1.06} z={0.25} />}
      {member && <Bubble y={d.headY + d.headR * 1.75} text={member.bubble} selected={selected} />}
      {!member && (
        <>
          <Ring r={1.03} z={0.25} faded />
          <Html portal={layer as React.RefObject<HTMLElement>} position={[0.1, d.deskY + 0.62, cz]} center zIndexRange={[5, 0]}><button className="recruit">+ Recruter</button></Html>
        </>
      )}
    </group>
  );
}

/** Someone on their feet, a mug in hand */
function Standing({ member, offset, selected, onPick }: { member: Member; offset: number; selected: boolean; onPick: () => void }) {
  const st = useStyle();
  const d = dims(st);
  return (
    <group {...pick(onPick)}>
      <Person look={member.look} offset={offset} pose="stand" held={<Mug c="#ff9db0" />} />
      {selected && <Ring r={0.5} />}
      <Bubble y={d.standHeadY + d.headR * 1.75} text={member.bubble} selected={selected} />
    </group>
  );
}

function Plant({ p, k = 1 }: { p: V3; k?: number }) {
  const st = useStyle();
  const P = st.palette;
  const seg = st.seg;
  return (
    <group position={p} scale={k}>
      <M g={cyl(0.2, 0.15, 0.36, seg)} c={P.pot} p={[0, 0.18, 0]} />
      <M g={cyl(0.215, 0.215, 0.05, seg)} c={P.pot} p={[0, 0.345, 0]} />
      <M g={sph(0.34, seg)} c={P.plant} p={[0, 0.68, 0]} />
      <M g={sph(0.24, seg)} c={P.plantLight} p={[0.17, 0.98, 0.05]} />
      <M g={sph(0.2, seg)} c={P.plant} p={[-0.2, 0.92, -0.04]} />
      <M g={sph(0.16, seg)} c={P.plantLight} p={[0, 1.16, 0.02]} />
    </group>
  );
}

function Cat({ p }: { p: V3 }) {
  const st = useStyle();
  const c = st.palette.cat;
  const seg = st.seg;
  const tail = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    // asleep: slow breathing, the tail flicks now and then
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.04;
    if (tail.current) tail.current.rotation.y = Math.sin(t * 2.2) * 0.25 * (t % 6 < 2 ? 1 : 0.15);
  });
  return (
    <group position={p} rotation={[0, -0.5, 0]}>
      <group ref={body}><M g={sph(1, seg, 0.22, 0.12, 0.15)} c={c} p={[0, 0.12, 0]} /></group>
      <M g={sph(0.105, seg)} c={c} p={[0.2, 0.15, 0.04]} />
      {[-1, 1].map((s) => <M key={s} g={cyl(0, 0.04, 0.075, 8)} c={c} p={[0.2, 0.26, 0.04 + s * 0.06]} />)}
      <group ref={tail} position={[-0.16, 0.05, 0.04]}><M g={cap(0.028, 0.24, 12)} c={c} p={[-0.06, 0, 0.08]} r={[Math.PI / 2, 0, 0.9]} /></group>
      <M g={sph(0.02, 8, 1, 0.8, 1)} c="#ff9fa8" p={[0.302, 0.14, 0.04]} shadow={false} />
      <M g={box(0.004, 0.006, 0.03)} c={st.palette.eye} p={[0.292, 0.175, -0.003]} shadow={false} />
      <M g={box(0.004, 0.006, 0.03)} c={st.palette.eye} p={[0.285, 0.175, 0.085]} shadow={false} />
    </group>
  );
}

function Room() {
  const st = useStyle();
  const P = st.palette;
  const { W, D, H } = ROOM;
  const b = st.bevel;
  const planks: React.ReactNode[] = [];
  for (let i = 1; i < 12; i++) planks.push(<M key={i} g={box(W, 0.002, 0.014)} c={P.floorLine} p={[0, 0.001, -D / 2 + (D * i) / 12]} shadow={false} matte />);
  // rising chart on the whiteboard, drawn in the (z, y) plane of the left wall
  const pts: Array<[number, number]> = [[-0.2, 1.15], [-0.6, 1.4], [-0.95, 1.32], [-1.3, 1.62], [-1.65, 1.8]];
  const chart = pts.slice(1).map(([z, y], i) => {
    const [z0, y0] = pts[i];
    const len = Math.hypot(z - z0, y - y0);
    return <M key={i} g={box(0.012, 0.035, len + 0.03)} c={st.ui.accent} p={[-W / 2 + 0.085, (y + y0) / 2, (z + z0) / 2]} r={[Math.atan2(y - y0, -(z - z0)) + Math.PI, 0, 0]} shadow={false} matte />;
  });
  // books on the shelf: [width, height, colour index]
  const books: Array<[number, number, number]> = [[0.05, 0.24, 0], [0.04, 0.2, 1], [0.06, 0.26, 2], [0.04, 0.22, 3], [0.05, 0.19, 4], [0.04, 0.25, 1]];
  let bz = 0.62;
  return (
    <group>
      <M g={rbox(W + 0.5, 0.5, D + 0.5, 0.08)} c={P.slab} p={[-0.1, -0.29, -0.1]} matte />
      <M g={box(W, 0.04, D)} c={P.floor} p={[0, -0.02, 0]} matte />
      {planks}
      {/* walls with a little thickness, baseboards */}
      <M g={rbox(W + 0.4, H, 0.2, b * 0.5)} c={P.wall} p={[-0.1, H / 2 - 0.04, -D / 2 - 0.1]} matte />
      <M g={rbox(0.2, H, D + 0.2, b * 0.5)} c={P.wall} p={[-W / 2 - 0.1, H / 2 - 0.04, 0]} matte />
      <M g={box(W, 0.12, 0.03)} c={P.trim} p={[0, 0.06, -D / 2 + 0.015]} matte />
      <M g={box(0.03, 0.12, D)} c={P.trim} p={[-W / 2 + 0.015, 0.06, 0]} matte />
      {/* window */}
      <group position={[1.5, 1.45, -D / 2]}>
        <M g={rbox(1.8, 1.16, 0.1, 0.02)} c="#ffffff" p={[0, 0, 0.03]} matte />
        <M g={box(1.6, 0.96, 0.02)} c={P.window} glow p={[0, 0, 0.085]} />
        <M g={box(0.06, 0.96, 0.03)} c="#ffffff" p={[0, 0, 0.09]} shadow={false} matte />
        <M g={box(1.6, 0.06, 0.03)} c="#ffffff" p={[0, 0, 0.09]} shadow={false} matte />
        <M g={rbox(1.9, 0.05, 0.2, 0.015)} c="#ffffff" p={[0, -0.6, 0.1]} matte />
      </group>
      {/* poster, clock */}
      <group position={[-1.9, 1.45, -D / 2 + 0.02]}>
        <M g={rbox(0.84, 1.1, 0.03, 0.01)} c={P.poster} matte />
        <M g={cyl(0.2, 0.2, 0.012, 28)} c="#ffcf4a" p={[0, 0.2, 0.022]} r={[Math.PI / 2, 0, 0]} shadow={false} matte />
        {[0, 1, 2].map((i) => <M key={i} g={box(0.56 - i * 0.1, 0.045, 0.012)} c={i === 2 ? '#ffffff' : '#ff8a7a'} p={[0, -0.14 - i * 0.11, 0.022]} shadow={false} matte />)}
      </group>
      <group position={[-0.4, 1.8, -D / 2 + 0.02]}>
        <M g={cyl(0.21, 0.21, 0.04, 28)} c="#ffffff" r={[Math.PI / 2, 0, 0]} />
        <M g={box(0.025, 0.13, 0.012)} c={P.eye} p={[0, 0.06, 0.028]} shadow={false} matte />
        <M g={box(0.1, 0.025, 0.012)} c={P.eye} p={[0.045, 0, 0.028]} shadow={false} matte />
      </group>
      {/* whiteboard on the left wall */}
      <M g={rbox(0.05, 1.08, 1.96, 0.015)} c={P.metal} p={[-W / 2 + 0.03, 1.48, -0.92]} />
      <M g={box(0.02, 0.96, 1.84)} c="#ffffff" p={[-W / 2 + 0.065, 1.48, -0.92]} shadow={false} matte />
      {chart}
      {[0, 1, 2, 3].map((i) => <M key={i} g={box(0.012, 0.15, 0.15)} c={['#ffd84a', '#ff9db0', '#8ed8ff', '#a6e36e'][i]} p={[-W / 2 + 0.085, 1.78 - Math.floor(i / 2) * 0.2, -0.09 + (i % 2) * 0.2]} shadow={false} matte />)}
      {/* shelf with books above the desk on the left wall */}
      <group position={[-W / 2, 1.42, 0]}>
        <M g={rbox(0.26, 0.04, 1.2, 0.012)} c={P.wood} p={[0.13, 0, 1.1]} />
        {[0.62, 1.58].map((z) => <M key={z} g={rbox(0.2, 0.14, 0.03, 0.008)} c={P.woodDark} p={[0.1, -0.08, z]} />)}
        {books.map(([w, h, ci], i) => {
          const z = bz + w / 2;
          bz += w + 0.006;
          return <M key={i} g={rbox(0.17, h, w, 0.008)} c={P.books[ci]} p={[0.12, 0.02 + h / 2, z]} r={[i === 5 ? 0.22 : 0, 0, 0]} />;
        })}
        <M g={cyl(0.06, 0.05, 0.1, 16)} c={P.pot} p={[0.13, 0.07, 1.5]} />
        <M g={sph(0.09, 16)} c={P.plantLight} p={[0.13, 0.18, 1.5]} />
        <M g={rbox(0.14, 0.1, 0.2, 0.02)} c={P.metal} p={[0.13, 0.07, 1.22]} />
      </group>
    </group>
  );
}

function Props() {
  const st = useStyle();
  const P = st.palette;
  const { W, D } = ROOM;
  const b = st.bevel;
  return (
    <group>
      {/* rug and the cat */}
      <M g={box(2.1, 0.012, 1.5)} c={P.rugEdge} p={[-0.15, 0.006, 0.75]} shadow={false} matte />
      <M g={box(1.9, 0.016, 1.3)} c={P.rug} p={[-0.15, 0.008, 0.75]} shadow={false} matte />
      <Cat p={[0.2, 0.016, 0.85]} />
      {/* coffee table by the right edge */}
      <group position={[W / 2 - 0.4, 0, 0.3]} rotation={[0, -Math.PI / 2, 0]}>
        <M g={rbox(1.0, 0.05, 0.5, b * 0.4)} c={P.wood} p={[0, 0.62, 0]} />
        {[[-0.42, -0.18], [0.42, -0.18], [-0.42, 0.18], [0.42, 0.18]].map(([x, z]) => <M key={`${x}|${z}`} g={cyl(0.028, 0.028, 0.6, 10)} c={P.woodDark} p={[x, 0.3, z]} />)}
        <M g={rbox(0.26, 0.34, 0.26, b * 0.6)} c={P.chair} p={[-0.22, 0.815, 0]} />
        <M g={cyl(0.07, 0.06, 0.12, 16)} c="#3a2418" p={[-0.22, 0.74, 0.11]} shadow={false} />
        <M g={sph(0.014, 8)} c="#ff5a4f" glow p={[-0.3, 0.94, 0.133]} />
        <group position={[0.14, 0.645, 0.06]}><Mug c={P.mug} /></group>
        <M g={rbox(0.16, 0.1, 0.12, 0.015)} c="#ffffff" p={[0.33, 0.695, -0.08]} />
      </group>
      {/* server tower */}
      <group position={[W / 2 - 0.5, 0, -D / 2 + 0.45]}>
        <M g={rbox(0.38, 1.05, 0.55, b * 0.7)} c={P.crt} p={[0, 0.525, 0]} />
        {[0, 1, 2, 3].map((i) => <M key={i} g={box(0.26, 0.022, 0.004)} c={P.crtDark} p={[0, 0.42 - i * 0.07, 0.277]} shadow={false} />)}
        <M g={box(0.26, 0.06, 0.004)} c={P.crtDark} p={[0, 0.86, 0.277]} shadow={false} />
        <M g={sph(0.014, 8)} c="#5dff8f" glow p={[-0.1, 0.72, 0.278]} />
        <M g={sph(0.014, 8)} c="#ffb23f" glow p={[-0.04, 0.72, 0.278]} />
      </group>
      {/* floor lamp in the back corner */}
      <group position={[-W / 2 + 0.45, 0, -D / 2 + 0.45]}>
        <M g={cyl(0.16, 0.18, 0.03, 20)} c={P.metal} p={[0, 0.015, 0]} />
        <M g={cyl(0.014, 0.014, 1.5, 8)} c={P.metal} p={[0, 0.76, 0]} />
        <M g={cyl(0.12, 0.2, 0.26, 20)} c="#fff0c4" glow p={[0, 1.6, 0]} />
      </group>
      {/* cardboard boxes, plants */}
      <group position={[-0.4, 0, -D / 2 + 0.42]} rotation={[0, 0.2, 0]}>
        <M g={rbox(0.55, 0.42, 0.5, 0.012)} c={P.cardboard} p={[0, 0.21, 0]} />
        <M g={box(0.09, 0.422, 0.502)} c="#f3d9ae" p={[0, 0.21, 0]} shadow={false} matte />
        <M g={rbox(0.36, 0.28, 0.34, 0.012)} c={P.cardboard} p={[0.04, 0.56, 0.02]} r={[0, 0.5, 0]} />
      </group>
      <Plant p={[-W / 2 + 0.45, 0, D / 2 - 0.42]} />
      <Plant p={[W / 2 - 0.38, 0, -1.3]} k={0.8} />
    </group>
  );
}

export function Office({ selected, onSelect }: { selected: PersonId | null; onSelect: (id: PersonId) => void }) {
  return (
    <group>
      <Room />
      <Props />
      {TEAM.map((m, i) => (
        <group key={m.id} position={[m.x, 0, m.z]} rotation={[0, m.yaw, 0]}>
          {m.pose === 'sit'
            ? <Workstation member={m} offset={i * 1.6} selected={selected === m.id} onPick={() => onSelect(m.id)} />
            : <Standing member={m} offset={i * 1.6} selected={selected === m.id} onPick={() => onSelect(m.id)} />}
        </group>
      ))}
      <group position={[FREE_SEAT.x, 0, FREE_SEAT.z]} rotation={[0, FREE_SEAT.yaw, 0]}><Workstation /></group>
    </group>
  );
}
