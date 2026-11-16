import * as THREE from 'three';
import { resolveMove, type Box2, type Vec3 } from './colliders';

const DEG = Math.PI / 180;

/** First-person tuning. Angles in radians, distances in metres, times in seconds. */
export const FP = {
  walkSpeed: 1.4,
  eyeHeight: 1.55,
  seatEyeHeight: 0.95,
  bodyRadius: 0.25,
  /** Seated: yaw relative to the seat direction, and pitch. */
  seatYawLimit: 70 * DEG,
  seatPitchLimit: 35 * DEG,
  walkPitchLimit: 85 * DEG,
  /** Arrow-key look speed (works with or without pointer lock). */
  arrowLookSpeed: 90 * DEG,
  /** Mouse look, radians per pixel of pointer-lock movement. */
  mouseSensitivity: 0.0022,
  /** Longest step simulated in one update (a stalled tab must not fling the player). */
  maxStep: 0.1,
  /** Highest rise in the floor a walk can climb (a stone step, a 대청); anything higher blocks. */
  maxStepUp: 0.5,
  /** How fast the body settles onto a new floor height (exponential rate, 1/s): a smooth step, not a pop. */
  floorEaseRate: 10,
} as const;

/** Floor height (metres) under a point of the floor plane. */
export type FloorAt = (x: number, z: number) => number;

export type FirstPersonMode = 'walk' | 'seated';

/** `pos` is the floor point under the eye (y = floor height); the eye sits above it by mode. */
export type FirstPersonSnapshot = { mode: FirstPersonMode; pos: Vec3; yaw: number; pitch: number; seatYaw: number };

/** Angle wrapped to (-pi, pi]. */
export function wrapAngle(a: number): number {
  const t = a % (2 * Math.PI);
  if (t > Math.PI) return t - 2 * Math.PI;
  if (t <= -Math.PI) return t + 2 * Math.PI;
  return t;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Look limits. Walking: pitch ±85°, yaw free. Seated: yaw within ±70° of `seatYaw` (measured
 * the short way round), pitch ±35°.
 */
export function clampLook(yaw: number, pitch: number, mode: FirstPersonMode, seatYaw: number): { yaw: number; pitch: number } {
  if (mode === 'walk') return { yaw, pitch: clamp(pitch, -FP.walkPitchLimit, FP.walkPitchLimit) };
  const rel = clamp(wrapAngle(yaw - seatYaw), -FP.seatYawLimit, FP.seatYawLimit);
  return { yaw: seatYaw + rel, pitch: clamp(pitch, -FP.seatPitchLimit, FP.seatPitchLimit) };
}

export type InputAxes = { forward: number; right: number; turn: number; tilt: number };

/**
 * Held keys (`KeyboardEvent.code`, so a Korean IME or another layout does not matter) → axes.
 * `turn` +1 = turn left (yaw grows), `tilt` +1 = look up.
 */
export function readInput(held: ReadonlySet<string>): InputAxes {
  const k = (code: string) => (held.has(code) ? 1 : 0);
  return {
    forward: k('KeyW') - k('KeyS'),
    right: k('KeyD') - k('KeyA'),
    turn: k('ArrowLeft') - k('ArrowRight'),
    tilt: k('ArrowUp') - k('ArrowDown'),
  };
}

const HANDLED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/** True for elements that take typed text (their key presses are not movement). */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!t || typeof (t as Element).closest !== 'function') return false;
  const el = t as HTMLElement;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return el.closest('[contenteditable]:not([contenteditable="false"])') !== null;
}

type Ease = { fromYaw: number; fromPitch: number; toYaw: number; toPitch: number; t: number; dur: number };

/**
 * First-person controller: pointer-lock mouse look, arrow-key look, WASD walking with
 * colliders, and a seated mode (look only, clamped). Writes the camera in `update`.
 * Call `attach(element)` to start listening (the element is what pointer lock targets).
 */
export class FirstPerson {
  mode: FirstPersonMode = 'walk';
  /** Floor point under the eye. */
  readonly pos = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  seatYaw = 0;
  colliders: readonly Box2[] = [];
  /**
   * Floor height under a point, or null for a flat floor at the height `place` / `sit` were given.
   * When set, walking follows it (smoothly; rises above `FP.maxStepUp` block) and `place` / `sit`
   * stand on it.
   */
  floorAt: FloorAt | null = null;
  private inputEnabled = true;
  /** The world failed (`freeze`): input stays off and the pointer is never locked again. */
  private frozen = false;
  private readonly held = new Set<string>();
  private ease: Ease | null = null;
  private element: HTMLElement | null = null;
  private readonly cleanup: (() => void)[] = [];

  readonly camera: THREE.PerspectiveCamera;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    camera.rotation.order = 'YXZ';
  }

  /** Starts listening: keys on the element's window, mouse look while the element holds pointer lock. */
  attach(element: HTMLElement): void {
    if (this.element) throw new Error('FirstPerson already attached');
    this.element = element;
    const doc = element.ownerDocument;
    const win = doc.defaultView ?? window;
    const on = <K extends string>(target: EventTarget, type: K, fn: (ev: Event) => void) => {
      target.addEventListener(type, fn);
      this.cleanup.push(() => target.removeEventListener(type, fn));
    };
    on(win, 'keydown', (ev) => {
      const e = ev as KeyboardEvent;
      if (!this.inputEnabled || !HANDLED.has(e.code)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      // Arrows would scroll the page and WASD could trigger find-as-you-type.
      e.preventDefault();
      this.held.add(e.code);
    });
    on(win, 'keyup', (ev) => this.held.delete((ev as KeyboardEvent).code));
    on(win, 'blur', () => this.held.clear());
    on(doc, 'mousemove', (ev) => {
      const e = ev as MouseEvent;
      if (!this.inputEnabled || !this.locked) return;
      // Clamp single-event spikes some browsers emit on lock changes.
      this.look(clamp(e.movementX, -300, 300), clamp(e.movementY, -300, 300));
    });
  }

  get locked(): boolean {
    return !!this.element && this.element.ownerDocument.pointerLockElement === this.element;
  }

  /**
   * Requests pointer lock (needs a user gesture). Refusal is fine: arrow keys still look. Not
   * while input is off (inspect mode: the pointer must stay free) or after `freeze`.
   */
  lock(): void {
    const el = this.element;
    if (!this.inputEnabled || this.frozen) return;
    if (!el || this.locked || typeof el.requestPointerLock !== 'function') return;
    try {
      const p = el.requestPointerLock() as unknown;
      if (p instanceof Promise) p.catch(() => {});
    } catch {
      // Blocked (e.g. a managed classroom browser): arrow keys remain.
    }
  }

  unlock(): void {
    if (this.locked) this.element!.ownerDocument.exitPointerLock();
  }

  /** Off = inspect mode: no keys, no mouse look, pointer released. Stays off after `freeze`. */
  setInputEnabled(on: boolean): void {
    this.inputEnabled = on && !this.frozen;
    if (!this.inputEnabled) {
      this.held.clear();
      this.unlock();
    }
  }

  /** The world failed: input off for good, pointer released and never locked again. */
  freeze(): void {
    this.frozen = true;
    this.setInputEnabled(false);
  }

  get inputOn(): boolean {
    return this.inputEnabled;
  }

  /** Mouse-look by a pointer movement in pixels. Cancels an ease. */
  look(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.ease = null;
    this.yaw -= dx * FP.mouseSensitivity;
    this.pitch -= dy * FP.mouseSensitivity;
    this.applyClamp();
  }

  /** Stands at `pos` (floor point; y from `floorAt` when set) facing `yaw`, level. */
  place(pos: Vec3, yaw: number): void {
    this.mode = 'walk';
    this.pos.set(pos.x, this.floorY(pos), pos.z);
    this.yaw = yaw;
    this.pitch = 0;
    this.seatYaw = yaw;
    this.ease = null;
    this.writeCamera();
  }

  /**
   * Sits at `seatPos` (floor point; y from `floorAt` when set) facing `seatYaw`: eye 0.95 m above
   * that floor, look clamped, no walking.
   */
  sit(seatPos: Vec3, seatYaw: number): void {
    this.mode = 'seated';
    this.pos.set(seatPos.x, this.floorY(seatPos), seatPos.z);
    this.seatYaw = seatYaw;
    this.yaw = seatYaw;
    this.ease = null;
    this.applyClamp();
    this.writeCamera();
  }

  /** Back to walking at the same floor point. */
  stand(): void {
    this.mode = 'walk';
    this.ease = null;
    this.applyClamp();
    this.writeCamera();
  }

  /** Eye position in the world. */
  eye(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(this.pos.x, this.pos.y + (this.mode === 'seated' ? FP.seatEyeHeight : FP.eyeHeight), this.pos.z);
  }

  /**
   * Turns the view toward `target` over `seconds` (smoothstep), within the current mode's
   * limits. Never moves the body. Look input (or walking) during the ease cancels it.
   */
  lookToward(target: Vec3, seconds: number): void {
    const eye = this.eye();
    const dx = target.x - eye.x;
    const dy = target.y - eye.y;
    const dz = target.z - eye.z;
    const wantYaw = this.yaw + wrapAngle(Math.atan2(-dx, -dz) - this.yaw);
    const want = clampLook(wantYaw, Math.atan2(dy, Math.hypot(dx, dz)), this.mode, this.seatYaw);
    const toYaw = this.yaw + wrapAngle(want.yaw - this.yaw);
    if (!(seconds > 0)) {
      this.yaw = toYaw;
      this.pitch = want.pitch;
      this.ease = null;
      this.writeCamera();
      return;
    }
    this.ease = { fromYaw: this.yaw, fromPitch: this.pitch, toYaw, toPitch: want.pitch, t: 0, dur: seconds };
  }

  get easing(): boolean {
    return this.ease !== null;
  }

  snapshot(): FirstPersonSnapshot {
    return {
      mode: this.mode,
      pos: { x: this.pos.x, y: this.pos.y, z: this.pos.z },
      yaw: this.yaw,
      pitch: this.pitch,
      seatYaw: this.seatYaw,
    };
  }

  restore(s: FirstPersonSnapshot): void {
    this.mode = s.mode;
    this.pos.set(s.pos.x, s.pos.y, s.pos.z);
    this.yaw = s.yaw;
    this.pitch = s.pitch;
    this.seatYaw = s.seatYaw;
    this.ease = null;
    this.applyClamp();
    this.writeCamera();
  }

  update(dt: number): void {
    const step = clamp(dt, 0, FP.maxStep);
    if (this.inputEnabled) {
      const a = readInput(this.held);
      if (a.turn !== 0 || a.tilt !== 0) {
        this.ease = null;
        this.yaw += a.turn * FP.arrowLookSpeed * step;
        this.pitch += a.tilt * FP.arrowLookSpeed * step;
      }
      if (this.mode === 'walk' && (a.forward !== 0 || a.right !== 0)) {
        this.ease = null;
        const len = Math.hypot(a.forward, a.right);
        const d = (FP.walkSpeed * step) / len;
        const s = Math.sin(this.yaw);
        const c = Math.cos(this.yaw);
        // Forward is (−sin yaw, −cos yaw); right is (cos yaw, −sin yaw).
        const to = {
          x: this.pos.x + (-s * a.forward + c * a.right) * d,
          z: this.pos.z + (-c * a.forward - s * a.right) * d,
        };
        const p = this.stepTo(resolveMove({ x: this.pos.x, z: this.pos.z }, to, FP.bodyRadius, this.colliders));
        this.pos.x = p.x;
        this.pos.z = p.z;
      }
    }
    if (this.mode === 'walk' && this.floorAt) {
      const target = this.floorAt(this.pos.x, this.pos.z);
      const d = target - this.pos.y;
      this.pos.y = Math.abs(d) < 1e-4 ? target : this.pos.y + d * (1 - Math.exp(-FP.floorEaseRate * step));
    }
    const e = this.ease;
    if (e) {
      e.t += step;
      const u = Math.min(1, e.t / e.dur);
      const k = u * u * (3 - 2 * u);
      this.yaw = e.fromYaw + (e.toYaw - e.fromYaw) * k;
      this.pitch = e.fromPitch + (e.toPitch - e.fromPitch) * k;
      if (u >= 1) this.ease = null;
    }
    this.applyClamp();
    this.writeCamera();
  }

  dispose(): void {
    this.unlock();
    for (const off of this.cleanup.splice(0)) off();
    this.held.clear();
    this.element = null;
  }

  private floorY(p: Vec3): number {
    return this.floorAt ? this.floorAt(p.x, p.z) : p.y;
  }

  /**
   * Refuses the part of a move that would climb more than `FP.maxStepUp`: the whole move if it
   * can, else only along x or only along z (sliding along the ledge), else none.
   */
  private stepTo(to: { x: number; z: number }): { x: number; z: number } {
    const floorAt = this.floorAt;
    if (!floorAt) return to;
    const here = floorAt(this.pos.x, this.pos.z);
    const ok = (x: number, z: number) => floorAt(x, z) - here <= FP.maxStepUp + 1e-6;
    if (ok(to.x, to.z)) return to;
    if (ok(to.x, this.pos.z)) return { x: to.x, z: this.pos.z };
    if (ok(this.pos.x, to.z)) return { x: this.pos.x, z: to.z };
    return { x: this.pos.x, z: this.pos.z };
  }

  private applyClamp(): void {
    const c = clampLook(this.yaw, this.pitch, this.mode, this.seatYaw);
    this.yaw = c.yaw;
    this.pitch = c.pitch;
  }

  private writeCamera(): void {
    this.eye(this.camera.position);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.updateMatrixWorld();
  }
}
