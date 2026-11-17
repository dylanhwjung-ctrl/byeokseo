import type { MarkId } from '../inspect/marks';

export type BlankId = 'B1' | 'B2' | 'B3' | 'B4' | 'B5' | 'B6' | 'B7' | 'B8' | 'B9';

/**
 * One blank of the 수첩's first page: a conclusion sentence the player completes by picking an
 * option. `answer` null: no verdict (never locks). `options` empty: not answerable yet (a later
 * chapter opens it). `evidence`: the traces it rests on — design and tests only, never shown
 * (the player connects traces and blanks; see 1장_수첩재설계_v1.md).
 */
export interface BlankDef {
  id: BlankId;
  /** Under which of 정언각's two questions. */
  group: 'who' | 'seen';
  /** The circled number shown (①…⑨). */
  num: string;
  sentence: string;
  options: readonly string[];
  answer: string | null;
  opensIn: number;
  evidence: readonly MarkId[];
}

/** The nine blanks (spec 3.1 · 3.2). Option order is fixed. */
export const LEDGER_BLANKS: readonly BlankDef[] = [
  { id: 'B1', group: 'who', num: '①', sentence: '본문을 쓴 사람은', options: ['젊은 사람', '노련한 사람', '두 사람이 나눠 씀'], answer: '젊은 사람', opensIn: 1, evidence: ['K04', 'K06'] },
  { id: 'B2', group: 'who', num: '②', sentence: '먹줄을 그은 사람은', options: ['본문을 쓴 사람', '여백에 꾸짖은 사람', '알 수 없다'], answer: '여백에 꾸짖은 사람', opensIn: 1, evidence: ['K05'] },
  { id: 'B3', group: 'who', num: '③', sentence: '여백의 꾸중을 들은 사람은', options: ['본문을 쓴 사람', '먹줄을 그은 사람', '홍문관 관리'], answer: '본문을 쓴 사람', opensIn: 1, evidence: ['K04'] },
  { id: 'B4', group: 'who', num: '④', sentence: '글쓴이가 행차를 본 날은', options: ['초열흘', '십이일', '보름'], answer: '초열흘', opensIn: 1, evidence: ['K01'] },
  { id: 'B5', group: 'who', num: '⑤', sentence: '꾸짖은 사람과 쓴 사람의 사이는', options: [], answer: null, opensIn: 2, evidence: [] },
  { id: 'B6', group: 'who', num: '⑥', sentence: '문장을 지은 사람은', options: [], answer: null, opensIn: 2, evidence: ['K02'] },
  { id: 'B7', group: 'seen', num: '⑦', sentence: '이 종이가 다른 사람 손에 건네진 횟수는', options: ['한 번', '두 번', '세 번'], answer: '두 번', opensIn: 1, evidence: ['K08'] },
  { id: 'B8', group: 'seen', num: '⑧', sentence: '편지를 쓴 날은', options: ['초열흘', '십이일', '보름'], answer: '십이일', opensIn: 1, evidence: ['K07'] },
  { id: 'B9', group: 'seen', num: '⑨', sentence: '건네진 곳은', options: [], answer: null, opensIn: 2, evidence: [] },
];

export const BLANK_IDS: readonly BlankId[] = LEDGER_BLANKS.map((b) => b.id);

export function blankDef(id: BlankId): BlankDef {
  const b = LEDGER_BLANKS.find((d) => d.id === id);
  if (!b) throw new Error(`unknown blank ${id}`);
  return b;
}
