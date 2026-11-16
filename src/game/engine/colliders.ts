/** A point on the floor plane (metres; x to the right, z toward the viewer at yaw 0). */
export type Vec2 = { x: number; z: number };
/** A point in the world (metres, y up). THREE.Vector3 fits. */
export type Vec3 = { x: number; y: number; z: number };
/** Axis-aligned obstacle footprint on the floor plane. */
export type Box2 = { minX: number; maxX: number; minZ: number; maxZ: number };

const EPS = 1e-6;

/**
 * Moves a body of `radius` from `from` toward `to`, stopping at boxes and sliding along them:
 * x first, then z, each swept (a long step never tunnels through a thin box). The body is
 * treated as a square of half-size `radius` (corners are a little conservative). A body that
 * already overlaps a box is not blocked by it, so it can always walk out.
 */
export function resolveMove(from: Vec2, to: Vec2, radius: number, boxes: readonly Box2[]): Vec2 {
  const x = sweep(from.x, to.x, from.z, radius, boxes, true);
  const z = sweep(from.z, to.z, x, radius, boxes, false);
  return { x, z };
}

function sweep(a0: number, a1: number, other: number, r: number, boxes: readonly Box2[], alongX: boolean): number {
  let a = a1;
  for (const b of boxes) {
    const lo = alongX ? b.minX : b.minZ;
    const hi = alongX ? b.maxX : b.maxZ;
    const olo = alongX ? b.minZ : b.minX;
    const ohi = alongX ? b.maxZ : b.maxX;
    // Only boxes whose band (grown by the radius) the body is strictly inside can block it.
    if (other <= olo - r + EPS || other >= ohi + r - EPS) continue;
    if (a1 > a0 && a0 <= lo - r + EPS) a = Math.min(a, lo - r);
    else if (a1 < a0 && a0 >= hi + r - EPS) a = Math.max(a, hi + r);
  }
  return a;
}
