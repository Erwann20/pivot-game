// Building blocks shared by the panels, on top of the kit (src/ui/kit). Styles: panels.css (pn-* classes).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Command, CommandResult } from '../../../engine/core/commands';
import { store } from '../../../game/store';
import { Btn, Card, Kicker, useSplitPanel } from '../../kit';
import './panels.css';

type IconName = 'back' | 'chevron' | 'plus' | 'minus' | 'check' | 'alert';

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'back':
      return <svg {...p}><path d="M15 5l-7 7 7 7" /></svg>;
    case 'chevron':
      return <svg {...p}><path d="M9 5l7 7-7 7" /></svg>;
    case 'plus':
      return <svg {...p}><path d="M12 5v14M5 12h14" /></svg>;
    case 'minus':
      return <svg {...p}><path d="M5 12h14" /></svg>;
    case 'check':
      return <svg {...p} strokeWidth={3.2}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
    case 'alert':
      return <svg {...p}><path d="M12 8v5M12 16.5v.5" /><circle cx="12" cy="12" r="9.5" /></svg>;
  }
}

/** scrolling column that fills the panel */
export function Screen({ children }: { children: ReactNode }) {
  return <div className="pn-screen">{children}</div>;
}

/** title of a screen; with onBack, a back button (secondary screens) */
export function Header({ title, sub, action, onBack, small }: { title: ReactNode; sub?: ReactNode; action?: ReactNode; onBack?: () => void; small?: boolean }) {
  return (
    <header className="pn-head">
      <div className="pn-head-left">
        {onBack && (
          <button className="pn-back" onClick={onBack} aria-label="Retour">
            <Icon name="back" />
          </button>
        )}
        <div className="pn-head-text">
          <h1 className={small || onBack ? 'small' : ''}>{title}</h1>
          {sub && <span className="pn-head-sub">{sub}</span>}
        </div>
      </div>
      {action}
    </header>
  );
}

export function Section({ title, right, children, className }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      {(title || right) && (
        <div className="k-between">
          {title ? <Kicker>{title}</Kicker> : <span />}
          {right && <span className="k-muted" style={{ fontSize: 13, textAlign: 'right' }}>{right}</span>}
        </div>
      )}
      {children}
    </Card>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'ok' | 'warn' }) {
  return (
    <div className="pn-stat">
      <span className="pn-stat-label">{label}</span>
      <span className="pn-stat-value">{value}</span>
      {sub && <span className={`pn-stat-sub ${tone ?? ''}`}>{sub}</span>}
    </div>
  );
}

export function Alert({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'ok' | 'info' }) {
  return (
    <div className={`pn-alert ${tone === 'warn' ? '' : tone}`} role={tone === 'warn' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="pn-empty">{children}</p>;
}

/** a tappable row of a list, with a chevron */
export function Item({ onClick, children, label, chevron = true }: { onClick?: () => void; children: ReactNode; label?: string; chevron?: boolean }) {
  if (!onClick) return <div className="pn-item">{children}</div>;
  return (
    <button className="pn-item" onClick={onClick} aria-label={label}>
      {children}
      {chevron && <span className="pn-chev"><Icon name="chevron" size={18} /></span>}
    </button>
  );
}

/** labelled progress bar used for energy and morale */
export function Meter({ label, value }: { label: string; value: number }) {
  const color = value < 30 ? 'var(--bad)' : value < 50 ? 'var(--warn)' : undefined;
  return (
    <div className="pn-meter">
      <span>{label}</span>
      <div className="k-bar" style={{ height: 7 }} role="meter" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
        <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
      </div>
    </div>
  );
}

/** number input with − and + buttons */
export function Stepper({ label, value, onChange, step, min = 0, max = Infinity, suffix }: { label: string; value: number; onChange: (v: number) => void; step: number; min?: number; max?: number; suffix?: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, Math.round(v / step) * step)));
  return (
    <div className="pn-field">
      <span className="pn-label">{label}</span>
      <div className="pn-stepper">
        <Btn label={`Moins (${label})`} onClick={() => set(value - step)} disabled={value <= min}>
          <Icon name="minus" />
        </Btn>
        <input
          className="pn-input pn-num"
          inputMode="numeric"
          aria-label={label}
          value={value.toLocaleString('fr-FR').replace(/ /g, ' ') + (suffix ? ` ${suffix}` : '')}
          onChange={(e) => {
            const n = Number(e.target.value.replace(/[^\d]/g, ''));
            if (Number.isFinite(n)) onChange(Math.max(0, Math.min(max, n)));
          }}
          onBlur={() => set(value)}
        />
        <Btn label={`Plus (${label})`} onClick={() => set(value + step)} disabled={value >= max}>
          <Icon name="plus" />
        </Btn>
      </div>
    </div>
  );
}

/** selectable card (radio or checkbox) */
export function Option({ on, onClick, children, disabled, round, label }: { on: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; round?: boolean; label?: string }) {
  return (
    <button className={`pn-option ${on ? 'on' : ''}`} onClick={onClick} disabled={disabled} role={round ? 'radio' : 'checkbox'} aria-checked={on} aria-label={label}>
      <div className="k-row" style={{ alignItems: 'flex-start' }}>
        <span className={`pn-check ${on ? 'on' : ''} ${round ? 'round' : ''}`}>{on && <Icon name="check" size={14} />}</span>
        <div className="pn-grow pn-col">{children}</div>
      </div>
    </button>
  );
}

/** inline confirmation for a destructive action */
export function Confirm({ question, confirm, onConfirm, onCancel }: { question: ReactNode; confirm: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div className="pn-gap" role="group">
      <Alert>{question}</Alert>
      <div className="pn-btns">
        <Btn onClick={onCancel}>Annuler</Btn>
        <Btn kind="danger" onClick={onConfirm}>{confirm}</Btn>
      </div>
    </div>
  );
}

/** horizontal list of pills (filters, product types) */
export function Pills<T extends string>({ options, value, onChange, label }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="pn-hscroll" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} role="radio" aria-checked={o.id === value} className={`pn-pill ${o.id === value ? 'on' : ''}`} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** horizontal row of categories with the number of choices open in each (creation screen, market panel) */
export function CategoryPills({ groups, value, onChange, label }: { groups: { id: string; name: string; open: number }[]; value: string; onChange: (id: string) => void; label: string }) {
  const row = useRef<HTMLDivElement>(null);
  // keep the chosen category in sight (it may be far to the right when coming back to the screen)
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('.pn-pill.on');
    if (on && row.current) row.current.scrollLeft = Math.max(0, on.offsetLeft - row.current.clientWidth / 2 + on.offsetWidth / 2);
  }, [value]);
  return (
    <div className="pn-hscroll" role="radiogroup" aria-label={label} ref={row}>
      {groups.map((g) => (
        <button
          key={g.id}
          role="radio"
          aria-checked={g.id === value}
          aria-label={g.open ? `${g.name}, ${g.open} possible${g.open > 1 ? 's' : ''}` : `${g.name}, plus tard`}
          className={`pn-pill ${g.id === value ? 'on' : ''} ${g.open ? '' : 'dim'}`}
          onClick={() => onChange(g.id)}
        >
          {g.name}
          {g.open > 0 && <span className="pn-pill-count" aria-hidden="true">{g.open}</span>}
        </button>
      ))}
    </div>
  );
}

/** progress dots of a wizard */
export function Steps({ count, at }: { count: number; at: number }) {
  return (
    <div className="pn-steps" aria-label={`Étape ${at + 1} sur ${count}`}>
      {Array.from({ length: count }, (_, i) => <span key={i} className={i <= at ? 'on' : ''} />)}
    </div>
  );
}

/** runs a command through the store and keeps the reason of a refusal to show it */
export function useCommand() {
  const [error, setError] = useState<string | null>(null);
  const run = (cmd: Command, onOk?: (id?: string) => void): CommandResult => {
    const r = store.dispatch(cmd);
    if (r.ok) {
      setError(null);
      onOk?.(r.id);
    } else setError(r.reason);
    return r;
  };
  return { run, error, clear: () => setError(null) };
}

/** a list and a sheet side by side (large screens): the panel takes the room beside the rail, each column scrolls */
export function Split({ list, detail, sheet = false }: { list: ReactNode; detail: ReactNode; sheet?: boolean }) {
  useSplitPanel(true);
  return (
    <div className={`pn-split ${sheet ? 'sheet' : ''}`}>
      <div className="pn-split-list">{list}</div>
      <div className="pn-split-detail">{detail}</div>
    </div>
  );
}
