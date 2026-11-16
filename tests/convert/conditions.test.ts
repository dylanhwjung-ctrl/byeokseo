import { describe, it, expect } from 'vitest';
import { resolveCondition, UnknownConditionError, INK_VARIABLES } from '../../tools/convert/conditions.ts';

const w = { file: '04장_현대어.md', line: 123 };
const r = (s: string, map?: Record<string, string>) => resolveCondition(s, w, map);

describe('resolveCondition', () => {
  it('branch keys', () => {
    expect(r('분기 키 S1 · S2')).toBe('key == "S1" || key == "S2"');
    expect(r('분기 키 X · 결말 A')).toBe('(key == "X") && ending == "A"');
    expect(r('S1')).toBe('key == "S1"');
    expect(r('분기 키 O1 (원저자 오경수 · 정직한 오판)')).toBe('key == "O1"');
    expect(r('결말 B')).toBe('ending == "B"');
  });
  it('clues', () => {
    expect(r('K07 보유 (1장 수첩에 옮겨 적었을 때)')).toBe('K07');
    expect(r('K22 없음')).toBe('not K22');
  });
  it('backtick expressions', () => {
    expect(r('`ch2_shield = held` (유지)')).toBe('ch2_shield == "held"');
    expect(r('`ch2_shield != held`')).toBe('ch2_shield != "held"');
    expect(r('`ch2_shield = broken_*` (깨졌을 때)')).toBe('ch2_shield ? "broken"');
    expect(r('`ch3_choice = "clerk"` (서리)')).toBe('ch3_choice == "clerk"');
    expect(r('`axes_solved = 2~3`')).toBe('axes_solved >= 2 && axes_solved <= 3');
    expect(r('`axes_solved = 4`')).toBe('axes_solved == 4');
    expect(r('`asked_why = false`')).toBe('asked_why == false');
    expect(r('`report.scope_noted = true`')).toBe('report_scope_noted == true');
    expect(r('`K08 not in report.evidence` (첨부하지 않았을 때)')).toBe('not report_evidence_K08');
    expect(r('`K08 in report.evidence`')).toBe('report_evidence_K08');
  });
  it('always', () => {
    expect(r('항상 표시')).toBe('true');
  });
  it('unknown condition fails with location', () => {
    expect(() => r('아무도 모르는 조건')).toThrow(UnknownConditionError);
    expect(() => r('아무도 모르는 조건')).toThrow(/04장_현대어\.md:123/);
  });
  it('map file overrides', () => {
    const map = { '정공 ① · 정공 ② · 대체 A (방패가 무너진 뒤 공통)': 'ch2_shield != "held"' };
    expect(r('정공 ① · 정공 ② · 대체 A (방패가 무너진 뒤 공통)', map)).toBe('ch2_shield != "held"');
  });
  it('default map resolves 2-3 K02 read conditions', () => {
    expect(r('K02를 2-2에서 읽음')).toBe('K02 && ch2_read_K02');
    expect(r('K02가 없거나 2-2에서 읽지 않음')).toBe('not K02 || not ch2_read_K02');
  });
  it('rejects a parenthetical that carries a condition (backtick, 보유/없음, 분기 키, 결말)', () => {
    const bad = [
      '분기 키 O1 (`ch2_shield = held` 전용)',
      'K07 보유 (K20 보유일 때만)',
      'K07 보유 (K20 없음)',
      '`asked_why = true` (분기 키 X 전용)',
      'K22 보유 (결말 A)',
      '분기 키 S1 (안쪽 (K20 보유) 괄호)',
    ];
    for (const s of bad) {
      expect(() => r(s, {}), s).toThrow(UnknownConditionError);
      expect(() => r(s, {}), s).toThrow(/04장_현대어\.md:123/);
    }
    // Purely descriptive parentheticals are still dropped.
    expect(r('분기 키 O2 · R2 (방패를 깨고 쓴 거짓 — 약점이 쥐인 채 남음)', {})).toBe('key == "O2" || key == "R2"');
    // A mapped raw string wins over the check.
    expect(r('분기 키 O1 (`ch2_shield = held` 전용)', { '분기 키 O1 (`ch2_shield = held` 전용)': 'x' })).toBe('x');
  });
  it('default map: O1 · R1 held-only condition keeps its ch2_shield clause', () => {
    expect(r('분기 키 O1 · R1 (2장에서 방패가 유지되었던 경로 `ch2_shield = held` 전용)')).toBe(
      '(key == "O1" || key == "R1") && ch2_shield == "held"',
    );
  });
  it('branch keys need their digit (S1/S2/O1/O2/R1/R2/X only)', () => {
    for (const s of ['S', 'O', 'R', '분기 키 S', '분기 키 O · R', 'S3', 'X1', '분기 키 R0']) {
      expect(() => r(s, {}), s).toThrow(UnknownConditionError);
    }
    expect(r('분기 키 X', {})).toBe('key == "X"');
  });
  it('rejects unknown literals for enumerated variables', () => {
    for (const s of [
      '`key = S3`',
      '`ending = C`',
      '`ch2_shield = hled`',
      '`ch2_shield != broken`',
      '`ch3_choice = "clark"`',
      '`ch4_hypothesis = "planned"`',
      '결말 C',
    ]) {
      expect(() => r(s, {}), s).toThrow(UnknownConditionError);
    }
    expect(r('`ch2_shield = broken_by_player`', {})).toBe('ch2_shield == "broken_by_player"');
    expect(r('`ch2_shield = broken_*`', {})).toBe('ch2_shield ? "broken"');
    expect(r('`ch4_hypothesis = "none"`', {})).toBe('ch4_hypothesis == "none"');
    expect(r('`ending = B`', {})).toBe('ending == "B"');
    expect(r('`key = O2`', {})).toBe('key == "O2"');
  });
  it('declares variables', () => {
    expect(INK_VARIABLES.ch2_read_K02).toBe('bool');
    expect(INK_VARIABLES.K31).toBe('bool');
    expect(INK_VARIABLES.key).toBe('string');
    expect(INK_VARIABLES.axes_solved).toBe('int');
  });
});
