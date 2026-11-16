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

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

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
  const onOpenTableau = vi.fn();
  let ui: MountedUI | null = null;
  const ch1 = new Ch1({
    world,
    loc,
    runtime,
    bus,
    inspection,
    notebookView: view,
    onOpenTableau,
    drawInk: false,
    mountDialogue: (story) => (ui = mountUI(root, story, bus, { typeSpeed: 0, debug: false })),
  });
  ch1.start();
  cleanups.push(() => {
    ch1.dispose();
    view.dispose();
    ui?.dispose();
    world.dispose();
  });
  const q = (sel: string) => root.querySelector<HTMLElement>(sel);
  const qa = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
  const key = (code: string, k = code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true, cancelable: true }));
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
  const find = (...ids: MarkId[]) => ids.forEach((id) => found!(id));
  const copy = (id: MarkId) => q(`[data-key="copy-${id}"]`)!.click();
  /** The full round: four traces copied and confirmed. */
  const confirmed = () => {
    toInspection();
    find('K01', 'K04', 'K05', 'K08', 'K07');
    for (const id of ['K01', 'K04', 'K05', 'K08'] as MarkId[]) copy(id);
    q('.nb-confirm')!.click();
  };
  return { world, loc, ch1, view, root, inspection, onOpenTableau, q, qa, key, spaceUntil, toInspection, find, copy, confirmed };
}

describe('chapter 1 notebook', () => {
  it('the notebook shows during the inspection, found traces feed its list', () => {
    const t = setup();
    expect(t.view.isOpen).toBe(false);
    t.toInspection();
    expect(t.view.isOpen).toBe(true);
    expect(t.ch1.notebook).toEqual({ found: [], slots: [null, null, null, null], confirmed: false });
    t.find('K01', 'K04');
    expect(t.ch1.notebook.found).toEqual(['K01', 'K04']);
    expect([...t.ch1.foundMarks]).toEqual(['K01', 'K04']);
    expect(t.qa('.nb-found-item')).toHaveLength(2);
  });

  it('copy and clear go through the chapter state; confirm closes the inspection and locks', () => {
    const t = setup();
    t.toInspection();
    t.find('K01', 'K02', 'K04', 'K07', 'K08');
    t.copy('K01');
    t.copy('K04');
    expect(t.ch1.notebook.slots).toEqual(['K01', 'K04', null, null]);
    t.q('[data-key="clear-0"]')!.click();
    expect(t.ch1.notebook.slots).toEqual([null, 'K04', null, null]);
    t.copy('K07');
    t.copy('K08');
    t.copy('K01');
    expect(t.ch1.notebook.slots).toEqual(['K07', 'K04', 'K08', 'K01']);
    expect(t.q('.nb-confirm')!.hasAttribute('disabled')).toBe(false);
    t.key('Enter');
    expect(t.ch1.phase).toBe('after_confirm');
    expect(t.inspection.close).toHaveBeenCalledTimes(1);
    expect(t.ch1.notebook.confirmed).toBe(true);
    expect(t.view.isOpen).toBe(false);
    expect(t.world.inputMode).toBe('fp');
  });

  it('confirm does nothing with fewer than four slots', () => {
    const t = setup();
    t.toInspection();
    t.find('K01', 'K02');
    t.copy('K01');
    t.key('Enter');
    expect(t.ch1.phase).toBe('inspecting');
    expect(t.ch1.notebook.confirmed).toBe(false);
  });

  it('after confirm: N opens the read-only notebook, pauses the view, N closes and restores', () => {
    const t = setup();
    t.confirmed();
    expect(t.q('.nb-tab')!.hidden).toBe(false);
    t.key('KeyN');
    expect(t.view.isOpen).toBe(true);
    expect(t.world.inputMode).toBe('inspect');
    expect(t.world.fp.inputOn).toBe(false);
    expect(t.q('.nb-confirm')).toBeNull();
    t.key('KeyN');
    expect(t.view.isOpen).toBe(false);
    expect(t.world.inputMode).toBe('fp');
    expect(t.world.fp.inputOn).toBe(true);
  });

  it('the tab toggles too; Esc closes', () => {
    const t = setup();
    t.confirmed();
    t.q('.nb-tab')!.click();
    expect(t.view.isOpen).toBe(true);
    t.key('Escape');
    expect(t.view.isOpen).toBe(false);
  });

  it('N does nothing before the notebook is confirmed', () => {
    const t = setup();
    t.key('KeyN');
    expect(t.view.isOpen).toBe(false);
    t.toInspection();
    t.find('K01');
    t.key('KeyN');
    expect(t.view.isOpen).toBe(true); // still the inspection's own sheet
    expect(t.world.inputMode).toBe('inspect');
    expect(t.q('.nb-confirm')).not.toBeNull();
  });

  it('while open the story does not advance; closing lets it go on', () => {
    const t = setup();
    t.confirmed();
    const text = () => t.q('.dialogue-text')!.textContent;
    t.key('KeyN');
    const before = text();
    t.key('Enter');
    t.key('Space', ' ');
    t.q('.dialogue-box')!.click();
    expect(text()).toBe(before);
    expect(t.ch1.phase).toBe('after_confirm');
    t.key('KeyN');
    t.spaceUntil(() => t.ch1.phase === 'leaving');
  });

  it('"장면 열기" opens the moment (one at a time): the notebook closes, the hook hears it', async () => {
    const t = setup();
    t.confirmed();
    t.key('KeyN');
    const opens = t.qa('.nb-open');
    expect(opens).toHaveLength(4); // K01 T1, K04 T2, K05 T2, K08 T3
    opens[0]!.click();
    opens[3]!.click(); // the notebook is already closed; and one moment at a time
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(t.onOpenTableau.mock.calls.map((c) => c[0])).toEqual(['T1']);
    expect(t.ch1.tableauOpen).toBe('T1');
    expect(t.ch1.phase).toBe('after_confirm');
    expect(t.view.isOpen).toBe(false);
  });

  it('the tab goes away at the chapter end', () => {
    const t = setup();
    t.confirmed();
    t.spaceUntil(() => t.ch1.phase === 'leaving');
    t.loc.exitGate.onUse();
    expect(t.ch1.phase).toBe('ended');
    expect(t.q('.nb-tab')!.hidden).toBe(true);
    t.key('KeyN');
    expect(t.view.isOpen).toBe(false);
  });
});
