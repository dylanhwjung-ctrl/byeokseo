import './assets/fonts/fonts.css';
import storyJson from './story/story.json';
import { EventBus } from './core/eventBus';
import type { StoryEvent } from './story/events';
import { StoryRuntime } from './story/runtime';
import { mountUI } from './ui/dialogue';
import { presetFromParams } from './debug/presets';
import { showBanner } from './ui/banner';
import { World } from './game/engine/World';
import { createSarangchae } from './game/locations/sarangchae';
import { Ch1 } from './game/chapter/ch1';
import { createLetterInspection } from './game/inspect/LetterInspect';
import { NotebookView } from './game/notebook/NotebookView';
import { CardScreen } from './game/tableau/cardScreen';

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

function showNotice(text: string): void {
  const el = document.createElement('div');
  el.className = 'no-webgl';
  el.textContent = text;
  app.replaceChildren(el);
}

/** The game: chapter 1 in the 사랑채, from the yard. */
async function startChapter1(): Promise<void> {
  if (!hasWebGL2()) {
    showNotice('이 시험 장면은 3D(WebGL2)가 필요합니다.');
    return;
  }
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  const world = new World();
  const loc = createSarangchae();
  const letter = createLetterInspection(world, app);
  const notebookView = new NotebookView();
  notebookView.mount(app);
  const ch1 = new Ch1({
    world,
    loc,
    runtime,
    bus,
    inspection: letter,
    notebookView,
    tableauScreen: new CardScreen(app),
    mountDialogue: (story) => mountUI(app, story, bus),
  });
  ch1.start();
  world.onFatal(() => showNotice('3D 화면에 문제가 생겼습니다. 페이지를 다시 불러와 주십시오.'));
  try {
    await world.mount(app.querySelector<HTMLElement>('#stage')!);
  } catch (err) {
    console.error('[world] cannot start', err);
    showNotice('이 시험 장면은 3D(WebGL2)가 필요합니다.');
    return;
  }
  const autoplay = params.get('autoplay');
  if (import.meta.env.DEV && autoplay) {
    const { runAutoplay } = await import('./dev/autoplay');
    await runAutoplay(autoplay, { app, world, loc, ch1, letter });
  }
}

if (import.meta.env.DEV && params.get('lab') === 'story') {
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
} else if (import.meta.env.DEV && params.get('lab') === 'onebit') {
  const { runOneBitLab } = await import('./dev/labOneBit');
  await runOneBitLab(app);
} else {
  await startChapter1();
}
