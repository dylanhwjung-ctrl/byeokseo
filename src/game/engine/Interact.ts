import * as THREE from 'three';

/** Something the player can aim at (screen centre) and click. */
export interface Interactable {
  id: string;
  /** Root of what can be hit; any mesh below it counts. Also what the hover highlight outlines. */
  object: THREE.Object3D;
  /** Shown under the crosshair while hovered. */
  label: string;
  onUse(): void;
  enabled(): boolean;
}

/** Reach of the centre ray, metres from the eye. */
export const INTERACT_RANGE = 2.5;

type Hit = { object: THREE.Object3D; distance: number };

function shown(o: THREE.Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

/**
 * Decides what the centre ray is on, from its hits sorted near → far. The first visible mesh
 * within `range` decides: if it belongs to an enabled interactable, that one; otherwise
 * nothing (ordinary geometry and disabled interactables both block what is behind them).
 */
export function pickInteractable(hits: readonly Hit[], targets: readonly Interactable[], range = INTERACT_RANGE): Interactable | null {
  const owners = new Map<THREE.Object3D, Interactable>();
  for (const t of targets) owners.set(t.object, t);
  for (const h of hits) {
    if (h.distance > range) return null;
    if (!(h.object as THREE.Mesh).isMesh || !shown(h.object)) continue;
    for (let n: THREE.Object3D | null = h.object; n; n = n.parent) {
      const owner = owners.get(n);
      if (owner) return owner.enabled() ? owner : null;
    }
    return null;
  }
  return null;
}

/** Centre-of-screen picking: `hovered` is what a click would use. */
export class Interact {
  hovered: Interactable | null = null;
  private root: THREE.Object3D | null = null;
  private targets: readonly Interactable[] = [];
  private readonly raycaster = new THREE.Raycaster();
  private readonly center = new THREE.Vector2(0, 0);

  readonly range: number;

  constructor(range = INTERACT_RANGE) {
    this.range = range;
  }

  /** What to test against: everything under `root` occludes; `targets` can be picked. */
  setTargets(root: THREE.Object3D | null, targets: readonly Interactable[]): void {
    this.root = root;
    this.targets = targets;
    this.hovered = null;
  }

  update(camera: THREE.Camera): void {
    if (!this.root || this.targets.length === 0) {
      this.hovered = null;
      return;
    }
    camera.updateMatrixWorld();
    this.root.updateMatrixWorld();
    this.raycaster.setFromCamera(this.center, camera);
    // Layer 0 only: objects on LAYER_NO_OUTLINE_NO_RAY (fog faces, fog volumes) are not hit.
    this.raycaster.layers.set(0);
    this.raycaster.near = 0;
    this.raycaster.far = this.range;
    const hits = this.raycaster.intersectObject(this.root, true);
    this.hovered = pickInteractable(hits, this.targets, this.range);
  }

  clear(): void {
    this.hovered = null;
  }

  /** Uses the hovered interactable if it is still enabled; returns whether it did. */
  use(): boolean {
    const h = this.hovered;
    if (!h || !h.enabled()) return false;
    h.onUse();
    return true;
  }
}
