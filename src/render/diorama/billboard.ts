import * as THREE from 'three';
import type { Vec3 } from './viewpoints';

/**
 * Portrait convention: the full image height is this many metres in the world, feet at the
 * bottom edge. Character height and build live in the art (a 1.6 m figure fills 80 %).
 */
export const PORTRAIT_HEIGHT_M = 2;

/** Yaw (rotation about +Y) that turns a plane's +Z normal from `pos` towards `camPos`. */
export function billboardYaw(pos: Vec3, camPos: Vec3): number {
  const dx = camPos[0] - pos[0];
  const dz = camPos[2] - pos[2];
  if (dx === 0 && dz === 0) return 0;
  return Math.atan2(dx, dz);
}

/**
 * Portraits are drawn looking towards screen-right. Mirror when the character's world
 * facing direction points to the camera's left on screen.
 */
export function billboardMirrored(facing: Vec3 | undefined, camRight: Vec3): boolean {
  if (!facing) return false;
  return facing[0] * camRight[0] + facing[1] * camRight[1] + facing[2] * camRight[2] < 0;
}

const loader = new THREE.TextureLoader();
const tmpRight = new THREE.Vector3();

/**
 * A 2D portrait standing in the set: textured plane, alpha-tested (no sorting issues),
 * turned about Y towards the camera every frame. Lambert-lit so lanterns tint it.
 */
export class Billboard {
  readonly object: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  readonly id: string;
  private readonly facing: Vec3 | undefined;
  private texture: THREE.Texture | null = null;
  private disposed = false;

  constructor(id: string, url: string, pos: Vec3, facing?: Vec3) {
    this.id = id;
    this.facing = facing;
    // Unit plane with its bottom edge at the origin; scaled once the image size is known.
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.translate(0, 0.5, 0);
    const mat = new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
    this.object = new THREE.Mesh(geo, mat);
    this.object.name = `billboard:${id}`;
    this.object.position.set(...pos);
    this.object.visible = false;

    loader.load(
      url,
      (tex) => {
        if (this.disposed) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        const img = tex.image as { width?: number; height?: number };
        const aspect = img.width && img.height ? img.width / img.height : 0.5;
        this.texture = tex;
        mat.map = tex;
        mat.needsUpdate = true;
        this.object.scale.set(PORTRAIT_HEIGHT_M * aspect, PORTRAIT_HEIGHT_M, 1);
        this.object.visible = true;
      },
      undefined,
      () => console.warn(`[diorama] portrait "${url}" failed to load`),
    );
  }

  /** Turns towards the camera (Y axis only) and mirrors to keep the facing direction. */
  faceCamera(camera: THREE.Camera): void {
    const o = this.object;
    const c = camera.position;
    o.rotation.y = billboardYaw([o.position.x, o.position.y, o.position.z], [c.x, c.y, c.z]);
    tmpRight.setFromMatrixColumn(camera.matrixWorld, 0);
    const mirror = billboardMirrored(this.facing, [tmpRight.x, tmpRight.y, tmpRight.z]);
    o.scale.x = Math.abs(o.scale.x) * (mirror ? -1 : 1);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.removeFromParent();
    this.object.geometry.dispose();
    this.object.material.dispose();
    this.texture?.dispose();
    this.texture = null;
  }
}
