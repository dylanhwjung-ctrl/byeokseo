import type { MarkId } from '../inspect/marks';
import { markDef } from '../inspect/letterContent';

export const NOTEBOOK_SLOTS = 4;

/**
 * 수첩: the investigator's ledger. `found` are the traces seen on the original letter (in the
 * order found); `slots` the four that were copied into the notebook; `confirmed` is the lock:
 * once the original goes back into the chest, the notebook can no longer change.
 */
export interface NotebookState {
  found: MarkId[];
  slots: (MarkId | null)[];
  confirmed: boolean;
}

export type TableauId = 'T1' | 'T2' | 'T3';

export function emptyNotebook(): NotebookState {
  return { found: [], slots: Array.from({ length: NOTEBOOK_SLOTS }, () => null), confirmed: false };
}

/** A trace was found on the letter (once; ignored after the lock). */
export function withFound(s: NotebookState, id: MarkId): NotebookState {
  if (s.confirmed || s.found.includes(id)) return s;
  return { ...s, found: [...s.found, id] };
}

/** Copies a found trace into the first empty slot. Nothing changes if full, locked, not found or already copied. */
export function copyToSlot(s: NotebookState, id: MarkId): NotebookState {
  if (s.confirmed || !s.found.includes(id) || s.slots.includes(id)) return s;
  const i = s.slots.indexOf(null);
  if (i < 0) return s;
  const slots = [...s.slots];
  slots[i] = id;
  return { ...s, slots };
}

/** Clears a slot. Nothing changes once confirmed. */
export function removeFromSlot(s: NotebookState, index: number): NotebookState {
  if (s.confirmed || index < 0 || index >= s.slots.length || s.slots[index] === null) return s;
  const slots = [...s.slots];
  slots[index] = null;
  return { ...s, slots };
}

/** All four slots filled and not yet locked. */
export function canConfirm(s: NotebookState): boolean {
  return !s.confirmed && s.slots.length === NOTEBOOK_SLOTS && s.slots.every((x) => x !== null);
}

export function confirm(s: NotebookState): NotebookState {
  return canConfirm(s) ? { ...s, confirmed: true } : s;
}

/** The scenes the copied traces open (T1 · T2 · T3, once each, in order). */
export function availableTableaux(s: NotebookState): TableauId[] {
  const out = new Set<TableauId>();
  for (const id of s.slots) {
    const t = id ? markDef(id).tableau : undefined;
    if (t) out.add(t);
  }
  return [...out].sort();
}
