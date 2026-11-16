import storyJson from '../story/story.json';
import { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import { StoryRuntime } from '../story/runtime';
import { mountUI } from '../ui/dialogue';
import { World } from './engine/World';
import { createSarangchae, type Sarangchae } from './locations/sarangchae';
import { Ch1 } from './chapter/ch1';
import { mountEnding } from './chapter/ending';
import { createLetterInspection, type LetterInspection } from './inspect/LetterInspect';
import { NotebookView } from './notebook/NotebookView';
import { CardScreen } from './tableau/cardScreen';
import { clearSave, loadGame, saveGame } from './save';
import { wireFatal } from './failure';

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
 * chapter-end screen and the fatal notice. Continues from the save when there is one. The caller
 * mounts the World (WebGL) afterwards.
 */
export function bootChapter1(app: HTMLElement, opts: BootOptions): Booted {
  const reload = opts.reload ?? (() => location.reload());
  if (opts.params.get('reset') === '1') {
    clearSave();
    dropResetParam();
  }
  const saved = loadGame();

  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  const world = new World();
  const loc = createSarangchae();
  const letter = createLetterInspection(world, app, { drawInk: opts.drawInk });
  const notebookView = new NotebookView();
  notebookView.mount(app);
  const card = new CardScreen(app);
  const ch1: Ch1 = new Ch1({
    world,
    loc,
    runtime,
    bus,
    inspection: letter,
    notebookView,
    tableauScreen: card,
    drawInk: opts.drawInk,
    persist: (s) => saveGame({ v: 1, ch1: s }),
    onEnded: (summary) =>
      mountEnding(app, summary, () => {
        ch1.freeze();
        clearSave();
        reload();
      }),
    mountDialogue: (story) => mountUI(app, story, bus, { debug: false, typeSpeed: opts.typeSpeed }),
  });
  ch1.start(saved?.ch1 ?? null);
  wireFatal(world, { host: app, saveNow: () => ch1.halt(), reload });

  return {
    world,
    loc,
    runtime,
    ch1,
    letter,
    notebookView,
    dispose() {
      ch1.dispose();
      notebookView.dispose();
      card.dispose();
      world.dispose();
    },
  };
}
