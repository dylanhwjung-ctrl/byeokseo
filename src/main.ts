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

/** Diorama is opt-in (`?renderer=diorama`) until the corridor scene exists. Loaded lazily. */
async function loadDiorama(): Promise<() => Renderer> {
  const [{ DioramaRenderer }, { labScene }] = await Promise.all([
    import('./render/diorama/DioramaRenderer'),
    import('./render/diorama/scenes/labScene'),
  ]);
  return () => new DioramaRenderer({ scenes: [labScene] });
}

async function startStory(): Promise<void> {
  const bus = new EventBus<StoryEvent>();
  const runtime = new StoryRuntime(storyJson, bus);
  mountUI(app, runtime, bus);

  const diorama = params.get('renderer') === 'diorama' ? await loadDiorama() : undefined;
  // Host must exist before the first advance() so the first stage event is not missed.
  await createRendererHost(
    document.querySelector<HTMLElement>('#stage')!,
    bus,
    { flat: () => new FlatRenderer(), diorama },
    { forceFlat: params.get('renderer') === 'flat', webgl2Available: detectWebGL2() },
  );

  const sceneParam = params.get('scene');
  runtime.jumpTo(sceneParam ?? '1-0');
  runtime.advance();
}

if (import.meta.env.DEV && params.get('lab') === 'lights') {
  const { runLightsLab } = await import('./dev/labLights');
  await runLightsLab(app);
} else {
  await startStory();
}
