import { describe, it, expect } from 'vitest';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { compileInkFile } from '../../scripts/compile-ink';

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
  it('emits a system line, then narration, then a spoken line', () => {
    const fixture = compileInkFile('tests/fixtures/lines.ink');
    expect(fixture.errors).toEqual([]);
    const bus = new EventBus<StoryEvent>();
    const events: StoryEvent[] = [];
    bus.on((e) => events.push(e));
    const rt = new StoryRuntime(fixture.json, bus);
    rt.jumpTo('1-1');
    rt.advance();
    rt.advance();
    rt.advance();
    const ls = lines(events);
    expect(ls[0]).toMatchObject({ system: true, speaker: null });
    expect(ls[1]).toMatchObject({ speaker: null, system: false });
    expect(ls[2]).toMatchObject({ speaker: '정언각', system: false });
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

  it('a preset with one good and one unknown variable throws and sets neither', () => {
    const { rt } = make();
    rt.jumpTo('1-1');
    expect(() => rt.jumpTo('1-5', { asked_why: true, NOPE: true })).toThrow('NOPE');
    expect(rt.variable('asked_why')).toBe(false);
  });

  it('variable() reads a story variable; unknown names throw', () => {
    const { rt } = make();
    rt.jumpTo('1-5', { asked_why: true });
    expect(rt.variable('asked_why')).toBe(true);
    expect(() => rt.variable('NOPE')).toThrow('NOPE');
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

describe('StoryRuntime act tags', () => {
  const fixture = compileInkFile('tests/fixtures/acts.ink');
  function makeActs() {
    expect(fixture.errors).toEqual([]);
    const bus = new EventBus<StoryEvent>();
    const events: StoryEvent[] = [];
    bus.on((e) => events.push(e));
    const rt = new StoryRuntime(fixture.json, bus);
    rt.jumpTo('1-1');
    return { rt, events, bus };
  }
  const brief = (e: StoryEvent) =>
    e.type === 'act' ? `act:${e.name}${e.arg !== undefined ? `:${e.arg}` : ''}` : e.type === 'line' ? `line:${e.text}` : e.type;

  it('parses act:<name> and act:<name>:<arg>; act tags never make a line of their own', () => {
    const { rt, events } = makeActs();
    for (let i = 0; i < 8; i++) rt.advance();
    expect(events.map(brief)).toEqual([
      'act:look:jeong', 'line:첫 줄.',
      'act:pour', 'line:둘째 줄.',
      'line:셋째 줄.',
      'act:inspect_letter', 'act:return_letter', 'line:넷째 줄.',
      'line:다섯째 줄.',
      'act:enable_exit', 'act:chapter_end', 'end',
      'end', 'end',
    ]);
    expect(events.find((e) => e.type === 'act' && e.name === 'pour')).toEqual({ type: 'act', name: 'pour' });
    expect(events.find((e) => e.type === 'act' && e.name === 'look')).toEqual({ type: 'act', name: 'look', arg: 'jeong' });
  });

  it('an act on a spoken line keeps the speaker on the line', () => {
    const { rt, events } = makeActs();
    rt.advance();
    expect(events[1]).toEqual({ type: 'line', speaker: '정언각', text: '첫 줄.', system: false });
  });

  it('hold() from an act listener stops advance() right after that act; the next advance() resumes there', () => {
    const { rt, events, bus } = makeActs();
    bus.on((e) => {
      if (e.type === 'act' && (e.name === 'inspect_letter' || e.name === 'enable_exit')) rt.hold();
    });
    const step = () => {
      const from = events.length;
      rt.advance();
      return events.slice(from).map(brief);
    };
    expect(step()).toEqual(['act:look:jeong', 'line:첫 줄.']);
    expect(step()).toEqual(['act:pour', 'line:둘째 줄.']);
    expect(step()).toEqual(['line:셋째 줄.']);
    expect(step()).toEqual(['act:inspect_letter']); // held: no line
    expect(step()).toEqual(['act:return_letter', 'line:넷째 줄.']);
    expect(step()).toEqual(['line:다섯째 줄.']);
    expect(step()).toEqual(['act:enable_exit']); // held at a tag-only line
    expect(step()).toEqual(['act:chapter_end', 'end']);
  });

  it('a jump drops a held position', () => {
    const { rt, events, bus } = makeActs();
    bus.on((e) => {
      if (e.type === 'act' && e.name === 'inspect_letter') rt.hold();
    });
    for (let i = 0; i < 4; i++) rt.advance();
    expect(events.at(-1)).toEqual({ type: 'act', name: 'inspect_letter' });
    rt.jumpTo('1-1');
    events.length = 0;
    rt.advance();
    expect(events.map(brief)).toEqual(['act:look:jeong', 'line:첫 줄.']);
  });

  it('heldState/restoreHeld: a save taken while held resumes there; the held act does not run again', () => {
    const a = makeActs();
    a.bus.on((e) => {
      if (e.type === 'act' && e.name === 'inspect_letter') a.rt.hold();
    });
    for (let i = 0; i < 4; i++) a.rt.advance();
    expect(a.events.at(-1)).toEqual({ type: 'act', name: 'inspect_letter' });
    const story = a.rt.save();
    const held = a.rt.heldState();
    expect(held).not.toBeNull();
    // Plain data: survives JSON (it goes to localStorage).
    const copy = JSON.parse(JSON.stringify(held));

    const b = makeActs();
    b.rt.load(story);
    b.rt.restoreHeld(copy);
    b.rt.advance();
    expect(b.events.map(brief)).toEqual(['act:return_letter', 'line:넷째 줄.']);
    // The original goes on the same way (its held state was only copied).
    a.events.length = 0;
    a.rt.advance();
    expect(a.events.map(brief)).toEqual(['act:return_letter', 'line:넷째 줄.']);
    // Not held: null; load() alone drops a held position.
    expect(b.rt.heldState()).toBeNull();
    const c = makeActs();
    c.rt.load(story);
    c.rt.advance();
    expect(c.events.map(brief)).toEqual(['line:다섯째 줄.']);
  });

  it('shownState/replay: the line (or the choices) on screen is shown again without moving the story', () => {
    const { rt, events } = make();
    rt.jumpTo('1-1');
    expect(rt.shownState()).toBeNull();
    rt.advance();
    rt.advance();
    const shown = rt.shownState();
    expect(shown).toEqual(lines(events).at(-1));
    const story = rt.save();

    const b = make();
    b.rt.load(story);
    b.rt.replay(JSON.parse(JSON.stringify(shown)));
    expect(b.events).toEqual([shown]);
    expect(b.rt.save()).toBe(story);
    expect(b.rt.shownState()).toEqual(shown);

    // At the 1-5 choices: replay shows the current choices from the story state.
    const c = make();
    c.rt.jumpTo('1-5');
    for (let i = 0; i < 4 && !c.events.some((e) => e.type === 'choices'); i++) c.rt.advance();
    const choices = c.events.find((e) => e.type === 'choices');
    expect(c.rt.shownState()).toEqual({ type: 'choices' });
    const d = make();
    d.rt.load(c.rt.save());
    d.rt.replay({ type: 'choices' });
    expect(d.events).toEqual([choices]);
  });

  it('hold() outside an act listener does nothing', () => {
    const { rt, events } = makeActs();
    rt.hold();
    rt.advance();
    expect(events.map(brief)).toEqual(['act:look:jeong', 'line:첫 줄.']);
  });
});
