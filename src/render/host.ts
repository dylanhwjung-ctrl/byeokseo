import type { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import { selectRenderer, type RendererKind } from './select';
import type { Renderer, StageState } from './types';

export interface RendererHost {
  active: RendererKind;
  dispose(): void;
}

export async function createRendererHost(
  stageEl: HTMLElement,
  bus: EventBus<StoryEvent>,
  factories: { diorama?: () => Renderer; flat: () => Renderer },
  opts: { forceFlat?: boolean; webgl2Available: boolean },
): Promise<RendererHost> {
  let state: StageState = {};
  let current: Renderer | null = null;
  let disposed = false;
  // Serialise renderer calls so stage events apply in order.
  let queue: Promise<void> = Promise.resolve();

  const host: RendererHost = {
    active: 'flat',
    dispose() {
      disposed = true;
      off();
      current?.dispose();
      current = null;
    },
  };

  function enqueue(task: () => Promise<void>): Promise<void> {
    queue = queue.then(task).catch((err) => console.error('[render]', err));
    return queue;
  }

  async function mountFlat(): Promise<void> {
    const flat = factories.flat();
    try {
      await flat.mount(stageEl);
      flat.onFatal((err) => console.error('[render] flat renderer fatal', err));
      current = flat;
      host.active = 'flat';
      if (Object.keys(state).length > 0) await flat.applyStage({ ...state });
    } catch (err) {
      console.error('[render] flat renderer failed to mount; continuing without a stage', err);
      try {
        flat.dispose();
      } catch {
        /* ignore */
      }
      current = null;
    }
  }

  async function mountDiorama(): Promise<boolean> {
    const dio = factories.diorama!();
    try {
      await dio.mount(stageEl);
    } catch (err) {
      console.error('[render] diorama failed to mount, falling back to flat', err);
      try {
        dio.dispose();
      } catch {
        /* ignore */
      }
      return false;
    }
    dio.onFatal((err) => {
      console.error('[render] diorama fatal, falling back to flat', err);
      if (disposed || current !== dio) return;
      dio.dispose();
      current = null;
      void enqueue(mountFlat);
    });
    current = dio;
    host.active = 'diorama';
    return true;
  }

  const off = bus.on((e) => {
    if (e.type !== 'stage') return;
    if (e.bg !== undefined) state.bg = e.bg;
    if (e.cam !== undefined) state.cam = e.cam;
    if (e.light !== undefined) state.light = e.light;
    void enqueue(async () => {
      if (current) await current.applyStage({ ...state });
    });
  });

  const kind = selectRenderer({ ...opts, hasDiorama: !!factories.diorama });
  const ok = kind === 'diorama' ? await mountDiorama() : false;
  if (!ok) await mountFlat();
  return host;
}
