import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime, type PresetValue } from '../../src/story/runtime';
import { parseChapter } from '../../tools/convert/parse.ts';
import { escapeText } from '../../tools/convert/emit.ts';
import { resolveCondition } from '../../tools/convert/conditions.ts';
import { DEFAULT_SCRIPT_DIR } from '../../tools/convert/build.ts';
import type { Block } from '../../tools/convert/types.ts';

const OVERRIDE = 'story/overrides/s4_9.ink';
const scriptDir = process.env.BYEOKSEO_SCRIPT_DIR ?? DEFAULT_SCRIPT_DIR;
const srcPath = join(scriptDir, '04장_현대어.md');
const haveSource = existsSync(srcPath);

type Line = Extract<StoryEvent, { type: 'line' }>;
type Choices = Extract<StoryEvent, { type: 'choices' }>;

function make(preset: Record<string, PresetValue>) {
  const bus = new EventBus<StoryEvent>();
  const events: StoryEvent[] = [];
  bus.on((e) => events.push(e));
  const rt = new StoryRuntime(storyJson, bus);
  rt.jumpTo('4-9', preset);
  /** Advance until the next choice menu (or the end / a guard); returns the menu, if any. */
  const toChoices = (): Choices | undefined => {
    for (let n = 0; n < 200; n++) {
      const before = events.length;
      rt.advance();
      const last = events.slice(before).at(-1);
      if (last?.type === 'choices') return last;
      if (last?.type === 'end') return undefined;
      if (last?.type === 'line' && last.text.startsWith('정언각은 윤서하의 왼손에 들린')) return undefined;
    }
    throw new Error('no choices within 200 steps');
  };
  const texts = () => events.filter((e): e is Line => e.type === 'line').map((l) => l.text);
  return { rt, events, toChoices, texts };
}

const SILENCE = '아무 말도 하지 않는다';
const AXIS1 = '"익명서는 태워야 하는 법인데, 벽서 옆에 놓을 실명의 문건으로 제 감정서가 필요하셨던 것입니까."';
const AXIS3 = '"구월 열이레 아침을 기한으로 잡으신 것도 열여드레의 봉진을 미리 계산하신 것이었습니까."';

describe('s4_9 (hand-written): response loop', () => {
  it('only solved axes appear', () => {
    const { toChoices } = make({ key: 'S1', axis1_solved: true, axis3_solved: true });
    expect(toChoices()!.options.map((o) => o.text)).toEqual([AXIS1, AXIS3, SILENCE]);
  });

  it('chosen axis removed and loop continues', () => {
    const { rt, toChoices, texts } = make({ key: 'S1', axis1_solved: true, axis3_solved: true });
    const first = toChoices()!;
    rt.choose(first.options[0].index);
    const second = toChoices()!;
    expect(texts().some((t) => t.startsWith('"법조문에 익명서는 본 사람이'))).toBe(true);
    expect(second.options.map((o) => o.text)).toEqual([AXIS3, SILENCE]);
    rt.choose(second.options[0].index);
    expect(toChoices()!.options.map((o) => o.text)).toEqual([SILENCE]);
  });

  it('silence goes to 4-10', () => {
    const { rt, toChoices, texts } = make({ key: 'X' });
    const menu = toChoices()!;
    expect(menu.options.map((o) => o.text)).toEqual([SILENCE]);
    rt.choose(menu.options[0].index);
    expect(toChoices()).toBeUndefined();
    const t = texts();
    expect(t.at(-2)).toMatch(/^윤서하는 입술을 굳게 다물었다/);
    expect(t.at(-1)).toMatch(/^정언각은 윤서하의 왼손에 들린/);
  });

  it('key branches: O2 shows the O2 block and no other key block', () => {
    const { toChoices, texts } = make({ key: 'O2' });
    toChoices();
    const t = texts();
    expect(t[3]).toBe('"자네도 젊은 제자가 다치는 것을 막고 싶지 않았던가. 자네가 적은 대로 신도겸은 받아 적은 자가 되어 장만 맞고 풀려날 것이네."');
    for (const other of ['"그래서 무고한 스승은', '"그래서 젊은 제자는', '"자네가 사제를 대질하고도', '"옥당에서 처음 이 종이가 올라올 때 이미', '"자네가 끝내 붓을 들지']) {
      expect(t.some((x) => x.startsWith(other)), other).toBe(false);
    }
    expect(t.at(-2)).toBe('"자네는 사실을 답했고, 나는 그것을 읽었을 뿐이네."');
  });

  it('axis 1 response follows key (X) and asked_why', () => {
    const { rt, toChoices, texts } = make({ key: 'X', axis1_solved: true, asked_why: true });
    rt.choose(toChoices()!.options[0].index);
    toChoices();
    const t = texts();
    expect(t.some((x) => x.includes('처음 그 종이를 올린 옥당 관원의 진술이 있었네'))).toBe(true);
    expect(t.some((x) => x.includes('어느 편에도 서지 않은 금부 도사가 가려 준'))).toBe(false);
    expect(t.some((x) => x.startsWith('"열닷새 아침에 자네가 왜 정식으로'))).toBe(true);
    expect(t.some((x) => x.startsWith('"열닷새 아침에 내가 먼저 말해'))).toBe(false);
  });

  it('stages the 4-9 cams: yun on her opening line, jeong on the merge line', () => {
    const { events, toChoices } = make({ key: 'S1' });
    toChoices();
    const camBefore = (prefix: string) => {
      const i = events.findIndex((e) => e.type === 'line' && e.text.startsWith(prefix));
      const prev = events[i - 1];
      return prev?.type === 'stage' ? prev.cam : undefined;
    };
    expect(events[0]).toMatchObject({ type: 'stage', bg: 'corridor_night', light: 'night_lantern' });
    expect(camBefore('"…영감께서는 처음 저를 부르실 때')).toBe('yun_closeup');
    expect(camBefore('"자네는 사실을 답했고')).toBe('jeong_closeup');
  });
});

// ------------------------------------------------------------------- verbatim check against the source

function textLines(blocks: Block[], out: string[]): void {
  for (const b of blocks) {
    if (b.kind === 'narration' || b.kind === 'dialogue' || b.kind === 'system' || b.kind === 'clue') out.push(...b.text.split('\n').map((l) => l.trim()));
    else if (b.kind === 'conditional' || b.kind === 'choiceBranch') textLines(b.body, out);
  }
}

const STRUCTURAL = /^(\/\/|===|= |\{|\}|->|\*|- \(|-$)/;

describe.skipIf(!haveSource)('s4_9 (hand-written): verbatim source', () => {
  const md = haveSource ? readFileSync(srcPath, 'utf8') : '';
  const scene = haveSource ? parseChapter(md, '04장_현대어.md').find((s) => s.id === '4-9')! : undefined;
  const ink = readFileSync(OVERRIDE, 'utf8').split('\n').map((l) => l.trim());

  it('every source text line occurs exactly as often in s4_9.ink (escaped), with the converter tags', () => {
    const want: { text: string; tag: string }[] = [];
    const walk = (blocks: Block[]) => {
      for (const b of blocks) {
        if (b.kind === 'narration') for (const l of b.text.split('\n')) want.push({ text: l.trim(), tag: '' });
        else if (b.kind === 'dialogue') for (const l of b.text.split('\n')) want.push({ text: l.trim(), tag: ` # speaker:${b.speaker}` });
        else if (b.kind === 'system') for (const l of b.text.split('\n')) want.push({ text: l.trim(), tag: ' # system' });
        else if (b.kind === 'conditional' || b.kind === 'choiceBranch') walk(b.body);
        else if (b.kind === 'clue') throw new Error('4-9 has no clue lines');
      }
    };
    walk(scene!.blocks);
    const all: string[] = [];
    textLines(scene!.blocks, all);
    expect(want.map((w) => w.text)).toEqual(all);
    expect(all.length).toBeGreaterThan(40);

    const mismatches: string[] = [];
    for (const w of want) {
      const esc = escapeText(w.text);
      const hits = ink.filter((l) => l === esc || l.startsWith(`${esc} # `));
      const n = all.filter((x) => x === w.text).length;
      if (hits.length !== n) mismatches.push(`source ${n} × / ink ${hits.length} × : ${w.text.slice(0, 60)}`);
      // dialogue / system lines carry their tag first, exactly like the converter writes them
      else if (w.tag && !hits.every((h) => h === `${esc}${w.tag}` || h.startsWith(`${esc}${w.tag} # `))) mismatches.push(`tag: ${h0(hits)}`);
      else if (!w.tag && !hits.every((h) => h === esc || /^ # (bg|cam|light|sfx):/.test(h.slice(esc.length)))) mismatches.push(`narration tag: ${h0(hits)}`);
    }
    expect(mismatches).toEqual([]);
  });

  it('adds no text of its own: every text line of s4_9.ink comes from the source', () => {
    const all: string[] = [];
    textLines(scene!.blocks, all);
    const escaped = new Set(all.map(escapeText));
    const extra = ink
      .filter((l) => l !== '' && !STRUCTURAL.test(l))
      .map((l) => l.replace(/( # [^#]+)+$/, ''))
      .filter((l) => !escaped.has(l));
    expect(extra).toEqual([]);
  });

  it('choices: same texts as the source, each once, with the converter conditions', () => {
    const list = scene!.blocks.find((b): b is Extract<Block, { kind: 'choiceList' }> => b.kind === 'choiceList')!;
    const choiceLines = ink.filter((l) => l.startsWith('* '));
    expect(choiceLines).toHaveLength(list.choices.length);
    list.choices.forEach((c, i) => {
      const always = c.condition?.startsWith('항상 표시');
      const expr = c.condition && !always ? resolveCondition(c.condition, { file: '04장_현대어.md', line: c.line }) : undefined;
      expect(choiceLines[i]).toBe(`* ${expr ? `{${expr}} ` : ''}[${escapeText(c.text)}]`);
    });
  });

  it('every source condition appears as the expression the converter would resolve', () => {
    const conds: { raw: string; line: number }[] = [];
    const walk = (blocks: Block[]) => {
      for (const b of blocks) {
        if (b.kind === 'conditional') conds.push({ raw: b.condition, line: b.line });
        if (b.kind === 'conditional' || b.kind === 'choiceBranch') walk(b.body);
      }
    };
    walk(scene!.blocks);
    expect(conds.length).toBe(11); // 7 keys + axis ① (2 key groups + 2 asked_why)
    const exprs = conds.map((c) => resolveCondition(c.raw, { file: '04장_현대어.md', line: c.line }));
    for (const [i, expr] of exprs.entries()) {
      const n = exprs.filter((e) => e === expr).length; // `key == "X"`: the key block and the axis ① reply
      expect(ink.filter((l) => l === `{ ${expr}:`), conds[i].raw).toHaveLength(n);
    }
    expect(ink.filter((l) => l.startsWith('{ ') && l.endsWith(':'))).toHaveLength(conds.length);
  });
});

const h0 = (xs: string[]) => (xs[0] ?? '').slice(0, 80);
