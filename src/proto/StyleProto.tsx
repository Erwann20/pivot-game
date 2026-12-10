// Prototype of the main game screen (style.html): the garage office in the "Figurine douce" look, with the time bar,
// the navigation and the card of the selected person. Only the selection and the camera are wired.
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LabelsCtx, StyleCtx, useStyle } from './kit';
import { Office } from './Office';
import { dims } from './Person';
import { STYLE } from './styles';
import { TEAM, type Member, type PersonId } from './team';
import './proto.css';

type OrbitImpl = { target: THREE.Vector3; update(): void };

function Background() {
  const st = useStyle();
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = 4; c.height = 256;
    const x = c.getContext('2d')!;
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, st.palette.bgTop);
    g.addColorStop(1, st.palette.bgBottom);
    x.fillStyle = g; x.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    scene.background = t;
    // soft studio reflections, generated locally (no file to download)
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environment = env;
    scene.environmentIntensity = st.env;
    return () => { t.dispose(); env.dispose(); scene.environment = null; scene.background = null; };
  }, [st, scene, gl]);
  return null;
}

function Lights() {
  const st = useStyle();
  return (
    <>
      <hemisphereLight args={[st.skyColor, st.groundColor, st.ambient]} />
      {/* fill light from the open side, so the wall and faces turned away from the sun do not go grey */}
      <directionalLight position={[8, 4, 1]} intensity={st.sun * 0.36} color={st.skyColor} />
      <directionalLight position={[-3, 12, 8]} intensity={st.sun} color={st.sunColor} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={4}
        shadow-camera-left={-8} shadow-camera-right={8} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-camera-near={1} shadow-camera-far={34} />
    </>
  );
}

/** Development only: lets a test page read the renderer state */
function DevHandle() {
  const get = useThree((s) => s.get);
  useEffect(() => { if (import.meta.env.DEV) (window as unknown as { __three?: unknown }).__three = get; }, [get]);
  return null;
}

type View = 'game' | 'desk' | 'face';
function viewOf(view: View, m: Member): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const d = dims(STYLE);
  if (view === 'game') return { pos: new THREE.Vector3(7.9, 7.5, 8.9), target: new THREE.Vector3(0, 0.5, -0.1) };
  const headY = m.pose === 'sit' ? d.headY : d.standHeadY;
  if (view === 'desk') return { pos: new THREE.Vector3(m.x + 3.2, headY + 1.75, m.z + 3.6), target: new THREE.Vector3(m.x + 0.1, headY - 0.33, m.z + 0.15) };
  const a = m.yaw + m.faceAngle;
  return { pos: new THREE.Vector3(m.x + Math.sin(a) * 2.1, headY + 0.52, m.z + Math.cos(a) * 2.1), target: new THREE.Vector3(m.x, headY - 0.06, m.z) };
}

function CameraRig({ view, member, controls }: { view: View; member: Member; controls: React.RefObject<OrbitImpl | null> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const first = useRef(true);
  useEffect(() => {
    const v = viewOf(view, member);
    // upright phones and tablets: step back so the whole room stays in frame
    const back = size.width < size.height && view === 'game' ? Math.min(2.1, 0.62 * (size.height / size.width) + 0.72) : 1;
    v.pos.sub(v.target).multiplyScalar(back).add(v.target);
    goal.current = v;
  }, [view, member, size.width, size.height]);
  useFrame((_s, dt) => {
    const g = goal.current;
    const c = controls.current;
    if (!g || !c) return;
    // glide there whatever the frame rate, then hand the camera back to the player
    const k = first.current ? 1 : 1 - Math.exp(-Math.min(dt, 0.25) * 6);
    first.current = false;
    camera.position.lerp(g.pos, k);
    c.target.lerp(g.target, k);
    c.update();
    if (camera.position.distanceTo(g.pos) < 0.02 && c.target.distanceTo(g.target) < 0.02) goal.current = null;
  });
  return null;
}

/** Slides the picture so the room sits in the area left free by the rail and by the card of the selected person */
function ViewShift({ card }: { card: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const cur = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  useFrame((_s, dt) => {
    const wide = size.width > 820;
    const gx = wide ? ((card ? 332 : 0) - 94) / 2 : 0;
    const gy = !wide && card ? 90 : 0;
    const c = cur.current ?? { x: gx, y: gy, w: 0, h: 0 };
    const k = 1 - Math.exp(-Math.min(dt, 0.25) * 8);
    const x = Math.abs(gx - c.x) < 0.5 ? gx : c.x + (gx - c.x) * k;
    const y = Math.abs(gy - c.y) < 0.5 ? gy : c.y + (gy - c.y) * k;
    if (x === c.x && y === c.y && c.w === size.width && c.h === size.height) return;
    cur.current = { x, y, w: size.width, h: size.height };
    camera.setViewOffset(size.width, size.height, x, y, size.width, size.height);
  });
  return null;
}

const ICONS: Record<string, string> = {
  bureau: 'M3 10.5 12 4l9 6.5V20H3z M9.5 20v-5.5h5V20',
  produits: 'M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z M3.5 7.5 12 11.5l8.5-4 M12 11.5v9',
  techno: 'M13 2.5 4.5 13.5h6.5l-1 8 8.5-11.5H12z',
  equipe: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6 M16 4.6a3.5 3.5 0 0 1 0 6.3 M18 14.3c2.1.8 3.5 2.8 3.5 5.7',
  marche: 'M4.5 20V11 M10 20V4.5 M15.5 20v-6.5 M21 20H3',
  finances: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M15.2 9.2a4 4 0 1 0 0 5.6 M7.5 11h5 M7.5 13.3h5',
  moi: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 20.5c0-4.2 3.6-6.5 8-6.5s8 2.3 8 6.5',
  plus: 'M5 12h.01 M12 12h.01 M19 12h.01',
  cloche: 'M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z M10 20.5a2 2 0 0 0 4 0',
};
function Icon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={name === 'plus' ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[name]} /></svg>;
}

/** Sections of the game; `phone` = kept in the bottom bar of a phone, the others go under "Plus" */
const TABS: Array<{ id: string; label: string; phone: boolean }> = [
  { id: 'bureau', label: 'Bureau', phone: true },
  { id: 'produits', label: 'Produits', phone: true },
  { id: 'techno', label: 'Technos', phone: false },
  { id: 'equipe', label: 'Équipe', phone: true },
  { id: 'marche', label: 'Marché', phone: false },
  { id: 'finances', label: 'Finances', phone: true },
  { id: 'moi', label: 'Moi', phone: false },
  { id: 'plus', label: 'Plus', phone: true },
];

function Gauge({ label, value }: { label: string; value: number }) {
  return (
    <div className="gauge">
      <span>{label}</span>
      <div className="bar"><i style={{ width: `${value}%` }} /></div>
      <b>{value}</b>
    </div>
  );
}

function Card({ m, onClose }: { m: Member; onClose: () => void }) {
  return (
    <aside className="card">
      <div className="card-head">
        <span className="card-av" style={{ background: m.look.top }}>{m.name[0]}</span>
        <div className="card-who"><b>{m.name}</b><span>{m.role}</span></div>
        <button className="card-x" aria-label="Fermer la fiche" onClick={onClose}>✕</button>
      </div>
      <div className="card-task">
        <span>{m.taskTitle}</span>
        <b>{m.task}{m.progress !== undefined && <em>{m.progress} %</em>}</b>
        {m.progress !== undefined && <div className="bar"><i style={{ width: `${m.progress}%` }} /></div>}
        <small>{m.taskNote}</small>
      </div>
      <div className="card-more">
        {m.energy !== undefined && <Gauge label="Énergie" value={m.energy} />}
        {m.morale !== undefined && <Gauge label="Moral" value={m.morale} />}
        <ul className="card-skills">
          {m.skills.map(([name, level]) => (
            <li key={name}>{name}<span className="dots" aria-label={`niveau ${level} sur 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= level ? 'on' : ''} />)}</span></li>
          ))}
        </ul>
        <div className="card-pay">{m.pay}</div>
      </div>
      <div className="card-actions">
        <button className="on">{m.actions[0]}</button>
        <button>{m.actions[1]}</button>
      </div>
    </aside>
  );
}

function App() {
  const q = new URLSearchParams(location.search);
  const st = STYLE;
  const p0 = q.get('p');
  const [sel, setSel] = useState<PersonId | null>(p0 === 'aucun' ? null : (TEAM.find((m) => m.id === p0)?.id ?? 'lea'));
  const v0 = q.get('v') as View;
  const [view, setView] = useState<View>(v0 === 'desk' || v0 === 'face' ? v0 : 'game');
  const labels = useRef<HTMLDivElement>(null);
  const controls = useRef<OrbitImpl | null>(null);
  const member = TEAM.find((m) => m.id === sel);
  // the close-up views follow the last person selected
  const [focus, setFocus] = useState<Member>(member ?? TEAM[1]);
  useEffect(() => { if (member) setFocus(member); }, [member]);
  useEffect(() => { const u = new URL(location.href); u.searchParams.set('p', sel ?? 'aucun'); u.searchParams.set('v', view); history.replaceState(null, '', u); }, [sel, view]);
  const css = { '--ink': st.ui.ink, '--card': st.ui.card, '--accent': st.ui.accent, '--accent-ink': st.ui.accentInk, '--soft': st.ui.soft } as React.CSSProperties;
  return (
    <div className="proto" style={css}>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 30, position: [7.9, 7.5, 8.9], near: 0.3, far: 120 }}
        gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }} onPointerMissed={() => setSel(null)}>
        <StyleCtx.Provider value={st}>
          <LabelsCtx.Provider value={labels}>
            <Background />
            <DevHandle />
            <Lights />
            <Office selected={sel} onSelect={setSel} />
            <OrbitControls ref={controls as never} makeDefault enablePan={false} minDistance={1.6} maxDistance={34} maxPolarAngle={1.42} />
            <CameraRig view={view} member={focus} controls={controls} />
            <ViewShift card={!!member} />
          </LabelsCtx.Provider>
        </StyleCtx.Provider>
      </Canvas>
      <div ref={labels} className="labels" />
      <header className="hud">
        <div className="hud-date">
          <b>Lun. 22 mai 2000</b>
          <span>Jour 142 · 14 h 30</span>
        </div>
        <div className="hud-speed">
          <button aria-label="Pause">❙❙</button>
          <button className="on" aria-label="Vitesse normale">×1</button>
          <button className="extra" aria-label="Vitesse double">×2</button>
          <button className="extra" aria-label="Vitesse triple">×3</button>
        </div>
        <div className="hud-money">
          <span>Trésorerie <b>18 400 €</b></span>
          <span>Runway <b>7 mois</b></span>
          <span>Fortune <b>31 200 €</b></span>
        </div>
        <button className="hud-bell" aria-label="3 notifications"><Icon name="cloche" /><i>3</i></button>
      </header>
      <div className="cam" role="group" aria-label="Caméra">
        <button className={view === 'game' ? 'on' : ''} onClick={() => setView('game')}>Bureau</button>
        <button className={view === 'desk' ? 'on' : ''} onClick={() => setView('desk')}>Poste</button>
        <button className={view === 'face' ? 'on' : ''} onClick={() => setView('face')}>Visage</button>
      </div>
      <nav className="nav" aria-label="Sections">
        {TABS.map((t) => (
          <button key={t.id} className={`${t.id === 'bureau' ? 'on' : ''} ${t.id === 'plus' ? 'phone-only' : t.phone ? '' : 'wide-only'}`}>
            <Icon name={t.id} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
      {member && <Card m={member} onClose={() => setSel(null)} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
