import type * as THREE from 'three';

/**
 * three.js layer for things that are seen but have no form: fog faces, later fog volumes.
 * `OneBitPass` draws this layer in the colour pass only (no outlines, never in the hover mask),
 * and `Interact`'s centre ray tests layer 0 only, so it never blocks or gets picked. Pair it with
 * `depthWrite: false` on the material so depth outlines ignore it too.
 */
export const LAYER_NO_OUTLINE_NO_RAY = 1;

/** Moves `root` and everything under it onto `LAYER_NO_OUTLINE_NO_RAY` (and off layer 0). */
export function markNoOutlineNoRay(root: THREE.Object3D): void {
  root.traverse((o) => o.layers.set(LAYER_NO_OUTLINE_NO_RAY));
}
