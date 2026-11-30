/**
 * SPIKE (throwaway, `?lab=memory`): chapter 1's letter as a three-layer deduction pyramid.
 * Content only; the rules are in ./rules.ts and the screen in ../labMemory.ts.
 * Spec: docs/superpowers/specs/2026-11-28-memory-pyramid-design.md (section 5).
 */

export type FactId = 'strikeLine' | 'scoldHand' | 'bodyHand' | 'scoldWords' | 'folds' | 'cover';
export type MidSlotId = 'whoStruck' | 'whoScolded' | 'howSent';
export type SlotId = MidSlotId | 'top';
export type MidNode = 'A' | 'A_' | 'B' | 'B_' | 'C' | 'C_';
export type TopNode =
  | 'T_ok'
  | 'T_teacherReported'
  | 'T_fear'
  | 'T_hide'
  | 'T_fatherReturned'
  | 'T_fatherReported'
  | 'T_anger'
  | 'T_plead';
export type Branch = 'ok' | 'A_' | 'B_' | 'C_';

/** A layer-1 card: what looking at one clue tells you. The picture is drawn by art.ts from the id. */
export interface Fact {
  id: FactId;
  title: string;
  line: string;
}

/** A conclusion to pick. `node: null` is true but not enough to build on: say `line`, return the cards. */
export type Option<N> = { text: string; node: N } | { text: string; node: null; line: string };

export interface Bundle {
  cards: readonly [FactId, FactId];
  result: { kind: 'options'; options: readonly Option<MidNode>[] } | { kind: 'partial'; line: string };
}

export interface MidSlot {
  id: MidSlotId;
  question: string;
  need: 2;
  bundles: readonly Bundle[];
  correct: readonly [FactId, FactId];
}

export interface TopQuestion {
  question: string;
  options: readonly Option<TopNode>[];
}

export const FACTS: readonly Fact[] = [
  { id: 'strikeLine', title: '지운 줄', line: '색이 옅고 끝이 뭉툭하다' },
  { id: 'scoldHand', title: '꾸중 글씨', line: '글씨 색이 옅고 획 끝이 뭉툭하다' },
  { id: 'bodyHand', title: '본문 글씨', line: '글씨 색이 짙고 획 끝이 뾰족하다' },
  { id: 'scoldWords', title: '꾸중 문장', line: '"내 서당에서 이런 글이 나오다니."' },
  { id: 'folds', title: '접힌 자국', line: '접힌 모양이 두 가지다' },
  { id: 'cover', title: '겉면', line: '"홍문관 아무개 앞." 글씨 색이 짙다' },
];

/** In time order: the strike, the scolding, the sending. */
export const MID_SLOTS: readonly MidSlot[] = [
  {
    id: 'whoStruck',
    question: '줄을 지운 사람은?',
    need: 2,
    correct: ['strikeLine', 'scoldHand'],
    bundles: [
      {
        cards: ['strikeLine', 'scoldHand'],
        result: {
          kind: 'options',
          options: [
            { text: '꾸중을 쓴 사람과 같다', node: 'A' },
            { text: '꾸중을 쓴 사람과 다르다', node: 'A_' },
          ],
        },
      },
      {
        cards: ['strikeLine', 'bodyHand'],
        result: {
          kind: 'options',
          options: [
            { text: '글쓴이가 직접 지웠다', node: 'A_' },
            { text: '글쓴이가 지운 게 아니다', node: null, line: '그럼 누가 지웠을까?' },
          ],
        },
      },
    ],
  },
  {
    id: 'whoScolded',
    question: '여백에 꾸중을 쓴 사람은?',
    need: 2,
    correct: ['scoldHand', 'scoldWords'],
    bundles: [
      {
        cards: ['scoldHand', 'scoldWords'],
        result: {
          kind: 'options',
          options: [
            { text: '글쓴이의 스승이다', node: 'B' },
            { text: '글쓴이의 아버지다', node: 'B_' },
          ],
        },
      },
      { cards: ['scoldHand', 'bodyHand'], result: { kind: 'partial', line: '글쓴이는 아니다. 그럼 누구지?' } },
    ],
  },
  {
    id: 'howSent',
    question: '편지는 어떻게 홍문관에 갔나?',
    need: 2,
    correct: ['folds', 'cover'],
    bundles: [
      {
        cards: ['folds', 'cover'],
        result: {
          kind: 'options',
          options: [
            { text: '두 번 전해져 홍문관에 갔다', node: 'C' },
            { text: '글쓴이가 홍문관에 바로 보냈다', node: 'C_' },
          ],
        },
      },
      { cards: ['bodyHand', 'cover'], result: { kind: 'partial', line: '겉면도 글쓴이 글씨네. 몇 번 전해졌지?' } },
    ],
  },
];

export const TOP: Record<Branch, TopQuestion> = {
  ok: {
    question: '스승이 막은 글이 어떻게 홍문관까지 갔나?',
    options: [
      { text: '제자가 지워진 편지를 벗에게 보냈다', node: 'T_ok' },
      { text: '스승이 직접 홍문관에 알렸다', node: 'T_teacherReported' },
    ],
  },
  A_: {
    question: '글쓴이는 왜 자기 글을 지웠나?',
    options: [
      { text: '겁이 나서', node: 'T_fear' },
      { text: '남이 볼까 걱정돼서', node: 'T_hide' },
    ],
  },
  B_: {
    question: '아버지는 아들의 글을 어떻게 했나?',
    options: [
      { text: '지우고 꾸짖은 뒤 돌려줬다', node: 'T_fatherReturned' },
      { text: '지우고 관아에 신고했다', node: 'T_fatherReported' },
    ],
  },
  C_: {
    question: '글쓴이는 왜 지워진 편지를 그대로 보냈나?',
    options: [
      { text: '화를 참지 못해서', node: 'T_anger' },
      { text: '벗에게 털어놓으려고', node: 'T_plead' },
    ],
  },
};

export const NONE_LINE = '이 둘만으로는 답할 수 없다.';

export const CORRECT: { mid: Record<MidSlotId, MidNode>; top: TopNode } = {
  mid: { whoStruck: 'A', whoScolded: 'B', howSent: 'C' },
  top: 'T_ok',
};

/** What a replay shot draws (art.ts). */
export type SceneArt =
  | { kind: 'write' }
  | { kind: 'strike'; who: 'teacher' | 'writer' }
  | { kind: 'scold'; who: 'teacher' | 'father' }
  | { kind: 'cover'; who: 'writer' | 'teacher' }
  | { kind: 'hand'; from: 'teacher' | 'writer'; to: 'writer' | 'friend' | 'official' }
  | { kind: 'unfold'; folds: 1 | 2 }
  | { kind: 'up' }
  | { kind: 'end' };
