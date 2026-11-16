import { describe, it, expect } from 'vitest';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';

function make() {
  const bus = new EventBus<StoryEvent>();
  const events: StoryEvent[] = [];
  bus.on((e) => events.push(e));
  const rt = new StoryRuntime(storyJson, bus);
  return { rt, events, bus };
}

function lines(events: StoryEvent[]) {
  return events.filter((e): e is Extract<StoryEvent, { type: 'line' }> => e.type === 'line');
}

describe('StoryRuntime', () => {
  it('emits stage before line', () => {
    const { rt, events } = make();
    rt.jumpTo('4-6');
    rt.advance();
    expect(events[0]).toMatchObject({ type: 'stage', bg: 'corridor_night' });
    expect(events[1]).toMatchObject({ type: 'line' });
    expect(events).toHaveLength(2);
    // the [시스템: …] line follows
    rt.advance();
    rt.advance();
    expect(lines(events).some((l) => l.system)).toBe(true);
  });

  it('speaker tag', () => {
    const { rt, events } = make();
    rt.jumpTo('4-6');
    for (let i = 0; i < 12; i++) rt.advance();
    const jeong = lines(events).find((l) => l.speaker === '정언각');
    expect(jeong?.text.startsWith('"윤 도사 아닌가.')).toBe(true);
  });

  function run4_7(preset: Record<string, boolean | string>) {
    const { rt, events } = make();
    rt.jumpTo('4-7', preset);
    for (let i = 0; i < 12; i++) rt.advance();
    return lines(events).map((l) => l.text);
  }

  it('jump with preset state', () => {
    expect(run4_7({ K07: false, key: 'X' }).some((t) => t.includes('열여드레에 영감께서 양재역에서'))).toBe(true);
    const withK07 = run4_7({ K07: true });
    expect(withK07.some((t) => t.includes('열닷새 아침 영감의 다탁 앞에서'))).toBe(true);
  });

  it('rejects unknown variable, wrong type, unknown scene', () => {
    const { rt } = make();
    expect(() => rt.jumpTo('4-7', { NOPE: true })).toThrow('NOPE');
    expect(() => rt.jumpTo('4-7', { K07: 'yes' })).toThrow('K07');
    expect(() => rt.jumpTo('9-9')).toThrow();
  });

  it('a failed jump (unknown scene, bad preset) leaves the story where it was', () => {
    // Reference: 4-6 read straight through, five advances.
    const ref = make();
    ref.rt.jumpTo('4-6', { K07: true });
    for (let i = 0; i < 5; i++) ref.rt.advance();

    const { rt, events } = make();
    rt.jumpTo('4-6', { K07: true });
    for (let i = 0; i < 3; i++) rt.advance();
    expect(() => rt.jumpTo('4-l0')).toThrow('Unknown scene: 4-l0');
    expect(() => rt.jumpTo('4-7', { NOPE: true })).toThrow('NOPE');
    expect(() => rt.jumpTo('4-7', { K07: 'yes' })).toThrow('K07');
    expect(() => rt.jumpTo('4-7', { K07: false, NOPE: true })).toThrow('NOPE');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((rt as any).story.variablesState.K07).toBe(true);
    for (let i = 0; i < 2; i++) rt.advance();
    expect(events.some((e) => e.type === 'end')).toBe(false);
    expect(events).toEqual(ref.events);
  });

  it('clue sets variable', () => {
    const { rt, events } = make();
    rt.jumpTo('1-3');
    for (let i = 0; i < 8; i++) rt.advance();
    const clueIdx = events.findIndex((e) => e.type === 'clue');
    expect(events[clueIdx]).toEqual({ type: 'clue', id: 'K09' });
    expect(events[clueIdx + 1]).toMatchObject({ type: 'line', text: expect.stringContaining('출처') });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((rt as any).story.variablesState.K09).toBe(true);
  });

  it('save/load roundtrip', () => {
    const a = make();
    a.rt.jumpTo('4-7', { K07: true });
    for (let i = 0; i < 4; i++) a.rt.advance();
    const saved = a.rt.save();
    a.events.length = 0;
    a.rt.advance();
    const expected = a.events.slice();

    const b = make();
    b.rt.load(saved);
    b.rt.advance();
    expect(b.events).toEqual(expected);
    expect(lines(b.events)).toHaveLength(1);
  });

  it('ends or offers choices', () => {
    const { rt, events } = make();
    rt.jumpTo('4-6');
    for (let i = 0; i < 400 && !events.some((e) => e.type === 'end' || e.type === 'choices'); i++) rt.advance();
    expect(events.some((e) => e.type === 'end' || e.type === 'choices')).toBe(true);
  });

  it('EventBus unsubscribe', () => {
    const bus = new EventBus<number>();
    const got: number[] = [];
    const off = bus.on((n) => got.push(n));
    bus.emit(1);
    off();
    bus.emit(2);
    expect(got).toEqual([1]);
  });
});
