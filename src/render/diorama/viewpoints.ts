import type * as THREE from 'three';
import type { CharacterSlot } from '../types';

export type Vec3 = [number, number, number];

export type SlotId = CharacterSlot['slot'];

/** Where a character slot stands in a scene. */
export interface SlotPlacement {
  /** Feet position (world units, metres). */
  pos: Vec3;
  /**
   * World direction the character looks towards. The billboard mirrors itself so the
   * portrait (drawn facing screen-right) looks that way on screen from any viewpoint.
   */
  facing?: Vec3;
}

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
  /** Characters shown when the scene is entered (until `setCharacters` replaces them). */
  defaultCharacters?: CharacterSlot[];
  /** Positions of the left / center / right character slots. */
  slots?: Partial<Record<SlotId, SlotPlacement>>;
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
