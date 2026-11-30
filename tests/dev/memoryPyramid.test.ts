import { describe, expect, it } from 'vitest';
import { MID_SLOTS, NONE_LINE, TOP, type FactId, type MidNode, type MidSlotId, type TopNode } from '../../src/dev/memorySpike/content';
import {
  branchOf,
  clearMid,
  emptyState,
  isComplete,
  placeMid,
  placeTop,
  topQuestion,
  tryBundle,
  type PyramidState,
} from '../../src/dev/memorySpike/rules';

/** The cards of the bundle that offers `node` in `slot`. */
function cardsFor(slot: MidSlotId, node: MidNode): readonly FactId[] {
  const s = MID_SLOTS.find((x) => x.id === slot)!;
  const b = s.bundles.find((x) => x.result.kind === 'options' && x.result.options.some((o) => o.node === node))!;
  return b.cards;
}

const RIGHT: Record<MidSlotId, MidNode> = { whoStruck: 'A', whoScolded: 'B', howSent: 'C' };

function withMid(mid: Partial<Record<MidSlotId, MidNode>>, top: TopNode): PyramidState {
  let s = emptyState();
  for (const slot of ['whoStruck', 'whoScolded', 'howSent'] as const) {
    const node = mid[slot] ?? RIGHT[slot];
    s = placeMid(s, slot, cardsFor(slot, node), node);
  }
  return placeTop(s, top);
}

const allCorrect = (): PyramidState => withMid({}, 'T_ok');

describe('pyramid state', () => {
  it('bundle is order-insensitive', () => {
    expect(tryBundle('whoStruck', ['scoldHand', 'strikeLine'])).toEqual(tryBundle('whoStruck', ['strikeLine', 'scoldHand']));
    expect(tryBundle('whoStruck', ['strikeLine', 'scoldHand']).kind).toBe('options');
  });
  it('same card twice is none', () => {
    expect(tryBundle('whoStruck', ['strikeLine', 'strikeLine'])).toEqual({ kind: 'none', line: NONE_LINE });
  });
  it('partial and none bundles', () => {
    expect(tryBundle('howSent', ['bodyHand', 'cover']).kind).toBe('partial');
    expect(tryBundle('howSent', ['strikeLine', 'scoldWords'])).toEqual({ kind: 'none', line: NONE_LINE });
  });
  it('topQuestion waits for all three mid slots', () => {
    let s = placeMid(emptyState(), 'whoStruck', ['strikeLine', 'scoldHand'], 'A');
    s = placeMid(s, 'whoScolded', ['scoldHand', 'scoldWords'], 'B');
    expect(topQuestion(s)).toBeNull();
    s = placeMid(s, 'howSent', ['folds', 'cover'], 'C');
    expect(topQuestion(s)).toBe(TOP.ok);
  });
  it('top question follows first wrong', () => {
    let s = placeMid(emptyState(), 'whoStruck', ['strikeLine', 'bodyHand'], 'A_');
    s = placeMid(s, 'whoScolded', ['scoldHand', 'scoldWords'], 'B');
    s = placeMid(s, 'howSent', ['folds', 'cover'], 'C_');
    expect(branchOf(s)).toBe('A_');
    expect(topQuestion(s)).toBe(TOP.A_);
  });
  it('changing a layer-2 slot clears top', () => {
    let s = allCorrect();
    expect(isComplete(s)).toBe(true);
    s = placeMid(s, 'whoScolded', ['scoldHand', 'scoldWords'], 'B_');
    expect(s.top).toBeNull();
    expect(topQuestion(s)).toBe(TOP.B_);
    s = clearMid(s, 'whoScolded');
    expect(s.mid.whoScolded).toBeUndefined();
    expect(topQuestion(s)).toBeNull();
  });
  it('state functions do not mutate', () => {
    const s0 = emptyState();
    placeMid(s0, 'whoStruck', ['strikeLine', 'scoldHand'], 'A');
    expect(s0.mid.whoStruck).toBeUndefined();
  });
});
