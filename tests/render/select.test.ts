// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { detectWebGL2, selectRenderer } from '../../src/render/select';
import { createRendererHost } from '../../src/render/host';
import { FLAT_SLOT_X, FlatRenderer, flatScreenX } from '../../src/render/flat/FlatRenderer';
import type { Renderer, StageState, CharacterSlot } from '../../src/render/types';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { castFor } from '../../src/scenes/cast';

class FakeRenderer implements Renderer {
  stages: StageState[] = [];
  mounted = false;
  disposed = false;
  fatal: ((e: Error) => void) | null = null;
  failMount = false;
  async mount() {
    if (this.failMount) throw new Error('mount failed');
    this.mounted = true;
  }
  async applyStage(e: StageState) {
    this.stages.push(e);
  }
  casts: CharacterSlot[][] = [];
  setCharacters(c: CharacterSlot[]) {
    this.casts.push(c);
  }
  dispose() {
    this.disposed = true;
  }
  onFatal(cb: (e: Error) => void) {
    this.fatal = cb;
  }
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('selectRenderer', () => {
  it('selects flat when webgl2 missing', () => {
    expect(selectRenderer({ webgl2Available: false, hasDiorama: true })).toBe('flat');
  });
  it('selects flat when ?renderer=flat', () => {
    expect(selectRenderer({ forceFlat: true, webgl2Available: true, hasDiorama: true })).toBe('flat');
  });
  it('selects flat when no diorama factory', () => {
    expect(selectRenderer({ webgl2Available: true, hasDiorama: false })).toBe('flat');
  });
  it('selects diorama when everything is available', () => {
    expect(selectRenderer({ webgl2Available: true, hasDiorama: true })).toBe('diorama');
  });
});

describe('detectWebGL2', () => {
  it('probes with failIfMajorPerformanceCaveat so software WebGL selects flat', () => {
    const lose = vi.fn();
    const spy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation(((id: string, attrs?: WebGLContextAttributes) =>
        id === 'webgl2' && attrs?.failIfMajorPerformanceCaveat
          ? ({ getExtension: () => ({ loseContext: lose }) } as unknown as WebGL2RenderingContext)
          : null) as unknown as typeof HTMLCanvasElement.prototype.getContext);
    try {
      expect(detectWebGL2()).toBe(true);
      expect(spy).toHaveBeenCalledWith('webgl2', expect.objectContaining({ failIfMajorPerformanceCaveat: true }));
      expect(lose).toHaveBeenCalled();
      // A software rasteriser refuses the caveat flag: getContext returns null → flat.
      spy.mockReturnValue(null);
      expect(detectWebGL2()).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('renderer host', () => {
  it('accumulates partial stage events', async () => {
    const bus = new EventBus<StoryEvent>();
    const flat = new FakeRenderer();
    const host = await createRendererHost(document.createElement('div'), bus, { flat: () => flat }, { webgl2Available: false });
    expect(host.active).toBe('flat');
    bus.emit({ type: 'stage', bg: 'corridor_night', light: 'dusk' });
    bus.emit({ type: 'stage', cam: 'jeong_closeup' });
    await flush();
    expect(flat.stages[flat.stages.length - 1]).toEqual({ bg: 'corridor_night', light: 'dusk', cam: 'jeong_closeup' });
  });

  it('falls back on context loss', async () => {
    const bus = new EventBus<StoryEvent>();
    const diorama = new FakeRenderer();
    const flat = new FakeRenderer();
    const host = await createRendererHost(
      document.createElement('div'),
      bus,
      { diorama: () => diorama, flat: () => flat },
      { webgl2Available: true },
    );
    expect(host.active).toBe('diorama');
    bus.emit({ type: 'stage', bg: 'corridor_night', light: 'night_lantern' });
    bus.emit({ type: 'stage', cam: 'corridor_entry' });
    await flush();
    diorama.fatal!(new Error('context lost'));
    await flush();
    expect(diorama.disposed).toBe(true);
    expect(flat.mounted).toBe(true);
    expect(host.active).toBe('flat');
    expect(flat.stages[flat.stages.length - 1]).toEqual({
      bg: 'corridor_night',
      light: 'night_lantern',
      cam: 'corridor_entry',
    });
  });

  it('keeps running if flat fails to mount', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus<StoryEvent>();
    const flat = new FakeRenderer();
    flat.failMount = true;
    await createRendererHost(document.createElement('div'), bus, { flat: () => flat }, { webgl2Available: false });
    expect(() => bus.emit({ type: 'stage', bg: 'x' })).not.toThrow();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});

describe('renderer host: cast from the scene manifest', () => {
  const corridorCast = castFor('corridor_night');
  const ids = (c: CharacterSlot[] | undefined) => (c ?? []).map((x) => `${x.id}:${x.slot}`).sort();

  it('manifest: the corridor has 정언각 (right) and 윤서하 (left) with portraits', () => {
    expect(ids(corridorCast)).toEqual(['jeong:right', 'yun:left']);
    for (const c of corridorCast) expect(c.portrait).toMatch(/^data:image\/svg\+xml|\.svg$/);
    expect(castFor('nope')).toEqual([]);
    expect(castFor(undefined)).toEqual([]);
  });

  it('flat renderer (?renderer=flat) gets the cast when bg arrives', async () => {
    const bus = new EventBus<StoryEvent>();
    const flat = new FakeRenderer();
    await createRendererHost(document.createElement('div'), bus, { flat: () => flat, diorama: () => new FakeRenderer() }, { forceFlat: true, webgl2Available: true });
    bus.emit({ type: 'stage', bg: 'corridor_night', cam: 'corridor_entry' });
    await flush();
    expect(flat.casts.at(-1)).toEqual(corridorCast);
    // cam-only events do not re-place the characters
    bus.emit({ type: 'stage', cam: 'jeong_closeup' });
    await flush();
    expect(flat.casts).toHaveLength(1);
    // an unknown bg clears them
    bus.emit({ type: 'stage', bg: 'somewhere_else' });
    await flush();
    expect(flat.casts.at(-1)).toEqual([]);
  });

  it('fallback: flat gets the same cast the diorama had', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus<StoryEvent>();
    const dio = new FakeRenderer();
    const flat = new FakeRenderer();
    await createRendererHost(document.createElement('div'), bus, { diorama: () => dio, flat: () => flat }, { webgl2Available: true });
    bus.emit({ type: 'stage', bg: 'corridor_night', cam: 'jeong_closeup' });
    await flush();
    expect(dio.casts.at(-1)).toEqual(corridorCast);
    dio.fatal!(new Error('context lost'));
    await flush();
    expect(flat.mounted).toBe(true);
    expect(flat.casts).toEqual([dio.casts.at(-1)]);
    expect(flat.stages.at(-1)).toEqual({ bg: 'corridor_night', cam: 'jeong_closeup' });
    err.mockRestore();
  });

  it('diorama mount timeout: flat mounted later still gets the cast', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus<StoryEvent>();
    const dio = new FakeRenderer();
    let reject!: (e: Error) => void;
    dio.mount = () => new Promise<void>((_, rj) => (reject = rj));
    const flat = new FakeRenderer();
    const p = createRendererHost(document.createElement('div'), bus, { diorama: () => dio, flat: () => flat }, { webgl2Available: true });
    await flush();
    bus.emit({ type: 'stage', bg: 'corridor_night' });
    reject(new Error('no gl'));
    await p;
    await flush();
    expect(flat.casts.at(-1)).toEqual(corridorCast);
    err.mockRestore();
  });
});

describe('renderer host safety net', () => {
  it('applies state emitted during a pending diorama mount', async () => {
    const bus = new EventBus<StoryEvent>();
    const dio = new FakeRenderer();
    let release!: () => void;
    dio.mount = () => new Promise<void>((r) => (release = r));
    const p = createRendererHost(document.createElement('div'), bus, { diorama: () => dio, flat: () => new FakeRenderer() }, { webgl2Available: true });
    await flush();
    bus.emit({ type: 'stage', bg: 'corridor_night' });
    release();
    const host = await p;
    await flush();
    expect(host.active).toBe('diorama');
    expect(dio.stages).toEqual([{ bg: 'corridor_night' }]);
  });

  it('disposes a diorama whose mount resolves after the host was disposed', async () => {
    const bus = new EventBus<StoryEvent>();
    const dio = new FakeRenderer();
    let release!: () => void;
    dio.mount = () => new Promise<void>((r) => (release = r));
    const flat = new FakeRenderer();
    const ac = new AbortController();
    const p = createRendererHost(
      document.createElement('div'),
      bus,
      { diorama: () => dio, flat: () => flat },
      { webgl2Available: true, signal: ac.signal },
    );
    await flush();
    ac.abort();
    release();
    const host = await p;
    await flush();
    expect(dio.disposed).toBe(true);
    expect(dio.fatal).toBeNull();
    expect(flat.mounted).toBe(false);
    expect(host.active).toBe('flat');
    bus.emit({ type: 'stage', bg: 'corridor_night' });
    await flush();
    expect(dio.stages).toEqual([]);
  });

  it('falls to flat when diorama mount hangs', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus<StoryEvent>();
    const dio = new FakeRenderer();
    dio.mount = () => new Promise<void>(() => {});
    const flat = new FakeRenderer();
    const host = await createRendererHost(document.createElement('div'), bus, { diorama: () => dio, flat: () => flat }, { webgl2Available: true, mountTimeoutMs: 20 });
    expect(host.active).toBe('flat');
    expect(dio.disposed).toBe(true);
    expect(flat.mounted).toBe(true);
    err.mockRestore();
  });

  it('fatal while applyStage hangs still falls back with state', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus<StoryEvent>();
    const dio = new FakeRenderer();
    dio.applyStage = () => new Promise<void>(() => {});
    const flat = new FakeRenderer();
    const host = await createRendererHost(document.createElement('div'), bus, { diorama: () => dio, flat: () => flat }, { webgl2Available: true });
    bus.emit({ type: 'stage', bg: 'corridor_night', cam: 'jeong_closeup' });
    await flush();
    dio.fatal!(new Error('lost'));
    await flush();
    expect(host.active).toBe('flat');
    expect(flat.stages[flat.stages.length - 1]).toEqual({ bg: 'corridor_night', cam: 'jeong_closeup' });
    err.mockRestore();
  });

  it('applyStage error on flat does not dispose it', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bus = new EventBus<StoryEvent>();
    const flat = new FakeRenderer();
    flat.applyStage = async () => {
      throw new Error('boom');
    };
    await createRendererHost(document.createElement('div'), bus, { flat: () => flat }, { webgl2Available: false });
    bus.emit({ type: 'stage', bg: 'x' });
    await flush();
    expect(flat.disposed).toBe(false);
    err.mockRestore();
  });
});

describe('FlatRenderer', () => {
  it('applies bg image and cam transform for known ids', async () => {
    const host = document.createElement('div');
    const r = new FlatRenderer({ transitionMs: 10 });
    await r.mount(host);
    await r.applyStage({ bg: 'corridor_night', cam: 'jeong_closeup', light: 'dusk' });
    const img = host.querySelector<HTMLImageElement>('img.flat-bg')!;
    expect(img.getAttribute('src')!.startsWith('data:image/svg+xml')).toBe(true);
    // The camera moves the whole set (background + characters), not just the background.
    const world = host.querySelector<HTMLElement>('.flat-world')!;
    expect(world.contains(img)).toBe(true);
    expect(world.style.transform).toContain('scale(');
    expect(world.style.transform).not.toBe('scale(1) translate(0%, 0%)');
    expect(world.style.filter).not.toBe('');
    expect(host.querySelector<HTMLElement>('.flat-tint')!.style.background).not.toBe('');
  });

  it('characters stand in the camera-moved set, bottom-aligned, sized by viewport height, facing each other', async () => {
    const host = document.createElement('div');
    const r = new FlatRenderer({ transitionMs: 10 });
    await r.mount(host);
    r.setCharacters(castFor('corridor_night'));
    const world = host.querySelector<HTMLElement>('.flat-world')!;
    const jeong = host.querySelector<HTMLElement>('.flat-char[data-id="jeong"]')!;
    const yun = host.querySelector<HTMLElement>('.flat-char[data-id="yun"]')!;
    expect(world.contains(jeong) && world.contains(yun)).toBe(true);
    for (const el of [jeong, yun]) {
      expect(el.style.bottom).toBe('0px');
      expect(el.style.height).toMatch(/vh/);
    }
    // Portraits are drawn facing screen-right: the right-slot character is mirrored to face left.
    expect(jeong.querySelector('img')!.style.transform).toBe('scaleX(-1)');
    expect(yun.querySelector('img')!.style.transform).toBe('');
  });

  it('close-up cams frame the right portrait', () => {
    const at = (cam: string, slot: 'left' | 'right') => flatScreenX(cam, FLAT_SLOT_X[slot]);
    // jeong (right slot) near the middle of the screen, yun (left slot) out of frame; and vice versa.
    expect(at('jeong_closeup', 'right')).toBeGreaterThan(0.3);
    expect(at('jeong_closeup', 'right')).toBeLessThan(0.7);
    expect(at('jeong_closeup', 'left')).toBeLessThan(0);
    expect(at('yun_closeup', 'left')).toBeGreaterThan(0.3);
    expect(at('yun_closeup', 'left')).toBeLessThan(0.7);
    expect(at('yun_closeup', 'right')).toBeGreaterThan(1);
    // The two-shot keeps both slot centres on screen.
    expect(at('corridor_center_two_shot', 'left')).toBeGreaterThan(0.1);
    expect(at('corridor_center_two_shot', 'right')).toBeLessThan(0.9);
  });

  it('warns once, never throws, for unknown ids', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = document.createElement('div');
    const r = new FlatRenderer({ transitionMs: 10 });
    await r.mount(host);
    await expect(r.applyStage({ bg: 'nope', cam: 'nope', light: 'nope' })).resolves.toBeUndefined();
    await r.applyStage({ bg: 'nope', cam: 'nope', light: 'nope' });
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });

  it('renders character portraits in slots', async () => {
    const host = document.createElement('div');
    const r = new FlatRenderer({ transitionMs: 10 });
    await r.mount(host);
    r.setCharacters([{ id: 'jeong', portrait: '/p/jeong.png', slot: 'left' }]);
    expect(host.querySelector('.flat-char.left img')!.getAttribute('src')).toBe('/p/jeong.png');
    r.dispose();
    expect(host.querySelector('.flat-root')).toBeNull();
  });
});
