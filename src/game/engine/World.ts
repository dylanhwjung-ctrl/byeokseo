import * as THREE from 'three';
import { OneBitPass, fitCanvas, watchPixelRatio, type CanvasLayout, type Layer, type Palette } from './OneBitPass';
import { FirstPerson, type FirstPersonSnapshot } from './FirstPerson';
import { Interact, type Interactable } from './Interact';
import type { Box2, Vec3 } from './colliders';

export type { Box2, Vec2, Vec3 } from './colliders';
export type { Interactable } from './Interact';

/** A place the player can be in. `build` adds everything it needs to the scene. */
export interface Location {
  id: string;
  layer: Layer;
  build(scene: THREE.Scene): void;
  colliders: Box2[];
  /** `pos` is a floor point (y = floor height; taken from `floorAt` when the location has one). */
  spawn: { pos: Vec3; yaw: number };
  /**
   * Floor height under (x, z), for raised floors and steps (a 대청, a 섬돌). Rises of more than
   * `FP.maxStepUp` (0.5 m) block walking; make anything higher a wall with colliders anyway.
   * Default: flat at the spawn height (0).
   */
  floorAt?(x: number, z: number): number;
  /**
   * Shadow maps (lights with `castShadow`, meshes with cast / receiveShadow). Default off.
   * `true`: redrawn every frame. `'static'`: drawn once when the location is set, then only when
   * `takeShadowUpdate` says something that casts a shadow moved (or `World.requestShadowUpdate`).
   */
  shadows?: boolean | 'static';
  /** Static shadows: true (once) after a shadow caster moved, so the map is redrawn next frame. */
  takeShadowUpdate?(): boolean;
  interactables: Interactable[];
  /**
   * The tone distance fog (and the empty background, when the location has a `FogExp2`) turns
   * into: 0 = ink … 1 = paper (default). Below 1 the fog itself is dithered.
   */
  fogTarget?: number;
  update?(dt: number): void;
  /** Extra cleanup; the World already disposes geometry / materials / textures of what `build` added. */
  dispose?(): void;
}

export type InputMode = 'fp' | 'inspect';
export type CameraOverride = (camera: THREE.PerspectiveCamera, dt: number) => void;
/** A canvas click that used nothing. Return false to leave the pointer free (no pointer lock). */
export type ClickHandler = () => boolean | void;

/** A location kept alive under a pushed one. */
interface SavedLocation {
  loc: Location;
  added: THREE.Object3D[];
  fog: THREE.Scene['fog'];
  background: THREE.Scene['background'];
  fp: FirstPersonSnapshot;
}

/** Camera and loop constants. */
export const WORLD = {
  fov: 60,
  near: 0.05,
  far: 60,
  /** Longest frame step passed on (a stalled tab must not jump the simulation). */
  maxDt: 0.1,
} as const;

function disposeMaterial(m: THREE.Material): void {
  for (const v of Object.values(m)) if ((v as THREE.Texture)?.isTexture) (v as THREE.Texture).dispose();
  const uniforms = (m as THREE.ShaderMaterial).uniforms;
  if (uniforms) for (const u of Object.values(uniforms)) if ((u?.value as THREE.Texture)?.isTexture) u.value.dispose();
  m.dispose();
}

/** Frees the GPU resources of `root` and everything below it. */
function disposeTree(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach(disposeMaterial);
    else if (mat) disposeMaterial(mat);
    const disposable = o as unknown as { dispose?: () => void };
    if (typeof disposable.dispose === 'function') disposable.dispose();
  });
}

/**
 * The 3D world: one renderer drawn through `OneBitPass`, one scene holding the current
 * Location, a first-person controller and centre-ray interaction, a crosshair with the hovered
 * label, and the frame loop.
 *
 * Per frame: controller (input mode 'fp') → camera override (if set) → location.update →
 * hover pick (in 'fp') → render.
 */
export class World {
  readonly fp: FirstPerson;
  readonly interact = new Interact();
  private readonly pass: OneBitPass;
  private readonly sceneRef = new THREE.Scene();
  private readonly cameraRef = new THREE.PerspectiveCamera(WORLD.fov, 16 / 9, WORLD.near, WORLD.far);
  private renderer: THREE.WebGLRenderer | null = null;
  private host: HTMLElement | null = null;
  private overlay: HTMLDivElement | null = null;
  private dot: HTMLDivElement | null = null;
  private label: HTMLDivElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private current: Location | null = null;
  private added: THREE.Object3D[] = [];
  private mode: InputMode = 'fp';
  private override: CameraOverride | null = null;
  private fatalCbs: ((e: Error) => void)[] = [];
  private clickHandler: ClickHandler | null = null;
  private raf = 0;
  private last = 0;
  private running = false;
  /** Label text the overlay currently shows; undefined = overlay needs a full refresh. */
  private shownLabel: string | null | undefined = undefined;
  private fatalReported = false;
  private fatalError: Error | null = null;
  private shadowUpdatePending = false;
  private readonly cleanup: (() => void)[] = [];
  /** Locations kept alive under a pushed one (see `pushLocation`), innermost last. */
  private readonly stack: SavedLocation[] = [];

  constructor(opts?: { palette?: Palette }) {
    this.pass = new OneBitPass({ palette: opts?.palette });
    this.fp = new FirstPerson(this.cameraRef);
  }

  get camera(): THREE.PerspectiveCamera {
    return this.cameraRef;
  }

  get scene(): THREE.Scene {
    return this.sceneRef;
  }

  get layer(): Layer {
    return this.pass.layer;
  }

  get location(): Location | null {
    return this.current;
  }

  /** How many locations are kept under the current one (0 = none pushed). */
  get locationDepth(): number {
    return this.stack.length;
  }

  /** The current fog target tone (see `Location.fogTarget`). */
  get fogTarget(): number {
    return this.pass.fogTarget;
  }

  get inputMode(): InputMode {
    return this.mode;
  }

  get palette(): Palette {
    return this.pass.palette;
  }

  /** The canvas once mounted (for screen-space overlays). */
  get canvas(): HTMLCanvasElement | null {
    return this.renderer?.domElement ?? null;
  }

  /**
   * Draws with another layer's style for a while (e.g. 'evidence' while a document is examined);
   * null goes back to the location's own layer. `setLocation` also resets it.
   */
  setLayer(layer: Layer | null): void {
    this.pass.setLayer(layer ?? this.current?.layer ?? 'present');
  }

  /** Creates the renderer and canvas inside `host` and starts the loop. Rejects if WebGL is unavailable. */
  async mount(host: HTMLElement): Promise<void> {
    if (this.renderer) throw new Error('World already mounted');
    const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    renderer.setClearColor(0xffffff, 1);
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;
    this.host = host;

    if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
    host.style.overflow = 'hidden';
    host.style.background = this.pass.palette.ink;

    const canvas = renderer.domElement;
    canvas.style.touchAction = 'none';
    host.append(canvas);
    this.buildOverlay(host);

    const on = (target: EventTarget, type: string, fn: (ev: Event) => void) => {
      target.addEventListener(type, fn);
      this.cleanup.push(() => target.removeEventListener(type, fn));
    };
    on(canvas, 'webglcontextlost', () => this.fatal(new Error('WebGL context lost')));
    on(canvas, 'click', () => this.onClick());

    this.fp.attach(canvas);
    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    // The host keeps its CSS size when the window moves to a screen with another devicePixelRatio
    // (laptop → projector) or the zoom changes: lay out again for whole device pixels.
    const win = host.ownerDocument.defaultView ?? window;
    this.cleanup.push(watchPixelRatio(win, () => this.resize()));
    on(win, 'resize', () => this.resize());

    this.running = true;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  /**
   * Replaces the current location: disposes the old one, builds the new one, spawns walking.
   * Refused while a location is pushed (the one kept underneath would be lost).
   */
  setLocation(loc: Location): void {
    if (this.stack.length > 0) throw new Error('World.setLocation while a location is pushed; pop it first');
    this.disposeLocation();
    this.enter(loc);
    this.fp.place(loc.spawn.pos, loc.spawn.yaw);
  }

  /**
   * Opens `loc` over the current location without disposing it (a reconstructed moment over
   * the present): the current location's scene objects are detached as they are, with its fog,
   * background and the controller's snapshot; `loc` is built and the player spawns in it walking.
   * `popLocation` puts everything back.
   */
  pushLocation(loc: Location): void {
    const cur = this.current;
    if (!cur) throw new Error('World.pushLocation without a current location');
    for (const o of this.added) this.sceneRef.remove(o);
    this.stack.push({
      loc: cur,
      added: this.added,
      fog: this.sceneRef.fog,
      background: this.sceneRef.background,
      fp: this.fp.snapshot(),
    });
    this.added = [];
    this.current = null;
    this.sceneRef.fog = null;
    this.sceneRef.background = null;
    this.interact.setTargets(null, []);
    this.enter(loc);
    this.fp.place(loc.spawn.pos, loc.spawn.yaw);
  }

  /**
   * Disposes the current (pushed) location and returns to the one underneath exactly as it was:
   * the same objects, fog, background, layer, colliders, floor and interactables; the controller
   * restored to its snapshot (or to `fp`, when given); its static shadow map drawn again.
   */
  popLocation(fp?: FirstPersonSnapshot): Location {
    const saved = this.stack.pop();
    if (!saved) throw new Error('World.popLocation without a pushed location');
    this.disposeLocation();
    for (const o of saved.added) this.sceneRef.add(o);
    this.added = saved.added;
    this.sceneRef.fog = saved.fog;
    this.sceneRef.background = saved.background;
    this.adopt(saved.loc);
    this.fp.restore(fp ?? saved.fp);
    return saved.loc;
  }

  /** Builds `loc` into the scene and makes it current (no spawn). */
  private enter(loc: Location): void {
    const before = new Set(this.sceneRef.children);
    loc.build(this.sceneRef);
    this.added = this.sceneRef.children.filter((c) => !before.has(c));
    this.adopt(loc);
  }

  /** Makes an already built `loc` current: layer, fog target, shadows, colliders, floor, picking. */
  private adopt(loc: Location): void {
    this.current = loc;
    this.pass.setLayer(loc.layer);
    this.pass.setFogTarget(loc.fogTarget ?? 1);
    this.shadowUpdatePending = true;
    this.fp.colliders = loc.colliders;
    this.fp.floorAt = loc.floorAt ? (x, z) => loc.floorAt!(x, z) : null;
    this.interact.setTargets(this.sceneRef, loc.interactables);
    this.pass.setHighlight(null);
  }

  /**
   * 'inspect': the controller ignores input (pointer released), no hover, no crosshair. After a
   * fatal error the World stays in 'inspect' (the pointer must be free for the reload notice).
   */
  setInputMode(mode: InputMode): void {
    if (this.fatalReported) mode = 'inspect';
    this.mode = mode;
    this.fp.setInputEnabled(mode === 'fp');
    if (mode === 'inspect') {
      this.interact.clear();
      this.pass.setHighlight(null);
    }
    this.syncOverlay();
  }

  /** Runs after the controller every frame (in 'inspect' the controller does not run). */
  setCameraOverride(fn: CameraOverride | null): void {
    this.override = fn;
  }

  /**
   * Called on a canvas click (in 'fp') that used no interactable, e.g. to advance a dialogue line.
   * An exception it throws is reported like a frame error.
   */
  setClickHandler(fn: ClickHandler | null): void {
    this.clickHandler = fn;
  }

  /** Called once on a fatal error (context loss, a frame error). After one, called at once. */
  onFatal(cb: (e: Error) => void): void {
    if (this.fatalError) {
      cb(this.fatalError);
      return;
    }
    this.fatalCbs.push(cb);
  }

  /** Whether a fatal error stopped the World (it stays stopped). */
  get failed(): boolean {
    return this.fatalReported;
  }

  dispose(): void {
    this.stopLoop();
    this.disposeLocation();
    for (const saved of this.stack.splice(0).reverse()) {
      for (const o of saved.added) disposeTree(o);
      saved.loc.dispose?.();
    }
    this.current = null;
    this.fp.dispose();
    for (const off of this.cleanup.splice(0)) off();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.pass.dispose();
    if (this.renderer) {
      this.renderer.domElement.remove();
      this.renderer.dispose();
      this.renderer = null;
    }
    this.overlay?.remove();
    this.overlay = this.dot = this.label = null;
    this.host = null;
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(Math.max((now - this.last) / 1000, 0), WORLD.maxDt);
    this.last = now;
    try {
      this.step(dt);
    } catch (err) {
      this.fatal(err instanceof Error ? err : new Error(String(err)));
    }
  };

  private stopLoop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private step(dt: number): void {
    if (this.mode === 'fp') this.fp.update(dt);
    if (this.override) this.override(this.cameraRef, dt);
    this.current?.update?.(dt);
    if (this.mode === 'fp') this.interact.update(this.cameraRef);
    this.pass.setHighlight(this.interact.hovered?.object ?? null);
    this.syncOverlay();
    if (this.renderer) {
      this.syncShadowMap(this.renderer.shadowMap);
      this.pass.render(this.renderer, this.sceneRef, this.cameraRef);
    }
  }

  /**
   * Uses what the crosshair is on (what a click does). An exception thrown by its `onUse` is
   * caught and reported like a frame error (logged, `onFatal`). Returns whether something was used.
   */
  useHovered(): boolean {
    // A failed world stays still: nothing more is used.
    if (this.fatalReported) return false;
    try {
      return this.interact.use();
    } catch (err) {
      this.fatal(err instanceof Error ? err : new Error(String(err)));
      return false;
    }
  }

  private onClick(): void {
    if (this.mode !== 'fp' || this.fatalReported) return;
    let lock = true;
    if (!this.useHovered() && this.clickHandler && !this.fatalReported) {
      try {
        lock = this.clickHandler() !== false;
      } catch (err) {
        this.fatal(err instanceof Error ? err : new Error(String(err)));
      }
    }
    // Using something may have switched to 'inspect'; only then is the pointer left free.
    if (lock && this.mode === 'fp' && !this.fatalReported) this.fp.lock();
  }

  private fatal(err: Error): void {
    if (this.fatalReported) return;
    this.fatalReported = true;
    this.fatalError = err;
    this.stopLoop();
    console.error('[world]', err);
    // Free the pointer and hide the crosshair: the player has to reach the reload button.
    try {
      this.fp.freeze();
      this.setInputMode('inspect');
    } catch (e) {
      console.error('[world] cannot release input', e);
    }
    for (const cb of this.fatalCbs.splice(0)) {
      try {
        cb(err);
      } catch (e) {
        console.error('[world] fatal handler failed', e);
      }
    }
  }

  /** Redraws a static shadow map on the next frame. */
  requestShadowUpdate(): void {
    this.shadowUpdatePending = true;
  }

  /**
   * Applies the current location's shadow setting to a renderer's shadow map (called every
   * frame before rendering): enabled, automatic or on demand, and a pending redraw.
   */
  syncShadowMap(sm: { enabled: boolean; autoUpdate: boolean; needsUpdate: boolean }): void {
    const loc = this.current;
    const mode = loc?.shadows ?? false;
    sm.enabled = mode !== false;
    sm.autoUpdate = mode === true;
    if (loc?.takeShadowUpdate?.()) this.shadowUpdatePending = true;
    if (mode === 'static' && this.shadowUpdatePending) sm.needsUpdate = true;
    this.shadowUpdatePending = false;
  }

  private resize(): void {
    const host = this.host;
    const renderer = this.renderer;
    if (!host || !renderer) return;
    const win = host.ownerDocument.defaultView ?? window;
    const w = host.clientWidth || win.innerWidth;
    const h = host.clientHeight || win.innerHeight;
    // Order matters (see OneBitPass): pass targets → drawing buffer → CSS box.
    const layout = this.pass.setSize(w, h, win.devicePixelRatio || 1);
    renderer.setSize(layout.w, layout.h, false);
    fitCanvas(renderer.domElement, layout);
    this.cameraRef.aspect = layout.w / layout.h;
    this.cameraRef.updateProjectionMatrix();
    this.placeOverlay(layout);
  }

  private disposeLocation(): void {
    const loc = this.current;
    if (!loc) return;
    for (const o of this.added) {
      this.sceneRef.remove(o);
      disposeTree(o);
    }
    this.added = [];
    loc.dispose?.();
    this.sceneRef.fog = null;
    this.sceneRef.background = null;
    this.interact.setTargets(null, []);
    this.pass.setHighlight(null);
    this.current = null;
  }

  // Crosshair: a 2×2 internal-pixel dot in a 1-pixel ring (ink in paper; swapped while hovering),
  // and the hovered label under it. Sized in internal pixels so it matches the image.
  private buildOverlay(host: HTMLElement): void {
    const overlay = document.createElement('div');
    overlay.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;z-index:1;';
    const dot = document.createElement('div');
    dot.style.cssText = 'position:absolute;box-sizing:border-box;';
    const label = document.createElement('div');
    label.style.cssText =
      "position:absolute;transform:translateX(-50%);white-space:nowrap;font-family:'Noto Serif KR',serif;" +
      'line-height:1;letter-spacing:0.02em;-webkit-font-smoothing:none;display:none;';
    overlay.append(dot, label);
    host.append(overlay);
    this.overlay = overlay;
    this.dot = dot;
    this.label = label;
  }

  private placeOverlay(layout: CanvasLayout): void {
    const { overlay, dot, label } = this;
    if (!overlay || !dot || !label) return;
    // CSS pixels per internal pixel.
    const s = layout.scale / layout.dpr;
    overlay.style.left = `${layout.left + layout.cssW / 2}px`;
    overlay.style.top = `${layout.top + layout.cssH / 2}px`;
    dot.style.left = dot.style.top = `${-2 * s}px`;
    dot.style.width = dot.style.height = `${4 * s}px`;
    dot.style.borderWidth = `${s}px`;
    dot.style.borderStyle = 'solid';
    label.style.top = `${6 * s}px`;
    label.style.fontSize = `${Math.max(14, 8 * s)}px`;
    label.style.padding = `${s}px ${3 * s}px`;
    this.shownLabel = undefined;
    this.syncOverlay();
  }

  private syncOverlay(): void {
    const { overlay, dot, label } = this;
    if (!overlay || !dot || !label) return;
    const display = this.mode === 'fp' ? 'block' : 'none';
    if (overlay.style.display !== display) overlay.style.display = display;
    const hovered = this.mode === 'fp' ? this.interact.hovered : null;
    const text = hovered ? hovered.label : null;
    if (text === this.shownLabel) return;
    this.shownLabel = text;
    const { ink, paper } = this.pass.palette;
    dot.style.background = hovered ? paper : ink;
    dot.style.borderColor = hovered ? ink : paper;
    label.style.display = text ? 'block' : 'none';
    label.textContent = text ?? '';
    label.style.color = paper;
    label.style.background = ink;
  }
}
