/**
 * SPIKE (throwaway, `?lab=memory`): the pyramid's rules, free of the DOM. States are values: every
 * function returns a new state.
 */
import {
  MID_SLOTS,
  NONE_LINE,
  TOP,
  CORRECT,
  type Branch,
  type FactId,
  type MidNode,
  type MidSlotId,
  type Option,
  type SceneArt,
  type SlotId,
  type TopNode,
  type TopQuestion,
} from './content';

export interface Placed<N> {
  cards: readonly FactId[];
  node: N;
}

export interface PyramidState {
  mid: Partial<Record<MidSlotId, Placed<MidNode>>>;
  top: Placed<TopNode> | null;
}

export const emptyState = (): PyramidState => ({ mid: {}, top: null });

export type BundleResult =
  | { kind: 'options'; options: readonly Option<MidNode>[] }
  | { kind: 'partial'; line: string }
  | { kind: 'none'; line: string };

const MID_ORDER: readonly MidSlotId[] = ['whoStruck', 'whoScolded', 'howSent'];
const key = (cards: readonly FactId[]) => [...cards].sort().join('+');

export function tryBundle(slot: MidSlotId, cards: readonly FactId[]): BundleResult {
  const none = { kind: 'none', line: NONE_LINE } as const;
  if (cards.length !== 2 || cards[0] === cards[1]) return none;
  const s = MID_SLOTS.find((x) => x.id === slot)!;
  const b = s.bundles.find((x) => key(x.cards) === key(cards));
  return b ? b.result : none;
}

export function placeMid(s: PyramidState, slot: MidSlotId, cards: readonly FactId[], node: MidNode): PyramidState {
  return { mid: { ...s.mid, [slot]: { cards: [...cards], node } }, top: null };
}

export function clearMid(s: PyramidState, slot: MidSlotId): PyramidState {
  const mid = { ...s.mid };
  delete mid[slot];
  return { mid, top: null };
}

export function branchOf(s: PyramidState): Branch | null {
  if (!MID_ORDER.every((k) => s.mid[k])) return null;
  for (const k of MID_ORDER) {
    const n = s.mid[k]!.node;
    if (n === 'A_' || n === 'B_' || n === 'C_') return n;
  }
  return 'ok';
}

export function topQuestion(s: PyramidState): TopQuestion | null {
  const b = branchOf(s);
  return b ? TOP[b] : null;
}

export function placeTop(s: PyramidState, node: TopNode): PyramidState {
  const cards = MID_ORDER.flatMap((k) => s.mid[k]?.cards ?? []);
  return { mid: s.mid, top: { cards, node } };
}

export function isComplete(s: PyramidState): boolean {
  return branchOf(s) !== null && s.top !== null;
}

/* ---------- replay ---------- */

export interface Shot {
  key: string;
  source: SlotId | null;
  art: SceneArt;
  caption?: string;
}

export interface Stop {
  at: number;
  slot: SlotId;
  clue: FactId;
  reaction: string;
}

export interface Replay {
  shots: Shot[];
  stop: Stop | null;
}

/**
 * The memory as the player built it, in time order. The replay stops at the first shot whose
 * picture disagrees with a clue; the stop names the shot's own slot. Call only when isComplete(s).
 */
export function buildReplay(s: PyramidState): Replay {
  const mid = (k: MidSlotId) => s.mid[k]!.node;
  const branch = branchOf(s)!;
  const topNode = s.top!.node;
  const shots: Shot[] = [];
  let stop: Stop | null = null;
  const push = (shot: Shot, broken?: { clue: FactId; reaction: string }) => {
    const at = shots.push(shot) - 1;
    if (broken && !stop) stop = { at, slot: shot.source!, ...broken };
  };

  push({ key: 'write', source: null, art: { kind: 'write' } });

  const a = mid('whoStruck');
  push(
    { key: 'strike', source: 'whoStruck', art: { kind: 'strike', who: a === 'A' ? 'teacher' : 'writer' } },
    a === 'A' ? undefined : { clue: 'strikeLine', reaction: '음? 지운 줄이 저렇게 짙었나?' },
  );

  const b = mid('whoScolded');
  push(
    { key: 'scold', source: 'whoScolded', art: { kind: 'scold', who: b === 'B' ? 'teacher' : 'father' } },
    b === 'B' ? undefined : { clue: 'scoldWords', reaction: "음? '내 서당'이라고 썼는데?" },
  );

  const reported = branch === 'ok' && topNode !== CORRECT.top;
  const caption = branch === 'ok' ? undefined : TOP[branch].options.find((o) => o.node === topNode)?.text;
  push(
    { key: 'cover', source: 'top', art: { kind: 'cover', who: reported ? 'teacher' : 'writer' }, ...(caption ? { caption } : {}) },
    reported ? { clue: 'cover', reaction: '음? 겉면 글씨는 짙었는데.' } : undefined,
  );

  const c = mid('howSent');
  if (c === 'C') {
    push({ key: 'hand1', source: 'howSent', art: { kind: 'hand', from: 'teacher', to: 'writer' } });
    push({ key: 'hand2', source: 'howSent', art: { kind: 'hand', from: 'writer', to: 'friend' } });
  } else {
    push({ key: 'hand1', source: 'howSent', art: { kind: 'hand', from: 'writer', to: 'official' } });
  }
  push(
    { key: 'unfold', source: 'howSent', art: { kind: 'unfold', folds: c === 'C' ? 2 : 1 } },
    c === 'C' ? undefined : { clue: 'folds', reaction: '음? 접힌 모양이 두 가지였는데.' },
  );

  push({ key: 'up', source: null, art: { kind: 'up' } });
  push({ key: 'end', source: null, art: { kind: 'end' }, caption: '"식기 전에 마시게."' });
  return { shots, stop };
}

/* ---------- score and hints ---------- */

export type Step = { t: 'replay'; ok: boolean } | { t: 'hint' };

export const HINTS_PER_TURN = 3;

export function scoreTurn(steps: readonly Step[]): { stars: 0 | 1 | 2 | 3; detours: number; hinted: boolean } {
  const hinted = steps.some((x) => x.t === 'hint');
  const detours = steps.filter((x) => x.t === 'replay' && !x.ok).length;
  const stars = hinted ? 0 : detours === 0 ? 3 : detours <= 2 ? 2 : 1;
  return { stars, detours, hinted };
}

/**
 * Before a replay: for the first slot that is empty or wrong, a card of the right pair that is not
 * already in it; when the slot holds the right pair with the wrong conclusion, the slot itself.
 */
export function nextHint(
  s: PyramidState,
  pending: Partial<Record<MidSlotId, readonly FactId[]>>,
): { card: FactId } | { slot: MidSlotId } | null {
  for (const slot of MID_SLOTS) {
    const placed = s.mid[slot.id];
    if (placed?.node === CORRECT.mid[slot.id]) continue;
    const inSlot = placed?.cards ?? pending[slot.id] ?? [];
    const missing = slot.correct.find((c) => !inSlot.includes(c));
    return missing ? { card: missing } : { slot: slot.id };
  }
  return null;
}

/**
 * How many leading shots of `next` may play fast: shots before the last stop that are unchanged
 * (same key and picture). The new stop shot never plays fast.
 */
export function heldShots(prev: Replay | null, next: Replay): number {
  if (!prev?.stop) return 0;
  let i = 0;
  while (
    i < prev.stop.at &&
    i < next.shots.length &&
    next.shots[i].key === prev.shots[i].key &&
    JSON.stringify(next.shots[i].art) === JSON.stringify(prev.shots[i].art) &&
    i !== next.stop?.at
  )
    i++;
  return i;
}

/** After a stop: 1 lights the clue the shot disagrees with, 2 the slot to fix. */
export function stopHint(stop: Stop, level: 1 | 2): { clue: FactId } | { slot: SlotId } {
  return level === 1 ? { clue: stop.clue } : { slot: stop.slot };
}
