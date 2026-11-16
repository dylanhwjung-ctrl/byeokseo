import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { Story } from 'inkjs/full';
import { parseChapter } from '../../tools/convert/parse.ts';
import { emitChapter, emitGlobals } from '../../tools/convert/emit.ts';
import { buildStory, compileInk, DEFAULT_SCRIPT_DIR } from '../../tools/convert/build.ts';
import type { Block } from '../../tools/convert/types.ts';

const scriptDir = process.env.BYEOKSEO_SCRIPT_DIR ?? DEFAULT_SCRIPT_DIR;

/** play from the current position, always taking the first choice; returns output lines */
function play(story: Story, limit = 10_000): string[] {
  const out: string[] = [];
  for (let n = 0; n < limit; n++) {
    while (story.canContinue) out.push(story.Continue()!.replace(/\n$/, ''));
    if (!story.currentChoices.length) break;
    story.ChooseChoiceIndex(0);
  }
  return out;
}

/** play until the next choice point (no choosing) */
function until(story: Story): string[] {
  const out: string[] = [];
  while (story.canContinue) out.push(story.Continue()!.replace(/\n$/, ''));
  return out;
}

/** expected output lines: source text, taking conditionals for which `take(raw)` is true */
function expected(blocks: Block[], take: (raw: string) => boolean, out: string[] = []): string[] {
  for (const b of blocks) {
    if (b.kind === 'narration' || b.kind === 'dialogue' || b.kind === 'system' || b.kind === 'clue') out.push(...b.text.split('\n'));
    else if (b.kind === 'conditional' && take(b.condition)) expected(b.body, take, out);
  }
  return out;
}

describe('fixture plays back verbatim', () => {
  const md = readFileSync('tests/fixtures/ch4_corridor.md', 'utf8');
  const scenes = parseChapter(md, 'ch4_corridor.md');
  const ink = emitChapter(scenes, { file: 'ch4_corridor.md' });
  const files = new Map([
    ['globals.ink', emitGlobals()],
    ['ch4.ink', ink],
    ['main.ink', 'INCLUDE globals.ink\n-> s4_0\nINCLUDE ch4.ink\n'],
  ]);
  const { json, warnings } = compileInk(files);

  it('compiles without warnings', () => {
    expect(warnings).toEqual([]);
  });

  for (const held of [false, true]) {
    it(`emitted text equals source text (K07 · K20 ${held ? 'held' : 'missing'})`, () => {
      const story = new Story(json);
      story.variablesState['K07'] = held;
      story.variablesState['K20'] = held;
      const take = (raw: string) => (held ? /^K(07|20) 보유/ : /^K(07|20) 없음/).test(raw);
      const want = scenes.flatMap((s) => expected(s.blocks, take));
      expect(play(story)).toEqual(want);
    });
  }

  it('special characters survive compile and playback', () => {
    const tricky = '{a} [b] c|d #e ~f ->g //h /*i */ j <>k \\l';
    const md2 = `# 제9장\n\n## [9-1] 가\n\n${tricky}\n\n* 별표로 시작\n\n- 줄표로 시작\n\n= 등호로 시작\n\n+ 더하기로 시작\n\nVAR 로 시작\n\n> **윤서하**\n> "{대사} # 아님 [괄호]"\n\n▶ [조건: K07 보유] "선택 [하나] {둘}"\n▶ 그냥\n`;
    const sc = parseChapter(md2, 't.md');
    const f = new Map([
      ['globals.ink', emitGlobals()],
      ['t.ink', emitChapter(sc, { file: 't.md' })],
      ['main.ink', 'INCLUDE globals.ink\n-> s9_1\nINCLUDE t.ink\n'],
    ]);
    const story = new Story(compileInk(f).json);
    story.variablesState['K07'] = true;
    expect(until(story)).toEqual([tricky, '* 별표로 시작', '- 줄표로 시작', '= 등호로 시작', '+ 더하기로 시작', 'VAR 로 시작', '"{대사} # 아님 [괄호]"']);
    expect(story.currentTags).toEqual(['speaker:윤서하']);
    expect(story.currentChoices.map((c) => c.text)).toEqual(['"선택 [하나] {둘}"', '그냥']);
  });
});

describe('tag-only staging line', () => {
  it('a staged scene that starts with a conditional yields an empty-text line carrying the tags', () => {
    const md = `# 제9장\n\n## [9-1] 가\n\n### [조건: K07 보유]\n\n보유 문단.\n\n### (공통)\n\n공통 문단.\n`;
    const ink = emitChapter(parseChapter(md, 't.md'), { file: 't.md', staging: { '9-1': { bg: 'room_a', cam: 'wide' } } });
    const f = new Map([
      ['globals.ink', emitGlobals()],
      ['t.ink', ink],
      ['main.ink', 'INCLUDE globals.ink\n-> s9_1\nINCLUDE t.ink\n'],
    ]);
    for (const K07 of [true, false]) {
      const story = new Story(compileInk(f).json);
      story.variablesState['K07'] = K07;
      expect(story.Continue()).toBe('\n');
      expect(story.currentTags).toEqual(['bg:room_a', 'cam:wide']);
      expect(story.Continue()).toBe(K07 ? '보유 문단.\n' : '공통 문단.\n');
    }
  });
});

describe.skipIf(!existsSync(scriptDir))('real chapters', () => {
  let json = '';
  let warnings: string[] = [];

  beforeAll(() => {
    const built = buildStory({ scriptDir, storyDir: 'story' });
    ({ json, warnings } = compileInk(built.files));
  });

  it('all chapters compile', () => {
    expect(json.length).toBeGreaterThan(0);
    if (warnings.length) console.warn(`ink warnings (${warnings.length}):\n${warnings.join('\n')}`);
  });

  const fresh = (vars: Record<string, string | boolean>, path: string): Story => {
    const s = new Story(json);
    for (const [k, v] of Object.entries(vars)) s.variablesState[k] = v;
    s.ChoosePathString(path);
    return s;
  };

  it('4-5: a K24 holder sees the hypothesis choices (patch C)', () => {
    for (const K24 of [true, false]) {
      const s = fresh({ K24 }, 's4_5');
      const text = until(s).join('\n');
      expect(text).toContain('같은 사실이 두 길을 동시에 가리키고 있었다.');
      expect(s.currentChoices.map((c) => c.text)).toEqual([
        '가설 ① (사전 설계)을 수첩에 적는다',
        '가설 ② (사후 활용)를 수첩에 적는다',
        '적지 않는다',
      ]);
    }
  });

  it('4-5: hypothesis choices set ch4_hypothesis (choice effects)', () => {
    const values = ['preplanned', 'opportunistic', 'none'];
    for (let i = 0; i < 3; i++) {
      const s = fresh({}, 's4_5');
      until(s);
      s.ChooseChoiceIndex(i);
      until(s);
      expect(s.variablesState['ch4_hypothesis']).toBe(values[i]);
    }
  });

  it('E-3: no near-duplicate paragraphs around K22 (patch D)', () => {
    for (const ending of ['A', 'B']) {
      for (const K22 of [true, false]) {
        const text = play(fresh({ key: 'R1', ending, K22 }, 'sE_3')).join('\n');
        const count = (needle: string) => text.split(needle).length - 1;
        expect(count('쉰넷의 윤서하는'), `${ending} K22=${K22}`).toBe(1);
        if (ending === 'B') expect(count('그 소식을 들은 날 밤'), `${ending} K22=${K22}`).toBe(1);
      }
    }
  });

  it('1-5: asking sets asked_why (order-matched branches + choice effects)', () => {
    const s = fresh({}, 's1_5');
    until(s);
    expect(s.currentChoices.map((c) => c.text)).toEqual(['"어찌 저를 부르셨습니까?"', '(잠자코 고개를 숙인다)']);
    s.ChooseChoiceIndex(0);
    const text = until(s).join('\n');
    expect(text).toContain('"영감. 의금부에 정식으로 넘기지 않으시고, 어찌 저를 따로 부르십니까?"');
    expect(text).not.toContain('"자네는 묻지 않는군. 그래서 자네를 불렀네."');
    expect(s.variablesState['asked_why']).toBe(true);
  });

  it('2-6 ask-back sets ch2_asked_back and 4-2 (R path) takes its branch', () => {
    const s = fresh({}, 's2_6');
    until(s);
    const i = s.currentChoices.findIndex((c) => c.text === '되묻는다');
    expect(i).toBeGreaterThanOrEqual(0);
    s.ChooseChoiceIndex(i);
    until(s);
    expect(s.variablesState['ch2_asked_back']).toBe(true);

    const r = fresh({ key: 'R1', ch2_asked_back: true }, 's4_2');
    const text = until(r).join('\n');
    expect(text).toContain('허나 내가 말하지 않았소');
    expect(text).not.toContain('허나 과천 마루에서 묻지 않았소');
  });

  it('3-6: inline choice bodies become one choice point', () => {
    const s = fresh({}, 's3_6');
    until(s);
    expect(s.currentChoices.map((c) => c.text)).toEqual(['당상청에 과천 체포 대상을 여쭌다', '정 부제학 댁을 찾아간다', '하던 일을 계속한다']);
    s.ChooseChoiceIndex(2);
    const text = until(s).join('\n');
    expect(text).toContain('윤서하는 다시 책상 위의 공문서로 시선을 내리고 붓을 들었다.');
    expect(text).not.toContain('솟을대문');
    expect(text).toContain('해가 다 지도록 과천으로 나간 나장들은 돌아오지 않았다.');
  });

  it('5-2 override routes to the endings', () => {
    const s = fresh({}, 's5_2');
    until(s);
    expect(s.currentChoices.map((c) => c.text)).toEqual(['당상청 문을 연다.', '문고리에서 손을 거둔다.']);
    s.ChooseChoiceIndex(1);
    until(s);
    expect(s.variablesState['ending']).toBe('B');
  });
});
