// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { World } from '../../src/game/engine/World';
import { FAILURE_TEXT, showNoWebGL, wireFatal } from '../../src/game/failure';
import { bootChapter1, type Booted } from '../../src/game/boot';
import { Ch1 } from '../../src/game/chapter/ch1';
import type { MarkId } from '../../src/game/inspect/marks';
import { loadGame, resetSaveWarning, saveGame } from '../../src/game/save';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { STORY_ID } from '../../src/story/storyId';

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
  vi.restoreAllMocks();
  localStorage.clear();
  resetSaveWarning();
  history.replaceState(null, '', '/');
});

const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** A stand-in World: only `onFatal`, and a way to fire it. */
function fakeWorld() {
  const cbs: ((e: Error) => void)[] = [];
  const world = { onFatal: (cb: (e: Error) => void) => void cbs.push(cb) } as unknown as World;
  return { world, fire: (e = new Error('WebGL context lost')) => cbs.forEach((cb) => cb(e)) };
}

describe('fatal errors and context loss', () => {
  it('context loss shows reload: saves at once, then a one-bit notice whose button reloads', () => {
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const order: string[] = [];
    const saveNow = vi.fn(() => order.push(`save:${host.querySelector('.fatal-notice') ? 'after' : 'before'}`));
    const reload = vi.fn();
    const f = fakeWorld();
    const restart = vi.fn();
    wireFatal(f.world, { host, saveNow, reload, restart });
    expect(host.querySelector('.fatal-notice')).toBeNull();
    f.fire();
    expect(order).toEqual(['save:before']);
    const notice = host.querySelector<HTMLElement>('.fatal-notice')!;
    expect(notice).not.toBeNull();
    expect(notice.getAttribute('role')).toBe('alert');
    expect(notice.textContent).toContain(FAILURE_TEXT.fatal);
    expect(FAILURE_TEXT.fatal).toBe('화면을 다시 불러와야 합니다');
    const btn = notice.querySelector<HTMLButtonElement>('.fatal-reload')!;
    expect(btn.textContent).toBe('다시 불러오기');
    expect(reload).not.toHaveBeenCalled();
    btn.click();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(restart).not.toHaveBeenCalled();
    // A small second way out, for a save that fails again after the reload.
    const again = notice.querySelector<HTMLButtonElement>('.fatal-restart')!;
    expect(again.textContent).toBe('처음부터');
    again.click();
    expect(restart).toHaveBeenCalledTimes(1);
    // A second report does not stack notices or save again.
    f.fire();
    expect(host.querySelectorAll('.fatal-notice')).toHaveLength(1);
    expect(saveNow).toHaveBeenCalledTimes(1);
  });

  it('a save that throws still shows the notice', () => {
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const f = fakeWorld();
    wireFatal(f.world, {
      host,
      saveNow: () => {
        throw new Error('quota');
      },
      reload: () => {},
      restart: () => {},
    });
    expect(() => f.fire()).not.toThrow();
    expect(host.querySelector('.fatal-notice')).not.toBeNull();
    expect(err).toHaveBeenCalled();
  });

  it('no WebGL2: a one-bit notice that the test scene needs 3D', () => {
    const host = document.createElement('div');
    host.append(document.createElement('canvas'));
    document.body.replaceChildren(host);
    showNoWebGL(host);
    expect(host.children).toHaveLength(1);
    expect(host.querySelector('.no-webgl')!.textContent).toBe('이 시험 장면은 3D가 필요합니다');
  });
});

describe('boot: save, reload, reset', () => {
  function boot(search = '') {
    history.replaceState(null, '', `/${search}`);
    const app = document.createElement('div');
    app.id = 'app';
    document.body.replaceChildren(app);
    const reload = vi.fn();
    const b = bootChapter1(app, { params: new URLSearchParams(location.search), reload, drawInk: false, typeSpeed: 0 });
    let gone = false;
    const dispose = () => {
      if (!gone) b.dispose();
      gone = true;
    };
    cleanups.push(dispose);
    const q = (sel: string) => app.querySelector<HTMLElement>(sel);
    const space = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    return { b, app, reload, q, space, dispose };
  }
  const fatal = (b: Booted) => (b.world as unknown as { fatal(e: Error): void }).fatal(new Error('WebGL context lost'));

  it('context loss saves at once and offers a reload; after it the save continues where it was', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = boot();
    a.b.loc.cushion.onUse();
    a.space();
    a.space();
    const line = a.q('.dialogue-text')!.textContent;
    fatal(a.b); // no await: the save is written at once, not on the next tick
    expect(err).toHaveBeenCalled();
    const saved = loadGame(STORY_ID);
    expect(saved?.ch1.phase).toBe('seated_dialogue');
    expect(saved?.ch1.shown).toMatchObject({ type: 'line', text: expect.any(String) });
    expect(a.q('.fatal-notice')).not.toBeNull();
    // Frozen behind the notice: Space does not move the story, no later save overwrites it.
    const story = saved!.ch1.story;
    a.space();
    await flush();
    expect(loadGame(STORY_ID)!.ch1.story).toBe(story);
    a.q('.fatal-notice .fatal-reload')!.click();
    expect(a.reload).toHaveBeenCalledTimes(1);
    a.dispose();

    const b = boot();
    expect(b.b.ch1.phase).toBe('seated_dialogue');
    expect(b.q('.dialogue-text')!.textContent).toBe(line);
  });

  it('?reset=1 clears the save and starts in the yard (and drops the flag, so a later reload keeps saving)', async () => {
    const a = boot();
    a.b.loc.cushion.onUse();
    await flush();
    expect(loadGame(STORY_ID)?.ch1.phase).toBe('seated_dialogue');
    a.dispose();
    const b = boot('?reset=1&x=2');
    expect(b.b.ch1.phase).toBe('arrive');
    expect(location.search).toBe('?x=2');
    await flush();
    expect(loadGame(STORY_ID)?.ch1.phase).toBe('arrive');
  });

  it('a save at the chapter end shows the 1장 끝 screen again; 처음부터 clears the save and reloads', async () => {
    const story = new StoryRuntime(storyJson, new EventBus<StoryEvent>()).save();
    saveGame({
      v: 1,
      storyId: STORY_ID,
      ch1: {
        phase: 'ended',
        notebook: { found: ['K01', 'K02', 'K05', 'K08'], slots: ['K01', 'K02', 'K05', 'K08'], confirmed: true },
        foundMarks: ['K01', 'K02', 'K05', 'K08'],
        story,
        held: null,
        shown: null,
        opened: ['T1', 'T3'],
      },
    });
    const a = boot();
    expect(a.b.ch1.phase).toBe('ended');
    const ending = a.q('.ending')!;
    expect(ending.querySelector('.ending-title')!.textContent).toBe('1장 끝');
    expect(ending.querySelectorAll('.ending-slot')).toHaveLength(4);
    expect(ending.querySelector('.ending-names')!.textContent).toBe('양재 역로 · 편지를 접는 두 순간');
    await flush();
    expect(loadGame(STORY_ID)?.ch1.phase).toBe('ended');
    ending.querySelector<HTMLButtonElement>('.ending-restart')!.click();
    expect(loadGame(STORY_ID)).toBeNull();
    expect(a.reload).toHaveBeenCalledTimes(1);
    // The page is going away: nothing saves the old state back in the meantime.
    await flush();
    expect(loadGame(STORY_ID)).toBeNull();
  });

  /** A consistent save of chapter 1 at the end (its ink state from a fresh runtime). */
  const endedSave = (storyId: string) => ({
    v: 1 as const,
    storyId,
    ch1: {
      phase: 'ended' as const,
      notebook: { found: ['K01', 'K02', 'K05', 'K08'] as MarkId[], slots: ['K01', 'K02', 'K05', 'K08'] as MarkId[], confirmed: true },
      foundMarks: ['K01', 'K02', 'K05', 'K08'] as MarkId[],
      story: new StoryRuntime(storyJson, new EventBus<StoryEvent>()).save(),
      held: null,
      shown: null,
      opened: [],
    },
  });

  it('a save from another version of the story is ignored: the game starts in the yard', async () => {
    saveGame(endedSave('not-this-story'));
    const a = boot();
    expect(a.b.ch1.phase).toBe('arrive');
    expect(a.q('.ending')).toBeNull();
    await flush();
    expect(loadGame(STORY_ID)?.ch1.phase).toBe('arrive');
  });

  it('a save that throws while being restored is cleared and the game boots fresh (no blank page)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    saveGame(endedSave(STORY_ID));
    vi.spyOn(Ch1.prototype as unknown as { end(): void }, 'end').mockImplementationOnce(() => {
      throw new Error('restore broke');
    });
    const a = boot();
    expect(a.b.ch1.phase).toBe('arrive');
    expect(err).toHaveBeenCalled();
    // One dialogue, one notebook, one card: the failed attempt left nothing behind.
    expect(a.app.querySelectorAll('.dialogue-box')).toHaveLength(1);
    expect(a.app.querySelectorAll('.notebook')).toHaveLength(1);
    expect(a.app.querySelectorAll('.tableau-cover')).toHaveLength(1);
    await flush();
    expect(loadGame(STORY_ID)?.ch1.phase).toBe('arrive');
    // It plays.
    a.b.loc.cushion.onUse();
    expect(a.q('.dialogue-text')!.textContent).toContain('식기 전에 들게');
  });

  it('a story error during play (e.g. a stale ink path) shows the notice instead of failing silently', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = boot();
    a.b.loc.cushion.onUse();
    vi.spyOn(a.b.runtime, 'advance').mockImplementation(() => {
      throw new Error('stale path');
    });
    expect(a.b.world.inputMode).toBe('fp');
    const unlock = vi.spyOn(a.b.world.fp, 'unlock');
    expect(() => a.space()).not.toThrow();
    expect(a.q('.fatal-notice')).not.toBeNull();
    expect(err).toHaveBeenCalled();
    // The pointer is released (no crosshair, no mouse look) so the notice's buttons can be reached.
    expect(a.b.world.inputMode).toBe('inspect');
    expect(unlock).toHaveBeenCalled();
    a.q('.fatal-notice .fatal-restart')!.click();
    expect(loadGame(STORY_ID)).toBeNull();
    expect(a.reload).toHaveBeenCalledTimes(1);
  });

  it('the dialogue never shows system lines, even with ?debug=1 in the URL', () => {
    const a = boot('?debug=1');
    a.b.loc.cushion.onUse();
    expect(a.q('.dialogue-text')!.textContent).not.toContain('[시스템]');
    expect(a.q('.dialogue-text')!.textContent).toContain('식기 전에 들게');
  });
});
