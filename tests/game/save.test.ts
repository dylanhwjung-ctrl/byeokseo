// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { mountUI, type MountedUI } from '../../src/ui/dialogue';
import { World } from '../../src/game/engine/World';
import { createSarangchae } from '../../src/game/locations/sarangchae';
import { Ch1, type Ch1Save } from '../../src/game/chapter/ch1';
import { NotebookView } from '../../src/game/notebook/NotebookView';
import type { MarkId } from '../../src/game/inspect/marks';
import { SAVE_KEY, clearSave, loadGame, resetSaveWarning, saveGame, type SaveData } from '../../src/game/save';
import { STORY_ID, storyFingerprint } from '../../src/story/storyId';

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
  vi.restoreAllMocks();
  localStorage.clear();
  resetSaveWarning();
});

/** The story fingerprint the samples are saved under. */
const SID = 'story-a';

const sample = (): SaveData => ({
  v: 1,
  storyId: SID,
  ch1: {
    phase: 'inspecting',
    notebook: { found: ['K01', 'K04'], answers: {}, locked: [], confirmed: false },
    foundMarks: ['K01', 'K04'],
    story: '{"fake":true}',
    held: { acts: [{ type: 'act', name: 'return_letter' }], line: { type: 'line', speaker: null, text: '줄', system: false } },
    shown: { type: 'line', speaker: '정언각', text: '[임시] 원본을 살펴보시게.', system: false },
    opened: [],
  },
});

describe('save storage', () => {
  it('save roundtrip', () => {
    const d = sample();
    saveGame(d);
    expect(localStorage.getItem(SAVE_KEY)).not.toBeNull();
    expect(loadGame(SID)).toEqual(d);
    clearSave();
    expect(loadGame(SID)).toBeNull();
  });

  it('corrupt save returns null (broken JSON, another version, a wrong shape)', () => {
    expect(loadGame(SID)).toBeNull();
    const put = (v: unknown) => localStorage.setItem(SAVE_KEY, typeof v === 'string' ? v : JSON.stringify(v));
    put('{not json');
    expect(loadGame(SID)).toBeNull();
    put({ ...sample(), v: 2 });
    expect(loadGame(SID)).toBeNull();
    put({ v: 1 });
    expect(loadGame(SID)).toBeNull();
    put(null);
    expect(loadGame(SID)).toBeNull();
    const bad = (patch: Partial<Ch1Save>) => put({ v: 1, ch1: { ...sample().ch1, ...patch } });
    bad({ phase: 'flying' as never });
    expect(loadGame(SID)).toBeNull();
    bad({ notebook: { found: ['K01'], answers: {}, locked: [], confirmed: false } });
    expect(loadGame(SID)).toBeNull();
    bad({ notebook: { found: ['K99' as MarkId], answers: {}, locked: [], confirmed: false } });
    expect(loadGame(SID)).toBeNull();
    bad({ story: 42 as never });
    expect(loadGame(SID)).toBeNull();
    bad({ foundMarks: 'K01' as never });
    expect(loadGame(SID)).toBeNull();
    bad({ opened: ['T9' as never] });
    expect(loadGame(SID)).toBeNull();
    bad({ held: { acts: 'x' } as never });
    expect(loadGame(SID)).toBeNull();
    // A good one still loads.
    put(sample());
    expect(loadGame(SID)).toEqual(sample());
    // No story fingerprint: not this save format.
    const { storyId: _drop, ...noId } = sample();
    put(noId);
    expect(loadGame(SID)).toBeNull();
  });

  it('a save made with another story (fingerprint) is not loaded, and is cleared', () => {
    saveGame({ ...sample(), storyId: 'a' });
    expect(loadGame('b')).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBeNull();
    saveGame({ ...sample(), storyId: 'a' });
    expect(loadGame('a')?.storyId).toBe('a');
  });

  it('the story fingerprint follows the story JSON', () => {
    expect(STORY_ID).toBe(storyFingerprint(storyJson));
    expect(STORY_ID).toMatch(/^[0-9a-f]{8}$/);
    const changed = JSON.parse(JSON.stringify(storyJson)) as { root: unknown[] };
    changed.root.push('x');
    expect(storyFingerprint(changed)).not.toBe(STORY_ID);
  });

  it('cross-checks: held while inspecting or leaving, confirmed from after_confirm on, found marks in the notebook', () => {
    const put = (patch: Partial<SaveData['ch1']>) =>
      localStorage.setItem(SAVE_KEY, JSON.stringify({ ...sample(), ch1: { ...sample().ch1, ...patch } }));
    const confirmedNb = { found: ['K01', 'K02', 'K05', 'K08'] as MarkId[], answers: {}, locked: [], confirmed: true };
    put({ held: null }); // inspecting without a held position
    expect(loadGame(SID)).toBeNull();
    put({ phase: 'leaving', held: null, notebook: confirmedNb, foundMarks: confirmedNb.found });
    expect(loadGame(SID)).toBeNull();
    for (const phase of ['after_confirm', 'leaving', 'ended'] as const) {
      put({ phase }); // notebook not confirmed
      expect(loadGame(SID)).toBeNull();
    }
    put({ foundMarks: ['K01', 'K03'] }); // K03 is not in the notebook's found list
    expect(loadGame(SID)).toBeNull();
    // The consistent versions load.
    put({ phase: 'leaving', notebook: confirmedNb, foundMarks: confirmedNb.found });
    expect(loadGame(SID)?.ch1.phase).toBe('leaving');
    put({ phase: 'after_confirm', held: null, notebook: confirmedNb, foundMarks: confirmedNb.found });
    expect(loadGame(SID)?.ch1.phase).toBe('after_confirm');
  });

  it('localStorage throwing does not crash (full, disabled, blocked); the failure is logged once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(() => saveGame(sample())).not.toThrow();
    expect(() => saveGame(sample())).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
    set.mockRestore();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(loadGame(SID)).toBeNull();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    expect(() => clearSave()).not.toThrow();
    // The localStorage getter itself throws (storage blocked for the site).
    vi.restoreAllMocks();
    const warn2 = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const desc = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    try {
      expect(() => saveGame(sample())).not.toThrow();
      expect(loadGame(SID)).toBeNull();
      expect(() => clearSave()).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', desc);
    }
    expect(warn2.mock.calls.length).toBeLessThanOrEqual(1);
  });
});

/** Chapter 1 with a recording `persist` and a fake inspection (records what it was opened with). */
function setup(saved?: Ch1Save | null, storyJsonOverride?: object) {
  const world = new World();
  const loc = createSarangchae();
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJsonOverride ?? storyJson, bus);
  const events: StoryEvent[] = [];
  bus.on((e) => events.push(e));
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  let found: ((id: MarkId) => void) | null = null;
  const inspection = {
    open: vi.fn((_c: () => void, onFound?: (id: MarkId) => void, _already?: ReadonlySet<MarkId>) => {
      found = onFound ?? null;
    }),
    close: vi.fn(),
  };
  const view = new NotebookView();
  view.mount(root);
  const saves: Ch1Save[] = [];
  const persist = vi.fn((s: Ch1Save) => saves.push(JSON.parse(JSON.stringify(s)) as Ch1Save));
  let ui: MountedUI | null = null;
  const ch1 = new Ch1({
    world,
    loc,
    runtime,
    bus,
    inspection,
    notebookView: view,
    drawInk: false,
    persist,
    mountDialogue: (story) => (ui = mountUI(root, story, bus, { typeSpeed: 0, debug: false })),
  });
  ch1.start(saved);
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    ch1.dispose();
    view.dispose();
    world.dispose();
  };
  cleanups.push(dispose);
  const q = (sel: string) => root.querySelector<HTMLElement>(sel);
  const space = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  const spaceUntil = (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 40) throw new Error('never got there');
      space();
    }
  };
  const toInspection = () => {
    loc.cushion.onUse();
    spaceUntil(() => q('.choice') !== null);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    spaceUntil(() => ch1.phase === 'inspecting');
  };
  const find = (...ids: MarkId[]) => ids.forEach((id) => found!(id));
  const pick = (blank: string, i: number) => {
    q(`[data-key="answer-${blank}"]`)!.click();
    q(`[data-key="option-${blank}-${i}"]`)!.click();
  };
  const closeOriginal = () => {
    q('[data-key="close"]')!.click();
    q('[data-key="close-yes"]')!.click();
  };
  const acts = () => events.filter((e): e is Extract<StoryEvent, { type: 'act' }> => e.type === 'act').map((e) => e.name);
  return { world, loc, runtime, ch1, view, root, inspection, events, saves, persist, q, space, spaceUntil, toInspection, find, pick, closeOriginal, acts, dispose, getUi: () => ui! };
}

/** The last save, through localStorage (as a reload would read it). */
function reloadSave(t: ReturnType<typeof setup>): Ch1Save {
  const s = t.saves.at(-1)!;
  saveGame({ v: 1, storyId: SID, ch1: s });
  t.dispose();
  return loadGame(SID)!.ch1;
}

describe('chapter 1 save and resume', () => {
  it('save points: phase changes, found marks and notebook changes save (once per change, after it settles)', async () => {
    const t = setup();
    await flush();
    const n0 = t.persist.mock.calls.length;
    expect(n0).toBeGreaterThanOrEqual(1); // the start (arrive)
    t.toInspection();
    await flush();
    expect(t.saves.at(-1)!.phase).toBe('inspecting');
    const n1 = t.persist.mock.calls.length;
    t.find('K01');
    await flush();
    expect(t.persist.mock.calls.length).toBe(n1 + 1);
    expect(t.saves.at(-1)!.foundMarks).toEqual(['K01']);
    t.pick('B7', 1);
    await flush();
    expect(t.persist.mock.calls.length).toBe(n1 + 2);
    expect(t.saves.at(-1)!.notebook.answers).toEqual({ B7: '두 번' });
  });

  it('save during inspecting → load: inspecting again, same marks and slots; confirming plays return_letter exactly once', async () => {
    const a = setup();
    a.toInspection();
    a.find('K01', 'K04', 'K07');
    a.pick('B7', 1);
    a.pick('B8', 1);
    await flush();
    const saved = reloadSave(a);
    expect(saved.phase).toBe('inspecting');
    expect(saved.held).not.toBeNull();

    const b = setup(saved);
    expect(b.ch1.phase).toBe('inspecting');
    expect(b.inspection.open).toHaveBeenCalledTimes(1);
    expect([...(b.inspection.open.mock.calls[0]![2] ?? [])]).toEqual(['K01', 'K04', 'K07']);
    expect([...b.ch1.foundMarks]).toEqual(['K01', 'K04', 'K07']);
    expect(b.ch1.notebook.answers).toEqual({ B7: '두 번', B8: '십이일' });
    expect(b.ch1.notebook.found).toEqual(['K01', 'K04', 'K07']);
    expect(b.view.isOpen).toBe(true);
    expect(b.q('[data-key="close"]')).not.toBeNull();
    expect(b.world.fp.mode).toBe('seated');
    expect(b.world.inputMode).toBe('inspect');
    expect(b.ch1.letter.visible).toBe(false);
    expect(b.getUi().hidden).toBe(true);
    expect(b.acts()).toEqual([]); // inspect_letter is not run again
    // The story does not move while inspecting.
    b.space();
    expect(b.events).toEqual([]);

    b.find('K05', 'K08');
    b.pick('B4', 0);
    expect(b.ch1.notebook.locked).toEqual(['B4', 'B7', 'B8']);
    b.closeOriginal();
    expect(b.ch1.phase).toBe('after_confirm');
    expect(b.acts()).toEqual(['return_letter']);
    expect(b.q('.dialogue-text')!.textContent).toContain('그럼 모레 보세');
  });

  it('saved during arrive: the yard spawn, nothing said', async () => {
    const a = setup();
    await flush();
    const saved = reloadSave(a);
    expect(saved.phase).toBe('arrive');
    const b = setup(saved);
    expect(b.ch1.phase).toBe('arrive');
    expect(b.world.fp.mode).toBe('walk');
    const spawn = b.loc.spawn.pos;
    expect(b.world.fp.snapshot().pos.x).toBeCloseTo(spawn.x);
    expect(b.world.fp.snapshot().pos.z).toBeCloseTo(spawn.z);
    expect(b.events).toEqual([]);
    expect(b.loc.cushion.enabled()).toBe(true);
  });

  it('saved mid-conversation: seated, the same line on screen; the next "next" goes on from there', async () => {
    const a = setup();
    a.loc.cushion.onUse();
    a.space();
    a.space();
    await flush();
    const text = a.q('.dialogue-text')!.textContent;
    a.space();
    const next = a.q('.dialogue-text')!.textContent;
    // Take the save from before the last "next" (the last one written while `text` was shown).
    const saved = a.saves.filter((s) => s.shown && s.shown.type === 'line' && s.shown.text === text).at(-1)!;
    expect(saved.phase).toBe('seated_dialogue');
    a.dispose();
    const b = setup(saved);
    expect(b.ch1.phase).toBe('seated_dialogue');
    expect(b.world.fp.mode).toBe('seated');
    expect(b.q('.dialogue-text')!.textContent).toBe(text);
    b.space();
    expect(b.q('.dialogue-text')!.textContent).toBe(next);
  });

  it('saved at the 1-5 choices: the choices come back', async () => {
    const a = setup();
    a.loc.cushion.onUse();
    a.spaceUntil(() => a.q('.choice') !== null);
    await flush();
    const b = setup(reloadSave(a));
    expect(b.q('.choice')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(b.runtime.variable('asked_why')).toBe(true);
  });

  it('saved inside a reconstructed moment: resumes in the present (after_confirm, seated), not inside', async () => {
    const a = setup();
    a.toInspection();
    a.find('K01', 'K04', 'K05', 'K08');
    a.closeOriginal();
    const line = a.q('.dialogue-text')!.textContent;
    await a.ch1.openTableau('T1');
    await flush();
    expect(a.ch1.tableauOpen).toBe('T1');
    a.find('K02'); // ignored after the lock
    a.ch1.saveNow();
    const saved = reloadSave(a);
    expect(saved.phase).toBe('after_confirm');
    expect(saved.opened).toEqual(['T1']);

    const b = setup(saved);
    expect(b.ch1.phase).toBe('after_confirm');
    expect(b.ch1.tableauOpen).toBeNull();
    expect(b.world.location).toBe(b.loc);
    expect(b.world.locationDepth).toBe(0);
    expect(b.world.fp.mode).toBe('seated');
    expect(b.world.inputMode).toBe('fp');
    expect(b.ch1.notebook.confirmed).toBe(true);
    expect(b.q('.nb-tab')!.hidden).toBe(false);
    expect(b.ch1.letter.visible).toBe(false); // already in the 문갑
    expect(b.getUi().hidden).toBe(false);
    expect(b.q('.dialogue-text')!.textContent).toBe(line);
    expect(b.acts()).toEqual([]);
    expect(b.ch1.opened).toEqual(['T1']);
    // The moments open again from there.
    await b.ch1.openTableau('T3');
    await flush();
    expect(b.ch1.tableauOpen).toBe('T3');
  });

  it('saved while leaving: standing, the gate enabled; the gate ends the chapter once', async () => {
    const a = setup();
    a.toInspection();
    a.find('K01', 'K04', 'K05', 'K08');
    a.closeOriginal();
    a.spaceUntil(() => a.ch1.phase === 'leaving');
    await flush();
    const b = setup(reloadSave(a));
    expect(b.ch1.phase).toBe('leaving');
    expect(b.world.fp.mode).toBe('walk');
    expect(b.loc.exitGate.enabled()).toBe(true);
    expect(b.getUi().hidden).toBe(true);
    b.loc.exitGate.onUse();
    expect(b.ch1.phase).toBe('ended');
    expect(b.acts()).toEqual(['chapter_end']);
  });

  it('a save whose story state does not load falls back to the yard (no throw)', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const s = sample().ch1;
    s.story = '{"broken":';
    const t = setup(s);
    expect(t.ch1.phase).toBe('arrive');
    expect(t.inspection.open).not.toHaveBeenCalled();
    expect(t.ch1.notebook.found).toEqual([]);
    expect(err).toHaveBeenCalled();
  });
});
