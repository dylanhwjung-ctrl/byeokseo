/**
 * 제1장 기억 공간 3층 피라미드 추리 엔진 (DOM-free, 순수 함수)
 */
import {
  CANONICAL_REPLAY_ACTS,
  CONTRADICTION_STOPS,
  MAX_HINTS,
  MID_SLOT_ORDER,
  MID_SLOTS,
  TOP_BRANCHES,
  type CardId,
  type ContradictionStopSpec,
  type MidAnswerId,
  type MidOption,
  type MidSlotId,
  type ReplayArtKey,
  type StopReasonId,
  type TopAnswerId,
  type TopBranchId,
  type TopBranchSpec,
} from './ch1Data';

export interface MidPlacement {
  readonly cards: readonly [CardId, CardId];
  readonly answerId: MidAnswerId;
  readonly label: string;
  readonly shortLabel: string;
}

export interface TopPlacement {
  readonly branch: TopBranchId;
  readonly answerId: TopAnswerId;
  readonly label: string;
  readonly shortLabel: string;
}

export interface ReplayShot {
  readonly actIndex: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly artKey: ReplayArtKey;
  readonly caption: string;
  readonly isStop: boolean;
}

export interface ReplayPlan {
  readonly outcome: 'complete' | 'stop';
  readonly shots: readonly ReplayShot[];
  readonly stop: ContradictionStopSpec | null;
}

export interface HistoryEntry {
  readonly kind: 'stop' | 'complete';
  readonly actIndex: 1 | 2 | 3 | 4 | 5;
  readonly blameSlot?: MidSlotId | 'top';
}

export interface HintHighlight {
  readonly kind: 'cards' | 'slot';
  readonly cards: readonly CardId[];
  readonly slot?: MidSlotId | 'top';
  readonly message: string;
}

export interface PyramidState {
  readonly mid: Readonly<Record<MidSlotId, MidPlacement | null>>;
  readonly top: TopPlacement | null;
  readonly failedReplays: number;
  readonly hintsUsed: number;
  readonly lastStop: ContradictionStopSpec | null;
  /** True once the player edits the blamed slot after a stop (hides red border while keeping filmstrip accessible). */
  readonly blameEdited: boolean;
  /** Tracks whether a stop-card hint was already shown for the current stop so the next hint points to the slot. */
  readonly stopHintStage: 0 | 1 | 2;
  readonly lastReplayShots: readonly ReplayShot[];
  readonly history: readonly HistoryEntry[];
  readonly completed: boolean;
}

export type BundleEval =
  | { readonly kind: 'duplicate'; readonly line: string }
  | { readonly kind: 'options'; readonly options: readonly MidOption[] }
  | { readonly kind: 'partial'; readonly line: string }
  | { readonly kind: 'none'; readonly line: string };

export function emptyState(): PyramidState {
  return {
    mid: {
      whoStruck: null,
      relation: null,
      route: null,
    },
    top: null,
    failedReplays: 0,
    hintsUsed: 0,
    lastStop: null,
    blameEdited: false,
    stopHintStage: 0,
    lastReplayShots: [],
    history: [],
    completed: false,
  };
}

function samePair(p1: readonly [CardId, CardId], a: CardId, b: CardId): boolean {
  return (p1[0] === a && p1[1] === b) || (p1[0] === b && p1[1] === a);
}

export function evaluateBundle(slot: MidSlotId, a: CardId, b: CardId): BundleEval {
  if (a === b) {
    return { kind: 'duplicate', line: '같은 카드를 두 번 넣을 수는 없군.' };
  }
  const spec = MID_SLOTS[slot];
  for (const rule of spec.rules) {
    if (samePair(rule.pair, a, b)) {
      if (rule.kind === 'options' && rule.options) {
        return { kind: 'options', options: rule.options };
      }
      if (rule.kind === 'partial' && rule.line) {
        return { kind: 'partial', line: rule.line };
      }
    }
  }
  return { kind: 'none', line: spec.noneLine };
}

export function placeMid(
  state: PyramidState,
  slot: MidSlotId,
  cards: readonly [CardId, CardId],
  option: MidOption,
): PyramidState {
  if (!option.answerId) {
    return state;
  }
  const blameEdited =
    state.lastStop && state.lastStop.blameSlot === slot ? true : state.blameEdited;
  return {
    ...state,
    mid: {
      ...state.mid,
      [slot]: {
        cards,
        answerId: option.answerId,
        label: option.label,
        shortLabel: option.shortLabel,
      },
    },
    // Editing Layer 2 always clears Layer 3 so the apex question stays coherent.
    top: null,
    blameEdited,
    completed: false,
  };
}

export function clearMid(state: PyramidState, slot: MidSlotId): PyramidState {
  const blameEdited =
    state.lastStop && state.lastStop.blameSlot === slot ? true : state.blameEdited;
  return {
    ...state,
    mid: {
      ...state.mid,
      [slot]: null,
    },
    top: null,
    blameEdited,
    completed: false,
  };
}

export function allMidFilled(state: PyramidState): boolean {
  return MID_SLOT_ORDER.every((id) => state.mid[id] !== null);
}

/**
 * Determines which Layer 3 question/option branch applies.
 * When multiple Layer 2 slots are wrong, the chronologically earliest wrong wins:
 * A' (Act 2) -> B1'/B2' (Act 3) -> C' (Act 4) -> ok.
 */
export function branchOf(state: PyramidState): TopBranchId | null {
  if (!allMidFilled(state)) return null;
  const a = state.mid.whoStruck!.answerId;
  const b = state.mid.relation!.answerId;
  const c = state.mid.route!.answerId;
  if (a === 'A_') return 'A_';
  if (b === 'B1_') return 'B1_';
  if (b === 'B2_') return 'B2_';
  if (c === 'C_') return 'C_';
  return 'ok';
}

export function topSpecOf(state: PyramidState): TopBranchSpec | null {
  const branch = branchOf(state);
  return branch ? TOP_BRANCHES[branch] : null;
}

export function placeTop(state: PyramidState, answerId: TopAnswerId): PyramidState {
  const spec = topSpecOf(state);
  if (!spec) return state;
  const opt = spec.options.find((o) => o.id === answerId);
  if (!opt) return state;
  const blameEdited =
    state.lastStop && state.lastStop.blameSlot === 'top' ? true : state.blameEdited;
  return {
    ...state,
    top: {
      branch: spec.branch,
      answerId: opt.id,
      label: opt.label,
      shortLabel: opt.shortLabel,
    },
    blameEdited,
    completed: false,
  };
}

export function clearTop(state: PyramidState): PyramidState {
  const blameEdited =
    state.lastStop && state.lastStop.blameSlot === 'top' ? true : state.blameEdited;
  return {
    ...state,
    top: null,
    blameEdited,
    completed: false,
  };
}

export function canPlayReplay(state: PyramidState): boolean {
  return allMidFilled(state) && state.top !== null;
}

export function stopReasonOf(state: PyramidState): StopReasonId | null {
  const branch = branchOf(state);
  if (!branch || !state.top) return null;
  if (branch === 'A_') return 'A_';
  if (branch === 'B1_') return 'B1_';
  if (branch === 'B2_') return 'B2_';
  if (branch === 'C_') return 'C_';
  if (state.top.answerId === 'T_conspire') return 'T_conspire';
  if (state.top.answerId === 'T_report') return 'T_report';
  return null;
}

export function buildReplay(state: PyramidState): ReplayPlan {
  const reason = stopReasonOf(state);
  if (!reason) {
    return {
      outcome: 'complete',
      shots: CANONICAL_REPLAY_ACTS.map((act) => ({
        actIndex: act.actIndex,
        label: act.label,
        artKey: act.artKey,
        caption: act.caption,
        isStop: false,
      })),
      stop: null,
    };
  }
  const stopSpec = CONTRADICTION_STOPS[reason];
  const prefix: ReplayShot[] = CANONICAL_REPLAY_ACTS.filter(
    (act) => act.actIndex < stopSpec.stopActIndex,
  ).map((act) => ({
    actIndex: act.actIndex,
    label: act.label,
    artKey: act.artKey,
    caption: act.caption,
    isStop: false,
  }));

  prefix.push({
    actIndex: stopSpec.stopActIndex,
    label: stopSpec.actLabel,
    artKey: stopSpec.artKey,
    caption: stopSpec.caption,
    isStop: true,
  });

  return {
    outcome: 'stop',
    shots: prefix,
    stop: stopSpec,
  };
}

/**
 * Counts how many leading non-stop shots in `next` are identical to `prev`.
 * Used to fast-skip unchanged early shots on subsequent replays.
 */
export function heldShots(
  prev: readonly ReplayShot[],
  next: readonly ReplayShot[],
): number {
  let count = 0;
  const max = Math.min(prev.length, next.length);
  for (let i = 0; i < max; i += 1) {
    if (next[i].isStop || prev[i].isStop) break;
    if (prev[i].actIndex !== next[i].actIndex || prev[i].artKey !== next[i].artKey) break;
    count += 1;
  }
  return count;
}

export function applyReplayOutcome(state: PyramidState, plan: ReplayPlan): PyramidState {
  if (plan.outcome === 'complete') {
    return {
      ...state,
      lastStop: null,
      blameEdited: true,
      stopHintStage: 0,
      lastReplayShots: plan.shots,
      history: [...state.history, { kind: 'complete', actIndex: 5 }],
      completed: true,
    };
  }

  const stop = plan.stop!;
  return {
    ...state,
    // Spec: Layer 2 contradiction clears Layer 3 on return; Layer 3 contradiction keeps Layer 2.
    top: stop.keepMid ? state.top : null,
    failedReplays: state.failedReplays + 1,
    lastStop: stop,
    blameEdited: false,
    stopHintStage: 0,
    lastReplayShots: plan.shots,
    history: [
      ...state.history,
      { kind: 'stop', actIndex: stop.stopActIndex, blameSlot: stop.blameSlot },
    ],
    completed: false,
  };
}

export function remainingHints(state: PyramidState): number {
  return Math.max(0, MAX_HINTS - state.hintsUsed);
}

/**
 * Consumes 1 hint (up to MAX_HINTS = 3) and returns a highlight target without revealing answers.
 * - After a stop (before editing): first highlights clashing clue card(s), then highlights the blamed slot.
 * - Before a replay (or after editing): highlights the pair of cards for the next unfinished/wrong Layer 2 slot,
 *   or the Layer 3 box if all Layer 2 slots are already right.
 */
export function useHint(
  state: PyramidState,
): { readonly state: PyramidState; readonly hint: HintHighlight } | null {
  if (state.hintsUsed >= MAX_HINTS) return null;

  // Post-stop guidance: clash cards first, then the slot to fix.
  if (state.lastStop && !state.blameEdited) {
    if (state.stopHintStage === 0) {
      return {
        state: { ...state, hintsUsed: state.hintsUsed + 1, stopHintStage: 1 },
        hint: {
          kind: 'cards',
          cards: state.lastStop.clashCards,
          message: '방금 멈춘 장면과 어긋나는 단서 카드를 다시 살펴보게.',
        },
      };
    }
    return {
      state: { ...state, hintsUsed: state.hintsUsed + 1, stopHintStage: 2 },
      hint: {
        kind: 'slot',
        cards: [],
        slot: state.lastStop.blameSlot,
        message: '이 칸의 판단을 다시 고쳐 보게.',
      },
    };
  }

  // Pre-replay / mid-editing guidance: point to the first empty or wrong Layer 2 slot's card pair.
  for (const slotId of MID_SLOT_ORDER) {
    const spec = MID_SLOTS[slotId];
    const placed = state.mid[slotId];
    if (!placed || placed.answerId !== spec.correctAnswer) {
      return {
        state: { ...state, hintsUsed: state.hintsUsed + 1 },
        hint: {
          kind: 'cards',
          cards: spec.correctPair,
          slot: slotId,
          message: `${spec.badge} 칸은 강조된 두 카드를 함께 살피면 실마리가 보일 걸세.`,
        },
      };
    }
  }

  // All 3 Layer 2 slots are right -> guide to Layer 3.
  return {
    state: { ...state, hintsUsed: state.hintsUsed + 1 },
    hint: {
      kind: 'slot',
      cards: [],
      slot: 'top',
      message: '아래 세 사실을 모두 모았으니, 꼭대기 결론을 차분히 골라 보게.',
    },
  };
}

/**
 * Star rating:
 * - Using any hint -> 0 stars (story continues without stars)
 * - 0 failed replays -> 3 stars
 * - 1..2 failed replays -> 2 stars
 * - 3+ failed replays -> 1 star
 */
export function computeStars(state: PyramidState): 0 | 1 | 2 | 3 {
  if (state.hintsUsed > 0) return 0;
  if (state.failedReplays === 0) return 3;
  if (state.failedReplays <= 2) return 2;
  return 1;
}
