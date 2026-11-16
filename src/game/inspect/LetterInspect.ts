import * as THREE from 'three';
import type { World } from '../engine/World';
import { isTypingTarget, type FirstPersonSnapshot } from '../engine/FirstPerson';
import type { InspectionScreen } from '../chapter/ch1';
import { LETTER_PAPER, buildPaperGeometry } from './letterPaper';
import { LETTER_INK, createInkTexture } from './letterInk';
import { markDef } from './letterContent';
import { newlyFound, seenNow, type MarkId, type ViewState } from './marks';

const DEG = Math.PI / 180;

/** Inspection view tuning. Angles in degrees unless named otherwise, distances in metres. */
export const INSPECT = {
  /** Camera to paper: the sheet fills about 86% of the view height at zoom 1 (60° fov). */
  distance: 0.423,
  /** The dedicated pose: from the seated eye, looking this far down, the paper held at `distance`. */
  restPitchDeg: -30,
  zoomMin: 1,
  zoomMax: 3.5,
  /** + / − keys. */
  zoomStep: 1.15,
  /** Wheel: zoom × exp(−deltaY × this) (deltaY in pixels). */
  wheelZoom: 0.0015,
  lightMinDeg: 5,
  lightMaxDeg: 80,
  lightDefaultDeg: 55,
  /** ↑ / ↓ held: degrees per second. */
  lightKeyRate: 45,
  /**
   * Where the lamp stands around the sheet, in its plane: 135° = upper left, diagonal to both
   * crease sets (lengthwise and across) so both rake.
   */
  lightAzimuthDeg: 135,
  /**
   * The paper's own lighting: albedo × (ambient + lamp × cos). Bright enough that at a high lamp
   * both sides of a crease clip to clean paper; below about 25° the side turned away falls into
   * the dither and the folds appear.
   */
  lamp: 2.4,
  ambient: 0.07,
  /** The paper never turns further than this from facing the view. */
  maxTiltDeg: 75,
  /** Drag: radians of turn per CSS pixel. */
  rotatePerPx: 0.006,
  /** W A S D: metres per second at zoom 1. */
  panKeyRate: 0.12,
  flipSeconds: 0.45,
  flashSeconds: 0.7,
  /** The location's own lights while inspecting (×): the lamp's raking light dominates. */
  dimScene: 0.12,
  /** The temporary found list's 확정 needs this many traces (Task 8's notebook replaces it). */
  minConfirm: 4,
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Scales a (yaw, pitch) turn back so the sheet's normal stays within `maxDeg` of the view axis
 * (tilt = acos(cos yaw · cos pitch)). Directions are kept; a turn already inside is unchanged.
 */
export function clampTilt(yaw: number, pitch: number, maxDeg: number): [number, number] {
  const max = maxDeg * DEG;
  const tilt = (s: number) => Math.acos(clamp(Math.cos(yaw * s) * Math.cos(pitch * s), -1, 1));
  if (tilt(1) <= max) return [yaw, pitch];
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (tilt(mid) <= max) lo = mid;
    else hi = mid;
  }
  return [yaw * lo, pitch * lo];
}

const VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// The paper lights itself from the lamp (a direction) and a little ambient, so the scene's
// lights do not wash the raking light out. Output is linear (the one-bit colour target is sRGB).
const FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uBack;
uniform vec3 uInk;
uniform vec3 uLightDir;
uniform float uLamp;
uniform float uAmbient;
varying vec2 vUv;
varying vec3 vNormalW;
void main() {
  vec3 n = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
  // Ink coverage, sharpened: a stroke thinner than a pixel (the sheet seen whole) still turns
  // the pixel to ink instead of a pale grey that would dither away.
  vec3 tex = texture2D(map, vUv).rgb;
  float lum = dot(tex, vec3(0.2126, 0.7152, 0.0722));
  float paperLum = dot(uBack, vec3(0.2126, 0.7152, 0.0722));
  float t = smoothstep(0.3, 0.9, clamp(lum / paperLum, 0.0, 1.0));
  vec3 albedo = gl_FrontFacing ? mix(uInk, uBack, t) : uBack;
  float d = max(dot(n, uLightDir), 0.0);
  gl_FragColor = vec4(albedo * (uAmbient + uLamp * d), 1.0);
}
`;

type Pointer = { x: number; y: number; mode: 'rotate' | 'pan' };
type Flash = { el: HTMLElement; t: number };

/**
 * 원본 감식 (1-7): the original letter held in front of the seated investigator, in the same
 * World and one-bit pass ('evidence' style while open). The player turns it (drag), zooms (wheel,
 * pinch, + / −), slides along it (Shift / right drag, W A S D, double click), raises and lowers the
 * lamp (the handle at the left edge, ↑ / ↓) and flips it (F; the back is blank). Esc does nothing:
 * it closes only through its confirm.
 *
 * Each frame (as the World's camera override) it places the camera, reads what is at the centre
 * of the view and reports each trace the first time its condition (`marks.ts`) holds: `onFound`
 * fires once per trace, with a short flash around it.
 */
export class LetterInspect {
  private readonly world: World;
  private readonly drawInk: boolean;
  private host: HTMLElement | null = null;
  private onFound: ((id: MarkId) => void) | null = null;
  private root: HTMLDivElement | null = null;
  private lampKnob: HTMLDivElement | null = null;
  private group: THREE.Group | null = null;
  private pivot: THREE.Group | null = null;
  private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null;
  private snapshot: FirstPersonSnapshot | null = null;
  private savedFov = 0;
  private dimmed: [THREE.Light, number][] = [];
  private readonly restQuat = new THREE.Quaternion();
  private readonly restPos = new THREE.Vector3();
  private readonly cleanup: (() => void)[] = [];
  private readonly held = new Set<string>();
  private readonly pointers = new Map<number, Pointer>();
  private flashes: Flash[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly foundSet = new Set<MarkId>();
  private readonly seen = new Set<MarkId>();

  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private yaw = 0;
  private pitch = 0;
  private elevation: number = INSPECT.lightDefaultDeg;
  /** 0 = front, 1 = back; `flipTo` is where it is going. */
  private flipT = 0;
  private flipTo = 0;
  private centerUV: [number, number] = [NaN, NaN];
  private backToView = false;

  constructor(world: World, opts: { drawInk?: boolean } = {}) {
    this.world = world;
    this.drawInk = opts.drawInk ?? true;
  }

  get isOpen(): boolean {
    return this.root !== null;
  }

  /** Traces found since the last `open`. */
  get found(): ReadonlySet<MarkId> {
    return this.foundSet;
  }

  get view(): ViewState {
    return {
      zoom: this.zoom,
      centerUV: [this.centerUV[0], this.centerUV[1]],
      lightElevationDeg: this.elevation,
      flipped: this.backToView,
      seen: new Set(this.seen),
    };
  }

  /** The sheet's turn from facing the view (radians), without the flip. */
  get pose(): { yaw: number; pitch: number } {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  /** Whether `o` is part of the inspection (its paper). */
  owns(o: THREE.Object3D): boolean {
    for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === this.group) return true;
    return false;
  }

  /**
   * Holds the letter up in front of the current (seated) eye. The World goes to 'inspect' input,
   * its camera is driven from here, the location's lights are dimmed. Nothing is found yet.
   */
  open(host: HTMLElement, onFound: (id: MarkId) => void): void {
    if (this.isOpen) this.close();
    const world = this.world;
    this.host = host;
    this.onFound = onFound;
    this.foundSet.clear();
    this.seen.clear();
    this.zoom = 1;
    this.panX = this.panY = 0;
    this.yaw = this.pitch = 0;
    this.elevation = INSPECT.lightDefaultDeg;
    this.flipT = this.flipTo = 0;
    this.centerUV = [NaN, NaN];
    this.backToView = false;

    this.snapshot = world.fp.snapshot();
    this.savedFov = world.camera.fov;
    world.setInputMode('inspect');
    world.setLayer('evidence');

    // Dedicated pose: the seated eye, facing the seat direction, looking down at the held sheet.
    const eye = world.fp.eye();
    this.restQuat.setFromEuler(new THREE.Euler(INSPECT.restPitchDeg * DEG, this.snapshot.seatYaw, 0, 'YXZ'));
    this.restPos.copy(eye).add(new THREE.Vector3(0, 0, -INSPECT.distance).applyQuaternion(this.restQuat));

    world.scene.traverse((o) => {
      const light = o as THREE.Light;
      if (light.isLight) this.dimmed.push([light, light.intensity]);
    });
    for (const [light, i] of this.dimmed) light.intensity = i * INSPECT.dimScene;

    const back = new THREE.Color(LETTER_INK.paper);
    const ink = new THREE.Color(LETTER_INK.bodyInk);
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.DoubleSide,
      uniforms: {
        map: { value: createInkTexture({ draw: this.drawInk }) },
        uBack: { value: new THREE.Vector3(back.r, back.g, back.b) },
        uInk: { value: new THREE.Vector3(ink.r, ink.g, ink.b) },
        uLightDir: { value: new THREE.Vector3(0, 0, 1) },
        uLamp: { value: INSPECT.lamp },
        uAmbient: { value: INSPECT.ambient },
      },
    });
    this.mesh = new THREE.Mesh(buildPaperGeometry(), material);
    this.mesh.name = 'letterPaper';
    this.pivot = new THREE.Group();
    this.pivot.add(this.mesh);
    this.group = new THREE.Group();
    this.group.name = 'letterInspect';
    this.group.position.copy(this.restPos);
    this.group.quaternion.copy(this.restQuat);
    this.group.add(this.pivot);
    world.scene.add(this.group);

    this.buildDom(host);
    world.setCameraOverride((_camera, dt) => this.update(dt));
  }

  /** Puts the letter away: the seated view, 'fp' input, the lights and the layer as they were. */
  close(): void {
    if (!this.isOpen) return;
    const world = this.world;
    world.setCameraOverride(null);
    for (const off of this.cleanup.splice(0)) off();
    this.held.clear();
    this.pointers.clear();
    for (const f of this.flashes) f.el.remove();
    this.flashes = [];
    this.root?.remove();
    this.root = this.lampKnob = null;

    if (this.group) {
      world.scene.remove(this.group);
      const mesh = this.mesh!;
      mesh.geometry.dispose();
      (mesh.material.uniforms.map!.value as THREE.Texture).dispose();
      mesh.material.dispose();
    }
    this.group = this.pivot = this.mesh = null;
    for (const [light, i] of this.dimmed) light.intensity = i;
    this.dimmed = [];

    world.camera.fov = this.savedFov;
    world.camera.updateProjectionMatrix();
    world.setLayer(null);
    if (this.snapshot) world.fp.restore(this.snapshot);
    this.snapshot = null;
    world.setInputMode('fp');
    this.host = null;
    this.onFound = null;
  }

  setZoom(z: number): void {
    this.zoom = clamp(z, INSPECT.zoomMin, INSPECT.zoomMax);
  }

  setLight(deg: number): void {
    this.elevation = clamp(deg, INSPECT.lightMinDeg, INSPECT.lightMaxDeg);
    this.syncLamp();
  }

  /** Turns the sheet over (animated); the back is blank. */
  flip(): void {
    this.flipTo = this.flipTo > 0.5 ? 0 : 1;
  }

  /** Turns the sheet by a drag of (dx, dy) CSS pixels. */
  rotate(dx: number, dy: number): void {
    [this.yaw, this.pitch] = clampTilt(
      this.yaw + dx * INSPECT.rotatePerPx,
      this.pitch + dy * INSPECT.rotatePerPx,
      INSPECT.maxTiltDeg,
    );
  }

  /** Looks squarely at (u, v) of the front, at `zoom` (unchanged if omitted). Keeps the flip. */
  focus(u: number, v: number, zoom?: number): void {
    if (zoom !== undefined) this.setZoom(zoom);
    this.yaw = this.pitch = 0;
    this.setPan((u - 0.5) * LETTER_PAPER.width, (v - 0.5) * LETTER_PAPER.height);
  }

  /** One frame: keys held, the flip, the camera; then what is in view, and what is found. */
  update(dt: number): void {
    if (!this.isOpen || !this.mesh || !this.group || !this.pivot) return;
    const step = clamp(dt, 0, 0.1);
    const k = (code: string) => (this.held.has(code) ? 1 : 0);
    const light = k('ArrowUp') - k('ArrowDown');
    if (light !== 0) this.setLight(this.elevation + light * INSPECT.lightKeyRate * step);
    const px = k('KeyD') - k('KeyA');
    const py = k('KeyW') - k('KeyS');
    if (px !== 0 || py !== 0) {
      const d = (INSPECT.panKeyRate * step) / this.zoom;
      this.setPan(this.panX + px * d, this.panY + py * d);
    }
    if (this.flipT !== this.flipTo) {
      const s = step / INSPECT.flipSeconds;
      this.flipT = this.flipTo > this.flipT ? Math.min(this.flipTo, this.flipT + s) : Math.max(this.flipTo, this.flipT - s);
    }

    // The sheet: turned by the drag, flipped about its vertical axis.
    const f = this.flipT * this.flipT * (3 - 2 * this.flipT);
    this.pivot.rotation.set(this.pitch, this.yaw + Math.PI * f, 0, 'YXZ');

    // The camera: square to the rest plane, slid by the pan, zoomed by the field of view.
    const cam = this.world.camera;
    cam.position.copy(this.restPos).add(new THREE.Vector3(this.panX, this.panY, INSPECT.distance).applyQuaternion(this.restQuat));
    cam.quaternion.copy(this.restQuat);
    const fov = (2 * Math.atan(Math.tan((this.savedFov * DEG) / 2) / this.zoom)) / DEG;
    if (Math.abs(cam.fov - fov) > 1e-9) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    this.group.updateMatrixWorld(true);

    // The lamp, fixed around the rest plane: elevation over it, azimuth within it.
    const e = this.elevation * DEG;
    const az = INSPECT.lightAzimuthDeg * DEG;
    const dir = new THREE.Vector3(Math.cos(e) * Math.cos(az), Math.cos(e) * Math.sin(az), Math.sin(e)).applyQuaternion(this.restQuat);
    (this.mesh.material.uniforms.uLightDir!.value as THREE.Vector3).copy(dir.normalize());

    // What is in view.
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(this.mesh.getWorldQuaternion(new THREE.Quaternion()));
    const toCam = cam.position.clone().sub(this.mesh.getWorldPosition(new THREE.Vector3()));
    this.backToView = normal.dot(toCam) < 0;
    this.raycaster.setFromCamera(new THREE.Vector2(0, 0), cam);
    const hit = this.raycaster.intersectObject(this.mesh, false)[0];
    this.centerUV = hit?.uv ? [hit.uv.x, hit.uv.y] : [NaN, NaN];

    const view = this.view;
    for (const id of seenNow(view)) this.seen.add(id);
    for (const id of newlyFound({ ...view, seen: this.seen }, this.foundSet)) {
      this.foundSet.add(id);
      this.flash(id);
      this.onFound?.(id);
    }

    this.flashes = this.flashes.filter((fl) => {
      fl.t -= step;
      if (fl.t > 0) return true;
      fl.el.remove();
      return false;
    });
  }

  private setPan(x: number, y: number): void {
    this.panX = clamp(x, -LETTER_PAPER.width / 2, LETTER_PAPER.width / 2);
    this.panY = clamp(y, -LETTER_PAPER.height / 2, LETTER_PAPER.height / 2);
  }

  /** Canvas box in CSS pixels, or null before it is laid out (tests). */
  private canvasRect(): DOMRect | null {
    const r = this.world.canvas?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? r : null;
  }

  /** Metres on the rest plane per CSS pixel at the current zoom. */
  private metresPerPx(): number {
    const h = this.canvasRect()?.height ?? this.host?.clientHeight ?? 0;
    const visible = (2 * INSPECT.distance * Math.tan((this.savedFov * DEG) / 2)) / this.zoom;
    return visible / (h > 0 ? h : 720);
  }

  /** Zooms by `factor`, keeping the paper point under (clientX, clientY) where it is. */
  private zoomAt(factor: number, clientX?: number, clientY?: number): void {
    const before = this.zoom;
    this.setZoom(before * factor);
    const r = this.canvasRect();
    if (!r || clientX === undefined || clientY === undefined) return;
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((clientY - r.top) / r.height) * 2;
    const t = INSPECT.distance * Math.tan((this.savedFov * DEG) / 2);
    const k = 1 / before - 1 / this.zoom;
    this.setPan(this.panX + nx * (r.width / r.height) * t * k, this.panY + ny * t * k);
  }

  /** Slides so the point under (clientX, clientY) comes to the centre. */
  private centreOn(clientX: number, clientY: number): void {
    const r = this.canvasRect();
    if (!r) return;
    const nx = ((clientX - r.left) / r.width) * 2 - 1;
    const ny = 1 - ((clientY - r.top) / r.height) * 2;
    const t = (INSPECT.distance * Math.tan((this.savedFov * DEG) / 2)) / this.zoom;
    this.setPan(this.panX + nx * (r.width / r.height) * t, this.panY + ny * t);
  }

  /** A short flash around a found trace (its region projected to the screen). */
  private flash(id: MarkId): void {
    const root = this.root;
    const mesh = this.mesh;
    if (!root || !mesh) return;
    const el = document.createElement('div');
    el.className = 'li-flash';
    el.style.setProperty('--li-flash-seconds', `${INSPECT.flashSeconds}s`);
    root.append(el);
    this.flashes.push({ el, t: INSPECT.flashSeconds });
    const r = this.canvasRect();
    const hostRect = this.host?.getBoundingClientRect();
    if (!r || !hostRect) return;
    const region = markDef(id).region;
    const { u0, v0, u1, v1 } = region === 'whole' ? { u0: 0, v0: 0, u1: 1, v1: 1 } : region;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]] as const) {
      const p = new THREE.Vector3((u - 0.5) * LETTER_PAPER.width, (v - 0.5) * LETTER_PAPER.height, 0);
      mesh.localToWorld(p).project(this.world.camera);
      const x = r.left - hostRect.left + ((p.x + 1) / 2) * r.width;
      const y = r.top - hostRect.top + ((1 - p.y) / 2) * r.height;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    // Keep it on screen when the region runs past the view.
    const W = hostRect.width;
    const H = hostRect.height;
    minX = clamp(minX - 6, 4, W - 4);
    maxX = clamp(maxX + 6, 4, W - 4);
    minY = clamp(minY - 6, 4, H - 4);
    maxY = clamp(maxY + 6, 4, H - 4);
    Object.assign(el.style, { left: `${minX}px`, top: `${minY}px`, width: `${maxX - minX}px`, height: `${maxY - minY}px` });
  }

  private syncLamp(): void {
    const knob = this.lampKnob;
    if (!knob) return;
    const t = (this.elevation - INSPECT.lightMinDeg) / (INSPECT.lightMaxDeg - INSPECT.lightMinDeg);
    knob.style.top = `${(1 - t) * 100}%`;
    knob.setAttribute('aria-valuenow', String(Math.round(this.elevation)));
  }

  private buildDom(host: HTMLElement): void {
    const root = document.createElement('div');
    root.className = 'letter-inspect';
    const surface = document.createElement('div');
    surface.className = 'li-surface';
    const reticle = document.createElement('div');
    reticle.className = 'li-reticle';
    reticle.setAttribute('aria-hidden', 'true');

    const lamp = document.createElement('div');
    lamp.className = 'li-lamp';
    const track = document.createElement('div');
    track.className = 'li-lamp-track';
    const knob = document.createElement('div');
    knob.className = 'li-lamp-knob';
    knob.tabIndex = 0;
    knob.setAttribute('role', 'slider');
    knob.setAttribute('aria-label', '등잔 높이');
    knob.setAttribute('aria-orientation', 'vertical');
    knob.setAttribute('aria-valuemin', String(INSPECT.lightMinDeg));
    knob.setAttribute('aria-valuemax', String(INSPECT.lightMaxDeg));
    // A one-bit oil lamp: a flame over a dish.
    knob.innerHTML =
      '<svg viewBox="0 0 16 16" width="100%" height="100%" aria-hidden="true">' +
      '<path d="M8 2 C10 5 10.5 7 8 9 C5.5 7 6 5 8 2 Z" fill="currentColor"/>' +
      '<rect x="3" y="10" width="10" height="2" fill="currentColor"/>' +
      '<rect x="6" y="12" width="4" height="2" fill="currentColor"/></svg>';
    track.append(knob);
    const label = document.createElement('div');
    label.className = 'li-lamp-label';
    label.textContent = '등잔';
    lamp.append(track, label);

    const hint = document.createElement('div');
    hint.className = 'li-hint';
    hint.textContent = '끌기 돌리기 · 휠 확대 · Shift+끌기 옮기기 · ↑↓ 등잔 · F 뒤집기';

    root.append(surface, reticle, lamp, hint);
    host.append(root);
    this.root = root;
    this.lampKnob = knob;
    this.syncLamp();

    const on = (target: EventTarget, type: string, fn: (ev: Event) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn, opts));
    };
    const capture = (el: Element, id: number) => {
      try {
        el.setPointerCapture?.(id);
      } catch {
        // synthetic events (no active pointer): nothing to capture
      }
    };
    const pid = (e: PointerEvent) => (typeof e.pointerId === 'number' ? e.pointerId : 1);

    // The view: drag turns, Shift / right / middle drag slides, two fingers pinch and slide.
    on(surface, 'pointerdown', (ev) => {
      const e = ev as PointerEvent;
      const mode = e.button === 1 || e.button === 2 || e.shiftKey ? 'pan' : 'rotate';
      this.pointers.set(pid(e), { x: e.clientX, y: e.clientY, mode });
      capture(surface, pid(e));
      e.preventDefault();
    });
    on(surface, 'pointermove', (ev) => {
      const e = ev as PointerEvent;
      const p = this.pointers.get(pid(e));
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      if (this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const before = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        const midBefore = [(a!.x + b!.x) / 2, (a!.y + b!.y) / 2];
        p.x = e.clientX;
        p.y = e.clientY;
        const after = Math.hypot(a!.x - b!.x, a!.y - b!.y);
        const mid = [(a!.x + b!.x) / 2, (a!.y + b!.y) / 2];
        if (before > 0) this.zoomAt(after / before, mid[0], mid[1]);
        const m = this.metresPerPx();
        this.setPan(this.panX - (mid[0]! - midBefore[0]!) * m, this.panY + (mid[1]! - midBefore[1]!) * m);
        return;
      }
      p.x = e.clientX;
      p.y = e.clientY;
      if (p.mode === 'rotate') this.rotate(dx, dy);
      else {
        const m = this.metresPerPx();
        this.setPan(this.panX - dx * m, this.panY + dy * m);
      }
    });
    const release = (ev: Event) => this.pointers.delete(pid(ev as PointerEvent));
    on(surface, 'pointerup', release);
    on(surface, 'pointercancel', release);
    on(surface, 'wheel', (ev) => {
      const e = ev as WheelEvent;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      this.zoomAt(Math.exp(-dy * INSPECT.wheelZoom), e.clientX, e.clientY);
    }, { passive: false });
    on(surface, 'dblclick', (ev) => this.centreOn((ev as MouseEvent).clientX, (ev as MouseEvent).clientY));
    on(surface, 'contextmenu', (ev) => ev.preventDefault());

    // The lamp handle: drag (or click) along the track; top = high, bottom = low.
    const lampFrom = (clientY: number) => {
      const r = track.getBoundingClientRect();
      if (r.height <= 0) return;
      const t = 1 - clamp((clientY - r.top) / r.height, 0, 1);
      this.setLight(INSPECT.lightMinDeg + t * (INSPECT.lightMaxDeg - INSPECT.lightMinDeg));
    };
    let lampDrag: number | null = null;
    on(track, 'pointerdown', (ev) => {
      const e = ev as PointerEvent;
      lampDrag = pid(e);
      capture(track, lampDrag);
      lampFrom(e.clientY);
      e.preventDefault();
    });
    on(track, 'pointermove', (ev) => {
      const e = ev as PointerEvent;
      if (lampDrag === pid(e)) lampFrom(e.clientY);
    });
    on(track, 'pointerup', () => (lampDrag = null));
    on(track, 'pointercancel', () => (lampDrag = null));

    // Keys (by code, so a Korean IME does not matter). Typing in a text field is not a command.
    const win = host.ownerDocument.defaultView ?? window;
    const HELD = new Set(['ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
    on(win, 'keydown', (ev) => {
      const e = ev as KeyboardEvent;
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (HELD.has(e.code)) {
        this.held.add(e.code);
        e.preventDefault();
      } else if (e.code === 'KeyF') {
        if (!e.repeat) this.flip();
        e.preventDefault();
      } else if (e.key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd') {
        this.zoomAt(INSPECT.zoomStep);
        e.preventDefault();
      } else if (e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract') {
        this.zoomAt(1 / INSPECT.zoomStep);
        e.preventDefault();
      } else if (e.code === 'Escape') {
        // Deliberately nothing: the letter goes back only through the confirm.
        e.preventDefault();
      }
    });
    on(win, 'keyup', (ev) => this.held.delete((ev as KeyboardEvent).code));
    on(win, 'blur', () => this.held.clear());
  }
}

/** The found list beside the letter (temporary: Task 8's notebook replaces it). */
class FoundPanel {
  readonly el: HTMLElement;
  private readonly list: HTMLOListElement;
  private readonly button: HTMLButtonElement;
  private count = 0;

  constructor(onConfirm: () => void) {
    const el = document.createElement('aside');
    el.className = 'found-panel';
    const title = document.createElement('p');
    title.className = 'found-title';
    title.textContent = '찾은 흔적';
    this.list = document.createElement('ol');
    this.list.className = 'found-list';
    const note = document.createElement('p');
    note.className = 'found-note';
    note.textContent = `[임시] 흔적을 ${INSPECT.minConfirm}개 이상 찾으면 확정할 수 있다.`;
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'inspect-confirm';
    this.button.textContent = '확정';
    this.button.disabled = true;
    this.button.addEventListener('click', () => {
      if (!this.button.disabled) onConfirm();
    });
    el.append(title, this.list, note, this.button);
    this.el = el;
  }

  add(id: MarkId): void {
    const li = document.createElement('li');
    li.className = 'found-item';
    li.textContent = markDef(id).gugyeok;
    this.list.append(li);
    this.count++;
    this.button.disabled = this.count < INSPECT.minConfirm;
  }
}

export type LetterInspection = InspectionScreen & { readonly inspect: LetterInspect };

/**
 * Chapter 1's inspection screen: the letter (`LetterInspect`) with the temporary found list on
 * the right. 확정 is enabled once `INSPECT.minConfirm` traces are found; it calls `onConfirm`
 * (the chapter then closes the screen).
 */
export function createLetterInspection(world: World, host: HTMLElement, opts: { drawInk?: boolean } = {}): LetterInspection {
  const inspect = new LetterInspect(world, opts);
  let panel: FoundPanel | null = null;
  return {
    inspect,
    open(onConfirm, onFound) {
      this.close();
      const p = new FoundPanel(onConfirm);
      panel = p;
      inspect.open(host, (id) => {
        p.add(id);
        onFound?.(id);
      });
      host.append(p.el);
    },
    close() {
      inspect.close();
      panel?.el.remove();
      panel = null;
    },
  };
}
