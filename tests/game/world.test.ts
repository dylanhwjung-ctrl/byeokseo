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

  it('a fatal error stops input (pointer released, no crosshair); a late onFatal still hears it', () => {
    const world = new World();
    const { loc } = makeLocation('a', 'present', []);
    world.setLocation(loc);
    const unlock = vi.spyOn(world.fp, 'unlock');
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const early: Error[] = [];
    world.onFatal((e) => early.push(e));
    const lost = new Error('WebGL context lost');
    (world as unknown as { fatal(e: Error): void }).fatal(lost);
    expect(early).toEqual([lost]);
    expect(world.failed).toBe(true);
    expect(world.inputMode).toBe('inspect');
    expect(world.fp.inputOn).toBe(false);
    expect(unlock).toHaveBeenCalled();
    // Subscribed after the fact (e.g. wired after a failed mount): called at once, once.
    const late: Error[] = [];
    world.onFatal((e) => late.push(e));
    expect(late).toEqual([lost]);
    (world as unknown as { fatal(e: Error): void }).fatal(new Error('again'));
    expect(early).toHaveLength(1);
    expect(late).toHaveLength(1);
    // Input stays off.
    world.setInputMode('fp');
    expect(world.fp.inputOn).toBe(false);
    // And nothing (a moment opening, a late click) can grab the pointer under the notice.
    const el = document.createElement('div');
    const req = vi.fn();
    (el as unknown as { requestPointerLock: () => void }).requestPointerLock = req;
    world.fp.attach(el);
    world.fp.lock();
    expect(req).not.toHaveBeenCalled();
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

  it('after a fatal error, using does nothing (no repeated onUse side effects)', () => {
    const world = new World();
    const { loc } = makeLocation('a', 'present', []);
    let uses = 0;
    loc.interactables[0].onUse = () => {
      uses++;
      throw new Error('boom');
    };
    world.setLocation(loc);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    world.interact.hovered = loc.interactables[0];
    expect(world.useHovered()).toBe(false);
    expect(world.useHovered()).toBe(false);
    expect(uses).toBe(1);
    err.mockRestore();
    world.dispose();
  });

  it('shadow maps: off by default, automatic for shadows: true, on demand for static', () => {
    const world = new World();
    const sm = { enabled: false, autoUpdate: true, needsUpdate: false };
    const plain = makeLocation('a', 'present', []).loc;
    world.setLocation(plain);
    world.syncShadowMap(sm);
    expect(sm.enabled).toBe(false);

    const live = makeLocation('b', 'present', []).loc;
    live.shadows = true;
    world.setLocation(live);
    world.syncShadowMap(sm);
    expect(sm).toMatchObject({ enabled: true, autoUpdate: true });

    let dirty = false;
    const still = makeLocation('c', 'present', []).loc;
    still.shadows = 'static';
    still.takeShadowUpdate = () => {
      const d = dirty;
      dirty = false;
      return d;
    };
    world.setLocation(still);
    world.syncShadowMap(sm);
    // Rendered once for the new location...
    expect(sm).toEqual({ enabled: true, autoUpdate: false, needsUpdate: true });
    sm.needsUpdate = false; // (the renderer clears it after drawing the map)
    world.syncShadowMap(sm);
    expect(sm.needsUpdate).toBe(false);
    // ...then only when the location says something moved, or when asked.
    dirty = true;
    world.syncShadowMap(sm);
    expect(sm.needsUpdate).toBe(true);
    sm.needsUpdate = false;
    world.syncShadowMap(sm);
    expect(sm.needsUpdate).toBe(false);
    world.requestShadowUpdate();
    world.syncShadowMap(sm);
    expect(sm.needsUpdate).toBe(true);
    world.dispose();
  });
});

describe('World canvas click handler', () => {
  const click = (w: World) => (w as unknown as { onClick(): void }).onClick();

  it('a click that uses nothing calls the click handler; returning false leaves the pointer free', () => {
    const world = new World();
    const lock = vi.spyOn(world.fp, 'lock');
    const handler = vi.fn(() => false);
    world.setClickHandler(handler);
    click(world);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(lock).not.toHaveBeenCalled();
    handler.mockReturnValue(true as never);
    click(world);
    expect(lock).toHaveBeenCalledTimes(1);
  });

  it('a click that uses the hovered interactable does not call the handler', () => {
    const world = new World();
    const used = vi.fn();
    const target = { id: 't', object: new THREE.Object3D(), label: 't', onUse: used, enabled: () => true };
    world.interact.hovered = target;
    const handler = vi.fn();
    world.setClickHandler(handler);
    click(world);
    expect(used).toHaveBeenCalledTimes(1);
    expect(handler).not.toHaveBeenCalled();
  });

  it('an exception in the handler is reported like a frame error', () => {
    const world = new World();
    const onFatal = vi.fn();
    world.onFatal(onFatal);
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    world.setClickHandler(() => {
      throw new Error('boom');
    });
    click(world);
    expect(onFatal).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});

describe('World.setLayer', () => {
  it('draws with another layer for a while; null goes back to the location layer', () => {
    const world = new World();
    const log: string[] = [];
    world.setLocation(makeLocation('a', 'present', log).loc);
    world.setLayer('evidence');
    expect(world.layer).toBe('evidence');
    world.setLayer(null);
    expect(world.layer).toBe('present');
    world.setLayer('testimony');
    world.setLocation(makeLocation('b', 'evidence', log).loc);
    expect(world.layer).toBe('evidence');
    expect(world.canvas).toBeNull(); // not mounted
    world.dispose();
  });
});

describe('World.pushLocation / popLocation', () => {
  it('pushes a moment over the present without disposing it, and pops back to it exactly', () => {
    const world = new World();
    const log: string[] = [];
    const present = makeLocation('present', 'present', log);
    present.loc.shadows = 'static';
    present.loc.fogTarget = 1;
    world.setLocation(present.loc);
    world.fp.sit({ x: 0.5, y: 0, z: -1 }, 0.3);
    world.fp.pitch = -0.2;
    const fog = world.scene.fog;
    const before = world.fp.snapshot();
    const group = present.mesh.parent!;

    const moment = makeLocation('moment', 'evidence', log);
    moment.loc.fogTarget = 0.5;
    world.pushLocation(moment.loc);
    expect(world.location).toBe(moment.loc);
    expect(world.locationDepth).toBe(1);
    expect(world.layer).toBe('evidence');
    expect(world.scene.children).not.toContain(group);
    expect(world.scene.children).toContain(moment.mesh.parent);
    expect(world.fp.mode).toBe('walk');
    expect(world.fp.snapshot().pos).toEqual({ x: 1, y: 0, z: 2 });
    expect(world.fogTarget).toBe(0.5);
    expect(log).toEqual([]); // nothing of the present was disposed

    world.popLocation();
    expect(log.sort()).toEqual(['moment:dispose', 'moment:geometry', 'moment:material', 'moment:texture']);
    expect(world.location).toBe(present.loc);
    expect(world.locationDepth).toBe(0);
    expect(world.layer).toBe('present');
    expect(world.scene.children).toContain(group);
    expect(world.scene.children).not.toContain(moment.mesh.parent);
    expect(world.scene.fog).toBe(fog);
    expect(world.fp.snapshot()).toEqual(before);
    expect(world.fp.colliders).toBe(present.loc.colliders);
    expect(world.fogTarget).toBe(1);
    // The static shadow map is drawn again for the present.
    const sm = { enabled: false, autoUpdate: true, needsUpdate: false };
    world.syncShadowMap(sm);
    expect(sm).toEqual({ enabled: true, autoUpdate: false, needsUpdate: true });
    // The present's interactables are pickable again.
    expect((world.interact as unknown as { targets: unknown[] }).targets).toBe(present.loc.interactables);
    world.dispose();
    expect(log).toContain('present:geometry');
  });

  it('pop restores a given snapshot instead; pop without push throws; dispose frees pushed-over locations', () => {
    const world = new World();
    const log: string[] = [];
    const present = makeLocation('present', 'present', log);
    world.setLocation(present.loc);
    expect(() => world.popLocation()).toThrow();
    world.pushLocation(makeLocation('m', 'testimony', log).loc);
    world.popLocation({ mode: 'seated', pos: { x: 3, y: 0, z: 4 }, yaw: 0, pitch: 0, seatYaw: 0 });
    expect(world.fp.mode).toBe('seated');
    expect(world.fp.pos.x).toBe(3);
    world.pushLocation(makeLocation('m2', 'testimony', log).loc);
    world.dispose();
    expect(log).toContain('present:geometry');
    expect(log).toContain('present:dispose');
    expect(log).toContain('m2:geometry');
  });

  it('setLocation while a moment is pushed is refused (the present would be lost)', () => {
    const world = new World();
    world.setLocation(makeLocation('a', 'present', []).loc);
    world.pushLocation(makeLocation('b', 'evidence', []).loc);
    expect(() => world.setLocation(makeLocation('c', 'present', []).loc)).toThrow();
    world.dispose();
  });
});
