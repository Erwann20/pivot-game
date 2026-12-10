// Modal dialogs: a generic <Modal> and confirmDialog(), a promise-based « are you sure? » for destructive actions.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

/** a card centred over a dimmed screen; Escape or a tap outside calls onClose (when given) */
export function Modal({ children, onClose, label, className = '' }: { children: ReactNode; onClose?: () => void; label: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('button, input, [tabindex]')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      prev?.focus?.({ preventScroll: true });
    };
  }, [onClose]);
  return (
    <div className="k-scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={box} className={`k-modal ${className}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

interface ConfirmOpts {
  title: string;
  body?: string;
  /** label of the confirm button */
  ok: string;
  cancel?: string;
  danger?: boolean;
}

let pending: (ConfirmOpts & { resolve: (v: boolean) => void }) | null = null;
const listeners = new Set<() => void>();

/** asks the player to confirm; resolves true when confirmed. Needs <DialogHost /> (rendered by the app root). */
export function confirmDialog(opts: ConfirmOpts): Promise<boolean> {
  pending?.resolve(false);
  return new Promise((resolve) => {
    pending = { ...opts, resolve };
    listeners.forEach((l) => l());
  });
}

function close(v: boolean) {
  const p = pending;
  pending = null;
  listeners.forEach((l) => l());
  p?.resolve(v);
}

export function DialogHost() {
  const p = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pending,
  );
  if (!p) return null;
  return (
    <Modal label={p.title} onClose={() => close(false)} className="k-confirm">
      <h2 className="k-modal-title">{p.title}</h2>
      {p.body && <p className="k-modal-body">{p.body}</p>}
      <div className="k-modal-actions">
        <button className="k-btn flex" onClick={() => close(false)}>{p.cancel ?? 'Annuler'}</button>
        <button className={`k-btn flex ${p.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>{p.ok}</button>
      </div>
    </Modal>
  );
}
