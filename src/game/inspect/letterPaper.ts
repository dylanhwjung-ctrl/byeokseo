import * as THREE from 'three';

export type Vec2 = readonly [number, number];
/** A crease on the paper, edge to edge, in paper-local metres (x right, y up, centre 0). */
export interface Line2 {
  from: Vec2;
  to: Vec2;
}

/**
 * The original letter as a sheet: 0.30 × 0.42 m, 48 × 64 segments. It was folded two different
 * ways and flattened again, so each crease leaves a low ridge or valley: the paper on either side
 * leans `foldDeg` toward it over `foldWidth`. Too shallow for an outline (normal edges need far
 * more), so the folds only show as light and dark bands when the lamp rakes across the sheet.
 */
export const LETTER_PAPER = {
  width: 0.3,
  height: 0.42,
  segX: 48,
  segY: 64,
  /** Lean of the paper on each side of a crease (degrees). */
  foldDeg: 6,
  /** How far from a crease the lean reaches (metres; about three grid cells). */
  foldWidth: 0.02,
  /** The creases fade out over this distance from the sheet's border (metres), so its edge stays straight. */
  edgeFade: 0.01,
} as const;

const HW = LETTER_PAPER.width / 2;
const HH = LETTER_PAPER.height / 2;

/**
 * The two sets of creases (K08).
 * - a: folded lengthwise into four strips, between the columns (the way it went up to the teacher).
 * - b: folded across into thirds, hastily: the creases run 4.6° off square (the second folding).
 * Within a set the creases are parallel; a and b are nearly perpendicular.
 * `sign` +1 = ridge (toward the front), −1 = valley.
 */
const CREASES: { set: 'a' | 'b'; line: Line2; sign: 1 | -1 }[] = [
  { set: 'a', line: { from: [-0.075, -HH], to: [-0.075, HH] }, sign: 1 },
  { set: 'a', line: { from: [0, -HH], to: [0, HH] }, sign: -1 },
  { set: 'a', line: { from: [0.075, -HH], to: [0.075, HH] }, sign: 1 },
  { set: 'b', line: { from: [-HW, 0.082], to: [HW, 0.058] }, sign: -1 },
  { set: 'b', line: { from: [-HW, -0.058], to: [HW, -0.082] }, sign: 1 },
];

export function foldCreases(): { a: Line2[]; b: Line2[] } {
  const pick = (s: 'a' | 'b') => CREASES.filter((c) => c.set === s).map((c) => ({ from: c.line.from, to: c.line.to }));
  return { a: pick('a'), b: pick('b') };
}

const FOLD_SLOPE = Math.tan((LETTER_PAPER.foldDeg * Math.PI) / 180);
const LINES = CREASES.map(({ line, sign }) => {
  const dx = line.to[0] - line.from[0];
  const dy = line.to[1] - line.from[1];
  const n = Math.hypot(dx, dy);
  return { x: line.from[0], y: line.from[1], nx: -dy / n, ny: dx / n, sign };
});

/**
 * Height of the flattened sheet over its plane at (x, y), metres: a tent along each crease,
 * `foldWidth` × tan(`foldDeg`) high, falling to 0 at `foldWidth` on both sides. It fades to 0
 * (smoothly) over `edgeFade` toward the border, so the silhouette under a raking lamp has no
 * notch where a crease meets the edge.
 */
export function creaseHeight(x: number, y: number): number {
  const w = LETTER_PAPER.foldWidth;
  let z = 0;
  for (const l of LINES) {
    const d = Math.abs((x - l.x) * l.nx + (y - l.y) * l.ny);
    if (d < w) z += l.sign * FOLD_SLOPE * (w - d);
  }
  if (z === 0) return 0;
  const t = Math.min(1, Math.max(0, Math.min(HW - Math.abs(x), HH - Math.abs(y)) / LETTER_PAPER.edgeFade));
  return z * t * t * (3 - 2 * t);
}

/** The sheet (front faces +z), with the creases in its vertices and normals. UVs: v up. */
export function buildPaperGeometry(): THREE.BufferGeometry {
  const { width, height, segX, segY } = LETTER_PAPER;
  const g = new THREE.PlaneGeometry(width, height, segX, segY);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, creaseHeight(pos.getX(i), pos.getY(i)));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
