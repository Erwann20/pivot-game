// Small SVG charts of the panels: a line chart by month (with an optional dashed projection), a ring of shares,
// a stacked bar. Lines are drawn in a stretched SVG (non-scaling strokes); labels and dots are HTML so they keep their size.
import type { ReactNode } from 'react';

export interface Series {
  /** one value per x slot, null where the series has no point */
  values: (number | null)[];
  color: string;
  dashed?: boolean;
  area?: boolean;
  label?: string;
}

const W = 300;

export function LineChart({ series, labels, height = 120, formatY, dot, ariaLabel }: { series: Series[]; labels: string[]; height?: number; formatY: (v: number) => string; dot?: { index: number; value: number; color: string }; ariaLabel: string }) {
  const n = Math.max(2, labels.length);
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (!all.length) return null;
  const max = Math.max(...all, 0);
  const min = Math.min(...all, 0);
  const top = max > 0 ? niceCeil(max * 1.04) : min < 0 ? 0 : 1;
  const bottom = min < 0 ? -niceCeil(-min * 1.04) : 0;
  const H = height;
  const x = (i: number) => (i / (n - 1)) * W;
  const y = (v: number) => H - ((v - bottom) / (top - bottom)) * H;
  const pctX = (i: number) => (i / (n - 1)) * 100;
  const pctY = (v: number) => (y(v) / H) * 100;
  const paths = series.map((s, si) => {
    const pts = s.values.map((v, i) => (v === null ? null : ([x(i), y(v)] as const)));
    let d = '';
    let started = false;
    for (const p of pts) {
      if (!p) {
        started = false;
        continue;
      }
      d += `${started ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`;
      started = true;
    }
    const first = pts.findIndex((p) => p);
    let lastIdx = -1;
    pts.forEach((p, i) => p && (lastIdx = i));
    const area = s.area && first >= 0 ? `${d}L${x(lastIdx).toFixed(1)},${y(Math.max(bottom, 0)).toFixed(1)}L${x(first).toFixed(1)},${y(Math.max(bottom, 0)).toFixed(1)}Z` : null;
    return (
      <g key={si}>
        {area && <path d={area} fill={s.color} opacity={0.13} />}
        <path d={d} fill="none" stroke={s.color} strokeWidth={s.dashed ? 2.5 : 3} strokeDasharray={s.dashed ? '4 5' : undefined} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </g>
    );
  });
  const shown = labels.map((l, i) => ({ l, i })).filter((o) => o.l);
  return (
    <figure className="pn-chart" role="img" aria-label={ariaLabel} style={{ margin: 0 }}>
      <div style={{ position: 'relative' }}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ height: H }} aria-hidden="true">
          <line x1={0} x2={W} y1={y(0)} y2={y(0)} stroke="var(--line)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          {paths}
        </svg>
        <span className="pn-chart-y" style={{ top: 0 }}>{formatY(top)}</span>
        {min < 0 && <span className="pn-chart-y" style={{ top: `${pctY(0)}%`, transform: 'translateY(-50%)' }}>0</span>}
        {dot && <span className="pn-chart-dot" style={{ left: `${pctX(dot.index)}%`, top: `${pctY(dot.value)}%`, background: dot.color }} />}
      </div>
      <div className="pn-chart-axis" aria-hidden="true">
        {shown.map(({ l, i }) => (
          <span key={i} className={i === 0 ? 'first' : i === n - 1 ? 'last' : ''} style={{ left: `${pctX(i)}%` }}>
            {l}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** smallest round number (1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8 × 10^n) at or above v, for the top of an axis */
export function niceCeil(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v - 1e-9) return m * p;
  return 10 * p;
}

/** keeps about `max` labels evenly spaced (always the first and the last) */
export function thinLabels(labels: string[], max = 5): string[] {
  if (labels.length <= max) return labels;
  const every = Math.ceil((labels.length - 1) / (max - 1));
  return labels.map((l, i) => (i % every === 0 || i === labels.length - 1) && (i === labels.length - 1 || labels.length - 1 - i >= every / 2) ? l : '');
}

export interface Slice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, size = 120, center, ariaLabel }: { slices: Slice[]; size?: number; center?: ReactNode; ariaLabel: string }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  const r = 40;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }} role="img" aria-label={ariaLabel}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={50} cy={50} r={r} fill="none" stroke="var(--track)" strokeWidth={16} />
        {slices.map((s) => {
          const len = (s.value / total) * c;
          const gap = slices.length > 1 ? Math.min(1.5, len / 3) : 0;
          const el = <circle key={s.id} cx={50} cy={50} r={r} fill="none" stroke={s.color} strokeWidth={16} strokeDasharray={`${Math.max(0, len - gap)} ${c}`} strokeDashoffset={-acc} />;
          acc += len;
          return el;
        })}
      </svg>
      {center && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', textAlign: 'center' }}>{center}</div>}
    </div>
  );
}

export function StackBar({ slices, ariaLabel }: { slices: Slice[]; ariaLabel: string }) {
  const total = slices.reduce((a, s) => a + s.value, 0) || 1;
  return (
    <div className="pn-stack" role="img" aria-label={ariaLabel}>
      {slices.filter((s) => s.value > 0).map((s) => (
        <div key={s.id} style={{ width: `${(100 * s.value) / total}%`, background: s.color }} />
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: ReactNode; color: string }[] }) {
  return (
    <div className="pn-legend">
      {items.map((it, i) => (
        <span key={i}>
          <i style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
