import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { World, type Location } from '../../src/game/engine/World';
import type { Layer } from '../../src/game/engine/OneBitPass';

function makeLocation(id: string, layer: Layer, log: string[]) {
  const texture = new THREE.Texture();
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial({ map: texture });
  geometry.addEventListener('dispose', () => log.push(`${id}:geometry`));
  material.addEventListener('dispose', () => log.push(`${id}:material`));
  texture.addEventListener('dispose', () => log.push(`${id}:texture`));
  const mesh = new THREE.Mesh(geometry, material);
  const loc: Location = {
    id,
    layer,
    build(scene) {
      const group = new THREE.Group();
      group.add(mesh);
      scene.add(group);
      scene.fog = new THREE.FogExp2(0xffffff, 0.1);
    },
    colliders: [{ minX: 5, maxX: 6, minZ: 5, maxZ: 6 }],
    spawn: { pos: { x: 1, y: 0, z: 2 }, yaw: 0.5 },
    interactables: [{ id: `${id}-box`, object: mesh, label: 'box', onUse() {}, enabled: () => true }],
    dispose: () => log.push(`${id}:dispose`),
  };
  return { loc, mesh };
}

describe('World.setLocation', () => {
  it('builds the location, applies its layer and spawn, then disposes it when replaced', () => {
    const world = new World();
    const log: string[] = [];
    const a = makeLocation('a', 'evidence', log);
    world.fp.sit({ x: 0, y: 0, z: 0 }, 0);
    world.setLocation(a.loc);
    expect(world.layer).toBe('evidence');
    expect(world.scene.children).toContain(a.mesh.parent);
    expect(world.fp.mode).toBe('walk');
    expect(world.fp.snapshot().pos).toEqual({ x: 1, y: 0, z: 2 });
    expect(world.fp.yaw).toBeCloseTo(0.5);
    expect(world.fp.colliders).toEqual(a.loc.colliders);
    expect(world.location).toBe(a.loc);

    const b = makeLocation('b', 'testimony', log);
    world.setLocation(b.loc);
    expect(log.sort()).toEqual(['a:dispose', 'a:geometry', 'a:material', 'a:texture']);
    expect(world.scene.children).not.toContain(a.mesh.parent);
    expect(world.scene.children).toContain(b.mesh.parent);
    expect(world.layer).toBe('testimony');
    world.dispose();
    expect(log).toContain('b:geometry');
  });

  it('inspect mode stops the controller and clears the hover', () => {
    const world = new World();
    const log: string[] = [];
    world.setLocation(makeLocation('a', 'present', log).loc);
    world.setInputMode('inspect');
    expect(world.inputMode).toBe('inspect');
    expect(world.interact.hovered).toBeNull();
    world.setInputMode('fp');
    expect(world.inputMode).toBe('fp');
    world.dispose();
  });

  it('an exception in onUse is caught and routed to the fatal callbacks (and logged)', () => {
    const world = new World();
    const log: string[] = [];
    const { loc } = makeLocation('a', 'present', log);
    const boom = new Error('boom');
    loc.interactables[0].onUse = () => {
      throw boom;
    };
    world.setLocation(loc);
    const got: Error[] = [];
    world.onFatal((e) => got.push(e));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    world.interact.hovered = loc.interactables[0];
    expect(() => world.useHovered()).not.toThrow();
    expect(got).toEqual([boom]);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    world.dispose();
  });

  it('floorAt: the spawn stands on the location floor, and the controller follows it', () => {
    const world = new World();
    const { loc } = makeLocation('a', 'present', []);
    loc.floorAt = (_x, z) => (z > 1 ? 0.3 : 0);
    world.setLocation(loc);
    expect(world.fp.pos.y).toBeCloseTo(0.3);
    expect(world.fp.floorAt?.(0, 5)).toBeCloseTo(0.3);
    // A location without floorAt is flat at the spawn height.
    world.setLocation(makeLocation('b', 'present', []).loc);
    expect(world.fp.floorAt).toBeNull();
    expect(world.fp.pos.y).toBe(0);
    world.dispose();
  });
});
