// Local test page of the 3D office (scene.html), without the shell: starts a game with store.newGame, puts fake people,
// a product and candidates directly into the state, and shows the scene with buttons to change office, hour and panels.
// URL parameters (for screenshots): office=garage|small-office|floor, hour=8..19, we=1 (weekend), inset=right|bottom,
// sel=<person id>, ui=0 (hide the controls), play=1.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Candidate, GameState, Look, Person, Product, Task } from '../engine/core/types';
import { dateToDay, formatDay, formatHour } from '../engine/core/util';
import { DATA } from '../engine/data';
import { store, useStore } from '../game/store';
import OfficeScene from './OfficeScene';

const SKIN = ['#f6cfae', '#f9d9c0', '#c48a5c', '#e3b08a', '#8d5a3b', '#f1c7a1', '#a8714a'];
const HAIR = ['#5a3a22', '#c8472b', '#231a17', '#2d2233', '#e3c16f', '#7a4b2a', '#3b2a4a'];
const KIND: Look['hairKind'][] = ['short', 'long', 'beard', 'bun', 'short', 'long'];
const OUTFIT: Look['outfit'][] = ['hoodie', 'tee', 'shirt'];
const TOP = ['#3f6fe0', '#2fa67f', '#e8872e', '#f2a7c0', '#8e7be8', '#e8667a', '#ffcf4a', '#58b873', '#5b4fa0'];
const PANTS = ['#3b4566', '#4a3f6b', '#3d3a4a', '#33405e', '#5a4636'];
const SHOES = ['#e8667a', '#ffcf4a', '#3f6fe0', '#8e7be8', '#ffffff', '#2fa67f'];
const NAMES = ['Léa Marchand', 'Karim Benali', 'Hugo Petit', 'Camille Durand', 'Thomas Lefèvre', 'Sarah Garcia', 'Julien Bernard', 'Nadia Haddad', 'Maxime Fontaine', 'Chloé Roux', 'Mehdi Nguyen', 'Emma Girard', 'Lucas Mercier', 'Yasmine Blanc', 'Antoine Chevalier', 'Manon Diallo', 'Romain Lambert', 'Sofia Rousseau', 'Nicolas Moreau', 'Inès Morel', 'Paul Leroy', 'Alice Faure', 'Bruno Colin', 'Zoé Masson'];
const TASKS: Array<Task | null> = [
  { kind: 'feature', productId: 'p1', featureId: 'search' },
  { kind: 'bugs', productId: 'p1' },
  null,
  { kind: 'rest' },
  { kind: 'sales' },
  { kind: 'feature', productId: 'p1', featureId: 'photos' },
  { kind: 'training', techId: 'php4' },
  { kind: 'support', productId: 'p1' },
  { kind: 'debt', productId: 'p1' },
  { kind: 'recruiting' },
];

const look = (i: number): Look => ({
  skin: SKIN[(i * 3) % SKIN.length], hair: HAIR[(i * 5 + 1) % HAIR.length], hairKind: KIND[i % KIND.length], outfit: OUTFIT[(i * 2) % OUTFIT.length],
  top: TOP[(i * 4 + 1) % TOP.length], pants: PANTS[i % PANTS.length], shoes: SHOES[(i * 7) % SHOES.length], glasses: i % 4 === 2,
});

function person(i: number, desk: number, day: number): Person {
  return {
    id: `demo-${i}`, name: NAMES[i % NAMES.length], role: i % 3 === 0 ? 'designer' : 'developer', seniority: 'confirmed', founder: false, look: look(i),
    skills: { dev: 5, design: 3, sales: 2, management: 1 }, tech: { php4: 4 }, traits: [], salary: 2300,
    // a few tired or unhappy people to show it
    energy: i % 5 === 1 ? 18 : 70, morale: i % 6 === 4 ? 28 : i % 3 === 2 ? 55 : 84,
    task: TASKS[i % TASKS.length], desk, hiredDay: day - 30,
  };
}

function candidate(i: number, day: number): Candidate {
  const skills = { dev: 3, design: 5, sales: 2, management: 1 };
  return {
    id: `cand-${i}`, name: ['Inès Morel', 'Paul Leroy', 'Alice Faure', 'Bruno Colin'][i % 4], role: 'designer', seniority: 'junior', look: look(i + 11),
    skills, shown: skills, tech: {}, traits: [], ask: 2100, availableDay: day + 7, expiresDay: day + 20, jobId: null, interviewed: false, interviewDay: day,
  };
}

const PRODUCT: Product = {
  id: 'p1', name: 'Petitsprix', typeId: 'classifieds', stage: 'building', createdDay: 0, launchDay: null,
  stack: { lang: 'php4', db: 'mysql', hosting: 'shared-hosting' },
  features: [
    { id: 'listings', status: 'building', mode: 'careful', total: { dev: 160, design: 40 }, done: { dev: 70, design: 18 } },
    { id: 'search', status: 'building', mode: 'careful', total: { dev: 120, design: 30 }, done: { dev: 40, design: 12 } },
    { id: 'photos', status: 'planned', mode: 'fast', total: { dev: 70, design: 30 }, done: {} },
  ],
  quality: 60, bugs: 7, debt: 12, users: 0, revenueModel: 'ads', price: 2, marketing: 0, servers: 0, load: 0, monthRevenue: 0, history: [],
};

/** how many people and candidates each office shows in the demo */
const CROWD: Record<string, [number, number]> = { garage: [3, 1], 'small-office': [6, 2], floor: [18, 3] };

function stage(g: GameState, office: string, hour: number, weekend: boolean) {
  const day = weekend ? dateToDay(2000, 5, 27) : dateToDay(2000, 5, 22);
  g.clock.day = day;
  g.clock.hour = hour;
  g.company.office = office;
  const [n, c] = CROWD[office] ?? [3, 1];
  const founder = g.people.find((p) => p.founder)!;
  founder.task = { kind: 'feature', productId: 'p1', featureId: 'listings' };
  founder.desk = 0;
  founder.energy = 58;
  g.people = [founder, ...Array.from({ length: n - 1 }, (_, i) => person(i, i + 1, day))];
  g.candidates = Array.from({ length: c }, (_, i) => candidate(i, day));
  g.products = [PRODUCT];
}

const q = new URLSearchParams(location.search);

function Demo() {
  const ui = useStore();
  const [office, setOffice] = useState(q.get('office') ?? 'garage');
  const [hour, setHour] = useState(Number(q.get('hour') ?? 14));
  const [weekend, setWeekend] = useState(q.get('we') === '1');
  const [inset, setInset] = useState(q.get('inset') ?? 'none');
  const [log, setLog] = useState('');
  const showUi = q.get('ui') !== '0';

  useEffect(() => {
    const g = store.get().game;
    if (!g) return;
    stage(g, office, hour, weekend);
    store.select(store.get().selected);
  }, [office, hour, weekend]);

  const g = ui.game;
  if (!g) return null;
  const wide = window.innerWidth > 820;
  const ins = inset === 'right' ? { right: wide ? 360 : 0, bottom: wide ? 0 : 300 } : inset === 'bottom' ? { right: 0, bottom: 300 } : { right: 0, bottom: 0 };
  const btn = (on: boolean): React.CSSProperties => ({ minHeight: 34, padding: '0 10px', borderRadius: 10, border: 0, fontWeight: 800, background: on ? '#6247d9' : '#fffbf5', color: on ? '#fff' : '#33284a', boxShadow: '0 2px 8px rgba(40,30,70,.15)', cursor: 'pointer' });
  return (
    <>
      <OfficeScene
        selected={ui.selected}
        onSelect={(id) => { store.select(id); setLog(id ? `sélection : ${id}` : 'sélection : aucune'); }}
        inset={ins}
        onRecruit={(d) => setLog(`recruter au poste ${d}`)}
        onCandidate={(id) => { store.select(id); setLog(`candidat : ${id}`); }}
      />
      {(ins.right > 0 || ins.bottom > 0) && (
        <div style={{ position: 'absolute', right: 0, bottom: 0, top: ins.right ? 0 : 'auto', left: ins.bottom ? 0 : 'auto', width: ins.right || undefined, height: ins.bottom || undefined, background: 'rgba(255,251,245,.92)', boxShadow: '0 0 24px rgba(40,30,70,.2)', display: 'grid', placeItems: 'center', font: '800 14px Nunito, system-ui', color: '#6b5f80' }}>
          panneau simulé
        </div>
      )}
      {showUi && (
        <div style={{ position: 'absolute', top: 8, left: 8, right: 8, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center', font: '700 13px Nunito, system-ui', color: '#33284a', pointerEvents: 'none' }}>
          <span style={{ ...btn(false), display: 'inline-flex', alignItems: 'center', pointerEvents: 'auto' }}>{formatDay(g.clock.day)} · {formatHour(g.clock.hour)}</span>
          {DATA.offices.map((o) => <button key={o.id} style={{ ...btn(office === o.id), pointerEvents: 'auto' }} onClick={() => setOffice(o.id)}>{o.name}</button>)}
          {[8, 11, 15, 18, 19].map((h) => <button key={h} style={{ ...btn(hour === h), pointerEvents: 'auto' }} onClick={() => setHour(h)}>{h} h</button>)}
          <button style={{ ...btn(weekend), pointerEvents: 'auto' }} onClick={() => setWeekend(!weekend)}>Week-end</button>
          {['none', 'right', 'bottom'].map((i) => <button key={i} style={{ ...btn(inset === i), pointerEvents: 'auto' }} onClick={() => setInset(i)}>{i === 'none' ? 'Sans panneau' : i === 'right' ? 'Panneau' : 'Fiche en bas'}</button>)}
          {log && <span style={{ ...btn(false), display: 'inline-flex', alignItems: 'center' }}>{log}</span>}
        </div>
      )}
    </>
  );
}

store.newGame({
  founderName: 'Toi', companyName: 'Kelvia', seed: 7,
  look: { skin: '#f6cfae', hair: '#5a3a22', hairKind: 'short', outfit: 'hoodie', top: '#3f6fe0', pants: '#3b4566', shoes: '#e8667a' },
  skills: { dev: 6, design: 3, sales: 4, management: 2 }, country: 'fr', region: 'ara', difficulty: 'normal', investment: 25000,
});
if (q.get('sel')) store.select(q.get('sel'));

createRoot(document.getElementById('root')!).render(<StrictMode><Demo /></StrictMode>);
