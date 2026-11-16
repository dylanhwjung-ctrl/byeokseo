import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseChapter } from '../../tools/convert/parse.ts';
import { emitChapter, emitGlobals, escapeText, EmitError } from '../../tools/convert/emit.ts';
import { loadStaging } from '../../tools/convert/staging.ts';
import { prepareChapter, StructurePatchError } from '../../tools/convert/normalize.ts';
import { knotName } from '../../src/story/knotName.ts';
import type { Block } from '../../tools/convert/types.ts';

const fixture = readFileSync('tests/fixtures/ch4_corridor.md', 'utf8');
const scenes = () => parseChapter(fixture, 'ch4_corridor.md');

/** source text lines (narration · dialogue · system · clue) in source order */
function sourceLines(blocks: Block[], out: string[] = []): string[] {
  for (const b of blocks) {
    if (b.kind === 'narration' || b.kind === 'dialogue' || b.kind === 'system' || b.kind === 'clue') out.push(...b.text.split('\n'));
    else if (b.kind === 'conditional' || b.kind === 'choiceBranch') sourceLines(b.body, out);
  }
  return out;
}

/** the Ink text of one knot (up to the next knot header) */
function knot(ink: string, name: string): string {
  const start = ink.indexOf(`=== ${name} ===`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = ink.indexOf('\n=== ', start + 1);
  return ink.slice(start, end < 0 ? undefined : end);
}

describe('knotName', () => {
  it('maps scene ids to ink-safe knot names', () => {
    expect(knotName('4-6')).toBe('s4_6');
    expect(knotName('4-2+')).toBe('s4_2p');
    expect(knotName('3-2X')).toBe('s3_2X');
    expect(knotName('A-1')).toBe('sA_1');
    expect(knotName('4-0')).toBe('s4_0');
  });
});

describe('emitChapter (ch4 corridor fixture)', () => {
  it('emits knot per scene', () => {
    const ink = emitChapter(scenes(), { file: 'ch4_corridor.md' });
    for (const k of ['s4_0', 's4_6', 's4_7', 's4_8']) expect(ink).toContain(`=== ${k} ===`);
    expect(knot(ink, 's4_0')).toContain('-> s4_6');
    expect(knot(ink, 's4_6')).toContain('-> s4_7');
    expect(knot(ink, 's4_7')).toContain('-> s4_8');
    expect(knot(ink, 's4_8')).toContain('-> END');
  });

  it('every source text line appears verbatim (escaped), in order', () => {
    const ink = emitChapter(scenes(), { file: 'ch4_corridor.md' });
    let pos = 0;
    for (const s of scenes()) {
      for (const line of sourceLines(s.blocks)) {
        const at = ink.indexOf(escapeText(line), pos);
        expect(at, line).toBeGreaterThanOrEqual(0);
        pos = at;
      }
    }
  });

  it('conditional becomes tunnel', () => {
    const k = knot(emitChapter(scenes(), { file: 'ch4_corridor.md' }), 's4_7');
    expect(k).toMatch(/\{ K07:\n\s*-> c1 ->\n\s*\}/);
    expect(k).toMatch(/\{ not K07:\n\s*-> c2 ->\n\s*\}/);
    expect(k).toMatch(/^= c1$/m);
    expect(k).toMatch(/^= c2$/m);
    expect(k.match(/^->->$/gm)).toHaveLength(2);
  });

  it('dialogue, system and clue lines carry their tags', () => {
    const ink = emitChapter(scenes(), { file: 'ch4_corridor.md' });
    expect(ink).toContain(`${escapeText('"말해 보게."')} # speaker:정언각`);
    expect(knot(ink, 's4_7')).toMatch(/수첩을 꺼내 펼쳤다\./);
    expect(knot(ink, 's4_6')).toMatch(/^배경 — 의금부 안 .* # system/m);
  });

  it('override replaces knot', () => {
    const ink = emitChapter(scenes(), { file: 'ch4_corridor.md', overrides: new Set(['s4_7']) });
    expect(ink).not.toContain('=== s4_7 ===');
    expect(knot(ink, 's4_6')).toContain('-> s4_7');
  });
});

describe('escapeText', () => {
  it('escapes ink-special characters', () => {
    expect(escapeText('{a} [b] c|d #e ~f ->g <>h \\i')).toBe('\\{a\\} \\[b\\] c\\|d \\#e \\~f -\\>g \\<\\>h \\\\i');
    expect(escapeText('a // b /* c')).toBe('a /\\/ b /\\* c');
    expect(escapeText('* x')).toBe('\\* x');
    expect(escapeText('- x')).toBe('\\- x');
    expect(escapeText('= x')).toBe('\\= x');
    expect(escapeText('+ x')).toBe('\\+ x');
    expect(escapeText('VAR x')).toBe('\\VAR x');
  });
});

describe('globals', () => {
  it('globals declare all variables', () => {
    const g = emitGlobals();
    for (let i = 1; i <= 31; i++) expect(g).toContain(`VAR K${String(i).padStart(2, '0')} = false`);
    expect(g).toContain('VAR key = ""');
    expect(g).toContain('VAR ending = ""');
    expect(g).toContain('VAR ch2_shield = ""');
    expect(g).toContain('VAR asked_why = false');
    expect(g).toContain('VAR axes_solved = 0');
    expect(g).toContain('VAR report_evidence_K08 = false');
    expect(g).toContain('VAR ch2_read_K02 = false');
  });
});

describe('staging', () => {
  const staging = loadStaging('story/staging');

  it('staging tags injected', () => {
    const ink = emitChapter(scenes(), { file: 'ch4_corridor.md', staging });
    const k6 = knot(ink, 's4_6');
    const first = k6.split('\n')[1];
    expect(first).toContain('# bg:corridor_night');
    expect(first).toContain('# cam:corridor_entry');
    expect(first).toContain('# light:night_lantern');
    const center = k6.split('\n').find((l) => l.startsWith('회랑 한가운데, 처마 등롱 바로 아래에서'))!;
    expect(center).toContain('# cam:corridor_center_two_shot');
    const turn = knot(ink, 's4_8').split('\n').find((l) => l.includes('무관하니까 쓰는 걸세'))!;
    expect(turn).toContain('# cam:jeong_closeup');
    expect(turn).toContain('# sfx:wind_gust');
  });

  it('staging match not found fails', () => {
    const bad = { '4-8': { at: [{ match: '존재하지 않는 문장', cam: 'x' }] } };
    expect(() => emitChapter(scenes(), { file: 'ch4_corridor.md', staging: bad })).toThrow(EmitError);
    expect(() => emitChapter(scenes(), { file: 'ch4_corridor.md', staging: bad })).toThrow(/4-8.*존재하지 않는 문장/);
  });
});

const HEAD = '# 제9장\n\n';

describe('choice matching', () => {
  it('matches branches by text', () => {
    const md = `${HEAD}## [9-1] 가\n\n▶ **되묻는다**\n▶ **넘긴다**\n\n### ▶ 되묻는다\n\n물었다.\n\n### ▶ 넘긴다\n\n넘겼다.\n\n### (합류)\n\n합류했다.\n`;
    const ink = emitChapter(parseChapter(md, 't.md'), { file: 't.md' });
    expect(ink).toMatch(/\* \[되묻는다\]\n\s*-> c1 ->/);
    expect(ink).toMatch(/\* \[넘긴다\]\n\s*-> c2 ->/);
    expect(ink).toMatch(/^\s*-\s*$/m);
  });

  it('matches by order when no choice text matches and counts are equal (1-5)', () => {
    const md = `${HEAD}## [9-1] 가\n\n▶ **"어찌 저를 부르셨습니까?"**\n▶ (잠자코 고개를 숙인다)\n\n### ▶ 묻는다\n\n물었다.\n\n### ▶ 묻지 않는다\n\n묻지 않았다.\n\n### (합류)\n\n합류했다.\n`;
    const ink = emitChapter(parseChapter(md, 't.md'), { file: 't.md' });
    expect(ink).toContain('* ["어찌 저를 부르셨습니까?"]\n    -> c1 ->');
    expect(ink).toContain('* [(잠자코 고개를 숙인다)]\n    -> c2 ->');
    expect(knot(ink, 's9_1')).toMatch(/= c1\n물었다\./);
  });

  it('partial text match is an error', () => {
    const md = `${HEAD}## [9-1] 가\n\n▶ 가\n▶ 나\n\n### ▶ 가\n\n하나.\n\n### ▶ 다\n\n둘.\n`;
    expect(() => emitChapter(parseChapter(md, 't.md'), { file: 't.md' })).toThrow(EmitError);
  });

  it('count mismatch without text match is an error', () => {
    const md = `${HEAD}## [9-1] 가\n\n▶ 가\n▶ 나\n▶ 라\n\n### ▶ 다\n\n하나.\n\n### ▶ 마\n\n둘.\n`;
    expect(() => emitChapter(parseChapter(md, 't.md'), { file: 't.md' })).toThrow(EmitError);
  });

  it('applies choice effects', () => {
    const md = `${HEAD}## [9-1] 가\n\n▶ **되묻는다**\n▶ **넘긴다**\n\n### ▶ 되묻는다\n\n물었다.\n`;
    const consumed = new Set<string>();
    const ink = emitChapter(parseChapter(md, 't.md'), {
      file: 't.md',
      effects: { '9-1': { 되묻는다: ['ch2_asked_back = true'] } },
      consumedEffects: consumed,
    });
    expect(ink).toMatch(/\* \[되묻는다\]\n\s*~ ch2_asked_back = true\n\s*-> c1 ->/);
    expect(consumed.has('9-1\u0000되묻는다')).toBe(true);
  });
});

describe('inline choice bodies (3-6 style)', () => {
  const md = `${HEAD}## [9-1] 가\n\n앞 문단.\n\n[시스템: 선택지 — 결과에 영향 없음.]\n\n▶ **여쭌다**\n\n여쭈었다.\n\n▶ **찾아간다**\n\n찾아갔다.\n\n▶ **계속한다**\n\n계속했다.\n\n### (합류)\n\n합류했다.\n`;

  it('merges single-option choice lists into one choice set', () => {
    const sc = prepareChapter(parseChapter(md, 't.md'), md, { file: 't.md' });
    const kinds = sc[0].blocks.map((b) => b.kind);
    expect(kinds).toEqual(['narration', 'system', 'choiceList', 'choiceBranch', 'choiceBranch', 'choiceBranch', 'narration']);
    const cl = sc[0].blocks[2] as Extract<Block, { kind: 'choiceList' }>;
    expect(cl.choices.map((c) => c.text)).toEqual(['여쭌다', '찾아간다', '계속한다']);
    const last = sc[0].blocks[5] as Extract<Block, { kind: 'choiceBranch' }>;
    expect(last.body.map((b) => (b as { text: string }).text)).toEqual(['계속했다.']);
    expect((sc[0].blocks[6] as { text: string }).text).toBe('합류했다.');
  });

  it('emits one choice point with a gather', () => {
    const sc = prepareChapter(parseChapter(md, 't.md'), md, { file: 't.md' });
    const ink = emitChapter(sc, { file: 't.md' });
    expect(ink.match(/^\s*\* /gm)).toHaveLength(3);
    expect(ink.match(/^\s*-\s*$/gm)).toHaveLength(1);
  });
  it('keeps a conditional section that starts on the terminating heading (regression)', () => {
    const md2 = `${HEAD}## [9-1] 가\n\n▶ **여쭌다**\n\n여쭈었다.\n\n▶ **계속한다**\n\n계속했다.\n\n### [조건: K07 보유]\n\n보유 문단.\n\n### (합류)\n\n합류했다.\n`;
    const sc = prepareChapter(parseChapter(md2, 't.md'), md2, { file: 't.md' });
    expect(sc[0].blocks.map((b) => b.kind)).toEqual(['choiceList', 'choiceBranch', 'choiceBranch', 'conditional', 'narration']);
    const ink = emitChapter(sc, { file: 't.md' });
    expect(ink).toMatch(/\{ K07:\n\s*-> c3 ->/);
    expect(ink).toContain('보유 문단.');
  });
});

describe('structure patches', () => {
  const md = `${HEAD}## [9-1] 가\n\n### [조건: K24 보유]\n\n보유 문단.\n\n### [조건: K24 없음]\n\n없음 문단.\n\n같은 사실이 두 길을 동시에 가리켰다.\n\n▶ 가\n▶ 나\n\n---\n\n## [9-2] 나\n\n도입 문단.\n\n[조건: K22 보유]\n스물세 해 전 문단.\n\n쉰넷의 문단 하나.\n\n[조건: K22 없음]\n쉰넷의 문단 둘.\n`;

  it('closeSectionBefore moves the anchor and following blocks out of the section', () => {
    const sc = prepareChapter(parseChapter(md, 't.md'), md, {
      file: 't.md',
      patches: [{ file: 't.md', scene: '9-1', closeSectionBefore: '같은 사실이 두 길을 동시에' }],
    });
    expect(sc[0].blocks.map((b) => b.kind)).toEqual(['conditional', 'conditional', 'narration', 'choiceList']);
  });

  it('extendBlockConditional widens a block conditional', () => {
    const sc = prepareChapter(parseChapter(md, 't.md'), md, {
      file: 't.md',
      patches: [{ file: 't.md', scene: '9-2', extendBlockConditional: { anchor: '스물세 해 전', blocks: 2 } }],
    });
    const c = sc[1].blocks[1] as Extract<Block, { kind: 'conditional' }>;
    expect(c.standalone).toBe('block');
    expect(c.body).toHaveLength(2);
    expect(sc[1].blocks.map((b) => b.kind)).toEqual(['narration', 'conditional', 'conditional']);
  });

  it('anchor not found or ambiguous fails with file and anchor', () => {
    const run = (anchor: string) => () =>
      prepareChapter(parseChapter(md, 't.md'), md, { file: 't.md', patches: [{ file: 't.md', scene: '9-1', closeSectionBefore: anchor }] });
    expect(run('없는 문장')).toThrow(StructurePatchError);
    expect(run('없는 문장')).toThrow(/t\.md.*없는 문장/);
    const amb = () =>
      prepareChapter(parseChapter(md, 't.md'), md, {
        file: 't.md',
        patches: [{ file: 't.md', scene: '9-2', closeSectionBefore: '쉰넷의 문단' }],
      });
    expect(amb).toThrow(StructurePatchError);
    expect(amb).toThrow(/ambiguous/);
  });
});
