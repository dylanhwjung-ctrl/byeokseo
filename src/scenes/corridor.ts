import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SceneModule } from '../render/diorama/viewpoints';
import yunPortraitUrl from '../assets/portraits/placeholder_yun.svg?url';
import jeongPortraitUrl from '../assets/portraits/placeholder_jeong.svg?url';

/**
 * 의금부 회랑 at night (4-6 ~ 4-10): a long wooden corridor running along −Z towards the
 * 당상청 door, posts and railing on the courtyard side (+X), a plastered wall with lattice
 * windows on the inner side (−X), the eave underside overhead, and a dark courtyard with
 * dry leaves. Four swaying red lanterns hang from the eave edge; 정언각 and 윤서하 stand
 * facing each other under the center lantern.
 *
 * Layout (metres): corridor floor y = FLOOR_Y, x ∈ [−1.5, 1.5], z ∈ [−12, 12].
 * Historical detail is intentionally loose (11/16 decision).
 */

const FLOOR_Y = 0.6;
const HALF_W = 1.5;
const HALF_L = 12;
const POST_TOP = 3.05;
/** Posts sit midway between lanterns: z = ±1.2, ±3.6, … ±10.8 (10 per side). */
const POST_Z = Array.from({ length: 10 }, (_, i) => -10.8 + i * 2.4);
const EAVE_X = 2.7;
const LANTERN_X = 1.95;
const LANTERN_HANG_Y = 3.0;
const LANTERN_Z = [9.6, 4.8, 0, -7.2];

/** Upper bound of the sway angle (radians) on either axis. Tests check it. */
export const MAX_SWAY = 0.2;

const C = {
  stone: '#6e665a',
  stoneDark: '#4c463e',
  earth: '#857660',
  wall: '#3a3128',
  post: '#5a3b24',
  postDark: '#43301f',
  board: '#7a5a3a',
  boardAlt: '#6a4c30',
  beam: '#4a3220',
  rafter: '#56402a',
  ceiling: '#2e2218',
  plaster: '#c9bfa8',
  paper: '#d8ccb0',
  lattice: '#3c2a1a',
  door: '#4e3522',
  leaf: ['#5a3414', '#6e3a18', '#7a4a1c', '#4e2e14'],
  cap: '#1e1712',
  cord: '#140f0b',
  lantern: '#b0281a',
};

/** Deterministic PRNG so the set looks the same every load. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tmpColor = new THREE.Color();

function paint(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  tmpColor.set(hex);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = tmpColor.r;
    arr[i * 3 + 1] = tmpColor.g;
    arr[i * 3 + 2] = tmpColor.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Axis-aligned box from its size and center, painted. Optional rotation about X / Z. */
function box(
  size: [number, number, number],
  at: [number, number, number],
  hex: string,
  rot?: { x?: number; z?: number; y?: number },
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(...size);
  if (rot?.x) g.rotateX(rot.x);
  if (rot?.z) g.rotateZ(rot.z);
  if (rot?.y) g.rotateY(rot.y);
  g.translate(...at);
  return paint(g, hex);
}

function cylinder(r: number, h: number, at: [number, number, number], hex: string, seg = 8): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  g.translate(...at);
  return paint(g, hex);
}

/** Paper panels of the 당상청 door: lit from inside, so they glow faintly through the fog. */
function buildDoorGlow(): THREE.BufferGeometry {
  const dz = -HALF_L - 0.05;
  const g = mergeGeometries([-1, 1].map((side) => box([0.8, 1.1, 0.03], [side * 0.55, FLOOR_Y + 1.35, dz + 0.04], C.paper)));
  if (!g) throw new Error('corridor: door merge failed');
  return g;
}

function buildStatic(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const rand = rng(1547);

  // Courtyard ground.
  parts.push(box([16, 0.1, 40], [HALF_W + 8.5, -0.05, -2], C.earth));
  // Far side: the 행랑 across the yard, a dark silhouette under its eave line in the fog.
  parts.push(box([0.4, 2.6, 40], [11.8, 1.3, -2], C.wall));
  parts.push(box([1.4, 0.35, 40], [11.3, 0.17, -2], C.stoneDark));
  for (let z = -20; z <= 16; z += 2.4) parts.push(box([0.24, 2.7, 0.24], [10.8, 1.35, z], C.postDark));
  parts.push(box([3.2, 0.18, 40.5], [10.9, 2.95, -2], C.ceiling, { z: 0.35 }));
  // A bare tree in the yard: the dry leaves come from somewhere.
  const tree = { x: 5.0, z: -1.0 };
  parts.push(cylinder(0.13, 3.2, [tree.x, 1.6, tree.z], C.postDark, 6));
  for (const [len, ry, rz, h] of [
    [1.6, 0.3, 0.9, 2.4],
    [1.3, 2.2, 0.8, 2.8],
    [1.1, 4.0, 0.7, 3.0],
    [1.4, 5.2, 1.0, 2.1],
    [0.9, 1.2, 0.5, 3.1],
  ] as const) {
    const b = new THREE.BoxGeometry(0.06, len, 0.06);
    b.translate(0, len / 2, 0);
    b.rotateZ(rz);
    b.rotateY(ry);
    b.translate(tree.x, h, tree.z);
    parts.push(paint(b, C.postDark));
  }
  // Ground behind / below the inner wall so nothing shows a void.
  parts.push(box([6, 0.1, 40], [-HALF_W - 3, -0.05, -2], C.earth));

  // Stone platform (기단) under the corridor, slightly wider than the floor.
  parts.push(box([2 * HALF_W + 0.5, FLOOR_Y - 0.08, 2 * HALF_L + 0.5], [0.25, (FLOOR_Y - 0.08) / 2, 0], C.stone));
  // A step down to the courtyard in front of the center bay.
  parts.push(box([0.45, 0.28, 1.6], [HALF_W + 0.72, 0.14, 0], C.stoneDark));

  // Floor boards (마루): short boards across the corridor, alternating tone.
  const boardW = 0.3;
  for (let z = -HALF_L, i = 0; z < HALF_L - 1e-6; z += boardW, i++) {
    parts.push(box([2 * HALF_W + 0.2, 0.08, boardW - 0.02], [0, FLOOR_Y - 0.04, z + boardW / 2], i % 2 ? C.board : C.boardAlt));
  }
  // Two long sleepers along the edges (장귀틀).
  for (const x of [-HALF_W, HALF_W]) parts.push(box([0.22, 0.1, 2 * HALF_L], [x, FLOOR_Y - 0.03, 0], C.beam));

  for (const z of POST_Z) {
    for (const x of [-HALF_W, HALF_W]) {
      // Base stone (주춧돌), post, bracket block.
      parts.push(box([0.5, 0.22, 0.5], [x, FLOOR_Y - 0.06, z], C.stone, { y: rand() * 0.2 - 0.1 }));
      parts.push(cylinder(0.14, POST_TOP - FLOOR_Y, [x, (POST_TOP + FLOOR_Y) / 2, z], C.post));
      parts.push(box([0.34, 0.16, 0.34], [x, POST_TOP + 0.05, z], C.postDark));
    }
    // Cross beam (보) between the pair of posts.
    parts.push(box([2 * HALF_W + 0.4, 0.26, 0.24], [0, POST_TOP + 0.24, z], C.beam));
  }

  // Purlins (도리) along both rows of posts and at the eave edge.
  for (const [x, y] of [
    [-HALF_W, POST_TOP + 0.2],
    [HALF_W, POST_TOP + 0.2],
  ] as const) {
    parts.push(box([0.26, 0.3, 2 * HALF_L + 0.6], [x, y, 0], C.beam));
  }

  // Rafters (서까래): slope down from the inner wall over the courtyard edge.
  const rIn = { x: -HALF_W - 0.2, y: POST_TOP + 0.9 };
  const rOut = { x: EAVE_X, y: POST_TOP + 0.25 };
  const len = Math.hypot(rOut.x - rIn.x, rOut.y - rIn.y);
  const slope = Math.atan2(rOut.y - rIn.y, rOut.x - rIn.x);
  for (let z = -HALF_L; z <= HALF_L; z += 0.4) {
    parts.push(box([len, 0.09, 0.09], [(rIn.x + rOut.x) / 2, (rIn.y + rOut.y) / 2, z], C.rafter, { z: slope }));
  }
  // Roof boards above the rafters (dark underside) and the fascia at the eave edge.
  parts.push(
    box([len + 0.1, 0.04, 2 * HALF_L + 0.6], [(rIn.x + rOut.x) / 2, (rIn.y + rOut.y) / 2 + 0.08, 0], C.ceiling, {
      z: slope,
    }),
  );
  parts.push(box([0.08, 0.16, 2 * HALF_L + 0.6], [EAVE_X, rOut.y - 0.02, 0], C.beam));

  // Inner wall between the posts: plaster upper, wood lower, lattice window every other bay.
  const wallX = -HALF_W - 0.02;
  for (let i = 0; i < POST_Z.length - 1; i++) {
    const z0 = POST_Z[i] + 0.15;
    const z1 = POST_Z[i + 1] - 0.15;
    const zc = (z0 + z1) / 2;
    const w = z1 - z0;
    parts.push(box([0.12, 0.7, w], [wallX - 0.02, FLOOR_Y + 0.35, zc], C.door));
    parts.push(box([0.1, POST_TOP - FLOOR_Y - 0.7, w], [wallX - 0.04, (POST_TOP + FLOOR_Y + 0.7) / 2, zc], C.plaster));
    parts.push(box([0.16, 0.1, w], [wallX, FLOOR_Y + 0.72, zc], C.beam));
    parts.push(box([0.16, 0.12, w], [wallX, POST_TOP - 0.15, zc], C.beam));
    if (i % 2 === 0) {
      // Lattice window (살창): paper panel + bars.
      const wy = FLOOR_Y + 1.55;
      const ww = 1.2;
      const wh = 0.9;
      parts.push(box([0.04, wh, ww], [wallX + 0.03, wy, zc], C.paper));
      for (let k = 0; k <= 4; k++) parts.push(box([0.05, wh, 0.03], [wallX + 0.06, wy, zc - ww / 2 + (k * ww) / 4], C.lattice));
      for (let k = 0; k <= 3; k++) parts.push(box([0.05, 0.03, ww], [wallX + 0.06, wy - wh / 2 + (k * wh) / 3, zc], C.lattice));
    }
  }
  // Wall continues past the last posts to both ends.
  for (const [z0, z1] of [
    [-HALF_L, POST_Z[0] - 0.15],
    [POST_Z[POST_Z.length - 1] + 0.15, HALF_L],
  ] as const) {
    parts.push(box([0.1, POST_TOP - FLOOR_Y, z1 - z0], [wallX - 0.04, (POST_TOP + FLOOR_Y) / 2, (z0 + z1) / 2], C.wall));
  }

  // Railing (난간) on the courtyard side, open in front of the center bay (the step).
  const railY = FLOOR_Y + 0.62;
  for (let i = 0; i < POST_Z.length - 1; i++) {
    const z0 = POST_Z[i] + 0.14;
    const z1 = POST_Z[i + 1] - 0.14;
    if (z0 < 0 && z1 > 0) continue;
    const zc = (z0 + z1) / 2;
    parts.push(box([0.09, 0.07, z1 - z0], [HALF_W, railY, zc], C.post));
    parts.push(box([0.07, 0.05, z1 - z0], [HALF_W, FLOOR_Y + 0.12, zc], C.postDark));
    for (let k = 1; k <= 4; k++) {
      parts.push(box([0.05, railY - FLOOR_Y - 0.12, 0.05], [HALF_W, (railY + FLOOR_Y + 0.12) / 2, z0 + ((z1 - z0) * k) / 5], C.postDark));
    }
  }

  // 당상청 door at the far end: frame, two leaves with lattice, a stone sill.
  const dz = -HALF_L - 0.05;
  parts.push(box([2 * HALF_W + 0.4, POST_TOP - FLOOR_Y + 0.3, 0.12], [0, (POST_TOP + FLOOR_Y) / 2 + 0.1, dz - 0.1], C.wall));
  for (const side of [-1, 1]) {
    const xc = side * 0.55;
    parts.push(box([1.0, 2.0, 0.06], [xc, FLOOR_Y + 1.05, dz], C.door));
    for (let k = 0; k <= 5; k++) parts.push(box([0.03, 1.1, 0.04], [xc - 0.4 + (k * 0.8) / 5, FLOOR_Y + 1.35, dz + 0.06], C.lattice));
    for (let k = 0; k <= 6; k++) parts.push(box([0.8, 0.03, 0.04], [xc, FLOOR_Y + 0.8 + (k * 1.1) / 6, dz + 0.06], C.lattice));
  }
  parts.push(box([2.4, 0.25, 0.2], [0, FLOOR_Y + 2.15, dz + 0.02], C.beam));
  // Entry end: a dark wall so the reverse viewpoint never looks into the void.
  parts.push(box([2 * HALF_W + 0.4, POST_TOP - FLOOR_Y + 0.3, 0.12], [0, (POST_TOP + FLOOR_Y) / 2 + 0.1, HALF_L + 0.1], C.wall));

  // Dry leaves (마른 낙엽) on the courtyard ground and a few blown onto the floor edge.
  // Most gather near the platform edge and the base stones, where the lanterns reach.
  for (let i = 0; i < 90; i++) {
    const onFloor = i < 10;
    const near = i < 60;
    const x = onFloor ? HALF_W - 0.5 + rand() * 0.5 : HALF_W + 0.8 + rand() * (near ? 2.2 : 7);
    const z = onFloor ? -3 + rand() * 6 : near ? -6 + rand() * 12 : -10 + rand() * 20;
    const y = onFloor ? FLOOR_Y + 0.006 : 0.012;
    const s = 0.08 + rand() * 0.08;
    const leaf = new THREE.PlaneGeometry(s, s * 0.6);
    leaf.rotateX(-Math.PI / 2);
    leaf.rotateY(rand() * Math.PI * 2);
    leaf.translate(x, y, z);
    parts.push(paint(leaf, C.leaf[i % C.leaf.length]));
  }

  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  if (!merged) throw new Error('corridor: merge failed');
  return merged;
}

interface Lantern {
  pivot: THREE.Group;
  light: THREE.PointLight;
  /** Phases / frequencies so the four lanterns never move in lockstep. */
  phase: number;
  freq: number;
}

const LIGHT_INTENSITY = 5;
const LIGHT_DISTANCE = 11;

function buildLanterns(
  scene: THREE.Scene,
  bodyMat: THREE.Material,
  trimMat: THREE.Material,
): Lantern[] {
  const out: Lantern[] = [];
  const bodyGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.42, 10);
  // Caps and cords share one painted geometry per lantern.
  LANTERN_Z.forEach((z, i) => {
    const pivot = new THREE.Group();
    pivot.name = 'lantern-pivot';
    pivot.position.set(LANTERN_X, LANTERN_HANG_Y, z);

    const trimParts = [
      box([0.012, 0.5, 0.012], [0, -0.25, 0], C.cord),
      cylinder(0.19, 0.06, [0, -0.52, 0], C.cap, 10),
      cylinder(0.19, 0.06, [0, -0.98, 0], C.cap, 10),
      box([0.02, 0.18, 0.02], [0, -1.1, 0], C.cord),
    ];
    const trim = mergeGeometries(trimParts);
    for (const g of trimParts) g.dispose();
    const body = new THREE.Mesh(i === 0 ? bodyGeo : bodyGeo.clone(), bodyMat);
    body.position.y = -0.75;
    const trimMesh = new THREE.Mesh(trim!, trimMat);

    const light = new THREE.PointLight('#ff7a3c', LIGHT_INTENSITY, LIGHT_DISTANCE, 1.6);
    light.castShadow = false;
    light.position.y = -0.75;

    pivot.add(trimMesh, body, light);
    scene.add(pivot);
    out.push({ pivot, light, phase: i * 1.7 + 0.4, freq: 1.05 + i * 0.13 });
  });
  return out;
}

export function createCorridorScene(): SceneModule {
  let lanterns: Lantern[] = [];
  let clock = 0;

  return {
    id: 'corridor_night',
    viewpoints: {
      // Looking down the corridor towards the 당상청 door, lanterns receding.
      corridor_entry: { pos: [-0.5, 1.8, 11.6], target: [0.6, 1.5, -2] },
      // From the courtyard step, framed by the two center posts.
      corridor_center_two_shot: { pos: [4.6, 1.75, 0.5], target: [0.7, 1.55, 0] },
      // Over 윤서하's shoulder onto 정언각.
      jeong_closeup: { pos: [-0.1, 2.05, 1.5], target: [0.95, 2.0, -0.75] },
      // Reverse: over 정언각's shoulder onto 윤서하.
      yun_closeup: { pos: [-0.1, 2.0, -1.5], target: [0.95, 1.95, 0.75] },
      // 4-8 "회랑 기둥 너머 어두운 마당": past the posts into the dark yard and its bare tree.
      courtyard_dark: { pos: [0.2, 1.7, -2.4], target: [6, 0.6, -1.4] },
    },
    slots: {
      // In the two-shot (camera at +X) screen-left is +Z: 윤서하 nearer the entry.
      left: { pos: [0.95, FLOOR_Y, 0.75], facing: [0, 0, -1] },
      center: { pos: [0.95, FLOOR_Y, 0], facing: [1, 0, 0] },
      right: { pos: [0.95, FLOOR_Y, -0.75], facing: [0, 0, 1] },
    },
    defaultCharacters: [
      { id: 'yun', portrait: yunPortraitUrl, slot: 'left' },
      { id: 'jeong', portrait: jeongPortraitUrl, slot: 'right' },
    ],
    build(scene) {
      clock = 0;
      const staticMesh = new THREE.Mesh(buildStatic(), new THREE.MeshLambertMaterial({ vertexColors: true }));
      staticMesh.name = 'corridor-static';
      const doorGlow = new THREE.Mesh(
        buildDoorGlow(),
        new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#c89a58', emissiveIntensity: 0.55 }),
      );
      scene.add(staticMesh, doorGlow);

      const bodyMat = new THREE.MeshLambertMaterial({
        color: C.lantern,
        emissive: '#ff2a10',
        emissiveIntensity: 1.5,
      });
      const trimMat = new THREE.MeshLambertMaterial({ vertexColors: true });
      lanterns = buildLanterns(scene, bodyMat, trimMat);
    },
    update(dt) {
      clock += dt;
      for (const l of lanterns) {
        const t = clock * l.freq + l.phase;
        // Pendulum about Z (across the corridor) plus a smaller gusty swing about X.
        // Each axis is a sum of sines with amplitudes adding up to < MAX_SWAY.
        const gust = 0.5 + 0.5 * Math.sin(clock * 0.31 + l.phase);
        l.pivot.rotation.z = (0.07 + 0.05 * gust) * Math.sin(t) + 0.02 * Math.sin(t * 2.7);
        l.pivot.rotation.x = 0.05 * Math.sin(t * 0.83 + 1.1) + 0.015 * Math.sin(t * 3.1);
        // Light breathes with the swing: brightest at rest, a flicker on top.
        const swing = Math.abs(l.pivot.rotation.z) / MAX_SWAY;
        l.light.intensity = LIGHT_INTENSITY * (1 - 0.25 * swing + 0.06 * Math.sin(clock * 9.3 + l.phase * 3));
      }
    },
  };
}

export const corridorScene = createCorridorScene();
