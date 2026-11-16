// @vitest-environment node
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LETTER_PAPER, buildPaperGeometry, creaseHeight, foldCreases, type Line2 } from '../../src/game/inspect/letterPaper';

const DEG = Math.PI / 180;
const dirOf = (l: Line2) => {
  const dx = l.to[0] - l.from[0];
  const dy = l.to[1] - l.from[1];
  const n = Math.hypot(dx, dy);
  return [dx / n, dy / n] as const;
};
/** Angle between two lines (0..90°). */
const angleDeg = (a: Line2, b: Line2) => {
  const [ax, ay] = dirOf(a);
  const [bx, by] = dirOf(b);
  return Math.acos(Math.min(1, Math.abs(ax * bx + ay * by))) / DEG;
};

describe('letter paper', () => {
  it('paper vertex count 49*65, 0.30 × 0.42 m', () => {
    const g = buildPaperGeometry();
    expect(g.attributes.position!.count).toBe(49 * 65);
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(0.3, 5);
    expect(size.y).toBeCloseTo(0.42, 5);
    expect(size.z).toBeLessThan(0.01);
    expect(LETTER_PAPER.foldDeg).toBe(6);
  });

  it('two crease sets are not parallel', () => {
    const { a, b } = foldCreases();
    expect(a.length).toBeGreaterThanOrEqual(1);
    expect(b.length).toBeGreaterThanOrEqual(1);
    for (const la of a) for (const lb of b) expect(angleDeg(la, lb)).toBeGreaterThan(10);
    // Each set is one way of folding: its creases run together.
    for (const set of [a, b]) for (const l of set) expect(angleDeg(l, set[0]!)).toBeLessThan(1);
  });

  it('creases cross the whole paper', () => {
    const { a, b } = foldCreases();
    const hw = LETTER_PAPER.width / 2;
    const hh = LETTER_PAPER.height / 2;
    for (const l of [...a, ...b]) {
      for (const p of [l.from, l.to]) {
        const onEdge = Math.abs(Math.abs(p[0]) - hw) < 1e-9 || Math.abs(Math.abs(p[1]) - hh) < 1e-9;
        expect(onEdge).toBe(true);
      }
    }
  });

  it('each crease bends the paper by 6°, flat away from the creases', () => {
    const { a, b } = foldCreases();
    const all = [...a, ...b];
    const distTo = (l: Line2, x: number, y: number) => {
      const [dx, dy] = dirOf(l);
      return Math.abs((x - l.from[0]) * -dy + (y - l.from[1]) * dx);
    };
    const slopeAcross = (l: Line2, offset: number) => {
      const [dx, dy] = dirOf(l);
      const nx = -dy;
      const ny = dx;
      // A point on this crease clear of every other crease's band.
      const t = [0.5, 0.37, 0.63, 0.25, 0.75].find((s) => {
        const x = l.from[0] + (l.to[0] - l.from[0]) * s;
        const y = l.from[1] + (l.to[1] - l.from[1]) * s;
        return all.every((o) => o === l || distTo(o, x, y) > LETTER_PAPER.foldWidth * 1.6);
      });
      if (t === undefined) throw new Error('no clear point on a crease');
      const mx = l.from[0] + (l.to[0] - l.from[0]) * t + nx * offset;
      const my = l.from[1] + (l.to[1] - l.from[1]) * t + ny * offset;
      const e = 1e-5;
      return (creaseHeight(mx + nx * e, my + ny * e) - creaseHeight(mx - nx * e, my - ny * e)) / (2 * e);
    };
    for (const l of all) {
      const s = Math.abs(slopeAcross(l, LETTER_PAPER.foldWidth / 2));
      expect(Math.atan(s) / DEG).toBeCloseTo(6, 1);
    }
    // A point between creases, beyond every band.
    expect(creaseHeight(-0.11, 0.17)).toBe(0);
  });

  it('vertex normals tilt up to about 6° near the creases, never far beyond', () => {
    const g = buildPaperGeometry();
    const n = g.attributes.normal!;
    let max = 0;
    for (let i = 0; i < n.count; i++) max = Math.max(max, Math.acos(Math.min(1, n.getZ(i))) / DEG);
    expect(max).toBeGreaterThan(4);
    expect(max).toBeLessThan(9);
  });
});
