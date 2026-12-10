// Furniture and props of the offices, drawn into a Builder (ported from src/proto/Office.tsx and extended for the two
// bigger offices). Each function draws in the current frame of the builder.
import { Builder, box, cyl, LAMP, rbox, sph, WINDOW, type V3 } from './geo';
import { mug } from './figureGeo';
import { D, DESK_Z, P, STYLE } from './style';

const B = STYLE.bevel;

export function chair(b: Builder, c = P.chair) {
  b.add(cyl(0.24, 0.26, 0.035, 18), P.metal, { p: [0, 0.018, 0] });
  b.add(cyl(0.03, 0.03, Math.max(0.02, D.seatY - 0.09), 8), P.metal, { p: [0, (D.seatY - 0.09) / 2 + 0.03, 0] });
  b.add(rbox(0.46, 0.075, 0.44, B), c, { p: [0, D.seatY - 0.0375, 0] });
  b.add(rbox(0.05, 0.3, 0.05, 0.02), P.metal, { p: [0, D.seatY + 0.1, -0.24] });
  b.add(rbox(0.44, 0.4, 0.07, B), c, { p: [0, D.seatY + 0.36, -0.25] });
}

export function desk(b: Builder, cz: number, wood = P.wood, dark = P.woodDark) {
  const W = 1.5, Dp = 0.74, T = 0.045;
  const legH = D.deskY - T;
  b.group([0.18, 0, cz], undefined, () => {
    b.add(rbox(W, T, Dp, B * 0.4), wood, { p: [0, D.deskY - T / 2, 0] });
    b.add(rbox(0.05, legH, Dp - 0.08, 0.012), dark, { p: [-W / 2 + 0.06, legH / 2, 0] });
    b.add(rbox(0.38, legH * 0.86, Dp - 0.1, 0.012), dark, { p: [W / 2 - 0.23, legH - legH * 0.43, 0] });
    for (const f of [0.32, 0.64]) b.add(box(0.2, 0.018, 0.012), wood, { p: [W / 2 - 0.23, legH * f, -(Dp - 0.1) / 2 - 0.006] });
    b.add(rbox(W - 0.5, legH * 0.5, 0.03, 0.01), dark, { p: [-0.2, legH * 0.72, Dp / 2 - 0.08] });
  });
}

/** body of a CRT monitor; the screen faces -z (towards the person) */
function crtBody(b: Builder) {
  b.add(cyl(0.11, 0.14, 0.05, 18), P.crtDark, { p: [0, 0.025, 0] });
  b.add(rbox(0.5, 0.42, 0.16, B), P.crt, { p: [0, 0.26, -0.09] });
  b.add(rbox(0.38, 0.32, 0.26, B), P.crtDark, { p: [0, 0.25, 0.1] });
  b.add(rbox(0.4, 0.3, 0.012, 0.02), '#1c2a44', { glow: true, p: [0, 0.27, -0.168] });
}

/** the lit screen of a CRT (lines of code) or a dark one when nobody is there */
export function crtScreen(b: Builder, lines: number, on: boolean) {
  if (!on) {
    b.add(box(0.36, 0.26, 0.004), P.screenOff, { p: [0, 0.27, -0.173] });
    return;
  }
  b.add(box(0.36, 0.26, 0.004), P.screen, { glow: true, p: [0, 0.27, -0.173] });
  b.add(box(0.36, 0.26, 0.004), '#17324f', { glow: true, p: [0, 0.27, -0.1735], s: [0.94, 0.9, 1] });
  for (let i = 0; i < 7; i++) {
    const w = 0.06 + ((i * 37 + lines * 13) % 17) / 100;
    const indent = ((i + lines) % 3) * 0.03;
    b.add(box(w, 0.016, 0.004), P.code[(i + lines) % P.code.length], { glow: true, p: [0.14 - indent - w / 2, 0.36 - i * 0.034, -0.176] });
  }
  b.add(sph(0.012, 6), '#5dff8f', { glow: true, p: [-0.2, 0.08, -0.172] });
}

export function carton(b: Builder, p: V3, ry: number, w = 0.52, h = 0.4, dd = 0.44) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(w, h, dd, 0.012), P.cardboard, { p: [0, h / 2, 0] });
    b.add(box(0.08, h + 0.002, dd + 0.002), P.cardboardTape, { p: [0, h / 2, 0], matte: true });
  });
}

export type Extra = 'notes' | 'tablet' | 'pizza' | 'plant' | 'none';

/** a workstation in the frame of the seated person (hips at the origin, facing +z). Free desks carry a carton. */
export function workstation(b: Builder, occupied: boolean, extra: Extra, mugColor = P.mug) {
  const cz = DESK_Z;
  const y = D.deskY;
  chair(b);
  desk(b, cz);
  if (!occupied) {
    carton(b, [0.1, y, cz], 0.2);
    return;
  }
  b.group([0, y, cz + 0.1], undefined, () => crtBody(b));
  b.add(rbox(0.42, 0.026, 0.16, 0.01), P.crt, { p: [0, y + 0.013, D.handZ] });
  b.add(box(0.38, 0.006, 0.12), P.crtDark, { p: [0, y + 0.028, D.handZ] });
  b.add(box(0.2, 0.005, 0.2), P.chair, { p: [0.36, y + 0.003, D.handZ], matte: true });
  b.add(rbox(0.06, 0.03, 0.1, 0.014), P.crt, { p: [0.36, y + 0.02, D.handZ] });
  b.group([-0.42, y, D.handZ + 0.16], undefined, () => mug(b, mugColor));
  // tower under the desk
  b.add(rbox(0.19, 0.42, 0.44, B * 0.6), P.crt, { p: [-0.38, 0.21, cz + 0.05] });
  b.add(sph(0.012, 6), '#5dff8f', { glow: true, p: [-0.38, 0.34, cz - 0.172] });
  b.add(box(0.12, 0.012, 0.004), P.crtDark, { p: [-0.38, 0.28, cz - 0.171] });
  if (extra === 'notes') [0, 1, 2].forEach((i) => b.add(box(0.09, 0.004, 0.09), ['#ffd84a', '#ff9db0', '#8ed8ff'][i], { p: [0.62 + (i % 2) * 0.1, y + 0.003, cz - 0.05 + i * 0.11], r: [0, i * 0.3, 0], matte: true }));
  if (extra === 'tablet') b.add(rbox(0.26, 0.012, 0.2, 0.008), '#2b3350', { p: [0.66, y + 0.006, cz + 0.02], r: [0, -0.25, 0] });
  if (extra === 'pizza') {
    b.group([0.66, y, cz + 0.04], [0, 0.3, 0], () => {
      b.add(rbox(0.3, 0.035, 0.3, 0.008), P.cardboard, { p: [0, 0.018, 0] });
      b.add(cyl(0.11, 0.11, 0.008, 18), '#f2c14e', { p: [0, 0.04, 0], matte: true });
    });
  }
  if (extra === 'plant') {
    b.group([0.7, y, cz + 0.1], undefined, () => {
      b.add(cyl(0.06, 0.05, 0.1, 12), P.pot, { p: [0, 0.05, 0] });
      b.add(sph(0.09, 12), P.plantLight, { p: [0, 0.16, 0] });
    });
  }
}

/** screen of a workstation, in the same frame as workstation() */
export function workstationScreen(b: Builder, lines: number, on: boolean) {
  b.group([0, D.deskY, DESK_Z + 0.1], undefined, () => crtScreen(b, lines, on));
}

export function plant(b: Builder, p: V3, k = 1) {
  b.group(p, undefined, () => {
    b.add(cyl(0.2, 0.15, 0.36, 18), P.pot, { p: [0, 0.18, 0] });
    b.add(cyl(0.215, 0.215, 0.05, 18), P.pot, { p: [0, 0.345, 0] });
    b.add(sph(0.34, 16), P.plant, { p: [0, 0.68, 0] });
    b.add(sph(0.24, 16), P.plantLight, { p: [0.17, 0.98, 0.05] });
    b.add(sph(0.2, 16), P.plant, { p: [-0.2, 0.92, -0.04] });
    b.add(sph(0.16, 14), P.plantLight, { p: [0, 1.16, 0.02] });
  }, k);
}

/** tall slim plant (big offices) */
export function tallPlant(b: Builder, p: V3, k = 1) {
  b.group(p, undefined, () => {
    b.add(rbox(0.4, 0.42, 0.4, 0.05), '#f4efe6', { p: [0, 0.21, 0] });
    b.add(cyl(0.025, 0.03, 0.9, 6), P.woodDark, { p: [0, 0.8, 0] });
    b.add(sph(0.3, 14, 1, 1.25, 1), P.plant, { p: [0, 1.35, 0] });
    b.add(sph(0.22, 14), P.plantLight, { p: [0.16, 1.15, 0.08] });
    b.add(sph(0.2, 14), P.plantLight, { p: [-0.12, 1.62, -0.05] });
  }, k);
}

export function floorLamp(b: Builder, p: V3) {
  b.group(p, undefined, () => {
    b.add(cyl(0.16, 0.18, 0.03, 18), P.metal, { p: [0, 0.015, 0] });
    b.add(cyl(0.014, 0.014, 1.5, 6), P.metal, { p: [0, 0.76, 0] });
    b.add(cyl(0.12, 0.2, 0.26, 18), '#fff0c4', { slot: LAMP, p: [0, 1.6, 0] });
  });
}

export function serverTower(b: Builder, p: V3, ry = 0) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(0.38, 1.05, 0.55, B * 0.7), P.crt, { p: [0, 0.525, 0] });
    for (let i = 0; i < 4; i++) b.add(box(0.26, 0.022, 0.004), P.crtDark, { p: [0, 0.42 - i * 0.07, 0.277] });
    b.add(box(0.26, 0.06, 0.004), P.crtDark, { p: [0, 0.86, 0.277] });
    b.add(sph(0.014, 6), '#5dff8f', { glow: true, p: [-0.1, 0.72, 0.278] });
    b.add(sph(0.014, 6), '#ffb23f', { glow: true, p: [-0.04, 0.72, 0.278] });
  });
}

/** server rack with blinking-looking lights (big offices) */
export function rack(b: Builder, p: V3, ry = 0) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(0.62, 1.9, 0.7, 0.03), '#6e6890', { p: [0, 0.95, 0] });
    for (let i = 0; i < 8; i++) {
      b.add(box(0.52, 0.16, 0.01), '#837ca6', { p: [0, 0.3 + i * 0.2, 0.352] });
      b.add(sph(0.012, 6), i % 3 ? '#5dff8f' : '#ffb23f', { glow: true, p: [-0.2, 0.3 + i * 0.2, 0.36] });
      b.add(sph(0.012, 6), '#5dff8f', { glow: true, p: [-0.16, 0.3 + i * 0.2, 0.36] });
    }
  });
}

export function rug(b: Builder, p: V3, w: number, dd: number, c = P.rug, edge = P.rugEdge) {
  b.add(box(w + 0.2, 0.012, dd + 0.2), edge, { p: [p[0], 0.006, p[2]], matte: true });
  b.add(box(w, 0.016, dd), c, { p: [p[0], 0.008, p[2]], matte: true });
}

export function boxes(b: Builder, p: V3, ry: number) {
  b.group(p, [0, ry, 0], () => {
    carton(b, [0, 0, 0], 0, 0.55, 0.42, 0.5);
    carton(b, [0.04, 0.42, 0.02], 0.5, 0.36, 0.28, 0.34);
  });
}

/** garage coffee corner: a small table with a filter coffee maker */
export function coffeeTable(b: Builder, p: V3, ry: number) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(1.0, 0.05, 0.5, B * 0.4), P.wood, { p: [0, 0.62, 0] });
    for (const [x, z] of [[-0.42, -0.18], [0.42, -0.18], [-0.42, 0.18], [0.42, 0.18]]) b.add(cyl(0.028, 0.028, 0.6, 8), P.woodDark, { p: [x, 0.3, z] });
    b.add(rbox(0.26, 0.34, 0.26, B * 0.6), P.chair, { p: [-0.22, 0.815, 0] });
    b.add(cyl(0.07, 0.06, 0.12, 14), '#3a2418', { p: [-0.22, 0.74, 0.11] });
    b.add(sph(0.014, 6), '#ff5a4f', { glow: true, p: [-0.3, 0.94, 0.133] });
    b.group([0.14, 0.645, 0.06], undefined, () => mug(b, P.mug));
    b.add(rbox(0.16, 0.1, 0.12, 0.015), '#ffffff', { p: [0.33, 0.695, -0.08] });
  });
}

/** kitchenette along a wall: low cupboards, worktop, coffee machine, sink, mugs; the back faces -z */
export function kitchen(b: Builder, p: V3, ry: number, len: number, front = '#8ed8c4') {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(len, 0.84, 0.6, 0.02), front, { p: [0, 0.42, 0] });
    for (let x = -len / 2 + 0.3; x < len / 2 - 0.1; x += 0.6) b.add(box(0.012, 0.7, 0.004), '#ffffff', { p: [x + 0.3, 0.42, 0.302], matte: true });
    b.add(rbox(len + 0.04, 0.05, 0.64, 0.015), '#fbf6ef', { p: [0, 0.865, 0] });
    // espresso machine
    b.group([-len / 2 + 0.45, 0.89, -0.05], undefined, () => {
      b.add(rbox(0.36, 0.42, 0.32, 0.04), '#e8475f', { p: [0, 0.21, 0] });
      b.add(rbox(0.3, 0.06, 0.2, 0.02), '#3a3448', { p: [0, 0.05, 0.1] });
      b.add(sph(0.016, 6), '#5dff8f', { glow: true, p: [0.1, 0.34, 0.165] });
      b.group([0.02, 0.08, 0.1], undefined, () => mug(b, '#ffffff'));
    });
    // sink
    b.add(rbox(0.5, 0.03, 0.38, 0.02), '#d7dce8', { p: [len / 2 - 0.55, 0.895, 0] });
    b.add(cyl(0.015, 0.015, 0.22, 6), P.metal, { p: [len / 2 - 0.55, 1.0, -0.15] });
    b.add(cyl(0.012, 0.012, 0.14, 6), P.metal, { p: [len / 2 - 0.55, 1.1, -0.09], r: [Math.PI / 2, 0, 0] });
    // mugs and fruit bowl
    ['#ff9db0', '#ffcf4a', '#8e7be8'].forEach((c, i) => b.group([-len / 2 + 0.85 + i * 0.13, 0.89, 0.12], undefined, () => mug(b, c)));
    b.group([0.1, 0.89, 0.05], undefined, () => {
      b.add(cyl(0.16, 0.1, 0.08, 16), '#ffffff', { p: [0, 0.04, 0] });
      b.add(sph(0.06, 10), '#ff8a3d', { p: [-0.05, 0.1, 0] });
      b.add(sph(0.06, 10), '#a6e36e', { p: [0.06, 0.1, 0.02] });
      b.add(sph(0.055, 10), '#e8475f', { p: [0, 0.12, -0.05] });
    });
  });
}

export function waterCooler(b: Builder, p: V3) {
  b.group(p, undefined, () => {
    b.add(rbox(0.34, 0.95, 0.34, 0.04), '#f4efe6', { p: [0, 0.475, 0] });
    b.add(cyl(0.15, 0.15, 0.42, 16), '#8fd3ff', { p: [0, 1.16, 0] });
    b.add(sph(0.15, 14, 1, 0.4, 1), '#8fd3ff', { p: [0, 1.37, 0] });
    b.add(box(0.06, 0.05, 0.03), '#3f6fe0', { p: [-0.06, 0.72, 0.18] });
    b.add(box(0.06, 0.05, 0.03), '#e8475f', { p: [0.06, 0.72, 0.18] });
  });
}

/** two-seat sofa, facing +z in its frame */
export function sofa(b: Builder, p: V3, ry: number, len = 1.6, c = P.sofa) {
  const dark = P.sofaDark;
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(len, 0.26, 0.8, 0.08), dark, { p: [0, 0.2, 0] });
    const n = len > 1.8 ? 3 : 2;
    for (let i = 0; i < n; i++) b.add(rbox(len / n - 0.04, 0.14, 0.66, 0.06), c, { p: [-len / 2 + (len / n) * (i + 0.5), 0.39, 0.06] });
    b.add(rbox(len, 0.48, 0.2, 0.08), c, { p: [0, 0.52, -0.31] });
    for (const s of [-1, 1]) b.add(rbox(0.18, 0.38, 0.8, 0.08), dark, { p: [s * (len / 2 + 0.05), 0.33, 0] });
    b.add(rbox(0.34, 0.3, 0.12, 0.06), '#ffcf4a', { p: [-len / 2 + 0.3, 0.58, -0.16], r: [-0.25, 0.3, 0] });
  });
}

export function lowTable(b: Builder, p: V3, w = 1.0, dd = 0.55) {
  b.group(p, undefined, () => {
    b.add(rbox(w, 0.05, dd, 0.02), P.wood, { p: [0, 0.38, 0] });
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(cyl(0.025, 0.025, 0.36, 6), P.woodDark, { p: [x * (w / 2 - 0.07), 0.18, z * (dd / 2 - 0.07)] });
    b.add(rbox(0.22, 0.02, 0.3, 0.008), '#e8667a', { p: [-0.15, 0.415, 0], r: [0, 0.2, 0] });
    b.group([0.25, 0.405, 0.05], undefined, () => mug(b, '#ffffff'));
  });
}

/** meeting table with chairs around it */
export function meetingTable(b: Builder, p: V3, ry: number, len = 2.4) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(len, 0.05, 1.1, 0.03), '#fbf6ef', { p: [0, 0.6, 0] });
    for (const s of [-1, 1]) b.add(rbox(0.08, 0.58, 0.8, 0.02), P.metal, { p: [s * (len / 2 - 0.3), 0.29, 0] });
    const n = Math.max(2, Math.round(len / 0.8));
    for (let i = 0; i < n; i++) {
      const x = -len / 2 + (len / n) * (i + 0.5);
      for (const s of [-1, 1]) b.group([x, 0, s * 0.82], [0, s > 0 ? Math.PI : 0, 0], () => chair(b, '#8e7be8'));
    }
    b.add(rbox(0.3, 0.012, 0.22, 0.006), '#2b3350', { p: [-0.3, 0.632, 0.1], r: [0, 0.3, 0] });
    b.add(rbox(0.2, 0.01, 0.28, 0.004), '#ffffff', { p: [0.4, 0.63, -0.1], r: [0, -0.2, 0] });
  });
}

/** table football, the start-up classic */
export function babyfoot(b: Builder, p: V3, ry: number) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(1.3, 0.26, 0.76, 0.03), '#2fa67f', { p: [0, 0.78, 0] });
    b.add(box(1.16, 0.01, 0.62), '#58b873', { p: [0, 0.915, 0] });
    for (const [x, z] of [[-0.55, -0.3], [0.55, -0.3], [-0.55, 0.3], [0.55, 0.3]]) b.add(rbox(0.1, 0.66, 0.1, 0.02), '#1f7a5c', { p: [x, 0.33, z] });
    for (let i = 0; i < 6; i++) {
      const x = -0.5 + i * 0.2;
      b.add(cyl(0.012, 0.012, 1.1, 6), P.metal, { p: [x, 0.95, 0], r: [Math.PI / 2, 0, 0] });
      for (const z of [-0.15, 0.15]) b.add(rbox(0.05, 0.1, 0.04, 0.015), i % 2 ? '#e8475f' : '#3f6fe0', { p: [x, 0.93, z] });
      b.add(sph(0.03, 8), '#ffffff', { p: [x, 0.95, i % 2 ? 0.58 : -0.58] });
    }
  });
}

/** window in a wall facing +z (back wall); the pane takes the time-of-day tint */
export function windowZ(b: Builder, p: V3, w = 1.8, h = 1.16) {
  b.group(p, undefined, () => {
    b.add(rbox(w, h, 0.1, 0.02), '#ffffff', { p: [0, 0, 0.03], matte: true });
    b.add(box(w - 0.2, h - 0.2, 0.02), '#ffffff', { slot: WINDOW, p: [0, 0, 0.085] });
    b.add(box(0.06, h - 0.2, 0.03), '#ffffff', { p: [0, 0, 0.09], matte: true });
    b.add(box(w - 0.2, 0.06, 0.03), '#ffffff', { p: [0, 0, 0.09], matte: true });
    b.add(rbox(w + 0.1, 0.05, 0.2, 0.015), '#ffffff', { p: [0, -h / 2 - 0.02, 0.1], matte: true });
  });
}

/** window in the left wall (facing +x) */
export function windowX(b: Builder, p: V3, w = 1.8, h = 1.16) {
  b.group(p, [0, Math.PI / 2, 0], () => windowZ(b, [0, 0, 0], w, h));
}

export function poster(b: Builder, p: V3, c = P.poster) {
  b.group(p, undefined, () => {
    b.add(rbox(0.84, 1.1, 0.03, 0.01), c, { matte: true });
    b.add(cyl(0.2, 0.2, 0.012, 24), '#ffcf4a', { p: [0, 0.2, 0.022], r: [Math.PI / 2, 0, 0], matte: true });
    [0, 1, 2].forEach((i) => b.add(box(0.56 - i * 0.1, 0.045, 0.012), i === 2 ? '#ffffff' : '#ff8a7a', { p: [0, -0.14 - i * 0.11, 0.022], matte: true }));
  });
}

export function wallClock(b: Builder, p: V3) {
  b.group(p, undefined, () => {
    b.add(cyl(0.21, 0.21, 0.04, 24), '#ffffff', { r: [Math.PI / 2, 0, 0] });
    b.add(box(0.025, 0.13, 0.012), P.eye, { p: [0, 0.06, 0.028], matte: true });
    b.add(box(0.1, 0.025, 0.012), P.eye, { p: [0.045, 0, 0.028], matte: true });
  });
}

/** whiteboard on the left wall (x = wall inner face), with a rising chart and sticky notes */
export function whiteboardX(b: Builder, wallX: number, y: number, z: number, accent: string) {
  b.add(rbox(0.05, 1.08, 1.96, 0.015), P.metal, { p: [wallX + 0.03, y, z] });
  b.add(box(0.02, 0.96, 1.84), '#ffffff', { p: [wallX + 0.065, y, z], matte: true });
  const pts: Array<[number, number]> = [[0.72, -0.33], [0.32, -0.08], [-0.03, -0.16], [-0.38, 0.14], [-0.73, 0.32]];
  pts.slice(1).forEach(([zz, yy], i) => {
    const [z0, y0] = pts[i];
    const len = Math.hypot(zz - z0, yy - y0);
    b.add(box(0.012, 0.035, len + 0.03), accent, { p: [wallX + 0.085, y + (yy + y0) / 2, z + (zz + z0) / 2], r: [Math.atan2(yy - y0, -(zz - z0)) + Math.PI, 0, 0], matte: true });
  });
  [0, 1, 2, 3].forEach((i) => b.add(box(0.012, 0.15, 0.15), ['#ffd84a', '#ff9db0', '#8ed8ff', '#a6e36e'][i], { p: [wallX + 0.085, y + 0.3 - Math.floor(i / 2) * 0.2, z + 0.83 + (i % 2) * 0.2], matte: true }));
}

/** shelf with books on the left wall */
export function shelfX(b: Builder, wallX: number, y: number, z: number) {
  const books: Array<[number, number, number]> = [[0.05, 0.24, 0], [0.04, 0.2, 1], [0.06, 0.26, 2], [0.04, 0.22, 3], [0.05, 0.19, 4], [0.04, 0.25, 1]];
  b.group([wallX, y, z], undefined, () => {
    b.add(rbox(0.26, 0.04, 1.2, 0.012), P.wood, { p: [0.13, 0, 0] });
    for (const zz of [-0.48, 0.48]) b.add(rbox(0.2, 0.14, 0.03, 0.008), P.woodDark, { p: [0.1, -0.08, zz] });
    let bz = -0.48;
    books.forEach(([w, h, ci], i) => {
      const zz = bz + w / 2;
      bz += w + 0.006;
      b.add(rbox(0.17, h, w, 0.008), P.books[ci], { p: [0.12, 0.02 + h / 2, zz], r: [i === 5 ? 0.22 : 0, 0, 0] });
    });
    b.add(cyl(0.06, 0.05, 0.1, 12), P.pot, { p: [0.13, 0.07, 0.4] });
    b.add(sph(0.09, 12), P.plantLight, { p: [0.13, 0.18, 0.4] });
    b.add(rbox(0.14, 0.1, 0.2, 0.02), P.metal, { p: [0.13, 0.07, 0.12] });
  });
}

/** low bookcase against a wall, front facing +z */
export function bookcase(b: Builder, p: V3, ry: number, w = 1.2) {
  b.group(p, [0, ry, 0], () => {
    b.add(rbox(w, 1.1, 0.36, 0.02), P.wood, { p: [0, 0.55, 0] });
    for (const yy of [0.36, 0.72]) b.add(box(w - 0.06, 0.03, 0.32), P.woodDark, { p: [0, yy, 0.03] });
    for (const [row, y0] of [[0, 0.05], [1, 0.39], [2, 0.75]] as const) {
      let x = -w / 2 + 0.08;
      for (let i = 0; i < 7 && x < w / 2 - 0.12; i++) {
        const bw = 0.05 + ((i * 7 + row * 3) % 4) * 0.012;
        const bh = 0.2 + ((i * 5 + row) % 3) * 0.03;
        b.add(rbox(bw, bh, 0.24, 0.006), P.books[(i + row) % P.books.length], { p: [x + bw / 2, y0 + bh / 2, 0.04] });
        x += bw + 0.01;
      }
    }
  });
}

export interface RoomSpec { W: number; D: number; H: number; floor: string; floorLine: string; slab: string; wall: string; trim: string; planks: 'z' | 'x' | 'grid' }

/** floating slab, floor, two walls (back and left) with baseboards */
export function roomShell(b: Builder, r: RoomSpec) {
  const { W, D: Dp, H } = r;
  b.add(rbox(W + 0.5, 0.5, Dp + 0.5, 0.08), r.slab, { p: [-0.1, -0.29, -0.1], matte: true });
  b.add(box(W, 0.04, Dp), r.floor, { p: [0, -0.02, 0], matte: true });
  if (r.planks === 'z' || r.planks === 'grid') {
    const n = Math.round(Dp / 0.45);
    for (let i = 1; i < n; i++) b.add(box(W, 0.002, 0.014), r.floorLine, { p: [0, 0.001, -Dp / 2 + (Dp * i) / n], matte: true });
  }
  if (r.planks === 'x' || r.planks === 'grid') {
    const n = Math.round(W / (r.planks === 'grid' ? 0.6 : 0.45));
    for (let i = 1; i < n; i++) b.add(box(0.014, 0.002, Dp), r.floorLine, { p: [-W / 2 + (W * i) / n, 0.001, 0], matte: true });
  }
  b.add(rbox(W + 0.4, H, 0.2, B * 0.5), r.wall, { p: [-0.1, H / 2 - 0.04, -Dp / 2 - 0.1], matte: true });
  b.add(rbox(0.2, H, Dp + 0.2, B * 0.5), r.wall, { p: [-W / 2 - 0.1, H / 2 - 0.04, 0], matte: true });
  b.add(box(W, 0.12, 0.03), r.trim, { p: [0, 0.06, -Dp / 2 + 0.015], matte: true });
  b.add(box(0.03, 0.12, Dp), r.trim, { p: [-W / 2 + 0.015, 0.06, 0], matte: true });
}
