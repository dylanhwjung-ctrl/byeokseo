import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import storyJson from '../../../src/story/story.json';
import { EventBus } from '../../../src/core/eventBus';
import type { StoryEvent } from '../../../src/story/events';
import { StoryRuntime } from '../../../src/story/runtime';
import { loadStaging } from '../convert/staging.ts';
import { corridorScene } from '../../../src/scenes/corridor';

type Line = Extract<StoryEvent, { type: 'line' }>;
const S4_10_FIRST = '정언각은 윤서하의 왼손에 들린 초사 문건철을';
const CORRIDOR_SCENES = ['4-6', '4-7', '4-8', '4-9', '4-10'];

/** Play 4-6 → first line of 4-10, always taking the first remaining option. */
// Plan-1 presets (removed from src/debug/presets.ts in plan 2).
const DEBUG_PRESETS = {
  corridor_full: { K07: true, K20: true, key: 'S1', axis1_solved: true, axis2_solved: true, axis3_solved: true, axis4_solved: true, axes_solved: 4 },
  corridor_bare: { K07: false, K20: false, key: 'X', axis1_solved: false, axis2_solved: false, axis3_solved: false, axis4_solved: false, axes_solved: 0 },
} as const;
type DebugPresetId = keyof typeof DEBUG_PRESETS;

function play(preset: DebugPresetId) {
  const bus = new EventBus<StoryEvent>();
  const events: StoryEvent[] = [];
  bus.on((e) => events.push(e));
  const rt = new StoryRuntime(storyJson, bus);
  rt.jumpTo('4-6', DEBUG_PRESETS[preset]);
  const picked: string[] = [];
  for (let n = 0; n < 400; n++) {
    rt.advance();
    const last = events.at(-1)!;
    if (last.type === 'line' && last.text.startsWith(S4_10_FIRST)) break;
    if (last.type === 'end') throw new Error('story ended before 4-10');
    if (last.type === 'choices') {
      picked.push(last.options[0].text);
      rt.choose(last.options[0].index);
    }
  }
  const lines = events.filter((e): e is Line => e.type === 'line');
  /** cam in effect when the line starting with `prefix` is shown */
  const camAt = (prefix: string): string | undefined => {
    const i = events.findIndex((e) => e.type === 'line' && e.text.startsWith(prefix));
    if (i < 0) throw new Error(`line not shown: ${prefix}`);
    for (let j = i; j >= 0; j--) {
      const e = events[j];
      if (e.type === 'stage' && e.cam) return e.cam;
    }
    return undefined;
  };
  const has = (s: string) => lines.some((l) => l.text.includes(s));
  return { events, lines, picked, camAt, has };
}

describe('corridor sequence 4-6 → 4-10 (headless play-through)', () => {
  it('corridor_full: K07 counterattack, K20 coda, S1 block, all four axes, then silence → 4-10', () => {
    const p = play('corridor_full');
    expect(p.lines.at(-1)!.text.startsWith(S4_10_FIRST)).toBe(true);
    expect(p.has('열닷새 아침 영감의 다탁 앞에서')).toBe(true); // K07
    expect(p.has('하지만 제가 과천에 내려가')).toBe(false);
    expect(p.has('게다가 그 사람이 구월 초열흘에')).toBe(true); // K20
    expect(p.has('오경수는 제자의 망발을 꾸짖어')).toBe(true); // S1
    expect(p.picked).toHaveLength(5);
    expect(p.picked.at(-1)).toBe('아무 말도 하지 않는다');
    expect(p.has('사본 끝에 적힌 네 글자를')).toBe(true); // axis ④ reached
    // cams follow the speaker
    expect(p.camAt('초사 문건의 정리를 마쳤을 때')).toBe('corridor_entry');
    expect(p.camAt('회랑 한가운데, 처마 등롱')).toBe('corridor_center_two_shot');
    expect(p.camAt('윤서하는 오른손을 품에 넣어')).toBe('yun_closeup');
    expect(p.camAt('"잘 보았네."')).toBe('jeong_closeup');
    expect(p.camAt('"무관하니까 쓰는 걸세')).toBe('jeong_closeup');
    expect(p.camAt('"게다가 그 사람이')).toBe('jeong_closeup');
    expect(p.camAt('"…영감께서는 처음 저를')).toBe('yun_closeup');
    expect(p.camAt('"자네는 사실을 답했고')).toBe('jeong_closeup');
    expect(p.camAt(S4_10_FIRST)).toBe('corridor_center_two_shot');
    // every stage event stays in the corridor set with the lantern light
    for (const e of p.events) {
      if (e.type !== 'stage') continue;
      if (e.bg) expect(e.bg).toBe('corridor_night');
      if (e.light) expect(e.light).toBe('night_lantern');
    }
    expect(p.events.find((e) => e.type === 'stage' && e.sfx)).toMatchObject({ sfx: 'wind_gust' });
  });

  it('corridor_bare: no K07 / K20, X block, only silence offered', () => {
    const p = play('corridor_bare');
    expect(p.lines.at(-1)!.text.startsWith(S4_10_FIRST)).toBe(true);
    expect(p.has('열닷새 아침 영감의 다탁 앞에서')).toBe(false);
    expect(p.has('하지만 제가 과천에 내려가')).toBe(true); // not K07
    expect(p.has('게다가 그 사람이 구월 초열흘에')).toBe(false); // no K20
    expect(p.has('자네가 끝내 붓을 들지 않았으니')).toBe(true); // X
    expect(p.picked).toEqual(['아무 말도 하지 않는다']);
    expect(p.camAt('"열여드레에 영감께서 양재역에서')).toBe('yun_closeup');
    expect(p.camAt('"잘 짚었네.')).toBe('jeong_closeup');
    expect(p.camAt('신도겸을 양재역 벽서에서')).toBe('corridor_center_two_shot');
  });

  it('4-10 ends alone in the courtyard shot', () => {
    const bus = new EventBus<StoryEvent>();
    const events: StoryEvent[] = [];
    bus.on((e) => events.push(e));
    const rt = new StoryRuntime(storyJson, bus);
    rt.jumpTo('4-10');
    for (let n = 0; n < 6; n++) rt.advance();
    const i = events.findIndex((e) => e.type === 'line' && e.text === '회랑에는 윤서하 혼자 남았다.');
    expect(events[i - 1]).toMatchObject({ type: 'stage', cam: 'courtyard_dark' });
    expect(events[0]).toMatchObject({ type: 'stage', bg: 'corridor_night', light: 'night_lantern' });
  });
});

describe('corridor staging', () => {
  const staging = loadStaging('story/staging');
  const ink = readFileSync('story/generated/ch4.ink', 'utf8');
  const knot = (id: string) => {
    const name = `s${id.replace('-', '_')}`;
    const m = new RegExp(`^=== ${name} ===$([\\s\\S]*?)(?=^// \\[|(?![\\s\\S]))`, 'm').exec(ink);
    if (!m) throw new Error(`knot ${name} not in ch4.ink`);
    return m[1].split('\n');
  };

  it('every `at` anchor of 4-6..4-10 matches exactly one line of its scene', () => {
    for (const id of CORRIDOR_SCENES.filter((s) => s !== '4-9')) {
      for (const a of staging[id]?.at ?? []) {
        expect(knot(id).filter((l) => l.includes(a.match)), `${id}: ${a.match}`).toHaveLength(1);
      }
    }
  });

  it('every staged cam (yaml and s4_9.ink) is a corridor viewpoint', () => {
    const ids = new Set(Object.keys(corridorScene.viewpoints));
    const cams: string[] = [];
    for (const id of CORRIDOR_SCENES) {
      const s = staging[id];
      if (!s) continue;
      if (s.cam) cams.push(s.cam);
      for (const a of s.at ?? []) if (a.cam) cams.push(a.cam);
    }
    for (const m of readFileSync('story/overrides/s4_9.ink', 'utf8').matchAll(/# cam:(\w+)/g)) cams.push(m[1]);
    expect(cams.length).toBeGreaterThan(20);
    expect(cams.filter((c) => !ids.has(c))).toEqual([]);
    expect(corridorScene.id).toBe('corridor_night');
  });
});
