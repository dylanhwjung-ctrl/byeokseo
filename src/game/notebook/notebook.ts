import type { MarkId } from '../inspect/marks';
import { markDef } from '../inspect/letterContent';
import { BLANK_IDS, LEDGER_BLANKS, blankDef, type BlankDef, type BlankId } from './ledgerContent';

export type { BlankId, BlankDef } from './ledgerContent';

/** Chapter 1 is the only chapter so far. */
export const CHAPTER = 1;

/** How many correct, unlocked blanks lock together (Obra Dinn's rule). */
export const LOCK_BATCH = 3;

/**
 * 수첩: the investigator's ledger. `found` are the traces seen on the original letter (in the
 * order found); `answers` the option picked per blank; `locked` the blanks set in ink (in the
 * order they set); `confirmed` the original is closed: no more traces (the answers that are not
 * locked can still change).
 */
export interface NotebookState {
  found: MarkId[];
  answers: Partial<Record<BlankId, string>>;
  locked: BlankId[];
  confirmed: boolean;
}

export type TableauId = 'T1' | 'T2' | 'T3';

export function emptyNotebook(): NotebookState {
  return { found: [], answers: {}, locked: [], confirmed: false };
}

/** A trace was found on the letter (once; ignored once the original is closed). */
export function withFound(s: NotebookState, id: MarkId): NotebookState {
  if (s.confirmed || s.found.includes(id)) return s;
  return { ...s, found: [...s.found, id] };
}

/** Whether the blank can be answered in this chapter. */
export function isOpen(b: BlankDef, chapter = CHAPTER): boolean {
  return b.opensIn <= chapter && b.options.length > 0;
}

const isCorrect = (s: NotebookState, b: BlankDef) => b.answer !== null && s.answers[b.id] === b.answer;

/** Locks batches of three correct, unlocked, open blanks, lowest numbers first. */
function settle(s: NotebookState, chapter: number): NotebookState {
  const ready = LEDGER_BLANKS.filter((b) => isOpen(b, chapter) && !s.locked.includes(b.id) && isCorrect(s, b)).map((b) => b.id);
  if (ready.length < LOCK_BATCH) return s;
  const n = ready.length - (ready.length % LOCK_BATCH);
  return { ...s, locked: [...s.locked, ...ready.slice(0, n)] };
}

/**
 * Picks an option for a blank (null clears it), then locks what is ready. Unchanged (same object)
 * for a locked blank, a blank not open in this chapter or an option it does not have.
 */
export function withAnswer(s: NotebookState, id: BlankId, option: string | null, chapter = CHAPTER): NotebookState {
  const b = blankDef(id);
  if (s.locked.includes(id) || !isOpen(b, chapter)) return s;
  if (option !== null && !b.options.includes(option)) return s;
  if ((s.answers[id] ?? null) === option) return s;
  const answers = { ...s.answers };
  if (option === null) delete answers[id];
  else answers[id] = option;
  return settle({ ...s, answers }, chapter);
}

/** Blanks locked by going from `prev` to `next`. */
export function newlyLocked(prev: NotebookState, next: NotebookState): BlankId[] {
  return next.locked.filter((id) => !prev.locked.includes(id));
}

/** The original goes back into the chest: no more traces. */
export function confirm(s: NotebookState): NotebookState {
  return s.confirmed ? s : { ...s, confirmed: true };
}

/** Locked blanks out of the blanks with a verdict open in this chapter (`굳은 칸 n / 6`). */
export function lockProgress(s: NotebookState, chapter = CHAPTER): { locked: number; total: number } {
  const open = LEDGER_BLANKS.filter((b) => isOpen(b, chapter) && b.answer !== null);
  return { locked: open.filter((b) => s.locked.includes(b.id)).length, total: open.length };
}

/** The traces a blank rests on that were found, in the order found (design and tests only). */
export function evidenceFor(b: BlankDef, found: readonly MarkId[]): MarkId[] {
  return found.filter((m) => b.evidence.includes(m));
}

/** The scenes the found traces open (T1 · T2 · T3, once each, in order). */
export function availableTableaux(found: readonly MarkId[]): TableauId[] {
  const out = new Set<TableauId>();
  for (const id of found) {
    const t = markDef(id).tableau;
    if (t) out.add(t);
  }
  return [...out].sort();
}

/** Whether `answers` / `locked` hold together (a save read back): real blanks and options, locks only on right answers. */
export function isLedgerShape(answers: unknown, locked: unknown): boolean {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return false;
  const a = answers as Record<string, unknown>;
  for (const [k, v] of Object.entries(a)) {
    if (!BLANK_IDS.includes(k as BlankId) || typeof v !== 'string') return false;
    const b = blankDef(k as BlankId);
    if (!isOpen(b) || !b.options.includes(v)) return false;
  }
  if (!Array.isArray(locked) || new Set(locked).size !== locked.length) return false;
  return locked.every((k) => BLANK_IDS.includes(k as BlankId) && blankDef(k as BlankId).answer === a[k as string]);
}
