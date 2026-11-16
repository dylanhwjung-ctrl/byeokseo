import '@fontsource/noto-serif-kr/400.css';
import '@fontsource/noto-serif-kr/700.css';
import '@fontsource/noto-sans-kr/400.css';
import storyJson from './story/story.json';
import { EventBus } from './core/eventBus';
import type { StoryEvent } from './story/events';
import { StoryRuntime } from './story/runtime';
import { mountUI } from './ui/dialogue';
import { createRendererHost } from './render/host';
import { FlatRenderer } from './render/flat/FlatRenderer';
import { detectWebGL2 } from './render/select';
import type { Renderer } from './render/types';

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
  // Only download three.js when it can actually be used.
  const diorama = !forceFlat && webgl2Available ? await loadDiorama() : undefined;
  // Host must exist before the first advance() so the first stage event is not missed.
  await createRendererHost(
    document.querySelector<HTMLElement>('#stage')!,
    bus,
    { flat: () => new FlatRenderer(), diorama },
    { forceFlat, webgl2Available },
  );

  const sceneParam = params.get('scene');
  runtime.jumpTo(sceneParam ?? '1-0');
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
