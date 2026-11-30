import { describe, expect, it } from 'vitest';
import { MID_SLOTS, NONE_LINE, TOP, type FactId, type MidNode, type MidSlotId, type TopNode } from '../../src/dev/memorySpike/content';
import {
  branchOf,
  buildReplay,
  clearMid,
  heldShots,
  nextHint,
  scoreTurn,
  type Step,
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

describe('replay', () => {
  it('all correct plays to the end', () => {
    const r = buildReplay(allCorrect());
    expect(r.stop).toBeNull();
    expect(r.shots.map((x) => x.key)).toEqual(['write', 'strike', 'scold', 'cover', 'hand1', 'hand2', 'unfold', 'up', 'end']);
  });
  it('A_ stops at strike', () => {
    const r = buildReplay(withMid({ whoStruck: 'A_' }, 'T_fear'));
    expect(r.stop).toMatchObject({ at: 1, slot: 'whoStruck', clue: 'strikeLine' });
  });
  it('teacher reported stops at cover', () => {
    const r = buildReplay(withMid({}, 'T_teacherReported'));
    expect(r.stop).toMatchObject({ at: 3, slot: 'top', clue: 'cover' });
  });
  it('C_ has one hand-over and marks howSent', () => {
    const r = buildReplay(withMid({ howSent: 'C_' }, 'T_anger'));
    expect(r.shots.map((x) => x.key)).toEqual(['write', 'strike', 'scold', 'cover', 'hand1', 'unfold', 'up', 'end']);
    expect(r.stop).toMatchObject({ at: 5, slot: 'howSent', clue: 'folds' });
  });
  it('two wrongs stop at the first', () => {
    const r = buildReplay(withMid({ whoScolded: 'B_', howSent: 'C_' }, 'T_fatherReturned'));
    expect(r.stop?.slot).toBe('whoScolded');
  });
  it('replaying unchanged wrong state counts again', () => {
    const s = withMid({ whoStruck: 'A_' }, 'T_fear');
    const steps: Step[] = [
      { t: 'replay', ok: buildReplay(s).stop === null },
      { t: 'replay', ok: buildReplay(s).stop === null },
    ];
    expect(scoreTurn(steps).detours).toBe(2);
  });
  it('stars', () => {
    expect(scoreTurn([{ t: 'replay', ok: true }]).stars).toBe(3);
    expect(scoreTurn([{ t: 'replay', ok: false }, { t: 'replay', ok: true }]).stars).toBe(2);
    expect(
      scoreTurn([{ t: 'replay', ok: false }, { t: 'replay', ok: false }, { t: 'replay', ok: false }, { t: 'replay', ok: true }]).stars,
    ).toBe(1);
    expect(scoreTurn([{ t: 'hint' }, { t: 'replay', ok: true }])).toEqual({ stars: 0, detours: 0, hinted: true });
  });
  it('next hint lights a card not already in the slot, or the slot itself', () => {
    expect(nextHint(emptyState(), {})).toEqual({ card: 'strikeLine' });
    expect(nextHint(emptyState(), { whoStruck: ['strikeLine'] })).toEqual({ card: 'scoldHand' });
    expect(nextHint(withMid({ whoScolded: 'B_' }, 'T_fatherReturned'), {})).toEqual({ slot: 'whoScolded' });
    expect(nextHint(allCorrect(), {})).toBeNull();
  });
  it('held shots: only unchanged shots before the last stop, never the new stop', () => {
    const wrongC = buildReplay(withMid({ howSent: 'C_' }, 'T_anger'));
    const fixed = buildReplay(withMid({}, 'T_ok'));
    expect(heldShots(wrongC, fixed)).toBe(4); // write, strike, scold, cover unchanged; hand1 differs
    expect(heldShots(null, fixed)).toBe(0);
    const nowA = buildReplay(withMid({ whoStruck: 'A_' }, 'T_fear'));
    expect(heldShots(wrongC, nowA)).toBe(1); // strike changed and is the new stop
  });
});
