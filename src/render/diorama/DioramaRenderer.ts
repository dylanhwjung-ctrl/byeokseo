import * as THREE from 'three';
import CameraControls from 'camera-controls';
import type { CharacterSlot, Renderer, StageState } from '../types';
import { Billboard } from './billboard';
import { LowResPass } from './lowres';
import { LIGHT_PRESETS, isLightPresetId, lerpPreset, voidOf, type LightPreset } from './lightPresets';
import {
  defaultViewpoint,
  findViewpoint,
  type SceneModule,
  type SlotId,
  type SlotPlacement,
  type Viewpoint,
} from './viewpoints';

CameraControls.install({ THREE });

const LIGHT_TRANSITION_S = 1.5;
/** Camera smoothing (seconds); a scripted dolly, not a snap. */
const CAM_SMOOTH_TIME = 0.6;
/** applyStage never waits longer than this for a camera move (hidden tab, interrupted move). */
const CAM_TIMEOUT_MS = 5000;

function reducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function sameCast(a: readonly CharacterSlot[], b: readonly CharacterSlot[]): boolean {
  return a.length === b.length && a.every((c, i) => c.id === b[i].id && c.portrait === b[i].portrait && c.slot === b[i].slot);
}

/** Slot positions for a scene that declares none. */
const FALLBACK_SLOTS: Record<SlotId, SlotPlacement> = {
  left: { pos: [-1.2, 0, 0] },
  center: { pos: [0, 0, 0] },
  right: { pos: [1.2, 0, 0] },
};

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const mats = mesh.material ? (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) : [];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

/**
 * Stage-set 3D renderer: fixed viewpoints with scripted camera moves, a 360px-tall
 * render upscaled with nearest filtering through a 먹·한지 palette, exponential fog and
 * time-of-day light presets.
 */
export class DioramaRenderer implements Renderer {
  private readonly scenes = new Map<string, SceneModule>();
  private disposed = false;

  private renderer: THREE.WebGLRenderer | null = null;
  private controls: CameraControls | null = null;
  private pass: LowResPass | null = null;
  private resizeObs: ResizeObserver | null = null;
  private host: HTMLElement | null = null;
  private raf = 0;
  private lastTime = 0;

  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 300);
  private readonly sun = new THREE.DirectionalLight();
  private readonly ambient = new THREE.AmbientLight();
  private readonly fog = new THREE.FogExp2(0x000000, 0.05);

  private current: SceneModule | null = null;
  private stageObjects: THREE.Object3D[] = [];
  private billboards: Billboard[] = [];
  /** The characters the billboards were built from. */
  private billboardCast: CharacterSlot[] = [];
  private bgId: string | undefined;
  private camId: string | undefined;
  private lightId: string | undefined;
  private lightNow: LightPreset = LIGHT_PRESETS.noon;
  private lightAnim: { from: LightPreset; to: LightPreset; t: number } | null = null;

  private readonly fatalCbs = new Set<(err: Error) => void>();
  private readonly pendingCam = new Set<() => void>();
  private readonly warned = new Set<string>();

  constructor(opts: { scenes: SceneModule[] }) {
    for (const s of opts.scenes) this.scenes.set(s.id, s);
  }

  async mount(host: HTMLElement): Promise<void> {
    if (this.disposed) return;

    // Throws when WebGL is unavailable: mount rejects and the host falls back to flat.
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    const canvas = renderer.domElement;
    canvas.className = 'diorama-canvas';
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;image-rendering:pixelated;';
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer = renderer;

    // No DOM element: camera-controls attaches no input listeners. Moves are scripted only.
    const controls = new CameraControls(this.camera);
    controls.enabled = false;
    controls.smoothTime = CAM_SMOOTH_TIME;
    this.controls = controls;
    this.pass = new LowResPass();

    this.scene.fog = this.fog;
    this.sun.position.set(0, 30, 0);
    this.scene.add(this.ambient, this.sun, this.sun.target);
    this.applyLight(LIGHT_PRESETS.noon);
    this.enterScene(undefined);
    void this.lookAt(defaultViewpoint(null), false);

    if (this.disposed) {
      // dispose() ran while we were setting up: never attach the canvas.
      this.teardown();
      return;
    }
    this.host = host;
    host.append(canvas);
    this.resize();
    if (typeof ResizeObserver === 'function') {
      this.resizeObs = new ResizeObserver(() => this.resize());
      this.resizeObs.observe(host);
    } else {
      addEventListener('resize', this.resize);
    }
    // Draw once now so the canvas is never blank while rAF is throttled (background tab).
    this.pass?.render(renderer, this.scene, this.camera);
    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  async applyStage(e: StageState): Promise<void> {
    if (this.disposed || !this.renderer) return;

    let cut = false;
    if (e.bg !== undefined && e.bg !== this.bgId) {
      this.enterScene(e.bg);
      cut = true;
    }

    if (e.light !== undefined && e.light !== this.lightId) {
      if (isLightPresetId(e.light)) {
        const first = this.lightId === undefined;
        this.lightId = e.light;
        const to = LIGHT_PRESETS[e.light];
        if (first || reducedMotion()) {
          this.lightAnim = null;
          this.applyLight(to);
        } else {
          this.lightAnim = { from: this.lightNow, to, t: 0 };
        }
      } else {
        this.warnOnce('light', e.light);
      }
    }

    if (e.cam !== undefined && (cut || e.cam !== this.camId)) {
      const vp = findViewpoint(this.current, e.cam);
      if (vp) {
        this.camId = e.cam;
        await this.lookAt(vp, !cut && !reducedMotion());
      } else {
        this.warnOnce('cam', e.cam);
        if (cut) await this.lookAt(defaultViewpoint(this.current), false);
      }
    } else if (cut) {
      await this.lookAt(defaultViewpoint(this.current), false);
    }
  }

  /**
   * Replaces the portrait billboards; positions come from the current scene's slots. The host
   * sends the scene's cast right after a bg change, which usually equals the scene's
   * defaultCharacters already placed: skip rebuilding (and reloading textures) then.
   */
  setCharacters(chars: CharacterSlot[]): void {
    if (this.disposed) return;
    if (sameCast(chars, this.billboardCast)) return;
    this.placeCharacters(chars);
  }

  onFatal(cb: (err: Error) => void): void {
    this.fatalCbs.add(cb);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.teardown();
  }

  // --- internals -----------------------------------------------------------

  private teardown(): void {
    cancelAnimationFrame(this.raf);
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    removeEventListener('resize', this.resize);
    for (const done of [...this.pendingCam]) done();
    this.clearStage();
    this.controls?.dispose();
    this.controls = null;
    this.pass?.dispose();
    this.pass = null;
    const r = this.renderer;
    this.renderer = null;
    if (r) {
      r.domElement.removeEventListener('webglcontextlost', this.onContextLost);
      r.domElement.remove();
      r.dispose();
      r.forceContextLoss();
    }
    this.fatalCbs.clear();
    this.host = null;
  }

  private warnOnce(kind: string, id: string): void {
    const key = `${kind}:${id}`;
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(`[diorama] unknown ${kind} id "${id}"`);
  }

  private readonly onContextLost = () => {
    cancelAnimationFrame(this.raf);
    const err = new Error('WebGL context lost');
    for (const cb of [...this.fatalCbs]) cb(err);
  };

  private readonly resize = () => {
    const host = this.host;
    if (!host || !this.renderer || !this.pass) return;
    const w = host.clientWidth || innerWidth;
    const h = host.clientHeight || innerHeight;
    // The drawing buffer is the internal size; CSS (100 %, pixelated) does the upscale.
    const size = this.pass.setSize(w, h);
    this.renderer.setSize(size.w, size.h, false);
    this.camera.aspect = size.w / size.h;
    this.camera.updateProjectionMatrix();
  };

  private readonly frame = (now: number) => {
    if (this.disposed || !this.renderer || !this.pass || !this.controls) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    if (typeof document !== 'undefined' && document.hidden) return;

    this.controls.update(dt);
    this.current?.update?.(dt);
    this.camera.updateMatrixWorld();
    for (const b of this.billboards) b.faceCamera(this.camera);
    if (this.lightAnim) {
      const a = this.lightAnim;
      a.t = Math.min(1, a.t + dt / LIGHT_TRANSITION_S);
      this.applyLight(lerpPreset(a.from, a.to, easeInOut(a.t)));
      if (a.t >= 1) this.lightAnim = null;
    }
    this.pass.render(this.renderer, this.scene, this.camera);
  };

  /** `p` is the logical preset (kept for transitions); the empty set shows it as a dark void. */
  private applyLight(p: LightPreset): void {
    this.lightNow = p;
    if (!this.current) p = voidOf(p);
    const d = new THREE.Vector3(...p.sunDir).normalize().multiplyScalar(30);
    this.sun.position.copy(d);
    this.sun.color.set(p.sunColor);
    this.sun.intensity = p.sunIntensity;
    this.ambient.color.set(p.ambient);
    this.fog.color.set(p.fogColor);
    this.fog.density = p.fogDensity;
    this.renderer?.setClearColor(this.fog.color);
  }

  /** Swaps the stage set. `undefined` or an unknown id gives an empty dark void (matches flat's background). */
  private enterScene(id: string | undefined): void {
    this.clearStage();
    this.bgId = id;
    this.camId = undefined;
    const mod = id === undefined ? undefined : this.scenes.get(id);
    if (id !== undefined && !mod) this.warnOnce('bg', id);

    const before = new Set(this.scene.children);
    if (mod) {
      try {
        mod.build(this.scene);
        this.current = mod;
      } catch (err) {
        console.error(`[diorama] scene "${mod.id}" failed to build`, err);
        this.current = null;
      }
    } else {
      this.current = null;
    }
    this.stageObjects = this.scene.children.filter((o) => !before.has(o));

    if (!this.current) this.clearStage();
    // Re-apply the current light so fog / clear colour follow the set (void ↔ preset).
    this.applyLight(this.lightNow);
    this.placeCharacters(this.current?.defaultCharacters ?? []);
  }

  private placeCharacters(chars: CharacterSlot[]): void {
    this.clearCharacters();
    this.billboardCast = chars.map((c) => ({ ...c }));
    const slots = this.current?.slots;
    for (const c of chars) {
      const place = slots?.[c.slot] ?? FALLBACK_SLOTS[c.slot];
      if (!place) continue;
      const b = new Billboard(c.id, c.portrait, place.pos, place.facing);
      this.scene.add(b.object);
      b.faceCamera(this.camera);
      this.billboards.push(b);
    }
  }

  private clearCharacters(): void {
    for (const b of this.billboards) b.dispose();
    this.billboards = [];
    this.billboardCast = [];
  }

  private clearStage(): void {
    this.clearCharacters();
    for (const o of this.stageObjects) {
      this.scene.remove(o);
      disposeObject(o);
    }
    this.stageObjects = [];
  }

  private lookAt(vp: Viewpoint, transition: boolean): Promise<void> {
    const controls = this.controls;
    if (!controls) return Promise.resolve();
    const move = controls.setLookAt(...vp.pos, ...vp.target, transition);
    if (!transition) {
      controls.update(0);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.pendingCam.delete(done);
        resolve();
      };
      const timer = setTimeout(done, CAM_TIMEOUT_MS);
      this.pendingCam.add(done);
      void move.then(done);
    });
  }
}
