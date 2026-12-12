// Geometry of the logos, shared by the SVG renderer (interface) and the canvas renderer (3D sign of the office).
// Everything is drawn in a 100 × 100 box; shapes and marks are SVG path data (Path2D on a canvas).
import type { LogoFont, LogoMark, LogoShape, LogoSpec } from '../../../engine/core/identityTypes';

/** rounded rectangle as path data */
function rrect(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}A${r} ${r} 0 1 0 ${cx + r} ${cy}A${r} ${r} 0 1 0 ${cx - r} ${cy}Z`;
}

function polygon(n: number, r: number, turn = 0): string {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = turn + (i * Math.PI * 2) / n;
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join('L')}Z`;
}

export const SHAPE_PATH: Record<Exclude<LogoShape, 'none'>, string> = {
  circle: circle(50, 50, 47),
  squircle: rrect(3, 3, 94, 94, 28),
  square: rrect(4, 4, 92, 92, 7),
  hexagon: polygon(6, 49, -Math.PI / 2),
  diamond: 'M50 2L98 50L50 98L2 50Z',
  shield: 'M50 3L91 15V47C91 73 73 89 50 97C27 89 9 73 9 47V15Z',
  blob: 'M53 4C78 4 96 22 96 47C97 75 77 96 49 96C23 97 4 78 4 51C3 25 26 4 53 4Z',
};

/** one stroke of a mark: filled, or stroked with a width (round caps) */
export interface MarkPart { d: string; stroke?: number }

export const MARK_PARTS: Record<Exclude<LogoMark, 'initial'>, MarkPart[]> = {
  spark: [{ d: 'M50 20C53 40 60 47 80 50C60 53 53 60 50 80C47 60 40 53 20 50C40 47 47 40 50 20Z' }],
  wave: [{ d: 'M24 42Q37 30 50 42T76 42', stroke: 8 }, { d: 'M24 60Q37 48 50 60T76 60', stroke: 8 }],
  bolt: [{ d: 'M57 17L29 54H47L41 83L71 44H53Z' }],
  leaf: [{ d: 'M25 75C25 45 44 26 76 24C76 56 57 75 25 75Z' }],
  orbit: [{ d: circle(50, 50, 10) }, { d: 'M24 65A30 12 -30 1 0 76 35A30 12 -30 1 0 24 65', stroke: 5 }, { d: circle(76, 35, 5) }],
  grid: [{ d: rrect(26, 26, 21, 21, 5) }, { d: rrect(53, 26, 21, 21, 5) }, { d: rrect(26, 53, 21, 21, 5) }, { d: rrect(53, 53, 21, 21, 10.5) }],
  arrow: [{ d: 'M31 69L67 33', stroke: 9 }, { d: 'M42 31H69V58', stroke: 9 }],
  drop: [{ d: 'M50 18C62 36 72 48 72 60C72 73 62 82 50 82C38 82 28 73 28 60C28 48 38 36 50 18Z' }],
  peak: [{ d: 'M17 74L40 37L52 55L62 43L83 74Z' }],
  ring: [{ d: circle(50, 50, 23), stroke: 10 }],
  dots: [{ d: circle(31, 58, 8) }, { d: circle(50, 40, 8) }, { d: circle(69, 58, 8) }],
};

export const FONT_FAMILY: Record<LogoFont, { family: string; weight: number }> = {
  sans: { family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', weight: 700 },
  serif: { family: 'Georgia, "Times New Roman", serif', weight: 700 },
  mono: { family: 'ui-monospace, Menlo, Consolas, monospace', weight: 700 },
  rounded: { family: '"Arial Rounded MT Bold", "Nunito", "Varela Round", system-ui, sans-serif', weight: 700 },
  heavy: { family: '"Arial Black", system-ui, sans-serif', weight: 900 },
};

/** font size of the letters in the 100 box */
export function letterSize(spec: LogoSpec): number {
  const n = [...spec.text].length;
  const base = n >= 2 ? 40 : 52;
  return spec.shape === 'none' ? base * 1.25 : spec.shape === 'diamond' || spec.shape === 'shield' ? base * 0.85 : base;
}

/** size of a symbol mark inside its shape (the pointed shapes leave less room; a bare mark takes it all) */
export function markScale(shape: LogoShape): number {
  return shape === 'diamond' ? 0.76 : shape === 'shield' ? 0.86 : shape === 'hexagon' ? 0.92 : shape === 'none' ? 1.3 : 1;
}

/** colour of the mark: on a bare logo (no shape) the mark takes the brand colour */
export function markColor(spec: LogoSpec): string {
  return spec.shape === 'none' ? spec.bg : spec.fg;
}

/** draws a logo on a 2D canvas, in a square of `size` pixels at (x, y) */
export function drawLogo(ctx: CanvasRenderingContext2D, spec: LogoSpec, x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 100, size / 100);
  if (spec.shape !== 'none') {
    ctx.fillStyle = spec.bg;
    ctx.fill(new Path2D(SHAPE_PATH[spec.shape]));
  }
  const color = markColor(spec);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (spec.mark === 'initial') {
    const f = FONT_FAMILY[spec.font];
    ctx.font = `${f.weight} ${letterSize(spec)}px ${f.family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.text, 50, 53);
  } else {
    const k = markScale(spec.shape);
    ctx.translate(50, 50);
    ctx.scale(k, k);
    ctx.translate(-50, -50);
    for (const part of MARK_PARTS[spec.mark]) {
      const path = new Path2D(part.d);
      if (part.stroke) {
        ctx.lineWidth = part.stroke;
        ctx.stroke(path);
      } else ctx.fill(path);
    }
  }
  ctx.restore();
}
