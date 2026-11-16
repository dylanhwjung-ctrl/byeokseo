import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { billboardMirrored, billboardYaw } from '../../src/render/diorama/billboard';

describe('billboardYaw', () => {
  it('turns the plane normal (+Z) towards the camera about Y', () => {
    const cases: [number, number][] = [
      [0, 5],
      [5, 0],
      [-3, -4],
      [2, -7],
    ];
    for (const [cx, cz] of cases) {
      const yaw = billboardYaw([1, 0.6, 1], [1 + cx, 2, 1 + cz]);
      const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
      const toCam = new THREE.Vector3(cx, 0, cz).normalize();
      expect(n.dot(toCam)).toBeCloseTo(1, 6);
    }
  });

  it('ignores height and is 0 when the camera is straight above', () => {
    expect(billboardYaw([0, 0, 0], [0, 10, 0])).toBe(0);
    expect(billboardYaw([0, 0, 0], [0, 10, 3])).toBeCloseTo(0);
  });
});

describe('billboardMirrored', () => {
  it('mirrors when the facing direction points to the camera left', () => {
    expect(billboardMirrored([0, 0, -1], [0, 0, -1])).toBe(false);
    expect(billboardMirrored([0, 0, 1], [0, 0, -1])).toBe(true);
    expect(billboardMirrored(undefined, [1, 0, 0])).toBe(false);
  });
});
