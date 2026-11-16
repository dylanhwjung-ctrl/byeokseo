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
    expect(r('`K08 not in report.evidence` (없음)')).toBe('not report_evidence_K08');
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
  it('declares variables', () => {
    expect(INK_VARIABLES.ch2_read_K02).toBe('bool');
    expect(INK_VARIABLES.K31).toBe('bool');
    expect(INK_VARIABLES.key).toBe('string');
    expect(INK_VARIABLES.axes_solved).toBe('int');
  });
});
