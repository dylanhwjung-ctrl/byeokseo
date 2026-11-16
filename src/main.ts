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

const bus = new EventBus<StoryEvent>();
const runtime = new StoryRuntime(storyJson, bus);
mountUI(document.querySelector<HTMLElement>('#app')!, runtime, bus);

const params = new URLSearchParams(location.search);
// Host must exist before the first advance() so the first stage event is not missed.
await createRendererHost(
  document.querySelector<HTMLElement>('#stage')!,
  bus,
  { flat: () => new FlatRenderer() },
  { forceFlat: params.get('renderer') === 'flat', webgl2Available: detectWebGL2() },
);

const sceneParam = params.get('scene');
runtime.jumpTo(sceneParam ?? '1-0');
runtime.advance();
