import { isCh1Save, type Ch1Save } from './chapter/ch1';

/**
 * The saved game: one slot in localStorage. `ch1` is chapter 1's snapshot (`Ch1.snapshot`): its
 * phase, the notebook, the traces found, the ink state, the runtime's held position, the line on
 * screen and the moments opened.
 */
export interface SaveData {
  v: 1;
  ch1: Ch1Save;
}

export const SAVE_KEY = 'byeokseo.save.v1';

let warned = false;

/** Logs a storage failure once per page (a full or disabled localStorage must not spam). */
function warnOnce(what: string, err: unknown): void {
  if (warned) return;
  warned = true;
  console.warn(`[save] ${what}; the game goes on without saving`, err);
}

/** For tests: log the next storage failure again. */
export function resetSaveWarning(): void {
  warned = false;
}

/** localStorage, or null when the browser refuses it (the getter itself can throw). */
function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch (err) {
    warnOnce('localStorage is not available', err);
    return null;
  }
}

/** Writes the save. Never throws: a full, disabled or blocked localStorage is a no-op (logged once). */
export function saveGame(d: SaveData): void {
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(d));
  } catch (err) {
    warnOnce('cannot write the save', err);
  }
}

/** Reads the save: null when there is none, it is broken JSON, another version or the wrong shape. */
export function loadGame(): SaveData | null {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(SAVE_KEY) ?? null;
  } catch (err) {
    warnOnce('cannot read the save', err);
    return null;
  }
  if (raw === null) return null;
  try {
    const d = JSON.parse(raw) as unknown;
    if (!d || typeof d !== 'object') return null;
    const o = d as { v?: unknown; ch1?: unknown };
    if (o.v !== 1 || !isCh1Save(o.ch1)) return null;
    return { v: 1, ch1: o.ch1 };
  } catch {
    return null;
  }
}

/** Removes the save (`?reset=1`, "처음부터"). Never throws. */
export function clearSave(): void {
  try {
    storage()?.removeItem(SAVE_KEY);
  } catch (err) {
    warnOnce('cannot clear the save', err);
  }
}
