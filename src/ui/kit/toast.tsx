// Short messages that appear for a few seconds (a refused command, a confirmation), and dispatch helper that shows
// the refusal. The shell renders <Toaster /> once; panels just call toast() or act().
import { useSyncExternalStore } from 'react';
import type { Command, CommandResult } from '../../engine/core/commands';
import { store } from '../../game/store';
import { Icon } from './icons';

export type ToastTone = 'info' | 'ok' | 'bad';

interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
}

let items: ToastItem[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** shows a short message for a few seconds ('bad' for a refusal, 'ok' for a success) */
export function toast(text: string, tone: ToastTone = 'info'): void {
  // the same message twice in a row is shown once
  if (items.some((t) => t.text === text)) return;
  const id = ++seq;
  items = [...items.slice(-2), { id, text, tone }];
  notify();
  setTimeout(() => dismiss(id), tone === 'bad' ? 4500 : 3200);
}

/** removes every message (when leaving the game screen) */
export function clearToasts(): void {
  items = [];
  notify();
}

function dismiss(id: number) {
  items = items.filter((t) => t.id !== id);
  notify();
}

/** store.dispatch, plus a message: the refusal reason when it fails, `success` when it works (if given) */
export function act(cmd: Command, success?: string): CommandResult {
  const r = store.dispatch(cmd);
  if (!r.ok) toast(r.reason, 'bad');
  else if (success) toast(success, 'ok');
  return r;
}

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => items,
  );
  return (
    <div className="k-toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <button key={t.id} className={`k-toast ${t.tone}`} onClick={() => dismiss(t.id)}>
          <Icon name={t.tone === 'bad' ? 'alert' : t.tone === 'ok' ? 'check' : 'info'} size={18} />
          <span>{t.text}</span>
        </button>
      ))}
    </div>
  );
}
