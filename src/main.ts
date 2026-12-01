import { markDev } from './dev/sentinel';
import './assets/fonts/fonts.css';
import storyJson from './story/story.json';
import { EventBus } from './core/eventBus';
import type { StoryEvent } from './story/events';
import { StoryRuntime } from './story/runtime';
import { mountUI } from './ui/dialogue';
import { presetFromParams } from './debug/presets';
import { showBanner } from './ui/banner';
import { bootChapter1 } from './game/boot';
import { showNoWebGL } from './game/failure';
import { clearSave } from './game/save';

const params = new URLSearchParams(location.search);
const app = document.querySelector<HTMLElement>('#app')!;

/** Dev `?lab=story`: plan 1's story-only view (dialogue over a paper stage, `?scene=` / `?preset=` / `?debug=1`). */
function startStory(): void {
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  mountUI(app, runtime, bus);
  const stage = app.querySelector<HTMLElement>('#stage');
  if (stage) stage.style.background = '#e9e1cf';

  // `?scene=1-5&preset=ch1_start` opens a scene with a state preset (demo; no panel needed).
  const start = presetFromParams(params);
  if (start.warning) showBanner(app, start.warning);
  try {
    runtime.jumpTo(start.scene, start.preset);
  } catch (err) {
    console.error(`[story] cannot start at ${start.scene}; starting from 1-1`, err);
    showBanner(app, `Cannot start at scene "${start.scene}"; starting from 1-1`);
    runtime.jumpTo('1-1');
  }
  if (params.get('debug') === '1') {
    void import('./debug/panel')
      .then(({ mountDebugPanel }) => mountDebugPanel(app, runtime))
      .catch((err) => console.error('[debug] panel failed to load', err));
  }
  runtime.advance();
}

function hasWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

/**
 * The game: chapter 1 in the 사랑채, from the yard, or from the save (localStorage) when there is
 * one. `?reset=1` clears the save first.
 */
async function startChapter1(): Promise<void> {
  const autoplay = import.meta.env.DEV ? params.get('autoplay') : null;
  // DEV `?nowebgl=1` shows the notice as a browser without WebGL2 would.
  if (import.meta.env.DEV) markDev();
  if (!hasWebGL2() || (import.meta.env.DEV && params.get('nowebgl') === '1')) {
    showNoWebGL(app);
    if (autoplay) document.title = 'autoplay:nowebgl';
    return;
  }
  // DEV autoplay plays from the start, except the stage that checks resuming after a reload.
  if (autoplay && autoplay !== 'resumed') clearSave();
  const game = bootChapter1(app, { params });
  try {
    await game.world.mount(app.querySelector<HTMLElement>('#stage')!);
  } catch (err) {
    console.error('[world] cannot start', err);
    game.ch1.freeze();
    showNoWebGL(app);
    return;
  }
  if (import.meta.env.DEV && autoplay) {
    const { runAutoplay } = await import('./dev/autoplay');
    await runAutoplay(autoplay, { app, world: game.world, loc: game.loc, ch1: game.ch1, letter: game.letter });
  }
}

async function startV2Game(): Promise<void> {
  if (import.meta.env.DEV) markDev();
  if (!hasWebGL2() || (import.meta.env.DEV && params.get('nowebgl') === '1')) {
    showNoWebGL(app);
    return;
  }
  const { mountV2Game } = await import('./game/v2/V2App');
  mountV2Game(app);
}

if (import.meta.env.DEV && params.get('lab') === 'story') {
  markDev();
  startStory();
} else if (import.meta.env.DEV && params.get('lab') === 'lights') {
  const { runLightsLab } = await import('./dev/labLights');
  await runLightsLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'corridor') {
  const { runCorridorLab } = await import('./dev/labCorridor');
  await runCorridorLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'walk') {
  const { runWalkLab } = await import('./dev/labWalk');
  await runWalkLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'figures') {
  const { runFiguresLab } = await import('./dev/labFigures');
  await runFiguresLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'sarangchae') {
  const { runSarangchaeLab } = await import('./dev/labSarangchae');
  await runSarangchaeLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'letter') {
  const { runLetterLab } = await import('./dev/labLetter');
  await runLetterLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'memory') {
  const { runMemoryLab } = await import('./dev/labMemory');
  await runMemoryLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'ch1') {
  markDev();
  const { mountMemoryPrototype } = await import('./game/memory/MemoryPrototypeView');
  mountMemoryPrototype(app, { skipObservation: params.get('skip') === '1' });
} else if (import.meta.env.DEV && params.get('lab') === 'lookdev') {
  const { runLookdevLab } = await import('./dev/labLookdev');
  await runLookdevLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'onebit') {
  const { runOneBitLab } = await import('./dev/labOneBit');
  await runOneBitLab(app);
} else if (import.meta.env.DEV && (params.get('lab') === 'legacy' || params.has('autoplay'))) {
  await startChapter1();
} else {
  await startV2Game();
}
