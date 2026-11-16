import '@fontsource/noto-serif-kr/400.css';
import '@fontsource/noto-serif-kr/700.css';
import '@fontsource/noto-sans-kr/400.css';
import storyJson from './story/story.json';
import { EventBus } from './core/eventBus';
import type { StoryEvent } from './story/events';
import { StoryRuntime } from './story/runtime';
import { mountUI } from './ui/dialogue';

const bus = new EventBus<StoryEvent>();
const runtime = new StoryRuntime(storyJson, bus);
mountUI(document.querySelector<HTMLElement>('#app')!, runtime, bus);

const sceneParam = new URLSearchParams(location.search).get('scene');
runtime.jumpTo(sceneParam ?? '1-0');
runtime.advance();
