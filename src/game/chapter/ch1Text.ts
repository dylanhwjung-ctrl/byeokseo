/**
 * Chapter 1's screen text in one place (the dialogue lines are in story/ch1.ink, the blanks in
 * notebook/ledgerContent.ts, the trace notes in inspect/letterContent.ts). Argon's v2 text
 * (1장_게임대사_v2.md) where it gave one; the rest drafts from 1장_수첩재설계_v1.md.
 */
export const CH1_TEXT = {
  objective: {
    sit: '대청에 올라 방석에 앉는다.',
    inspect: '원본을 살펴 수첩의 빈칸을 채운다.',
    leave: '대문으로 나간다.',
  },
  /** The first time the inspection opens: how to look, never what to look at. */
  firstHint: '종이를 가까이 당겨 살핀다. 본 것은 수첩에 적힌다.',
  ledgerRule: '맞은 칸이 셋이 되면 먹으로 굳는다.',
  lockedLater: (chapter: number) => `아직 알 수 없다 (${chapter}장)`,
  emptyAnswer: '　　　　',
  clearAnswer: '비우기',
  closeButton: '원본을 덮는다',
  closeConfirm: (found: number, total: number) => `덮으면 다시 볼 수 없다. 찾은 흔적 ${found} / ${total}`,
  closeYes: '덮는다',
  closeNo: '더 본다',
  lockedCount: (n: number, total: number) => `굳은 칸 ${n} / ${total}`,
  foundCount: (n: number, total: number) => `찾은 흔적 ${n} / ${total}`,
  noneFound: '아직 찾은 것이 없다.',
  openScene: '장면 열기',
  sceneNames: { T1: '양재 역로', T2: '서재', T3: '접히는 종이' },
  keysEditing: '빈칸을 눌러 보기 열기 · 1–3 고르기 · Backspace 비우기',
  keysRead: '빈칸을 눌러 고치기 · N 또는 Esc로 덮는다',
} as const;
