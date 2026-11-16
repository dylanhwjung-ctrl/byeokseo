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
  it('emits a system line, then a spoken line', () => {
    const { rt, events } = make();
    rt.jumpTo('1-1');
    rt.advance();
    rt.advance();
    const ls = lines(events);
    expect(ls[0]).toMatchObject({ system: true, speaker: null });
    expect(ls[1]).toMatchObject({ speaker: '정언각', system: false });
  });

  it('jump with preset state', () => {
    const { rt } = make();
    rt.jumpTo('1-5', { asked_why: true });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((rt as any).story.variablesState.asked_why).toBe(true);
  });

  it('rejects unknown variable, wrong type, unknown scene', () => {
    const { rt } = make();
    expect(() => rt.jumpTo('1-5', { NOPE: true })).toThrow('NOPE');
    expect(() => rt.jumpTo('1-5', { asked_why: 'yes' })).toThrow('asked_why');
    expect(() => rt.jumpTo('9-9')).toThrow();
  });

  it('a failed jump (unknown scene, bad preset) leaves the story where it was', () => {
    const ref = make();
    ref.rt.jumpTo('1-1');
    for (let i = 0; i < 3; i++) ref.rt.advance();

    const { rt, events } = make();
    rt.jumpTo('1-1');
    rt.advance();
    expect(() => rt.jumpTo('1-l0')).toThrow('Unknown scene: 1-l0');
    expect(() => rt.jumpTo('1-5', { NOPE: true })).toThrow('NOPE');
    expect(() => rt.jumpTo('1-5', { asked_why: 'yes' })).toThrow('asked_why');
    for (let i = 0; i < 2; i++) rt.advance();
    expect(events).toEqual(ref.events);
  });

  it('choosing the question sets asked_why', () => {
    const { rt, events } = make();
    rt.jumpTo('1-5');
    for (let i = 0; i < 3 && !events.some((e) => e.type === 'choices'); i++) rt.advance();
    const ch = events.find((e) => e.type === 'choices') as Extract<StoryEvent, { type: 'choices' }>;
    expect(ch.options).toHaveLength(2);
    rt.choose(0);
    rt.advance();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((rt as any).story.variablesState.asked_why).toBe(true);
  });

  it('save/load roundtrip', () => {
    const a = make();
    a.rt.jumpTo('1-1');
    for (let i = 0; i < 2; i++) a.rt.advance();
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

  it('runs 1-8 to the end', () => {
    const { rt, events } = make();
    rt.jumpTo('1-8');
    for (let i = 0; i < 20 && !events.some((e) => e.type === 'end'); i++) rt.advance();
    expect(events.some((e) => e.type === 'end')).toBe(true);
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
