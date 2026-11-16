import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { bayerMatrix, canvasLayout, highlightStroke, integerScale, ONEBIT, OneBitPass, paletteFor, stippleCoverage, stippleInk, watchPixelRatio } from '../../src/game/engine/OneBitPass';
import { LAYER_NO_OUTLINE_NO_RAY } from '../../src/game/engine/layers';

describe('bayerMatrix', () => {
  it('bayer 8x8 has 64 distinct thresholds in (0,1)', () => {
    const m = bayerMatrix(8);
    expect(m).toHaveLength(64);
    expect(new Set(m).size).toBe(64);
    for (const v of m) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('smaller sizes follow the same rule, and neighbours are far apart (ordered, not clumped)', () => {
    expect(bayerMatrix(2)).toHaveLength(4);
    expect(new Set(bayerMatrix(4)).size).toBe(16);
    const m = bayerMatrix(8);
    // Horizontal neighbours in a Bayer matrix differ by at least half the range.
    for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) {
      expect(Math.abs(m[y * 8 + x] - m[y * 8 + x + 1])).toBeGreaterThanOrEqual(0.25);
    }
  });
});

describe('paletteFor', () => {
  it("'bw' gives pure black / white", () => {
    expect(paletteFor('bw')).toEqual({ ink: '#000000', paper: '#ffffff' });
  });
  it('null (or anything else) gives 먹 / 한지', () => {
    expect(paletteFor(null)).toEqual({ ink: '#16130f', paper: '#e9e1cf' });
    expect(paletteFor('nope')).toEqual({ ink: ONEBIT.ink, paper: ONEBIT.paper });
  });
});

describe('integerScale', () => {
  it('integer scale', () => {
    expect(integerScale(1920, 1080, 360)).toBe(3);
    expect(integerScale(3840, 2160, 360)).toBe(6);
    expect(integerScale(1366, 768, 360)).toBe(2);
    expect(integerScale(640, 300, 360)).toBe(1);
  });
  it('never overflows the width of a narrow view, and survives a zero-size host', () => {
    expect(integerScale(1000, 1080, 360)).toBe(3); // internal width follows the aspect
    expect(integerScale(0, 0, 360)).toBe(1);
  });
  it('integer scale in device pixels: devicePixelRatio counts (each internal pixel = s whole device pixels)', () => {
    const cases: [number, number, number, number][] = [
      // CSS view, dpr, device px per internal px
      [1536, 864, 1.25, 3], // a 1080p laptop at 125 % (the usual Windows default)
      [1920, 1080, 1, 3],
      [1280, 720, 1.5, 3], // 1080p at 150 %
      [3840, 2160, 1, 6],
      [1280, 720, 1, 2],
      [2560, 1440, 1.5, 6], // 4K at 150 %
      [1366, 768, 1.25, 2],
    ];
    for (const [w, h, dpr, s] of cases) {
      const l = canvasLayout(w, h, dpr);
      expect(l.scale, `${w}×${h}@${dpr}`).toBe(s);
      expect(l.dpr).toBe(dpr);
      // The CSS box is exactly w·s × h·s device pixels.
      expect(l.cssW * dpr).toBeCloseTo(l.w * s, 6);
      expect(l.cssH * dpr).toBeCloseTo(l.h * s, 6);
      // It fits the view.
      expect(l.cssW).toBeLessThanOrEqual(w + 1e-6);
      expect(l.cssH).toBeLessThanOrEqual(h + 1e-6);
      // Its corner sits on a device pixel.
      expect(Math.abs(l.left * dpr - Math.round(l.left * dpr))).toBeLessThan(1e-6);
      expect(Math.abs(l.top * dpr - Math.round(l.top * dpr))).toBeLessThan(1e-6);
    }
    // 1536×864 @1.25 fills the whole view (1920×1080 device pixels), no ink bars.
    expect(canvasLayout(1536, 864, 1.25)).toMatchObject({ w: 640, h: 360, scale: 3, cssW: 1536, cssH: 864, left: 0, top: 0 });
  });
  it('tiny views (any dpr) still get a scale of at least 1', () => {
    for (const dpr of [1, 1.25, 2, 0, NaN]) {
      for (const [w, h] of [[200, 100], [0, 0], [640, 300]]) expect(canvasLayout(w!, h!, dpr).scale).toBeGreaterThanOrEqual(1);
    }
    expect(canvasLayout(640, 300, 0).dpr).toBe(1); // a nonsense ratio counts as 1
  });
});

describe('watchPixelRatio', () => {
  /** A window whose devicePixelRatio can change, with matchMedia('(resolution: Xdppx)') lists. */
  function fakeWindow(dpr: number) {
    const lists: { query: string; fns: Set<() => void> }[] = [];
    const win = {
      devicePixelRatio: dpr,
      matchMedia(query: string) {
        const entry = { query, fns: new Set<() => void>() };
        lists.push(entry);
        return {
          matches: true,
          addEventListener: (_t: string, fn: () => void) => entry.fns.add(fn),
          removeEventListener: (_t: string, fn: () => void) => entry.fns.delete(fn),
        };
      },
    };
    const move = (next: number) => {
      const old = win.devicePixelRatio;
      win.devicePixelRatio = next;
      for (const l of [...lists]) if (l.query === `(resolution: ${old}dppx)`) for (const fn of [...l.fns]) fn();
    };
    const listening = () => lists.reduce((n, l) => n + l.fns.size, 0);
    return { win: win as unknown as Window, move, lists, listening };
  }

  it('calls back when the window moves to a screen with another devicePixelRatio, and keeps watching', () => {
    const f = fakeWindow(1);
    const cb = vi.fn();
    const off = watchPixelRatio(f.win, cb);
    expect(f.lists.at(-1)!.query).toBe('(resolution: 1dppx)');
    f.move(1.25); // laptop → projector at 125 %
    expect(cb).toHaveBeenCalledTimes(1);
    expect(f.lists.at(-1)!.query).toBe('(resolution: 1.25dppx)');
    f.move(1);
    expect(cb).toHaveBeenCalledTimes(2);
    expect(f.listening()).toBe(1);
    off();
    expect(f.listening()).toBe(0);
    f.move(2);
    expect(cb).toHaveBeenCalledTimes(2);
  });

  it('without matchMedia it does nothing (and does not throw)', () => {
    const off = watchPixelRatio({ devicePixelRatio: 1 } as unknown as Window, () => {});
    expect(() => off()).not.toThrow();
  });
});

describe('ONEBIT layers', () => {
  it('testimony layer has no outline and stipple', () => {
    expect(ONEBIT.layers.testimony.outline).toBe(false);
    expect(ONEBIT.layers.testimony.stipple).toBe(true);
    // Sparser than evidence: even full darkness is only part ink (evidence reaches solid ink).
    expect(stippleCoverage(1)).toBeLessThan(1);
  });
  it('present and evidence have outlines and ordered dithering', () => {
    for (const l of ['present', 'evidence'] as const) {
      expect(ONEBIT.layers[l].outline).toBe(true);
      expect(ONEBIT.layers[l].stipple).toBe(false);
    }
    expect(ONEBIT.bayerSize).toBe(8);
  });
});

describe('canvasLayout', () => {
  it('centres the integer-scaled internal image in the view', () => {
    expect(canvasLayout(1920, 1080)).toEqual({ w: 640, h: 360, scale: 3, dpr: 1, cssW: 1920, cssH: 1080, left: 0, top: 0 });
    expect(canvasLayout(1366, 768)).toEqual({ w: 640, h: 360, scale: 2, dpr: 1, cssW: 1280, cssH: 720, left: 43, top: 24 });
  });
});

describe('canvasLayout aspect clamp', () => {
  it('caps the internal width at 360 × 3 so extreme hosts stay within texture limits', () => {
    expect(ONEBIT.maxAspect).toBe(3);
    const wide = canvasLayout(4000, 300);
    expect(wide.w).toBe(1080);
    expect(wide.h).toBe(360);
    expect(wide.scale).toBe(1);
    expect(wide.left).toBe(Math.floor((4000 - 1080) / 2));
    // A 32:9 monitor: the image keeps 3:1 and is centred with ink bars at the sides.
    const ultra = canvasLayout(5120, 1440);
    expect(ultra).toEqual({ w: 1080, h: 360, scale: 4, dpr: 1, cssW: 4320, cssH: 1440, left: 400, top: 0 });
    // Ordinary shapes are untouched.
    expect(canvasLayout(1920, 1080).w).toBe(640);
  });
});

describe('highlightStroke', () => {
  it('draws the hovered silhouette as a paper line cased in ink on both sides', () => {
    const none = { inside: false, insideNear1: false, outsideNear1: false, outsideNear2: false };
    // Inside, on the silhouette: paper core.
    expect(highlightStroke({ ...none, inside: true, outsideNear1: true, outsideNear2: true })).toBe(0);
    // Inside, one pixel further in: inner ink casing.
    expect(highlightStroke({ ...none, inside: true, outsideNear2: true })).toBe(1);
    // Outside, touching the object: outer ink casing.
    expect(highlightStroke({ ...none, insideNear1: true })).toBe(1);
    // Deep inside or far outside: leave the pixel alone.
    expect(highlightStroke({ ...none, inside: true })).toBeNull();
    expect(highlightStroke(none)).toBeNull();
  });
});

describe('OneBitPass layers', () => {
  it('draws the no-outline layer in colour only: not in the normal pass (outlines, hover mask)', () => {
    const pass = new OneBitPass();
    const { w, h } = pass.layout;
    let target: THREE.WebGLRenderTarget | null = null;
    const calls: { target: THREE.WebGLRenderTarget | null; camera: THREE.Camera; mask: number }[] = [];
    const renderer = {
      getDrawingBufferSize: (v: THREE.Vector2) => v.set(w, h),
      setPixelRatio() {},
      setSize() {},
      getClearColor: (c: THREE.Color) => c,
      getClearAlpha: () => 1,
      setClearColor() {},
      setRenderTarget: (t: THREE.WebGLRenderTarget | null) => (target = t),
      render: (_s: THREE.Scene, camera: THREE.Camera) => calls.push({ target, camera, mask: camera.layers.mask }),
    } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const before = camera.layers.mask;
    const bit = 1 << LAYER_NO_OUTLINE_NO_RAY;

    for (const layer of ['present', 'testimony'] as const) {
      pass.setLayer(layer);
      pass.setHighlight(new THREE.Object3D()); // the normal pass also runs for the hover mask
      calls.length = 0;
      pass.render(renderer, scene, camera);
      const color = calls.find((c) => c.target === pass.colorTarget)!;
      const normal = calls.find((c) => c.target === pass.normalTarget)!;
      expect(color.mask & bit, layer).toBe(bit);
      expect(color.mask & 1, layer).toBe(1);
      expect(normal.mask & bit, layer).toBe(0);
      expect(normal.mask & 1, layer).toBe(1);
      expect(camera.layers.mask).toBe(before);
    }
    pass.dispose();
  });

  it('the normal pass never re-renders the shadow map; the colour pass does; autoUpdate is restored', () => {
    const pass = new OneBitPass();
    const { w, h } = pass.layout;
    let target: THREE.WebGLRenderTarget | null = null;
    const shadowMap = { enabled: true, autoUpdate: true, needsUpdate: false };
    const seen: { target: THREE.WebGLRenderTarget | null; auto: boolean; needs: boolean }[] = [];
    const renderer = {
      shadowMap,
      getDrawingBufferSize: (v: THREE.Vector2) => v.set(w, h),
      setPixelRatio() {},
      setSize() {},
      getClearColor: (c: THREE.Color) => c,
      getClearAlpha: () => 1,
      setClearColor() {},
      setRenderTarget: (t: THREE.WebGLRenderTarget | null) => (target = t),
      render: () => seen.push({ target, auto: shadowMap.autoUpdate, needs: shadowMap.needsUpdate }),
    } as unknown as THREE.WebGLRenderer;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    pass.setLayer('present');

    // Automatic updates: on for the colour pass, off for the normal pass, restored after.
    pass.render(renderer, scene, camera);
    const color = seen.find((c) => c.target === pass.colorTarget)!;
    const normal = seen.find((c) => c.target === pass.normalTarget)!;
    expect(color.auto).toBe(true);
    expect(normal.auto).toBe(false);
    expect(normal.needs).toBe(false);
    expect(shadowMap.autoUpdate).toBe(true);

    // On demand: a requested update is seen by the colour pass only.
    seen.length = 0;
    shadowMap.autoUpdate = false;
    shadowMap.needsUpdate = true;
    pass.render(renderer, scene, camera);
    expect(seen.find((c) => c.target === pass.colorTarget)!.needs).toBe(true);
    const n2 = seen.find((c) => c.target === pass.normalTarget)!;
    expect(n2.needs).toBe(false);
    expect(n2.auto).toBe(false);
    expect(shadowMap.autoUpdate).toBe(false);
    pass.dispose();
  });
});

describe('testimony stipple', () => {
  it('tone → dot coverage: none on near-white, monotonic, unsaturated up to a defined max', () => {
    const { floor, max } = ONEBIT.stipple;
    expect(floor).toBeGreaterThan(0);
    expect(max).toBeGreaterThan(0.3);
    expect(max).toBeLessThanOrEqual(0.6);
    // Near-white (lit paper-toned surfaces, the empty road): not a single stray dot.
    for (const d of [-0.2, 0, 0.02, 0.05, floor]) expect(stippleCoverage(d)).toBe(0);
    let prev = 0;
    for (let i = 0; i <= 100; i++) {
      const c = stippleCoverage(i / 100);
      expect(c).toBeGreaterThanOrEqual(prev);
      expect(c).toBeLessThanOrEqual(max);
      prev = c;
    }
    expect(stippleCoverage(1)).toBeCloseTo(max);
    expect(stippleCoverage(2)).toBeCloseTo(max);
    // Mid tones (a robe in shade) carry clearly more dots than the light ones around them.
    expect(stippleCoverage(0.5)).toBeGreaterThan(2 * stippleCoverage(0.25));
  });

  it('the dot pattern lays down the coverage it is given, and nothing at 0', () => {
    const n = 96;
    for (const c of [0, 0.05, 0.2, 0.35, ONEBIT.stipple.max]) {
      let ink = 0;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) ink += stippleInk(x, y, c);
      expect(ink / (n * n), `coverage ${c}`).toBeCloseTo(c, 1);
      if (c === 0) expect(ink).toBe(0);
    }
  });

  it('at low coverage the dots stay single (never two in one 2×2 cell)', () => {
    for (let cy = 0; cy < 40; cy++) for (let cx = 0; cx < 40; cx++) {
      let k = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) k += stippleInk(cx * 2 + dx, cy * 2 + dy, 0.2);
      expect(k).toBeLessThanOrEqual(1);
    }
  });
});
