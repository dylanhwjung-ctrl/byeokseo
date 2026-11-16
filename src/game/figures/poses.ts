import * as THREE from 'three';
import { BODY, type Joint, type Pose } from './Figure';

type V3 = [number, number, number];
type Side = 'L' | 'R';

const RAD = 180 / Math.PI;
const SHOULDER_X = (BODY.shoulderX.slim + BODY.shoulderX.broad) / 2;
const round = (v: number) => Math.round(v * 10) / 10 || 0;

/**
 * Two-bone reach, solved once at load into plain Euler angles. `root` and `target` are in the
 * parent joint's frame (spine for arms, pelvis for legs); `pole` is where the middle joint should
 * go. Returns the upper joint's Euler (degrees, 'XYZ') and the middle joint's bend about X.
 * Legs bend the shin back (−Z, positive X); arms bend the forearm forward (+Z, negative X).
 */
function reach(kind: 'arm' | 'leg', root: V3, target: V3, pole: V3): { upper: V3; lower: V3 } {
  const a = kind === 'arm' ? BODY.upperArm : BODY.thigh;
  const b = kind === 'arm' ? BODY.forearm : BODY.shin;
  const r = new THREE.Vector3(...root);
  const t = new THREE.Vector3(...target);
  const toT = t.clone().sub(r);
  const dist = THREE.MathUtils.clamp(toT.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  const u = toT.normalize();
  const cosA = (a * a + dist * dist - b * b) / (2 * a * dist);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const p = new THREE.Vector3(...pole).normalize();
  const w = p.clone().sub(u.clone().multiplyScalar(p.dot(u))).normalize();
  const mid = u.clone().multiplyScalar(a * cosA).add(w.clone().multiplyScalar(a * sinA));
  const d1 = mid.clone().normalize();
  const d2 = u.clone().multiplyScalar(dist).sub(mid).normalize();

  // Upper joint frame: the bone runs along −Y; the bend happens about local X.
  const ey = d1.clone().negate();
  let perp = d2.clone().sub(d1.clone().multiplyScalar(d2.dot(d1)));
  if (perp.lengthSq() < 1e-8) perp = w.clone().negate();
  perp.normalize();
  // Leg: the shin goes toward local −Z. Arm: the forearm goes toward local +Z.
  const ez = kind === 'leg' ? perp.clone().negate() : perp.clone();
  const ex = new THREE.Vector3().crossVectors(ey, ez).normalize();
  ez.crossVectors(ex, ey).normalize();
  const m = new THREE.Matrix4().makeBasis(ex, ey, ez);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');
  const bend = Math.acos(THREE.MathUtils.clamp(d1.dot(d2), -1, 1)) * RAD;
  return {
    upper: [round(e.x * RAD), round(e.y * RAD), round(e.z * RAD)],
    lower: [round(kind === 'leg' ? bend : -bend), 0, 0],
  };
}

const mirror = ([x, y, z]: V3): V3 => [-x, y, z];

/** Hand `side` to `target` (spine frame, as for the figure's left; R is mirrored). */
function arm(side: Side, target: V3, pole: V3): Pose {
  const s = side === 'L' ? 1 : -1;
  const shoulder: V3 = [s * SHOULDER_X, BODY.shoulderY, 0];
  const tgt: V3 = side === 'L' ? target : mirror(target);
  const pl: V3 = side === 'L' ? pole : mirror(pole);
  const { upper, lower } = reach('arm', shoulder, tgt, pl);
  return side === 'L'
    ? { shoulderL: upper, elbowL: lower }
    : { shoulderR: upper, elbowR: lower };
}

/** Ankle `side` to `target` (pelvis frame, as for the figure's left; R is mirrored). */
function leg(side: Side, target: V3, pole: V3): Pose {
  const s = side === 'L' ? 1 : -1;
  const hip: V3 = [s * BODY.hip.x, BODY.hip.y, 0];
  const tgt: V3 = side === 'L' ? target : mirror(target);
  const pl: V3 = side === 'L' ? pole : mirror(pole);
  const { upper, lower } = reach('leg', hip, tgt, pl);
  return side === 'L' ? { hipL: upper, kneeL: lower } : { hipR: upper, kneeR: lower };
}

/** Cross-legged on the floor (양반다리): knees out, each shin tucked in front of the other. */
const crossLegged: Pose = {
  ...leg('L', [-0.12, -0.13, 0.3], [1, 0.1, 0.35]),
  ...leg('R', [-0.1, -0.17, 0.18], [1, 0.1, 0.3]),
};

/** Hands joined in front of the belly, hidden in the sleeves (공수). */
const handsJoined: Pose = {
  ...arm('L', [0.03, 0.12, 0.2], [0.6, -0.3, -0.5]),
  ...arm('R', [0.03, 0.14, 0.21], [0.6, -0.3, -0.5]),
  wristL: [0, 0, -20],
  wristR: [0, 0, 20],
};

export type PoseName =
  | 'standing'
  | 'seatedTea'
  | 'pouringTea'
  | 'seatedWriting'
  | 'drawingLine'
  | 'foldingPaper'
  | 'watchingRoad'
  | 'bearingPalanquin';

const deg = (j: Joint, v: V3): Pose => ({ [j]: v });

/** `base` with `overrides` laid over it, joint by joint (a new object; neither input changes). */
export function withPose(base: Pose, overrides: Pose): Pose {
  return { ...base, ...overrides };
}

/**
 * The poses the scenes need. Facing +Z; the low tea table / writing desk (about 0.3 m high)
 * sits ~0.4 m in front of a seated figure. Teapot, brush, paper and pole are separate props.
 */
export const POSES: Record<PoseName, Pose> = {
  /** Standing upright, hands joined in front (공수). */
  standing: { ...handsJoined },

  /** Cross-legged at a low table, hands resting on the lap. */
  seatedTea: {
    ...crossLegged,
    spine: [6, 0, 0],
    ...arm('L', [0.12, 0.06, 0.3], [0.8, -0.4, -0.3]),
    ...arm('R', [0.12, 0.06, 0.3], [0.8, -0.4, -0.3]),
    ...deg('head', [8, 0, 0]),
  },

  /** Seated, leaning in; right arm reaches forward-down (the pot is a prop); left hand holds the right sleeve. */
  pouringTea: {
    ...crossLegged,
    spine: [16, -6, 0],
    ...arm('R', [0.04, 0.22, 0.52], [0.9, -0.5, -0.2]),
    ...arm('L', [-0.06, 0.24, 0.34], [0.7, -0.6, -0.3]),
    neck: [10, 0, 0],
    head: [14, -8, 0],
  },

  /** Seated at a low desk, leaning over it; the brush hand raised, the other hand flat on the paper. */
  seatedWriting: {
    ...crossLegged,
    spine: [18, 0, 0],
    ...arm('R', [0.1, 0.3, 0.45], [0.8, -0.5, -0.2]),
    ...arm('L', [0.14, 0.15, 0.42], [0.9, -0.4, -0.2]),
    wristR: [-30, 0, 0],
    neck: [12, 0, 0],
    head: [20, 0, 0],
  },

  /** Seated at the desk, the brush arm sweeping across to the left in one stroke. */
  drawingLine: {
    ...crossLegged,
    spine: [16, 14, 0],
    ...arm('R', [-0.2, 0.2, 0.48], [0.9, -0.2, -0.3]),
    ...arm('L', [0.22, 0.15, 0.36], [0.9, -0.4, -0.2]),
    wristR: [-15, 0, 0],
    neck: [12, 0, 0],
    head: [18, 18, 0],
  },

  /** Standing, both hands together at chest height (folding a sheet), head bowed to them. */
  foldingPaper: {
    ...arm('L', [0.1, 0.33, 0.3], [0.9, -0.6, -0.2]),
    ...arm('R', [0.1, 0.33, 0.3], [0.9, -0.6, -0.2]),
    wristL: [-20, 0, -15],
    wristR: [-20, 0, 15],
    neck: [12, 0, 0],
    head: [18, 0, 0],
  },

  /** Standing at the roadside, weight on one leg, hands behind the back (뒷짐), head turned to look. */
  watchingRoad: {
    ...arm('L', [0.05, 0.1, -0.2], [0.8, -0.3, -0.3]),
    ...arm('R', [0.05, 0.12, -0.2], [0.8, -0.3, -0.3]),
    ...leg('R', [0.13, -0.84, 0.1], [0, 0, 1]),
    ...leg('L', [0.1, -0.83, -0.06], [0, 0, 1]),
    pelvis: [0, 8, 0],
    spine: [-3, 10, 0],
    neck: [0, 12, 0],
    head: [-4, 22, 0],
  },

  /** Standing mid-step under a carrying pole on the right shoulder: that shoulder hunched up, hand on the pole. */
  bearingPalanquin: {
    ...arm('R', [0.14, 0.62, 0.06], [0.6, -0.5, 0.4]),
    ...arm('L', [0.27, 0.0, 0.12], [0.2, 0, -1]),
    ...leg('L', [0.09, -0.76, 0.24], [0, 0, 1]),
    ...leg('R', [-0.09, -0.79, -0.16], [0, 0, 1]),
    spine: [6, 0, -8],
    neck: [2, 0, 6],
    head: [4, -10, 4],
  },
};
