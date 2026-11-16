import type * as THREE from 'three';

export type Vec3 = [number, number, number];

export interface Viewpoint {
  pos: Vec3;
  target: Vec3;
}

/** A stage set: builds its objects into the scene and names its fixed camera viewpoints. */
export interface SceneModule {
  id: string;
  build(scene: THREE.Scene): void;
  viewpoints: Record<string, Viewpoint>;
  update?(dt: number): void;
}

/** Viewpoint used when a scene is entered without a (known) cam id. */
export function defaultViewpoint(mod: SceneModule | null): Viewpoint {
  const first = mod ? Object.values(mod.viewpoints)[0] : undefined;
  return first ?? { pos: [0, 1.6, 8], target: [0, 1.2, 0] };
}

export function findViewpoint(mod: SceneModule | null, id: string): Viewpoint | null {
  if (!mod || !Object.prototype.hasOwnProperty.call(mod.viewpoints, id)) return null;
  return mod.viewpoints[id];
}
