import type { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import { selectRenderer, type RendererKind } from './select';
import type { CharacterSlot, Renderer, StageState } from './types';
import { castFor } from '../scenes/cast';

export interface RendererHost {
  active: RendererKind;
  dispose(): void;
}

const DEFAULT_MOUNT_TIMEOUT_MS = 6000;

function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

export async function createRendererHost(
  stageEl: HTMLElement,
  bus: EventBus<StoryEvent>,
  factories: { diorama?: () => Renderer; flat: () => Renderer },
  opts: {
    forceFlat?: boolean;
    webgl2Available: boolean;
    mountTimeoutMs?: number;
    /** Aborting disposes the host, also while a renderer mount is still pending. */
    signal?: AbortSignal;
  },
): Promise<RendererHost> {
  const state: StageState = {};
  /** Characters for state.bg (scene manifest); replaced only when bg changes. */
  let cast: CharacterSlot[] = [];
  /** The cast array each renderer last received, so cam/light events do not re-place portraits. */
  const shownCast = new WeakMap<Renderer, CharacterSlot[]>();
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

  /**
   * Applies the accumulated stage state, then (once per renderer and cast) the characters. The cast
   * is set right after applyStage has switched the background, without waiting for the camera move.
   */
  function applyState(r: Renderer): Promise<void> {
    return Promise.resolve()
      .then(() => {
        let staged: Promise<void>;
        try {
          staged = Promise.resolve(r.applyStage({ ...state }));
        } catch (err) {
          staged = Promise.reject(err);
        }
        if (shownCast.get(r) !== cast) {
          shownCast.set(r, cast);
          try {
            r.setCharacters(cast.map((c) => ({ ...c })));
          } catch (err) {
            console.error('[render] setCharacters failed', err);
          }
        }
        return staged;
      })
      .catch((err) => console.error('[render] applyStage failed', err));
  }

  async function mountFlat(): Promise<void> {
    if (disposed) return;
    let flat: Renderer | null = null;
    try {
      flat = factories.flat();
      await flat.mount(stageEl);
    } catch (err) {
      console.error('[render] flat renderer failed to mount; continuing without a stage', err);
      try {
        flat?.dispose();
      } catch {
        /* ignore */
      }
      current = null;
      return;
    }
    if (disposed) {
      flat.dispose();
      return;
    }
    flat.onFatal((err) => console.error('[render] flat renderer fatal', err));
    current = flat;
    host.active = 'flat';
    if (Object.keys(state).length > 0) await applyState(flat);
  }

  async function mountDiorama(): Promise<boolean> {
    if (disposed) return true;
    let dio: Renderer | null = null;
    try {
      dio = factories.diorama!();
      await withTimeout(dio.mount(stageEl), opts.mountTimeoutMs ?? DEFAULT_MOUNT_TIMEOUT_MS, 'diorama mount');
    } catch (err) {
      console.error('[render] diorama failed to mount, falling back to flat', err);
      try {
        dio?.dispose();
      } catch {
        /* ignore */
      }
      return false;
    }
    const d = dio;
    if (disposed) {
      // The host went away while the mount was pending: drop the diorama, mount nothing else.
      d.dispose();
      return true;
    }
    d.onFatal((err) => {
      console.error('[render] diorama fatal, falling back to flat', err);
      if (disposed || current !== d) return;
      d.dispose();
      current = null;
      // Do not wait behind a possibly hung in-flight task: start a fresh queue.
      queue = Promise.resolve();
      void enqueue(mountFlat);
    });
    current = d;
    host.active = 'diorama';
    // Apply anything that arrived while the mount was pending.
    if (Object.keys(state).length > 0) void enqueue(() => applyState(d));
    return true;
  }

  const off = bus.on((e) => {
    if (e.type !== 'stage') return;
    if (e.bg !== undefined && e.bg !== state.bg) cast = castFor(e.bg);
    if (e.bg !== undefined) state.bg = e.bg;
    if (e.cam !== undefined) state.cam = e.cam;
    if (e.light !== undefined) state.light = e.light;
    void enqueue(async () => {
      if (current) await applyState(current);
    });
  });

  if (opts.signal?.aborted) host.dispose();
  else opts.signal?.addEventListener('abort', () => host.dispose(), { once: true });

  const kind = selectRenderer({ ...opts, hasDiorama: !!factories.diorama });
  const ok = kind === 'diorama' ? await mountDiorama() : false;
  if (!ok) await mountFlat();
  return host;
}
