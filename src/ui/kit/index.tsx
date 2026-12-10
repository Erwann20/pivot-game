// Small shared UI components of the « Figurine douce » interface. Styles live in theme.css (k-* classes).
import type { ReactNode } from 'react';

export function Card({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <section className={`k-card ${className}`} style={style}>{children}</section>;
}

type BtnKind = 'primary' | 'plain' | 'danger' | 'soft';

export function Btn({ children, kind = 'soft', flex, onClick, disabled, label, title }: { children: ReactNode; kind?: BtnKind; flex?: boolean; onClick?: () => void; disabled?: boolean; label?: string; title?: string }) {
  return (
    <button className={`k-btn ${kind === 'soft' ? '' : kind} ${flex ? 'flex' : ''}`} onClick={onClick} disabled={disabled} aria-label={label} title={title}>
      {children}
    </button>
  );
}

/** progress bar, pct 0..100 */
export function Bar({ pct, color, height = 8 }: { pct: number; color?: string; height?: number }) {
  return (
    <div className="k-bar" style={{ height }} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} />
    </div>
  );
}

export function Kicker({ children }: { children: ReactNode }) {
  return <span className="k-kicker">{children}</span>;
}

export function Chip({ children, tone }: { children: ReactNode; tone?: 'ok' | 'warn' }) {
  return <span className={`k-chip ${tone ?? ''}`}>{children}</span>;
}

/** coloured square with a letter (person, product, company) */
export function Tile({ letter, color, size = 46 }: { letter: string; color: string; size?: number }) {
  return (
    <span className="k-tile" aria-hidden="true" style={{ background: color, width: size, height: size, borderRadius: size / 3, fontSize: size * 0.48 }}>
      {letter}
    </span>
  );
}

/** segmented control */
export function Seg<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="k-seg" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={o.id === value} className={o.id === value ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
