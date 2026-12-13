// Short messages that appear for a few seconds (a refused command, a confirmation), and dispatch helper that shows
// the refusal. The shell renders <Toaster /> once; panels just call toast() or act(). An action that can be undone is
// applied at once and its message carries « Annuler » for a few seconds (no confirmation before).
import { useSyncExternalStore } from 'react';
import type { Command, CommandResult } from '../../engine/core/commands';
import { store } from '../../game/store';
import { Icon } from './icons';

export type ToastTone = 'info' | 'ok' | 'bad';

interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
  /** « Annuler »: puts things back as they were */
  undo?: () => void;
  /** a newer message of the same group replaces it */
  group?: string;
}

let items: ToastItem[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** how long a message stays, ms (longer when it can be undone) */
const LIFE = { bad: 4500, ok: 3200, info: 3200, undo: 6000 };

/** shows a short message for a few seconds ('bad' for a refusal, 'ok' for a success); with `undo`, an « Annuler »
 *  button puts things back */
export function toast(text: string, tone: ToastTone = 'info', undo?: () => void, group?: string): void {
  // the same message twice in a row is shown once (the newest undo wins)
  const same = items.find((t) => t.text === text);
  if (same && !undo) return;
  if (same) dismiss(same.id);
  if (group) items = items.filter((t) => t.group !== group);
  const id = ++seq;
  items = [...items.slice(-2), { id, text, tone, undo, group }];
  notify();
  setTimeout(() => dismiss(id), undo ? LIFE.undo : LIFE[tone]);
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

/** store.dispatch, plus a message: the refusal reason when it fails, `success` when it works (if given); with `undo`,
 *  the success message offers « Annuler » (the commands that put things back) */
export function act(cmd: Command, success?: string, undo?: Command[] | (() => void)): CommandResult {
  const r = store.dispatch(cmd);
  if (!r.ok) toast(r.reason, 'bad');
  else if (success) toast(success, 'ok', undo ? (typeof undo === 'function' ? undo : () => undo.forEach((c) => store.dispatch(c))) : undefined);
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
        <div key={t.id} className={`k-toast ${t.tone}`}>
          <button className="k-toast-text" onClick={() => dismiss(t.id)}>
            <Icon name={t.tone === 'bad' ? 'alert' : t.tone === 'ok' ? 'check' : 'info'} size={18} />
            <span>{t.text}</span>
          </button>
          {t.undo && (
            <button
              className="k-toast-undo"
              onClick={() => {
                dismiss(t.id);
                t.undo!();
                toast('Annulé.', 'info');
              }}
            >
              Annuler
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
