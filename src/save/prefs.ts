// Player preferences kept on the device, outside the saves: defaults for new games and the first-day help.
const KEY = 'pivot.prefs.v1';

export interface Prefs {
  /** pause the game when a decision comes up (default for new games; each game keeps its own setting) */
  autoPause: boolean;
  /** show the first-day help bubbles */
  tips: boolean;
  /** first-day help already finished or dismissed, per save slot */
  tipsDone: Record<string, string[]>;
}

const DEFAULTS: Prefs = { autoPause: true, tips: true, tipsDone: {} };

export function readPrefs(): Prefs {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Prefs>) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writePrefs(patch: Partial<Prefs>): Prefs {
  const next = { ...readPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // ignore: preferences are a comfort
  }
  return next;
}

/** steps of the first-day help already seen in a game */
export function tipsSeen(slot: string): string[] {
  return readPrefs().tipsDone[slot] ?? [];
}

export function markTip(slot: string, step: string): void {
  const p = readPrefs();
  const seen = new Set(p.tipsDone[slot] ?? []);
  seen.add(step);
  writePrefs({ tipsDone: { ...p.tipsDone, [slot]: [...seen] } });
}
