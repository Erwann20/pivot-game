// Popovers and action menus: a menu opened from a button of a list row (« ⋯ »), anchored to it with the mouse, as a sheet
// at the bottom of the screen on phones. Closes on a choice, a click outside or Échap.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useIsPhone } from './hooks';
import { Icon, type IconName } from './icons';

export interface MenuItem {
  label: ReactNode;
  detail?: ReactNode;
  onSelect: () => void;
  /** current choice (a check mark) */
  on?: boolean;
  danger?: boolean;
  disabled?: boolean;
  icon?: IconName;
}

export interface MenuGroup {
  title?: string;
  items: MenuItem[];
}

/** a floating box anchored to an element (below it, or above when there is no room); a bottom sheet on phones */
export function Popover({ anchor, onClose, children, label, width = 300 }: { anchor: HTMLElement | null; onClose: () => void; children: ReactNode; label: string; width?: number }) {
  const phone = useIsPhone();
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties | null>(null);
  useLayoutEffect(() => {
    if (phone) return;
    const place = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const w = Math.min(width, vw - 16);
      // without an anchor (opened from the keyboard or a 3D object): centred, near the top
      if (!anchor || !anchor.isConnected) return setPos({ left: Math.round((vw - w) / 2), top: Math.round(vh * 0.14), width: w, maxHeight: Math.round(vh * 0.72) });
      const r = anchor.getBoundingClientRect();
      const left = Math.max(8, Math.min(vw - w - 8, r.right - w));
      const below = vh - r.bottom - 12;
      const above = r.top - 12;
      if (below >= 220 || below >= above) setPos({ left, top: r.bottom + 6, width: w, maxHeight: Math.max(160, below) });
      else setPos({ left, bottom: vh - r.top + 6, width: w, maxHeight: Math.max(160, above) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [anchor, phone, width]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (box.current?.contains(t) || anchor?.contains(t)) return;
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onDown, true);
    // the first focusable element of the menu gets the focus (keyboard)
    box.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onDown, true);
    };
  }, [anchor, onClose]);
  if (typeof document === 'undefined') return null;
  if (phone) {
    return createPortal(
      <div className="k-sheet-back" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
        <div ref={box} className="k-pop k-pop-sheet" role="dialog" aria-label={label}>
          <div className="k-pop-grip" aria-hidden="true" />
          {children}
        </div>
      </div>,
      document.body,
    );
  }
  if (!pos) return null;
  return createPortal(
    <div ref={box} className="k-pop" role="dialog" aria-label={label} style={{ position: 'fixed', ...pos }}>
      {children}
    </div>,
    document.body,
  );
}

/** the items of a menu, by group */
export function Menu({ groups, onDone }: { groups: MenuGroup[]; onDone: () => void }) {
  return (
    <div className="k-menu" role="menu">
      {groups
        .filter((g) => g.items.length)
        .map((g, i) => (
          <div key={i} className="k-menu-group" role="group" aria-label={g.title}>
            {g.title && <span className="k-kicker">{g.title}</span>}
            {g.items.map((it, j) => (
              <button
                key={j}
                role="menuitem"
                className={`k-menu-item ${it.danger ? 'danger' : ''} ${it.on ? 'on' : ''}`}
                disabled={it.disabled}
                onClick={() => {
                  onDone();
                  it.onSelect();
                }}
              >
                {it.icon && <Icon name={it.icon} size={18} />}
                <span className="k-menu-text">
                  <b>{it.label}</b>
                  {it.detail && <small>{it.detail}</small>}
                </span>
                {it.on && <Icon name="check" size={18} className="k-menu-check" />}
              </button>
            ))}
          </div>
        ))}
    </div>
  );
}

/** a button that opens a menu; `groups` is computed when it opens. Without children: a « ⋯ » icon button */
export function MenuButton({ label, groups, children, kind = 'plain', className = '', width, header }: { label: string; groups: () => MenuGroup[]; children?: ReactNode; kind?: 'plain' | 'soft' | 'primary' | 'row'; className?: string; width?: number; header?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const close = () => setOpen(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        className={kind === 'row' ? `k-menubtn-row ${className}` : `k-btn ${children ? '' : 'icon'} ${kind === 'soft' ? '' : kind} ${className}`}
        aria-label={label}
        title={children ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        {children ?? <Icon name="plus" size={20} />}
      </button>
      {open && (
        <Popover anchor={ref.current} onClose={close} label={label} width={width}>
          {header}
          <Menu groups={groups()} onDone={close} />
        </Popover>
      )}
    </>
  );
}

/** a light panel opened from anywhere (a 3D object, a notification, the keyboard): a bottom sheet on phones, a small
 *  window on computers, closed after the choice. One at a time; <SheetHost /> is rendered by the game screen. */
interface SheetOpen {
  label: string;
  width?: number;
  anchor: HTMLElement | null;
  render: (close: () => void) => ReactNode;
}

let sheet: SheetOpen | null = null;
const sheetListeners = new Set<() => void>();
const setSheet = (v: SheetOpen | null) => {
  sheet = v;
  sheetListeners.forEach((l) => l());
};

export function openSheet(label: string, render: (close: () => void) => ReactNode, opts: { anchor?: HTMLElement | null; width?: number } = {}): void {
  setSheet({ label, render, anchor: opts.anchor ?? null, width: opts.width });
}

export function closeSheet(): void {
  setSheet(null);
}

export function SheetHost() {
  const s = useSyncExternalStore(
    (l) => {
      sheetListeners.add(l);
      return () => sheetListeners.delete(l);
    },
    () => sheet,
    () => null,
  );
  if (!s) return null;
  return (
    <Popover anchor={s.anchor} onClose={closeSheet} label={s.label} width={s.width ?? 340}>
      {s.render(closeSheet)}
    </Popover>
  );
}
