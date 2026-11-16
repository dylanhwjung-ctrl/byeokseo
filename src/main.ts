import './assets/fonts/fonts.css';
import storyJson from './story/story.json';
import { EventBus } from './core/eventBus';
import type { StoryEvent } from './story/events';
import { StoryRuntime } from './story/runtime';
import { mountUI } from './ui/dialogue';
import { createRendererHost } from './render/host';
import { FlatRenderer } from './render/flat/FlatRenderer';
import { detectWebGL2 } from './render/select';
import type { Renderer } from './render/types';
import { presetFromParams } from './debug/presets';
import { showBanner } from './ui/banner';

const params = new URLSearchParams(location.search);
const app = document.querySelector<HTMLElement>('#app')!;

/** The diorama (corridor set, plus the lab set in dev) is loaded lazily. */
async function loadDiorama(): Promise<() => Renderer> {
  const [{ DioramaRenderer }, { corridorScene }] = await Promise.all([
    import('./render/diorama/DioramaRenderer'),
    import('./scenes/corridor'),
  ]);
  const scenes = [corridorScene];
  if (import.meta.env.DEV) scenes.push((await import('./render/diorama/scenes/labScene')).labScene);
  return () => new DioramaRenderer({ scenes });
}

async function startStory(): Promise<void> {
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  mountUI(app, runtime, bus);

  const forceFlat = params.get('renderer') === 'flat';
  const webgl2Available = detectWebGL2();
  // Only download three.js when it can actually be used. If its chunk fails to load
  // (offline, stale deploy), carry on with the flat renderer.
  let diorama: (() => Renderer) | undefined;
  if (!forceFlat && webgl2Available) {
    try {
      diorama = await loadDiorama();
    } catch (err) {
      console.error('[render] diorama chunk failed to load; using the flat renderer', err);
    }
  }
  // Host must exist before the first advance() so the first stage event is not missed.
  await createRendererHost(
    document.querySelector<HTMLElement>('#stage')!,
    bus,
    { flat: () => new FlatRenderer(), diorama },
    { forceFlat, webgl2Available },
  );

  // `?scene=4-6&preset=corridor_full` opens a scene with a state preset (demo; no panel needed).
  const start = presetFromParams(params);
  // URL typos are shown on screen too: the presenter cannot see the console during the demo.
  if (start.warning) showBanner(app, start.warning);
  try {
    runtime.jumpTo(start.scene, start.preset);
  } catch (err) {
    console.error(`[story] cannot start at ${start.scene}; starting from 1-0`, err);
    showBanner(app, `Cannot start at scene "${start.scene}"; starting from 1-0`);
    runtime.jumpTo('1-0');
  }
  if (params.get('debug') === '1') {
    try {
      const { mountDebugPanel } = await import('./debug/panel');
      mountDebugPanel(app, runtime);
    } catch (err) {
      console.error('[debug] panel failed to load', err);
    }
  }
  runtime.advance();
}

if (import.meta.env.DEV && params.get('lab') === 'lights') {
  const { runLightsLab } = await import('./dev/labLights');
  await runLightsLab(app);
} else if (import.meta.env.DEV && params.get('lab') === 'corridor') {
  const { runCorridorLab } = await import('./dev/labCorridor');
  await runCorridorLab(app);
} else {
  await startStory();
}
