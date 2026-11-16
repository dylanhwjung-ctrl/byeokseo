// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { mountUI, type MountedUI } from '../../src/ui/dialogue';
import { World } from '../../src/game/engine/World';
import { createSarangchae } from '../../src/game/locations/sarangchae';
import { Ch1 } from '../../src/game/chapter/ch1';
import { NotebookView } from '../../src/game/notebook/NotebookView';
import type { MarkId } from '../../src/game/inspect/marks';
import { CONTROLS_HINT_TEXT, ControlsHint, controlsHintState } from '../../src/game/chapter/controlsHint';

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe('controlsHintState', () => {
  const base = { phase: 'arrive', walking: true, seatedOnce: false, momentOpen: false, notebookOpen: false, halted: false } as const;
  it('shows in the yard while walking, before the first sit', () => {
    expect(controlsHintState(base)).toBe('shown');
  });
  it('once the player has sat it only comes back faded (walking out to the gate)', () => {
    expect(controlsHintState({ ...base, phase: 'leaving', seatedOnce: true })).toBe('faded');
    expect(controlsHintState({ ...base, seatedOnce: true })).toBe('faded');
  });
  it('hidden whenever the dialogue box, the letter, the notebook or a moment has the screen', () => {
    for (const phase of ['seated_dialogue', 'inspecting', 'after_confirm', 'ended'] as const) {
      expect(controlsHintState({ ...base, phase, seatedOnce: true }), phase).toBe('hidden');
    }
    expect(controlsHintState({ ...base, walking: false })).toBe('hidden');
    expect(controlsHintState({ ...base, phase: 'leaving', seatedOnce: true, momentOpen: true })).toBe('hidden');
    expect(controlsHintState({ ...base, phase: 'leaving', seatedOnce: true, notebookOpen: true })).toBe('hidden');
    expect(controlsHintState({ ...base, halted: true })).toBe('hidden');
  });
});

describe('ControlsHint (DOM)', () => {
  it('one small line, out of the way of the pointer; state as a data attribute', () => {
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const hint = new ControlsHint(host);
    cleanups.push(() => hint.dispose());
    const el = host.querySelector<HTMLElement>('.controls-hint')!;
    expect(el.textContent).toBe(CONTROLS_HINT_TEXT);
    expect(CONTROLS_HINT_TEXT).toBe('WASD 걷기 · 마우스/화살표 보기 · 클릭 조사 · N 수첩(확정 후)');
    expect(el.dataset.state).toBe('hidden');
    hint.set('shown');
    expect(el.dataset.state).toBe('shown');
    expect(el.getAttribute('aria-hidden')).toBe('false');
    hint.set('hidden');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    hint.dispose();
    expect(host.querySelector('.controls-hint')).toBeNull();
  });
});

describe('chapter 1 controls hint', () => {
  function setup() {
    const world = new World();
    const loc = createSarangchae();
    const bus = new EventBus<StoryEvent>();
    const runtime = new StoryRuntime(storyJson, bus);
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    let found: ((id: MarkId) => void) | null = null;
    const inspection = {
      open: vi.fn((_c: () => void, onFound?: (id: MarkId) => void) => {
        found = onFound ?? null;
      }),
      close: vi.fn(),
    };
    const view = new NotebookView();
    view.mount(root);
    const hint = new ControlsHint(root);
    let ui: MountedUI | null = null;
    const onStoryError = vi.fn();
    const ch1 = new Ch1({
      world,
      loc,
      runtime,
      bus,
      inspection,
      notebookView: view,
      controlsHint: hint,
      onStoryError,
      drawInk: false,
      mountDialogue: (story) => (ui = mountUI(root, story, bus, { typeSpeed: 0, debug: false })),
    });
    ch1.start();
    cleanups.push(() => {
      ch1.dispose();
      view.dispose();
      hint.dispose();
      ui?.dispose();
      world.dispose();
    });
    const state = () => root.querySelector<HTMLElement>('.controls-hint')!.dataset.state;
    const q = (sel: string) => root.querySelector<HTMLElement>(sel);
    const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true }));
    const spaceUntil = (done: () => boolean) => {
      for (let i = 0; !done(); i++) {
        if (i > 40) throw new Error('never got there');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      }
    };
    const toInspection = () => {
      loc.cushion.onUse();
      spaceUntil(() => q('.choice') !== null);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
      spaceUntil(() => ch1.phase === 'inspecting');
    };
    const confirm = () => {
      const ids: MarkId[] = ['K01', 'K04', 'K05', 'K08'];
      for (const id of ids) found!(id);
      for (const id of ids) q(`[data-key="copy-${id}"]`)!.click();
      q('.nb-confirm')!.click();
    };
    return { world, loc, ch1, runtime, state, key, spaceUntil, toInspection, confirm, q, onStoryError };
  }

  it('shown in the yard; hidden from the first sit through the conversation and the letter', () => {
    const t = setup();
    expect(t.ch1.phase).toBe('arrive');
    expect(t.state()).toBe('shown');
    t.loc.cushion.onUse();
    expect(t.state()).toBe('hidden');
  });

  it('walking out to the gate: faded; hidden with the notebook open, inside a moment and at the end', async () => {
    const t = setup();
    t.toInspection();
    expect(t.state()).toBe('hidden');
    t.confirm();
    expect(t.ch1.phase).toBe('after_confirm');
    expect(t.state()).toBe('hidden'); // seated, the dialogue box is at the bottom
    t.spaceUntil(() => t.ch1.phase === 'leaving');
    expect(t.state()).toBe('faded');
    t.key('KeyN');
    expect(t.state()).toBe('hidden');
    t.key('KeyN');
    expect(t.state()).toBe('faded');
    await t.ch1.openTableau('T1');
    await flush();
    expect(t.ch1.tableauOpen).toBe('T1');
    expect(t.state()).toBe('hidden');
    await t.ch1.leaveTableau();
    expect(t.state()).toBe('faded');
    t.loc.exitGate.onUse();
    expect(t.ch1.phase).toBe('ended');
    expect(t.state()).toBe('hidden');
  });

  it('hidden once the chapter stops (a fatal error, a story error)', () => {
    const t = setup();
    expect(t.state()).toBe('shown');
    t.ch1.halt();
    expect(t.state()).toBe('hidden');
  });
});
