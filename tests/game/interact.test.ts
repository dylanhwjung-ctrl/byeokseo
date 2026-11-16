import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Interact, INTERACT_RANGE, type Interactable } from '../../src/game/engine/Interact';
import { LAYER_NO_OUTLINE_NO_RAY, markNoOutlineNoRay } from '../../src/game/engine/layers';

/** Camera at the origin looking down -Z, with a scene of unit boxes placed on that line. */
function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 60);
  camera.position.set(0, 0, 0);
  camera.updateMatrixWorld();
  const box = (z: number, size = 0.5) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial());
    m.position.set(0, 0, z);
    scene.add(m);
    return m;
  };
  const used: string[] = [];
  const item = (id: string, object: THREE.Object3D, enabled = () => true): Interactable => ({
    id,
    object,
    label: id,
    onUse: () => used.push(id),
    enabled,
  });
  return { scene, camera, box, item, used };
}

describe('Interact', () => {
  it('interact picks nearest enabled object on center ray within 2.5 m', () => {
    const { scene, camera, box, item } = setup();
    const near = item('near', box(-1.5));
    const far = item('far', box(-2.2));
    const off = item('off', (() => { const m = box(-1); m.position.x = 2; return m; })());
    const it = new Interact();
    expect(INTERACT_RANGE).toBe(2.5);
    it.setTargets(scene, [far, off, near]);
    it.update(camera);
    expect(it.hovered).toBe(near);

    // Beyond 2.5 m: nothing.
    const it2 = new Interact();
    const { scene: s2, camera: c2, box: b2, item: i2 } = setup();
    it2.setTargets(s2, [i2('distant', b2(-3.2))]);
    it2.update(c2);
    expect(it2.hovered).toBeNull();
  });

  it('disabled interactable is ignored', () => {
    const { scene, camera, box, item, used } = setup();
    let on = false;
    const thing = item('thing', box(-1.5), () => on);
    const it = new Interact();
    it.setTargets(scene, [thing]);
    it.update(camera);
    expect(it.hovered).toBeNull();
    expect(it.use()).toBe(false);
    on = true;
    it.update(camera);
    expect(it.hovered).toBe(thing);
    expect(it.use()).toBe(true);
    expect(used).toEqual(['thing']);
  });

  it('disabled interactable in front of an enabled one: hovered is null', () => {
    const { scene, camera, box, item } = setup();
    const front = item('front', box(-1.0), () => false);
    const back = item('back', box(-2.0));
    const it = new Interact();
    it.setTargets(scene, [back, front]);
    it.update(camera);
    expect(it.hovered).toBeNull();
    expect(it.use()).toBe(false);
  });

  it('ordinary geometry in front hides an interactable; hidden objects do not', () => {
    const { scene, camera, box, item } = setup();
    const target = item('target', box(-2));
    const wall = box(-1, 1);
    const it = new Interact();
    it.setTargets(scene, [target]);
    it.update(camera);
    expect(it.hovered).toBeNull();
    wall.visible = false;
    it.update(camera);
    expect(it.hovered).toBe(target);
  });

  it('a hit on a child mesh selects the interactable that owns it', () => {
    const { scene, camera, item } = setup();
    const group = new THREE.Group();
    group.position.z = -1.5;
    const part = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial());
    group.add(part);
    scene.add(group);
    const owner = item('group', group);
    const it = new Interact();
    it.setTargets(scene, [owner]);
    it.update(camera);
    expect(it.hovered).toBe(owner);
    it.setTargets(null, []);
    it.update(camera);
    expect(it.hovered).toBeNull();
  });

  it('the ray ignores objects on the no-outline / no-ray layer (fog faces, fog volumes)', () => {
    const { scene, camera, box, item } = setup();
    const target = item('target', box(-2));
    const fog = new THREE.Group();
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial());
    plane.position.z = -1;
    fog.add(plane);
    scene.add(fog);
    const it = new Interact();
    it.setTargets(scene, [target]);
    it.update(camera);
    expect(it.hovered).toBeNull(); // an ordinary plane blocks
    markNoOutlineNoRay(fog);
    expect(plane.layers.isEnabled(LAYER_NO_OUTLINE_NO_RAY)).toBe(true);
    expect(plane.layers.isEnabled(0)).toBe(false);
    it.update(camera);
    expect(it.hovered).toBe(target);
  });
});
