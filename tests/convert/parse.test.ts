import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseChapter } from '../../tools/convert/parse.ts';
import type { Block } from '../../tools/convert/types.ts';

const fixture = readFileSync('tests/fixtures/ch4_corridor.md', 'utf8');

function conds(blocks: Block[]) {
  return blocks.filter((b): b is Extract<Block, { kind: 'conditional' }> => b.kind === 'conditional');
}

describe('parseChapter (ch4 corridor fixture)', () => {
  const scenes = parseChapter(fixture, 'ch4_corridor.md');
  const byId = (id: string) => scenes.find((s) => s.id === id)!;

  it('parses scene ids and titles', () => {
    expect(scenes.filter((s) => s.id !== '4-0').map((s) => s.id)).toEqual(['4-6', '4-7', '4-8']);
    expect(byId('4-6').title).toBe('회랑');
    expect(byId('4-7').title).toBe('반격');
    expect(byId('4-8').title).toBe('뒤집힘');
  });

  it('parses dialogue', () => {
    const d = byId('4-6').blocks.find((b) => b.kind === 'dialogue');
    expect(d).toMatchObject({ kind: 'dialogue', speaker: '정언각' });
    expect((d as Extract<Block, { kind: 'dialogue' }>).text.startsWith('"윤 도사 아닌가.')).toBe(true);
    const all = byId('4-6').blocks.filter((b) => b.kind === 'dialogue');
    expect(all.map((b) => (b as { speaker: string }).speaker)).toEqual(['정언각', '윤서하']);
  });

  it('parses conditional sections', () => {
    const cs = conds(byId('4-7').blocks);
    expect(cs).toHaveLength(2);
    expect(cs[0].condition).toBe(
      "K07 보유 (1장 수첩에 사서 말미 날짜 '구월 십이일'을 옮겨 적었을 때)",
    );
    expect(cs[1].condition.startsWith('K07 없음 (')).toBe(true);
    expect(cs[0].depth).toBe(3);
    expect(cs[0].body[0].kind).toBe('system');
    expect(cs[0].body.some((b) => b.kind === 'dialogue')).toBe(true);
  });

  it('system lines are separate blocks', () => {
    const first = byId('4-6').blocks[0];
    expect(first.kind).toBe('system');
    expect((first as { text: string }).text.startsWith('배경 — 의금부 안 당상청으로')).toBe(true);
    expect((first as { text: string }).text.endsWith('길게 늘인다.')).toBe(true);
  });

  it('ignores header and separators; prologue holds the header quote', () => {
    expect(scenes[0].id).toBe('4-0');
    expect(scenes[0].title).toBe('');
    expect(scenes[0].blocks).toHaveLength(1);
    expect((scenes[0].blocks[0] as { text: string }).text).toBe(
      '**1547년(명종 2) 음력 9월 20일 낮**\n한양, 의금부 도사청',
    );
    for (const s of scenes) {
      for (const b of s.blocks) {
        if (b.kind === 'narration') {
          expect(b.text).not.toMatch(/^---$/m);
          expect(b.text).not.toContain('제4장');
          expect(b.text).not.toContain('현대어본');
        }
      }
    }
  });

  it('4-8 K20 conditional holds system + dialogue', () => {
    const cs = conds(byId('4-8').blocks);
    expect(cs).toHaveLength(1);
    expect(cs[0].condition.startsWith('K20 보유')).toBe(true);
    expect(cs[0].body[0].kind).toBe('system');
    expect(cs[0].body.some((b) => b.kind === 'dialogue')).toBe(true);
  });
});

describe('parseChapter (inline cases)', () => {
  it('(a) standalone condition right after a heading wraps the whole section', () => {
    const md = [
      '## [2-3] 방패',
      '',
      '### 기본 방패',
      '',
      '[조건: K02가 없음]',
      '',
      '첫째 문단.',
      '',
      '> **윤서하**',
      '> "예."',
      '',
      '---',
      '',
      '셋째 문단.',
      '',
      '### 조정된 방패',
      '',
      '밖의 문단.',
    ].join('\n');
    const [s] = parseChapter(md, 't.md');
    expect(s.blocks.map((b) => b.kind)).toEqual(['conditional', 'narration']);
    const c = s.blocks[0] as Extract<Block, { kind: 'conditional' }>;
    expect(c.standalone).toBe('section');
    expect(c.condition).toBe('K02가 없음');
    expect(c.body.map((b) => b.kind)).toEqual(['narration', 'dialogue', 'narration']);
    expect((s.blocks[1] as { text: string }).text).toBe('밖의 문단.');
  });

  it('(a) condition right after a scene heading wraps until scene end', () => {
    const md = '## [4-2+] x\n\n[조건: O1]\n\n가\n\n---\n\n나\n\n## [4-3] y\n\n다\n';
    const [s, t] = parseChapter(md, 't.md');
    expect(s.blocks).toHaveLength(1);
    expect((s.blocks[0] as Extract<Block, { kind: 'conditional' }>).body).toHaveLength(2);
    expect(t.blocks.map((b) => b.kind)).toEqual(['narration']);
  });

  it('(b) condition right after an H1 is ignored; H1 emits no blocks', () => {
    const md = [
      '## [5-2] 선택',
      '',
      '문장.',
      '',
      '---',
      '',
      '# 결말 A. 문을 연다',
      '',
      '[조건: 5-2에서 `▶ 당상청 문을 연다.` 선택 (`ending = "A"`)]',
      '',
      '---',
      '',
      '## [A-1] 당상청',
      '',
      '본문.',
    ].join('\n');
    const [s, a] = parseChapter(md, 't.md');
    expect(s.id).toBe('5-2');
    expect(s.blocks.map((b) => b.kind)).toEqual(['narration']);
    expect(a.id).toBe('A-1');
    expect(a.blocks.map((b) => b.kind)).toEqual(['narration']);
  });

  it('(c) condition mid-scene wraps exactly one block (blank line between)', () => {
    const md = [
      '## [3-9] 시험',
      '',
      '앞 문단.',
      '',
      '[조건: `report.scope_noted = true`]',
      '',
      '첫째 문단.',
      '둘째 줄.',
      '',
      '[조건: `report.scope_noted = false`]',
      '',
      '다른 문단.',
      '',
      '> **윤서하**',
      '> "…예."',
      '',
    ].join('\n');
    const [s] = parseChapter(md, 't.md');
    expect(s.blocks.map((b) => b.kind)).toEqual(['narration', 'conditional', 'conditional', 'dialogue']);
    const cs = conds(s.blocks);
    expect(cs[0].standalone).toBe('block');
    expect(cs[0].body).toEqual([{ kind: 'narration', text: '첫째 문단.\n둘째 줄.', line: 7 }]);
    expect(cs[1].body).toHaveLength(1);
  });

  it('(c) condition directly followed by a quote block (no blank) wraps that quote only', () => {
    const md = [
      '## [A-2] 진술',
      '',
      '앞.',
      '',
      '[조건: S1]',
      '> **윤서하**',
      '> "하나."',
      '',
      '[조건: S2]',
      '> **윤서하**',
      '> "둘."',
      '',
      '> **윤서하**',
      '> "공통."',
    ].join('\n');
    const [s] = parseChapter(md, 't.md');
    expect(s.blocks.map((b) => b.kind)).toEqual(['narration', 'conditional', 'conditional', 'dialogue']);
    const cs = conds(s.blocks);
    expect(cs[0].body).toHaveLength(1);
    expect(cs[1].body).toHaveLength(1);
    expect((s.blocks[3] as { text: string }).text).toBe('"공통."');
  });

  it('heading conditionals nest by depth and plain headings close them', () => {
    const md = [
      '## [1-1] a',
      '가',
      '### [조건: A]',
      '다',
      '#### [조건: B]',
      '라',
      '#### [조건: C]',
      '마',
      '### (공통)',
      '바',
    ].join('\n');
    const [s] = parseChapter(md, 't.md');
    expect(s.blocks.map((b) => b.kind)).toEqual(['narration', 'conditional', 'narration']);
    const a = s.blocks[1] as Extract<Block, { kind: 'conditional' }>;
    expect(a.depth).toBe(3);
    expect(a.body.map((b) => b.kind)).toEqual(['narration', 'conditional', 'conditional']);
    expect((s.blocks[2] as { text: string }).text).toBe('바');
  });

  it('date/place cards attach to the start of the following scene', () => {
    const md = [
      '## [4-5] 앞',
      '',
      '끝 문단.',
      '',
      '---',
      '',
      '> **1547년(명종 2) 음력 9월 20일 밤**',
      '> 한양, 의금부 당상청 앞 회랑',
      '',
      '---',
      '',
      '## [4-6] 회랑',
      '',
      '본문.',
    ].join('\n');
    const [a, b] = parseChapter(md, 't.md');
    expect(a.blocks).toEqual([{ kind: 'narration', text: '끝 문단.', line: 3 }]);
    expect(b.blocks).toHaveLength(2);
    expect(b.blocks[0]).toMatchObject({
      kind: 'narration',
      text: '**1547년(명종 2) 음력 9월 20일 밤**\n한양, 의금부 당상청 앞 회랑',
    });
  });

  it('parses both choice-condition forms', () => {
    const md = [
      '## [3-1] c',
      '',
      '▶ **(가) 신도겸이 지었다** `[조건: ch2_shield = broken_* (2장에서 방패가 깨졌을 때만 표시)]`',
      '▶ **[조건: `axis1_solved = true` (축 ① 형식 해결 시 표시)] "익명서는 태워야 한다."**',
      '▶ **아무 말도 하지 않는다**',
      '',
      '### ▶ [조건: `axis1_solved = true` (축 ① 형식 해결 시)] "익명서는 태워야 한다."',
      '',
      '본문',
    ].join('\n');
    const [s] = parseChapter(md, 't.md');
    const list = s.blocks[0] as Extract<Block, { kind: 'choiceList' }>;
    expect(list.choices.map((c) => c.text)).toEqual([
      '(가) 신도겸이 지었다',
      '"익명서는 태워야 한다."',
      '아무 말도 하지 않는다',
    ]);
    expect(list.choices[0].condition).toBe('ch2_shield = broken_* (2장에서 방패가 깨졌을 때만 표시)');
    expect(list.choices[1].condition).toBe('`axis1_solved = true` (축 ① 형식 해결 시 표시)');
    expect(list.choices[2].condition).toBeUndefined();
    const br = s.blocks[1] as Extract<Block, { kind: 'choiceBranch' }>;
    expect(br.choiceText).toBe('"익명서는 태워야 한다."');
    expect(br.body).toHaveLength(1);
  });

  it('system lines keep backticks and nested brackets', () => {
    const md = '## [4-1] s\n\n[시스템: `ch4_hypothesis = "preplanned"`]\n[시스템: 가 (나) [다] 라]\n';
    const [s] = parseChapter(md, 't.md');
    expect(s.blocks).toEqual([
      { kind: 'system', text: '`ch4_hypothesis = "preplanned"`', line: 3 },
      { kind: 'system', text: '가 (나) [다] 라', line: 4 },
    ]);
  });
});

const DIR =
  process.env.BYEOKSEO_SCRIPT_DIR ??
  '/Users/jeonghyeon-ug/SynologyDrive/03_dgu/26-2/06_문학콘텐츠팩션/04_과제발표/벽서 게임 프로젝트/01_시나리오/본문/현대어본';

function walk(blocks: Block[], f: (b: Block) => void): void {
  for (const b of blocks) {
    f(b);
    if (b.kind === 'conditional' || b.kind === 'choiceBranch') walk(b.body, f);
  }
}

describe('whole corpus', () => {
  const files = ['01장_현대어.md', '02장_현대어.md', '03장_현대어.md', '04장_현대어.md', '05장_결말_현대어.md'];
  const range = (p: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, k) => `${p}${a + k}`);
  const expected = [
    ['1-0', ...range('1-', 1, 8)],
    ['2-0', ...range('2-', 1, 9)],
    ['3-0', '3-1', '3-2', '3-2X', ...range('3-', 3, 8)],
    ['4-0', '4-1', '4-2', '4-2+', ...range('4-', 3, 10)],
    ['5-0', '5-1', '5-2', ...range('A-', 1, 5), ...range('B-', 1, 3), ...range('E-', 1, 4)],
  ];

  it('parses all five chapters', () => {
    files.forEach((f, idx) => {
      const md = readFileSync(`${DIR}/${f}`, 'utf8');
      const scenes = parseChapter(md, f);
      expect(scenes.map((s) => s.id), f).toEqual(expected[idx]);

      let clues = 0;
      const speakers = new Set<string>();
      walk(
        scenes.flatMap((s) => s.blocks),
        (b) => {
          if (b.kind === 'clue') clues++;
          if (b.kind === 'conditional' && b.standalone === 'block') {
            expect(b.body.length, `${f}:${b.line} (c) condition must wrap one block`).toBe(1);
          }
          if (b.kind === 'narration' || b.kind === 'system' || b.kind === 'clue') {
            expect(b.text.trim(), `${f}:${b.line} empty`).not.toBe('');
          }
          if (b.kind === 'dialogue') {
            expect(b.text.trim(), `${f}:${b.line}`).not.toBe('');
            speakers.add(b.speaker);
          }
          if (b.kind === 'choiceBranch') expect(b.choiceText.trim()).not.toBe('');
          if (b.kind === 'choiceList') b.choices.forEach((c) => expect(c.text.trim()).not.toBe(''));
        },
      );
      if (process.env.DUMP) console.log(f, [...speakers].join(' | '));
      const clueLines = md.split('\n').filter((l) => /^⟦K\d+⟧/.test(l)).length;
      expect(clues, f).toBe(clueLines);
    });
  });
});
