// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { mountUI, type MountedUI } from '../../src/ui/dialogue';
import { World } from '../../src/game/engine/World';
import { createSarangchae } from '../../src/game/locations/sarangchae';
import { Ch1, type Ch1Phase } from '../../src/game/chapter/ch1';
import type { MarkId } from '../../src/game/inspect/marks';

const DEG = Math.PI / 180;

function setup() {
  const world = new World();
  const loc = createSarangchae();
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  const events: StoryEvent[] = [];
  bus.on((e) => events.push(e));
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  let confirm: (() => void) | null = null;
  let found: ((id: MarkId) => void) | null = null;
  const inspection = {
    open: vi.fn((onConfirm: () => void, onFound?: (id: MarkId) => void) => {
      confirm = onConfirm;
      found = onFound ?? null;
    }),
    close: vi.fn(),
  };
  const phases: Ch1Phase[] = [];
  let ui: MountedUI | null = null;
  const ch1 = new Ch1({
    world,
    loc,
    runtime,
    bus,
    inspection,
    mountDialogue: (story) => (ui = mountUI(root, story, bus, { typeSpeed: 0, debug: false })),
    onPhase: (p) => phases.push(p),
  });
  ch1.start();
  const q = (sel: string) => root.querySelector<HTMLElement>(sel);
  const key = (k: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  const lines = () => events.filter((e): e is Extract<StoryEvent, { type: 'line' }> => e.type === 'line');
  const acts = () => events.filter((e): e is Extract<StoryEvent, { type: 'act' }> => e.type === 'act');
  /** Space until `done()` (or fail after many presses). */
  const spaceUntil = (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 40) throw new Error('never got there');
      key(' ');
    }
  };
  const click = () => (world as unknown as { onClick(): void }).onClick();
  /** Fills the notebook's four slots (the structural lock) and confirms. */
  const confirmInspection = () => {
    for (const id of ['K01', 'K04', 'K05', 'K08'] as MarkId[]) {
      found!(id);
      ch1.copyTrace(id);
    }
    confirm!();
  };
  const confirmBare = () => confirm!();
  const findMark = (id: MarkId) => found!(id);
  cleanups.push(() => {
    ch1.dispose();
    ui?.dispose();
    world.dispose();
  });
  return { world, loc, runtime, events, root, inspection, phases, ch1, q, key, lines, acts, spaceUntil, click, confirmInspection, confirmBare, findMark };
}

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
  vi.useRealTimers();
});

/** Sits, picks choice `pick` (1-based) at 1-5, and runs to the inspection. */
function toInspection(t: ReturnType<typeof setup>, pick = 1) {
  t.loc.cushion.onUse();
  t.spaceUntil(() => t.q('.choice') !== null);
  t.key(String(pick));
  t.spaceUntil(() => t.ch1.phase === 'inspecting');
}

describe('chapter 1 flow', () => {
  it('phases follow arrive → seated_dialogue → inspecting → after_confirm → leaving → ended', () => {
    const t = setup();
    expect(t.ch1.phase).toBe('arrive');
    expect(t.world.location).toBe(t.loc);
    expect(t.world.fp.mode).toBe('walk');

    t.loc.cushion.onUse();
    expect(t.ch1.phase).toBe('seated_dialogue');
    expect(t.world.fp.mode).toBe('seated');
    expect(t.q('.dialogue-box')!.hidden).toBe(false);
    expect(t.q('.dialogue-text')!.textContent).toContain('자리에 앉자');

    t.spaceUntil(() => t.q('.choice') !== null);
    t.key('1');
    t.spaceUntil(() => t.ch1.phase === 'inspecting');
    expect(t.inspection.open).toHaveBeenCalledTimes(1);
    expect(t.world.inputMode).toBe('inspect');
    expect(t.q('.dialogue-box')!.hidden).toBe(true);

    t.confirmInspection();
    expect(t.ch1.phase).toBe('after_confirm');
    expect(t.inspection.close).toHaveBeenCalledTimes(1);
    expect(t.world.inputMode).toBe('fp');
    expect(t.q('.dialogue-text')!.textContent).toContain('문갑에 넣는다');

    expect(t.loc.exitGate.enabled()).toBe(false);
    t.spaceUntil(() => t.ch1.phase === 'leaving');
    expect(t.loc.exitGate.enabled()).toBe(true);
    expect(t.world.fp.mode).toBe('walk');
    expect(t.q('.dialogue-box')!.hidden).toBe(true);
    expect(t.q('.end-notice')!.hidden).toBe(true);

    t.loc.exitGate.onUse();
    expect(t.ch1.phase).toBe('ended');
    expect(t.q('.end-notice')!.hidden).toBe(false);
    expect(t.phases).toEqual(['arrive', 'seated_dialogue', 'inspecting', 'after_confirm', 'leaving', 'ended']);
  });

  it('nothing is said before the player sits; Space, Enter and clicks do not start the story', () => {
    const t = setup();
    t.key(' ');
    t.key('Enter');
    t.click();
    for (let i = 0; i < 100; i++) t.ch1.update(0.1);
    expect(t.events).toEqual([]);
    expect(t.q('.dialogue-box')!.hidden).toBe(true);
  });

  it('the story never advances by itself (time passing is not input)', () => {
    const t = setup();
    t.loc.cushion.onUse();
    const n = t.events.length;
    for (let i = 0; i < 100; i++) t.ch1.update(0.1);
    expect(t.events.length).toBe(n);
  });

  it('story does not advance while inspecting', () => {
    const t = setup();
    toInspection(t);
    const n = t.events.length;
    t.key(' ');
    t.key('Enter');
    t.q('.dialogue-box')!.click();
    t.click();
    t.loc.cushion.onUse();
    t.loc.exitGate.onUse();
    for (let i = 0; i < 50; i++) t.ch1.update(0.1);
    expect(t.events.length).toBe(n);
    expect(t.ch1.phase).toBe('inspecting');
  });

  it('act tags produce no visible line', () => {
    const t = setup();
    toInspection(t);
    t.confirmInspection();
    t.spaceUntil(() => t.ch1.phase === 'leaving');
    t.loc.exitGate.onUse();
    for (const l of t.lines()) {
      expect(l.text.trim()).not.toBe('');
      expect(l.text).not.toMatch(/act:|#/);
    }
    expect(t.acts().map((a) => (a.arg ? `${a.name}:${a.arg}` : a.name))).toEqual([
      'pour',
      'look:jeong',
      'look:letter',
      'inspect_letter',
      'return_letter',
      'enable_exit',
      'chapter_end',
    ]);
  });

  it('asked_why recorded from 1-5 choice', () => {
    const a = setup();
    toInspection(a, 1);
    expect(a.runtime.variable('asked_why')).toBe(true);
    const b = setup();
    toInspection(b, 2);
    expect(b.runtime.variable('asked_why')).toBe(false);
  });

  it('choices release the pointer lock; a canvas click then does not advance or re-lock', () => {
    const t = setup();
    const unlock = vi.spyOn(t.world.fp, 'unlock');
    const lock = vi.spyOn(t.world.fp, 'lock');
    t.loc.cushion.onUse();
    t.spaceUntil(() => t.q('.choice') !== null);
    expect(unlock).toHaveBeenCalled();
    const n = t.events.length;
    t.click();
    expect(t.events.length).toBe(n);
    expect(lock).not.toHaveBeenCalled();
  });

  it('a canvas click with nothing hovered advances a waiting line (like clicking the box)', () => {
    const t = setup();
    t.loc.cushion.onUse();
    const before = t.q('.dialogue-text')!.textContent;
    t.click();
    expect(t.q('.dialogue-text')!.textContent).not.toBe(before);
  });

  it('the cushion is usable only in the yard phase and while walking; the gate only when leaving', () => {
    const t = setup();
    expect(t.loc.cushion.enabled()).toBe(true);
    expect(t.loc.exitGate.enabled()).toBe(false);
    t.world.fp.sit(t.loc.seat.pos, t.loc.seat.yaw);
    expect(t.loc.cushion.enabled()).toBe(false);
    t.world.fp.stand();
    t.loc.cushion.onUse();
    expect(t.loc.cushion.enabled()).toBe(false);
    t.loc.cushion.onUse(); // a second use changes nothing
    expect(t.phases).toEqual(['arrive', 'seated_dialogue']);
  });

  it('sitting looks between 정언각 and the letter: face and table both in frame above the dialogue box', () => {
    const t = setup();
    t.loc.cushion.onUse();
    for (let i = 0; i < 20; i++) t.world.fp.update(0.1);
    expect(t.world.fp.pitch / DEG).toBeGreaterThan(-25);
    expect(t.world.fp.pitch / DEG).toBeLessThan(-18);
    expect(Math.abs(t.world.fp.yaw - t.loc.seat.yaw) / DEG).toBeLessThan(5);
  });

  it('look:jeong raises the view toward his face; look:letter lowers it to the table', () => {
    const t = setup();
    t.loc.cushion.onUse();
    for (let i = 0; i < 20; i++) t.world.fp.update(0.1);
    const sitPitch = t.world.fp.pitch;
    t.spaceUntil(() => t.acts().some((a) => a.arg === 'jeong'));
    for (let i = 0; i < 20; i++) t.world.fp.update(0.1);
    const facePitch = t.world.fp.pitch;
    expect(facePitch).toBeGreaterThan(sitPitch);
    t.spaceUntil(() => t.acts().some((a) => a.arg === 'letter'));
    for (let i = 0; i < 20; i++) t.world.fp.update(0.1);
    expect(t.world.fp.pitch).toBeLessThan(sitPitch);
  });

  it('pour: 정언각 lifts the pot, then puts it back after about 2 s (shadow map redrawn each time)', () => {
    const t = setup();
    t.loc.cushion.onUse();
    const restY = t.loc.teapot.position.y;
    t.loc.takeShadowUpdate();
    t.spaceUntil(() => t.acts().some((a) => a.name === 'pour'));
    expect(t.loc.teapot.position.y).toBeGreaterThan(restY + 0.05);
    expect(t.loc.takeShadowUpdate()).toBe(true);
    t.ch1.update(1.5);
    expect(t.loc.teapot.position.y).toBeGreaterThan(restY + 0.05);
    t.ch1.update(0.6);
    expect(t.loc.teapot.position.y).toBeCloseTo(restY, 5);
    expect(t.loc.takeShadowUpdate()).toBe(true);
  });

  it('return_letter: the 문갑 opens, the letter goes in, the door closes again', () => {
    const t = setup();
    expect(t.ch1.letter.visible).toBe(true);
    toInspection(t);
    t.confirmInspection();
    expect(t.loc.mungapDoor.rotation.y).toBe(0);
    t.ch1.update(0.5);
    expect(t.loc.mungapDoor.rotation.y).toBeGreaterThan(0.2);
    t.ch1.update(0.6);
    expect(t.loc.mungapDoor.rotation.y).toBeGreaterThan(1.5);
    expect(t.ch1.letter.visible).toBe(false);
    for (let i = 0; i < 20; i++) t.ch1.update(0.1);
    expect(t.loc.mungapDoor.rotation.y).toBe(0);
  });

  it('enable_exit stands the player up and turns them toward the gate', () => {
    const t = setup();
    toInspection(t);
    t.confirmInspection();
    t.spaceUntil(() => t.ch1.phase === 'leaving');
    for (let i = 0; i < 30; i++) t.world.fp.update(0.1);
    // The gate is behind the seat (+Z): facing it means yaw ≈ ±180°.
    expect(Math.abs(Math.abs(t.world.fp.yaw % (2 * Math.PI)) - Math.PI) / DEG).toBeLessThan(10);
  });
  it('found traces reach the chapter state; the table letter is in hand while inspecting', () => {
    const t = setup();
    expect(t.ch1.letter.visible).toBe(true);
    toInspection(t);
    expect(t.ch1.letter.visible).toBe(false);
    expect([...t.ch1.foundMarks]).toEqual([]);
    t.findMark('K03');
    t.findMark('K08');
    expect([...t.ch1.foundMarks]).toEqual(['K03', 'K08']);
    t.confirmInspection();
    expect(t.ch1.letter.visible).toBe(true);
    expect([...t.ch1.foundMarks]).toEqual(['K03', 'K08', 'K01', 'K04', 'K05']);
  });

  it('confirm is refused unless the notebook can be locked (four slots filled)', () => {
    const t = setup();
    toInspection(t);
    for (const id of ['K01', 'K04'] as MarkId[]) {
      t.findMark(id);
      t.ch1.copyTrace(id);
    }
    t.confirmBare();
    expect(t.ch1.phase).toBe('inspecting');
    expect(t.ch1.notebook.confirmed).toBe(false);
    expect(t.inspection.close).not.toHaveBeenCalled();
    for (const id of ['K05', 'K08'] as MarkId[]) {
      t.findMark(id);
      t.ch1.copyTrace(id);
    }
    t.confirmBare();
    expect(t.ch1.phase).toBe('after_confirm');
    expect(t.ch1.notebook.confirmed).toBe(true);
  });
});
