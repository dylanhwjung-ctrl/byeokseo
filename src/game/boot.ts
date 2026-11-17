import storyJson from '../story/story.json';
import { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import { StoryRuntime } from '../story/runtime';
import { mountUI } from '../ui/dialogue';
import { World } from './engine/World';
import { createSarangchae, type Sarangchae } from './locations/sarangchae';
import { Ch1, type Ch1Save } from './chapter/ch1';
import { mountEnding } from './chapter/ending';
import { ControlsHint } from './chapter/controlsHint';
import { ObjectiveLine } from './chapter/objective';
import { createLetterInspection, type LetterInspection } from './inspect/LetterInspect';
import { NotebookView } from './notebook/NotebookView';
import { CardScreen } from './tableau/cardScreen';
import { clearSave, loadGame, saveGame } from './save';
import { showReloadNotice, wireFatal } from './failure';
import { STORY_ID } from '../story/storyId';

export interface BootOptions {
  /** The page's query: `reset=1` clears the save first (and is then dropped from the URL). */
  params: URLSearchParams;
  /** Reloads the page (the fatal notice, "처음부터"). Default `location.reload()`. */
  reload?: () => void;
  /** Draw the letter's ink (false in tests without a 2D canvas). Default true. */
  drawInk?: boolean;
  /** Dialogue characters per second (tests: 0). Default: the dialogue's own. */
  typeSpeed?: number;
}

export interface Booted {
  world: World;
  loc: Sarangchae;
  runtime: StoryRuntime;
  ch1: Ch1;
  letter: LetterInspection;
  notebookView: NotebookView;
  dispose(): void;
}

/** Drops `reset` from the address so a later reload (the fatal notice) keeps the new save. */
function dropResetParam(): void {
  try {
    const url = new URL(location.href);
    if (!url.searchParams.has('reset')) return;
    url.searchParams.delete('reset');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  } catch {
    // Not fatal: the flag stays in the address.
  }
}

/**
 * Chapter 1, wired: the 사랑채, the story, the letter screen, the notebook, the moments' card, the
 * dialogue (system lines never show here, whatever `?debug=1` says), saving to localStorage, the
 * chapter-end screen and the failure notice. Continues from the save when there is one (made with
 * this story, `STORY_ID`); a save that throws while being restored is cleared and the chapter
 * starts fresh. The caller mounts the World (WebGL) afterwards.
 */
export function bootChapter1(app: HTMLElement, opts: BootOptions): Booted {
  const reload = opts.reload ?? (() => location.reload());
  if (opts.params.get('reset') === '1') {
    clearSave();
    dropResetParam();
  }
  const saved = loadGame(STORY_ID);
  const before = new Set(app.children);
  try {
    return build(app, opts, reload, saved?.ch1 ?? null);
  } catch (err) {
    if (!saved) throw err;
    console.error('[boot] the save could not be restored; starting over', err);
    clearSave();
    // Take away whatever the failed attempt mounted.
    for (const el of [...app.children]) if (!before.has(el)) el.remove();
    return build(app, opts, reload, null);
  }
}

function build(app: HTMLElement, opts: BootOptions, reload: () => void, saved: Ch1Save | null): Booted {
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  const world = new World();
  const loc = createSarangchae();
  const letter = createLetterInspection(world, app, { drawInk: opts.drawInk });
  const notebookView = new NotebookView();
  notebookView.mount(app);
  const card = new CardScreen(app);
  const hint = new ControlsHint(app);
  const objective = new ObjectiveLine(app);
  /** Leaves the save behind: clear it and reload from the yard. */
  const restart = () => {
    ch1.freeze();
    clearSave();
    reload();
  };
  const ch1: Ch1 = new Ch1({
    world,
    loc,
    runtime,
    bus,
    inspection: letter,
    notebookView,
    tableauScreen: card,
    controlsHint: hint,
    objective,
    drawInk: opts.drawInk,
    persist: (s) => saveGame({ v: 1, storyId: STORY_ID, ch1: s }),
    onEnded: (summary) => mountEnding(app, summary, restart),
    // The chapter has stopped without saving (the save may be what broke): reload or start over.
    // Release the pointer first (no crosshair, no mouse look) so the notice's buttons can be reached.
    onStoryError: () => {
      try {
        world.setInputMode('inspect');
      } catch (e) {
        console.error('[boot] cannot release input', e);
      }
      showReloadNotice(app, reload, restart);
    },
    mountDialogue: (story) => mountUI(app, story, bus, { debug: false, typeSpeed: opts.typeSpeed }),
  });
  const dispose = () => {
    ch1.dispose();
    notebookView.dispose();
    card.dispose();
    hint.dispose();
    objective.dispose();
    world.dispose();
  };
  try {
    ch1.start(saved);
  } catch (err) {
    try {
      dispose();
    } catch (e) {
      console.error('[boot] cleanup after a failed start', e);
    }
    throw err;
  }
  wireFatal(world, { host: app, saveNow: () => ch1.halt(), reload, restart });

  return { world, loc, runtime, ch1, letter, notebookView, dispose };
}
