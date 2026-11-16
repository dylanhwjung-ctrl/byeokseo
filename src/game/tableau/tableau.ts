import * as THREE from 'three';
import type { Box2, InputMode, Location, Vec2, World } from '../engine/World';
import { FP, isTypingTarget, type FirstPersonSnapshot } from '../engine/FirstPerson';
import { ONEBIT } from '../engine/OneBitPass';
import { markNoOutlineNoRay } from '../engine/layers';
import { createFigure, type Figure, type FigureSpec, type Pose } from '../figures/Figure';
import { faceFor } from '../figures/face';
import { markDef } from '../inspect/letterContent';
import type { MarkId } from '../inspect/marks';
import type { TableauId } from '../notebook/notebook';
import { instantScreen, type TransitionScreen } from './cardScreen';

/**
 * Reconstructed moments (재구성 장면): the investigator's mental rebuild of the instant a trace was
 * made, walked inside, frozen. Only what the evidence (or the testimony) says has form; the rest
 * is fog. Evidence moments draw with outlines and ordered dither; testimony moments without
 * outlines, in sparse stipple (각색설계 1.1). In chapter 1 nobody in them is identified yet, so
 * every face is fog (1.7).
 *
 * A moment is a `Location` pushed over the present (`World.pushLocation`): the 사랑채 stays built,
 * posed and lit underneath and comes back exactly as it was (`World.popLocation`).
 */
export const TABLEAU = {
  /** Black before the card lines, between the card and the moment, and on the way out (seconds). */
  blackIn: 0.6,
  blackMid: 0.4,
  blackOut: 0.5,
  /** Within this far (m) of the walkable edge, the moment lets go after `exitDwell` seconds. */
  exitBand: 0.06,
  exitDwell: 0.25,
  /** Thickness of the invisible walls around the walkable area (m). */
  wall: 1,
} as const;

/** What the chapter knows when a moment opens. */
export interface TableauContext {
  /** The notebook's slots (what was copied decides what the moment shows: K07 → the date). */
  slots: readonly (MarkId | null)[];
  /** Figure ids identified so far (their faces show). Chapter 1: none. */
  identified: ReadonlySet<string>;
  /** Draw the letter's ink into a canvas (false in tests without a 2D canvas). Default true. */
  drawInk?: boolean;
}

export interface TableauFigure {
  id: string;
  figure: Figure;
}

export interface TableauModule extends Location {
  id: TableauId;
  layer: 'evidence' | 'testimony';
  /** Black-card lines (1–2), taken from the 국역 of the trace that opens the moment. */
  card: string[];
  /** The moment's date caption: only T2, and only with K07 copied ('구월 십이일'). */
  date: string | null;
  /** Where the player's body centre can stand; at its edge the moment lets go. */
  bounds: Box2;
  /** The view's pitch on entering (radians; the spawn sets only the yaw). */
  spawnPitch: number;
  figures: TableauFigure[];
  /** Per-frame hook while the moment is open (set by `enterTableau`). */
  onFrame: ((dt: number) => void) | null;
}

// -- Card lines and date --------------------------------------------------------------------

/**
 * Card lines per moment: verbatim pieces of the 국역 (LETTER_MARKS) of the trace that opens it.
 * T2 quotes the margin note (K04) when it was copied, else the observation K05.
 */
const CARD_LINES: Record<'T1' | 'T2a' | 'T2b' | 'T3', { mark: MarkId; lines: string[] }> = {
  T1: { mark: 'K01', lines: ['초열흘 양재 역로에 나갔다가 권귀의 행차가 길을 메운 것을 보았습니다.'] },
  T2a: {
    mark: 'K04',
    lines: ['네가 을사년 가을 초시에서 꺾인 뒤로 과거를 단념하고 분기만 키우니,', '이따위 망발을 종이에 남기면 네 몸과 집안이 함께 멸할 줄 모르느냐.'],
  },
  T2b: { mark: 'K05', lines: ['먹줄과 여백의 글씨는 같은 먹, 같은 둥근 필치다.', '지운 사람과 꾸짖은 사람이 같다.'] },
  T3: { mark: 'K08', lines: ['접힌 자국이 두 벌이다. 접음새가 서로 다르다.', '이 종이는 두 번 접혀 건네졌다.'] },
};

/** The card for a moment, given the notebook's slots: lines and the trace they quote. */
export function cardFor(id: TableauId, slots: readonly (MarkId | null)[]): { mark: MarkId; lines: string[] } {
  const key = id === 'T2' ? (slots.includes('K04') ? 'T2a' : 'T2b') : id;
  const c = CARD_LINES[key];
  return { mark: c.mark, lines: [...c.lines] };
}

/** The date caption: T2 with K07 in the slots shows K07's 국역 ('구월 십이일'); otherwise none. */
export function dateFor(id: TableauId, slots: readonly (MarkId | null)[]): string | null {
  if (id !== 'T2' || !slots.includes('K07')) return null;
  return markDef('K07').gugyeok.replace(/[.\s]+$/, '');
}

// -- Bounds ----------------------------------------------------------------------------------

/** Invisible walls just outside `b`, so the body centre stops exactly on its edge. */
export function boundsColliders(b: Box2, radius: number = FP.bodyRadius, t: number = TABLEAU.wall): Box2[] {
  const x0 = b.minX - radius;
  const x1 = b.maxX + radius;
  const z0 = b.minZ - radius;
  const z1 = b.maxZ + radius;
  return [
    { minX: x0 - t, maxX: x0, minZ: z0 - t, maxZ: z1 + t },
    { minX: x1, maxX: x1 + t, minZ: z0 - t, maxZ: z1 + t },
    { minX: x0 - t, maxX: x1 + t, minZ: z0 - t, maxZ: z0 },
    { minX: x0 - t, maxX: x1 + t, minZ: z1, maxZ: z1 + t },
  ];
}

/** Whether a body centre at `p` is within `band` of the edge of `b` (or outside it). */
export function atBoundary(p: Vec2, b: Box2, band: number = TABLEAU.exitBand): boolean {
  return p.x - b.minX < band || b.maxX - p.x < band || p.z - b.minZ < band || b.maxZ - p.z < band;
}

// -- Tones and fog ---------------------------------------------------------------------------

/**
 * The linear grey an unlit material needs to come out of the one-bit pass at `tone`
 * (0 = ink … 1 = paper): the inverse of its tone curve (black / white remap, sRGB).
 */
export function toneColor(tone: number): THREE.Color {
  const t = Math.min(1, Math.max(0, tone));
  const s = ONEBIT.black + Math.pow(t, 1 / ONEBIT.gamma) * (ONEBIT.white - ONEBIT.black);
  return new THREE.Color().setRGB(s, s, s, THREE.SRGBColorSpace);
}

/**
 * Testimony moments darken their people and things so the stipple (which has no outlines) holds
 * their shapes against the light ground and fog: grey g → lo + g · (hi − lo).
 */
export const TESTIMONY_TONE = { lo: 0.035, hi: 0.3 } as const;

export function testimonyGrey(g: number): number {
  return TESTIMONY_TONE.lo + Math.min(1, Math.max(0, g)) * (TESTIMONY_TONE.hi - TESTIMONY_TONE.lo);
}

/** Applies `testimonyGrey` to every lit (Lambert) material under `root`, once each. */
export function applyTestimonyTones(root: THREE.Object3D): void {
  const done = new Set<THREE.Material>();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of [mesh.material].flat()) {
      if (done.has(m) || !(m as THREE.MeshLambertMaterial).isMeshLambertMaterial) continue;
      done.add(m);
      const c = (m as THREE.MeshLambertMaterial).color;
      // The figure greys are equal channels; keep it so.
      c.setScalar(testimonyGrey(c.r));
    }
  });
}

/** A seeded tileable noise (alpha in every channel) that breaks fog into drifting blotches. */
function fogNoise(seed: number, n = 16): THREE.DataTexture {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const coarse = Array.from({ length: 4 * 4 }, rnd);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // Bilinear coarse noise (wrapped) plus a little fine grain.
      const fx = (x / n) * 4;
      const fy = (y / n) * 4;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const at = (i: number, j: number) => coarse[((j + 4) % 4) * 4 + ((i + 4) % 4)]!;
      const v = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
      const a = Math.round(255 * Math.min(1, 0.45 + 0.55 * v + 0.12 * (rnd() - 0.5)));
      data.set([a, a, a, 255], (y * n + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/** Unlit, see-through fog of a one-bit `tone`, with blotchy opacity. Colour pass only. */
export function fogMaterial(tone: number, opacity: number, seed: number, repeat: [number, number] = [1, 1]): THREE.MeshBasicMaterial {
  const alphaMap = fogNoise(seed);
  alphaMap.repeat.set(...repeat);
  return new THREE.MeshBasicMaterial({
    color: toneColor(tone),
    alphaMap,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/**
 * A blob of fog (no outline, not hit by the centre ray): what the evidence does not say. A sphere
 * scaled to `size` (x, y, z radii).
 */
export function fogPuff(size: [number, number, number], tone: number, opacity: number, seed: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), fogMaterial(tone, opacity, seed, [2, 2]));
  m.name = 'fogPuff';
  m.scale.set(...size);
  m.renderOrder = 5;
  markNoOutlineNoRay(m);
  return m;
}

/**
 * Walls of fog around the walkable area: `layers` see-through curtains, each further out and
 * denser, so the floor fades into the fog instead of ending at a line.
 */
export function fogRing(b: Box2, tone: number, opts: { height?: number; layers?: { out: number; opacity: number }[]; seed?: number } = {}): THREE.Group {
  const height = opts.height ?? 4;
  const layers = opts.layers ?? [
    { out: 0.2, opacity: 0.35 },
    { out: 0.55, opacity: 0.5 },
    { out: 1.0, opacity: 0.8 },
  ];
  const g = new THREE.Group();
  g.name = 'fogRing';
  let seed = opts.seed ?? 7;
  for (const l of layers) {
    const x0 = b.minX - l.out;
    const x1 = b.maxX + l.out;
    const z0 = b.minZ - l.out;
    const z1 = b.maxZ + l.out;
    const sides: [number, number, number, number][] = [
      // centre x, centre z, length, rotation y
      [(x0 + x1) / 2, z0, x1 - x0, 0],
      [(x0 + x1) / 2, z1, x1 - x0, 0],
      [x0, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
      [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
    ];
    for (const [cx, cz, len, ry] of sides) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, height), fogMaterial(tone, l.opacity, seed++, [len / 2, height / 2]));
      m.position.set(cx, height / 2 - 0.05, cz);
      m.rotation.y = ry;
      m.renderOrder = 4;
      g.add(m);
    }
  }
  markNoOutlineNoRay(g);
  return g;
}

// -- Figures ---------------------------------------------------------------------------------

/** A figure for a moment: its face from `faceFor` (fog until identified; 정언각 always fog). */
export function momentFigure(
  spec: Omit<FigureSpec, 'face'>,
  layer: 'evidence' | 'testimony',
  ctx: TableauContext,
  pose: Pose,
  at: { x: number; y?: number; z: number; yaw: number },
): TableauFigure {
  const figure = createFigure({ ...spec, face: faceFor(spec.id, layer, ctx.identified.has(spec.id)) });
  figure.setPose(pose);
  figure.root.position.set(at.x, at.y ?? 0, at.z);
  figure.root.rotation.y = at.yaw;
  figure.root.updateMatrixWorld(true);
  if (layer === 'testimony') applyTestimonyTones(figure.root);
  return { id: spec.id, figure };
}

/** The same pose seen in a mirror (left ↔ right): joints swapped, y and z turns negated. */
export function mirrorPose(p: Pose): Pose {
  const out: Pose = {};
  for (const [j, v] of Object.entries(p) as [keyof Pose, [number, number, number]][]) {
    const name = (j.endsWith('L') ? `${j.slice(0, -1)}R` : j.endsWith('R') ? `${j.slice(0, -1)}L` : j) as keyof Pose;
    out[name] = [v[0], -v[1] || 0, -v[2] || 0];
  }
  return out;
}

// -- Module shell ----------------------------------------------------------------------------

/** The common shell of a moment: colliders from its bounds (plus extras), the per-frame hook. */
export function tableauShell(parts: {
  id: TableauId;
  layer: 'evidence' | 'testimony';
  ctx: TableauContext;
  bounds: Box2;
  colliders?: Box2[];
  spawn: { pos: { x: number; y: number; z: number }; yaw: number; pitch?: number };
  fogTarget: number;
  figures: TableauFigure[];
  build(scene: THREE.Scene): void;
}): TableauModule {
  const card = cardFor(parts.id, parts.ctx.slots);
  const t: TableauModule = {
    id: parts.id,
    layer: parts.layer,
    card: card.lines,
    date: dateFor(parts.id, parts.ctx.slots),
    bounds: parts.bounds,
    colliders: [...boundsColliders(parts.bounds), ...(parts.colliders ?? [])],
    spawn: { pos: parts.spawn.pos, yaw: parts.spawn.yaw },
    spawnPitch: parts.spawn.pitch ?? 0,
    fogTarget: parts.fogTarget,
    figures: parts.figures,
    interactables: [],
    onFrame: null,
    build: parts.build,
    update(dt) {
      t.onFrame?.(dt);
    },
    dispose() {
      for (const f of parts.figures) f.figure.dispose();
    },
  };
  return t;
}

// -- Entering and leaving --------------------------------------------------------------------

export interface PresentState {
  location: Location;
  fp: FirstPersonSnapshot;
}

interface Active {
  t: TableauModule;
  screen: TransitionScreen;
  present: PresentState;
  prevMode: InputMode;
  state: 'entering' | 'inside' | 'leaving';
  dwell: number;
  off: (() => void) | null;
}

const ACTIVE = new WeakMap<World, Active>();

/** The moment open in `world` (entering, inside or leaving), if any. */
export function activeTableau(world: World): TableauModule | null {
  return ACTIVE.get(world)?.t ?? null;
}

export interface EnterOptions {
  /** The black card (default: none, instant). */
  screen?: TransitionScreen;
  /**
   * The player asked to leave (walked into the edge, or Esc). Default: `exitTableau(world)`.
   * A chapter that hides its own UI while inside passes its own, which calls `exitTableau`.
   */
  onLeave?: () => void;
}

/**
 * Black (0.6 s) → the card lines one at a time → black → the moment, walking at its spawn. The
 * moment is built during the card (`World.pushLocation`, the present stays alive underneath).
 * Inside, walking into the edge of `t.bounds` (held for `exitDwell`), Esc, or the pointer lock
 * being released (the browser's own Esc) calls `onLeave`. If the activation is abandoned while
 * the card runs (`abandonTableau`), nothing more is installed.
 */
export async function enterTableau(world: World, t: TableauModule, present: PresentState, opts: EnterOptions = {}): Promise<void> {
  if (ACTIVE.has(world)) throw new Error('enterTableau: a moment is already open');
  if (world.location !== present.location) throw new Error('enterTableau: `present.location` is not the current location');
  const screen = opts.screen ?? instantScreen();
  const a: Active = { t, screen, present, prevMode: world.inputMode, state: 'entering', dwell: 0, off: null };
  ACTIVE.set(world, a);
  const leave = opts.onLeave ?? (() => void exitTableau(world));
  /** False once the activation was abandoned (world disposed, chapter gone) while awaiting. */
  const current = () => {
    if (ACTIVE.get(world) === a && a.state === 'entering') return true;
    screen.reveal(); // abandoned: no black card left over whatever comes next
    return false;
  };
  world.setInputMode('inspect');
  let pushed = false;
  try {
    await screen.black(TABLEAU.blackIn);
    if (!current()) return;
    world.pushLocation(t);
    pushed = true;
    world.fp.restore({ ...world.fp.snapshot(), pitch: t.spawnPitch });
    await screen.card(t.card);
    if (!current()) return;
    await screen.black(TABLEAU.blackMid);
    if (!current()) return;
  } catch (err) {
    if (ACTIVE.get(world) === a) {
      if (pushed) world.popLocation(present.fp);
      world.setInputMode(a.prevMode);
      ACTIVE.delete(world);
    }
    screen.reveal();
    throw err;
  }
  a.state = 'inside';
  world.setInputMode('fp');
  screen.caption(t.date);
  screen.reveal();
  world.fp.lock();

  t.onFrame = (dt) => {
    if (a.state !== 'inside') return;
    if (atBoundary(world.fp.pos, t.bounds)) {
      a.dwell += dt;
      if (a.dwell >= TABLEAU.exitDwell) {
        a.dwell = 0;
        leave();
      }
    } else a.dwell = 0;
  };
  const doc = world.canvas?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  const win = doc?.defaultView ?? null;
  if (doc && win) {
    /** Still this world's open moment; if the world moved on (disposed), forget it. */
    const live = () => {
      if (a.state !== 'inside') return false;
      if (world.location !== t) {
        abandonTableau(world);
        return false;
      }
      return true;
    };
    const onKey = (ev: Event) => {
      const e = ev as KeyboardEvent;
      if (e.code !== 'Escape' || e.repeat || isTypingTarget(e.target) || !live()) return;
      e.preventDefault();
      leave();
    };
    // Esc under pointer lock is taken by the browser to release the pointer (no keydown): a
    // release while inside (with the page still focused, so not an alt-tab) is the same request.
    let wasLocked = world.fp.locked;
    const onLock = () => {
      const locked = world.fp.locked;
      const released = wasLocked && !locked;
      wasLocked = locked;
      if (released && (doc.hasFocus?.() ?? true) && live()) leave();
    };
    win.addEventListener('keydown', onKey);
    doc.addEventListener('pointerlockchange', onLock);
    a.off = () => {
      win.removeEventListener('keydown', onKey);
      doc.removeEventListener('pointerlockchange', onLock);
    };
  }
}

/**
 * Forgets an open moment without going back (its world is being disposed): removes its key
 * listener and hook. The world disposes the moment and the present it kept.
 */
export function abandonTableau(world: World): void {
  const a = ACTIVE.get(world);
  if (!a) return;
  a.state = 'leaving';
  a.off?.();
  a.off = null;
  a.t.onFrame = null;
  a.screen.caption(null);
  ACTIVE.delete(world);
}

/** Black → the present exactly as it was (location, seat, view, input mode) → uncovered. */
export async function exitTableau(world: World): Promise<void> {
  const a = ACTIVE.get(world);
  if (!a || a.state !== 'inside') return;
  if (world.location !== a.t) return abandonTableau(world);
  a.state = 'leaving';
  a.off?.();
  a.off = null;
  a.t.onFrame = null;
  world.setInputMode('inspect');
  a.screen.caption(null);
  try {
    await a.screen.black(TABLEAU.blackOut);
  } finally {
    world.popLocation(a.present.fp);
    world.setInputMode(a.prevMode);
    ACTIVE.delete(world);
    a.screen.reveal();
  }
}
