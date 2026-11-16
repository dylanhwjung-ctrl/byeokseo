import * as THREE from 'three';
import type { SceneModule } from '../viewpoints';

/**
 * Dev-only test set: a floor plane and one wooden post (with a small red lantern so the
 * palette's accent red can be checked). Used by `?lab=lights` and `?renderer=diorama`
 * until the corridor scene exists.
 */
let lantern: THREE.Object3D | null = null;
let clock = 0;

export const labScene: SceneModule = {
  id: 'lab',
  viewpoints: {
    lab_wide: { pos: [6, 3, 10], target: [0, 1.2, 0] },
    lab_close: { pos: [1.4, 1.9, 2.4], target: [0, 1.7, 0] },
  },
  build(scene) {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(120, 120),
      new THREE.MeshLambertMaterial({ color: '#b8a888' }),
    );
    floor.rotation.x = -Math.PI / 2;

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 0.3), new THREE.MeshLambertMaterial({ color: '#6b4a30' }));
    post.position.set(0, 1.6, 0);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), new THREE.MeshLambertMaterial({ color: '#4a3220' }));
    arm.position.set(0.45, 2.9, 0);

    const lamp = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.36, 8),
      new THREE.MeshLambertMaterial({ color: '#c0281a', emissive: '#c0281a', emissiveIntensity: 0.6 }),
    );
    lamp.position.set(0, -0.3, 0);
    const pivot = new THREE.Group();
    pivot.position.set(0.7, 2.86, 0);
    const glow = new THREE.PointLight('#ff8a4a', 4, 10, 2);
    glow.position.set(0, -0.3, 0);
    pivot.add(lamp, glow);

    scene.add(floor, post, arm, pivot);
    lantern = pivot;
    clock = 0;
  },
  update(dt) {
    if (!lantern) return;
    clock += dt;
    lantern.rotation.z = Math.sin(clock * 1.3) * 0.06;
  },
};
