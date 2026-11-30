/**
 * SPIKE (throwaway, `?lab=memory`): the pyramid's rules, free of the DOM. States are values: every
 * function returns a new state.
 */
import { MID_SLOTS, NONE_LINE, TOP, type Branch, type FactId, type MidNode, type MidSlotId, type Option, type TopNode, type TopQuestion } from './content';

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
