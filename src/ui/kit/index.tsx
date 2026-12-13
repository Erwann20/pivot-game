// Small shared UI components of the « Figurine douce » interface. Styles live in theme.css (k-* classes).
import type { ReactNode } from 'react';
import { Icon, type IconName } from './icons';

export { Icon, type IconName } from './icons';
export { Avatar, shade } from './Avatar';
export { toast, act, clearToasts, Toaster, type ToastTone } from './toast';
export { Modal, confirmDialog, DialogHost } from './dialog';
export { useIsPhone, useWidePanel, useCanSplit, useSplitPanel, PHONE_MAX, SPLIT_MIN } from './hooks';
export { Menu, MenuButton, Popover, openSheet, closeSheet, SheetHost, type MenuItem, type MenuGroup } from './menu';
export { Concept, ScreenHelp } from './help';
export { SKILL_LABEL, SKILL_ICON, SKILL_COLOR, plural, roleName, personTitle, firstName, colorFor, taskInfo, formatRunway, type TaskInfo } from './labels';

export function Card({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <section className={`k-card ${className}`} style={style}>{children}</section>;
}

type BtnKind = 'primary' | 'plain' | 'danger' | 'soft';

export function Btn({ children, kind = 'soft', flex, onClick, disabled, label, title, icon, className = '' }: { children: ReactNode; kind?: BtnKind; flex?: boolean; onClick?: () => void; disabled?: boolean; label?: string; title?: string; icon?: IconName; className?: string }) {
  return (
    <button className={`k-btn ${kind === 'soft' ? '' : kind} ${flex ? 'flex' : ''} ${className}`} onClick={onClick} disabled={disabled} aria-label={label} title={title}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  );
}

/** square 44 px button with an icon only (label is required for screen readers) */
export function IconBtn({ icon, label, onClick, kind = 'plain', disabled }: { icon: IconName; label: string; onClick?: () => void; kind?: BtnKind; disabled?: boolean }) {
  return (
    <button className={`k-btn icon ${kind === 'soft' ? '' : kind}`} onClick={onClick} aria-label={label} title={label} disabled={disabled}>
      <Icon name={icon} size={20} />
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

export function Chip({ children, tone }: { children: ReactNode; tone?: 'ok' | 'warn' | 'bad' | 'accent' }) {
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

/** soft square with an icon, for list rows */
export function IconTile({ icon, tone, size = 44 }: { icon: IconName; tone?: 'ok' | 'warn' | 'bad'; size?: number }) {
  return (
    <span className={`k-icontile ${tone ?? ''}`} aria-hidden="true" style={{ width: size, height: size, borderRadius: size / 3 }}>
      <Icon name={icon} size={Math.round(size * 0.5)} />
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

/** title of a secondary screen inside a panel, with a back button (e.g. a product sheet back to the list) */
export function ScreenHeader({ title, subtitle, onBack, action }: { title: string; subtitle?: ReactNode; onBack?: () => void; action?: ReactNode }) {
  return (
    <div className="k-screenhead">
      {onBack && <IconBtn icon="back" label="Retour" onClick={onBack} />}
      <div className="k-screenhead-text">
        <h2>{title}</h2>
        {subtitle && <span className="k-muted">{subtitle}</span>}
      </div>
      {action}
    </div>
  );
}

/** one line of a list: leading tile, title and detail, trailing value; a button when onClick is given */
export function ListRow({ lead, title, detail, trail, onClick, chevron = !!onClick, unread }: { lead?: ReactNode; title: ReactNode; detail?: ReactNode; trail?: ReactNode; onClick?: () => void; chevron?: boolean; unread?: boolean }) {
  const body = (
    <>
      {lead}
      <span className="k-listrow-text">
        <b>{title}</b>
        {detail && <span>{detail}</span>}
      </span>
      {trail && <span className="k-listrow-trail">{trail}</span>}
      {unread && <i className="k-dot" aria-label="non lu" />}
      {chevron && <Icon name="next" size={18} className="k-listrow-chev" />}
    </>
  );
  return onClick ? (
    <button className="k-listrow" onClick={onClick}>{body}</button>
  ) : (
    <div className="k-listrow">{body}</div>
  );
}

/** a key figure: small label, big value, optional note */
export function Stat({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className="k-stat">
      <span className="k-stat-label">{label}</span>
      <b className="k-stat-value">{value}</b>
      {note && <span className={`k-stat-note ${tone ?? ''}`}>{note}</span>}
    </div>
  );
}

/** labelled bar 0..100 with the value at the end (energy, morale) */
export function Gauge({ label, value, color }: { label: string; value: number; color?: string }) {
  const v = Math.round(Math.max(0, Math.min(100, value)));
  const tone = color ?? (v < 30 ? 'var(--bad)' : v < 50 ? 'var(--warn)' : undefined);
  return (
    <div className="k-gauge">
      <span>{label}</span>
      <Bar pct={v} color={tone} />
      <b>{v}</b>
    </div>
  );
}

/** level on a small scale shown as dots (skills 0..10 → 10 dots) */
export function Dots({ value, max = 10, label }: { value: number; max?: number; label?: string }) {
  return (
    <span className="k-dots" role="img" aria-label={label ?? `${Math.round(value)} sur ${max}`}>
      {Array.from({ length: max }, (_, i) => <i key={i} className={i < Math.round(value) ? 'on' : ''} />)}
    </span>
  );
}

/** − value + with 44 px buttons */
export function Stepper({ value, min, max, onChange, label, format }: { value: number; min: number; max: number; onChange: (v: number) => void; label: string; format?: (v: number) => string }) {
  return (
    <div className="k-stepper" role="group" aria-label={label}>
      <button className="k-btn icon" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`Retirer un point en ${label.toLowerCase()}`}>
        <Icon name="minus" size={20} />
      </button>
      <b aria-live="polite">{format ? format(value) : value}</b>
      <button className="k-btn icon" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`Ajouter un point en ${label.toLowerCase()}`}>
        <Icon name="add" size={20} />
      </button>
    </div>
  );
}

/** labelled text field */
export function Field({ label, value, onChange, placeholder, maxLength = 40, inputMode }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; maxLength?: number; inputMode?: 'text' | 'numeric' }) {
  return (
    <label className="k-field">
      <span>{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} inputMode={inputMode} autoComplete="off" spellCheck={false} />
    </label>
  );
}

/** on / off switch with its label and an optional explanation */
export function Switch({ label, detail, on, onChange }: { label: string; detail?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className="k-switchrow" role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span className="k-listrow-text">
        <b>{label}</b>
        {detail && <span>{detail}</span>}
      </span>
      <span className={`k-switch ${on ? 'on' : ''}`} aria-hidden="true"><i /></span>
    </button>
  );
}

/** placeholder for an empty list */
export function Empty({ icon = 'info', title, text, action }: { icon?: IconName; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="k-empty">
      <IconTile icon={icon} />
      <b>{title}</b>
      {text && <span className="k-muted">{text}</span>}
      {action}
    </div>
  );
}
