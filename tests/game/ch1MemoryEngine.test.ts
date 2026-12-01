import { describe, expect, it } from 'vitest';
import { MID_SLOTS, type MidOption } from '../../src/game/memory/ch1Data';
import {
  applyReplayOutcome,
  branchOf,
  buildReplay,
  canPlayReplay,
  clearMid,
  computeStars,
  emptyState,
  evaluateBundle,
  heldShots,
  placeMid,
  placeTop,
  remainingHints,
  topSpecOf,
  useHint,
  type PyramidState,
} from '../../src/game/memory/pyramidEngine';

function opt(slot: 'whoStruck' | 'relation' | 'route', optionId: string): MidOption {
  for (const rule of MID_SLOTS[slot].rules) {
    const found = rule.options?.find((o) => o.id === optionId);
    if (found) return found;
  }
  throw new Error(`Missing option ${optionId} in ${slot}`);
}

function withAllCorrectMid(): PyramidState {
  let s = emptyState();
  s = placeMid(s, 'whoStruck', ['C3', 'C4'], opt('whoStruck', 'A_yes'));
  s = placeMid(s, 'relation', ['C2', 'C4'], opt('relation', 'B_teacher'));
  s = placeMid(s, 'route', ['C5', 'C1'], opt('route', 'C_twice'));
  return s;
}

describe('Ch1 Memory Pyramid Engine', () => {
  it('evaluates Layer 2 bundles order-insensitively and rejects duplicates', () => {
    expect(evaluateBundle('whoStruck', 'C3', 'C3').kind).toBe('duplicate');

    const r1 = evaluateBundle('whoStruck', 'C3', 'C4');
    const r2 = evaluateBundle('whoStruck', 'C4', 'C3');
    expect(r1.kind).toBe('options');
    expect(r2.kind).toBe('options');
    if (r1.kind === 'options' && r2.kind === 'options') {
      expect(r1.options.map((o) => o.id)).toEqual(r2.options.map((o) => o.id));
    }

    // Designed wrong pair C2 + C3 has an answer option and a partial nudge option
    const wrongPair = evaluateBundle('whoStruck', 'C2', 'C3');
    expect(wrongPair.kind).toBe('options');
    if (wrongPair.kind === 'options') {
      expect(wrongPair.options[0].answerId).toBe('A_');
      expect(wrongPair.options[1].answerId).toBeUndefined();
      expect(wrongPair.options[1].nudgeLine).toContain('누가 먹줄을 그은 거지');
    }

    // Partial pairs for relation & route
    expect(evaluateBundle('relation', 'C1', 'C2').kind).toBe('partial');
    expect(evaluateBundle('relation', 'C4', 'C1').kind).toBe('partial');
    expect(evaluateBundle('route', 'C1', 'C2').kind).toBe('partial');
    expect(evaluateBundle('route', 'C1', 'C4').kind).toBe('partial');

    // Unrelated pairs
    expect(evaluateBundle('whoStruck', 'C1', 'C5').kind).toBe('none');
    expect(evaluateBundle('relation', 'C3', 'C5').kind).toBe('none');
    expect(evaluateBundle('route', 'C2', 'C3').kind).toBe('none');
  });

  it('clears Layer 3 whenever Layer 2 is edited or cleared', () => {
    let s = withAllCorrectMid();
    s = placeTop(s, 'T_ok');
    expect(canPlayReplay(s)).toBe(true);

    const edited = placeMid(s, 'route', ['C5', 'C1'], opt('route', 'C_once'));
    expect(edited.top).toBeNull();
    expect(branchOf(edited)).toBe('C_');

    const cleared = clearMid(s, 'whoStruck');
    expect(cleared.top).toBeNull();
    expect(branchOf(cleared)).toBeNull();
  });

  it('prioritizes chronologically earliest Layer 2 wrong answer for Layer 3 branch', () => {
    // A' + B1' + C' -> A' wins (Act 2)
    let s = emptyState();
    s = placeMid(s, 'whoStruck', ['C2', 'C3'], opt('whoStruck', 'A_self'));
    s = placeMid(s, 'relation', ['C2', 'C4'], opt('relation', 'B_friend'));
    s = placeMid(s, 'route', ['C5', 'C1'], opt('route', 'C_once'));
    expect(branchOf(s)).toBe('A_');
    expect(topSpecOf(s)?.question).toContain('직접 먹줄을 그었는가');

    // Fix A -> B1' + C' -> B1' wins (Act 3)
    s = placeMid(s, 'whoStruck', ['C3', 'C4'], opt('whoStruck', 'A_yes'));
    expect(branchOf(s)).toBe('B1_');

    // Change B1' to B2' -> B2' wins (Act 3)
    s = placeMid(s, 'relation', ['C2', 'C4'], opt('relation', 'B_father'));
    expect(branchOf(s)).toBe('B2_');

    // Fix B -> C' wins (Act 4)
    s = placeMid(s, 'relation', ['C2', 'C4'], opt('relation', 'B_teacher'));
    expect(branchOf(s)).toBe('C_');

    // Fix C -> ok
    s = placeMid(s, 'route', ['C5', 'C1'], opt('route', 'C_twice'));
    expect(branchOf(s)).toBe('ok');
  });

  it('produces all 6 contradiction stops with exact acts, clash cards, and return behavior', () => {
    // 1) A' -> stops at Act 2, clash C3, clears top on return
    let sA = withAllCorrectMid();
    sA = placeMid(sA, 'whoStruck', ['C2', 'C3'], opt('whoStruck', 'A_self'));
    sA = placeTop(sA, 'TA_1');
    const pA = buildReplay(sA);
    expect(pA.outcome).toBe('stop');
    expect(pA.shots.length).toBe(2);
    expect(pA.stop?.stopActIndex).toBe(2);
    expect(pA.stop?.clashCards).toEqual(['C3']);
    expect(pA.stop?.blameSlot).toBe('whoStruck');
    const afterA = applyReplayOutcome(sA, pA);
    expect(afterA.top).toBeNull();
    expect(afterA.failedReplays).toBe(1);

    // 2) B1' -> stops at Act 3, clash C2
    let sB1 = withAllCorrectMid();
    sB1 = placeMid(sB1, 'relation', ['C2', 'C4'], opt('relation', 'B_friend'));
    sB1 = placeTop(sB1, 'TB1_1');
    const pB1 = buildReplay(sB1);
    expect(pB1.stop?.stopActIndex).toBe(3);
    expect(pB1.stop?.clashCards).toEqual(['C2']);
    expect(pB1.stop?.blameSlot).toBe('relation');

    // 3) B2' -> stops at Act 3, clash C2
    let sB2 = withAllCorrectMid();
    sB2 = placeMid(sB2, 'relation', ['C2', 'C4'], opt('relation', 'B_father'));
    sB2 = placeTop(sB2, 'TB2_1');
    const pB2 = buildReplay(sB2);
    expect(pB2.stop?.stopActIndex).toBe(3);
    expect(pB2.stop?.clashCards).toEqual(['C2']);
    expect(pB2.stop?.blameSlot).toBe('relation');

    // 4) C' -> stops at Act 4, clash C5
    let sC = withAllCorrectMid();
    sC = placeMid(sC, 'route', ['C5', 'C1'], opt('route', 'C_once'));
    sC = placeTop(sC, 'TC_1');
    const pC = buildReplay(sC);
    expect(pC.stop?.stopActIndex).toBe(4);
    expect(pC.stop?.clashCards).toEqual(['C5']);
    expect(pC.stop?.blameSlot).toBe('route');

    // 5) Layer 3 wrong ① conspire -> stops at Act 4, clash C3+C4, keeps Layer 2
    const sT1 = placeTop(withAllCorrectMid(), 'T_conspire');
    const pT1 = buildReplay(sT1);
    expect(pT1.stop?.stopActIndex).toBe(4);
    expect(pT1.stop?.clashCards).toEqual(['C3', 'C4']);
    expect(pT1.stop?.blameSlot).toBe('top');
    const afterT1 = applyReplayOutcome(sT1, pT1);
    expect(afterT1.mid.whoStruck).not.toBeNull();
    expect(afterT1.top?.answerId).toBe('T_conspire');

    // 6) Layer 3 wrong ② report -> stops at Act 4, clash C3+C4+C1
    const sT2 = placeTop(withAllCorrectMid(), 'T_report');
    const pT2 = buildReplay(sT2);
    expect(pT2.stop?.stopActIndex).toBe(4);
    expect(pT2.stop?.clashCards).toEqual(['C3', 'C4', 'C1']);
    expect(pT2.stop?.blameSlot).toBe('top');
  });

  it('completes all 5 acts on A + B + C + T_ok and fast-skips unchanged leading shots', () => {
    // First fail at Act 4 (conspire): Acts 1, 2, 3 are canonical, Act 4 stops
    let s = placeTop(withAllCorrectMid(), 'T_conspire');
    const failPlan = buildReplay(s);
    s = applyReplayOutcome(s, failPlan);

    // Fix top to T_ok -> Acts 1, 2, 3 match previous replay -> heldShots = 3
    s = placeTop(s, 'T_ok');
    const winPlan = buildReplay(s);
    expect(winPlan.outcome).toBe('complete');
    expect(winPlan.shots.length).toBe(5);
    expect(heldShots(s.lastReplayShots, winPlan.shots)).toBe(3);

    const done = applyReplayOutcome(s, winPlan);
    expect(done.completed).toBe(true);
    expect(computeStars(done)).toBe(2); // 1 failed replay -> 2 stars
  });

  it('enforces 3-hint limit, post-stop clash-card -> slot progression, and star rules', () => {
    let s = emptyState();
    expect(computeStars(s)).toBe(3);
    expect(remainingHints(s)).toBe(3);

    // Trigger stop at Act 3 (B1')
    s = withAllCorrectMid();
    s = placeMid(s, 'relation', ['C2', 'C4'], opt('relation', 'B_friend'));
    s = placeTop(s, 'TB1_1');
    s = applyReplayOutcome(s, buildReplay(s));

    // Hint 1 after stop -> clash cards (C2)
    const h1 = useHint(s)!;
    expect(h1.hint.kind).toBe('cards');
    expect(h1.hint.cards).toEqual(['C2']);
    s = h1.state;

    // Hint 2 on same stop -> blamed slot (relation)
    const h2 = useHint(s)!;
    expect(h2.hint.kind).toBe('slot');
    expect(h2.hint.slot).toBe('relation');
    s = h2.state;

    // Hint 3 -> last allowed hint
    const h3 = useHint(s)!;
    s = h3.state;
    expect(remainingHints(s)).toBe(0);

    // Hint 4 -> blocked
    expect(useHint(s)).toBeNull();

    // Any hint used -> 0 stars
    expect(computeStars(s)).toBe(0);

    // Verify 3+ fails without hints -> 1 star
    let sManyFails = placeTop(withAllCorrectMid(), 'T_conspire');
    for (let i = 0; i < 3; i += 1) {
      sManyFails = applyReplayOutcome(sManyFails, buildReplay(sManyFails));
    }
    expect(computeStars(sManyFails)).toBe(1);
  });
});
