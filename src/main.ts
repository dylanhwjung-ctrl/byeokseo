import './assets/fonts/fonts.css';
import storyJson from './story/story.json';
import { EventBus } from './core/eventBus';
import type { StoryEvent } from './story/events';
import { StoryRuntime } from './story/runtime';
import { mountUI } from './ui/dialogue';
import { presetFromParams } from './debug/presets';
import { showBanner } from './ui/banner';

const params = new URLSearchParams(location.search);
const app = document.querySelector<HTMLElement>('#app')!;

/** Plan 2 placeholder: dialogue UI over a plain paper-colored stage (the first-person view comes later). */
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

if (import.meta.env.DEV && params.get('lab') === 'lights') {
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
} else if (import.meta.env.DEV && params.get('lab') === 'onebit') {
  const { runOneBitLab } = await import('./dev/labOneBit');
  await runOneBitLab(app);
} else {
  startStory();
}
