import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';
import { createSarangchae, SARANGCHAE } from '../../src/game/locations/sarangchae';
import { resolveMove } from '../../src/game/engine/colliders';
import { FirstPerson, FP } from '../../src/game/engine/FirstPerson';
import { POSES } from '../../src/game/figures/poses';

/** Unit vector the view looks along at `yaw` (yaw 0 looks down −Z). */
const forward = (yaw: number) => new THREE.Vector2(-Math.sin(yaw), -Math.cos(yaw));

function built() {
  const loc = createSarangchae();
  const scene = new THREE.Scene();
  loc.build(scene);
  scene.updateMatrixWorld(true);
  return { loc, scene };
}

const worldPos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

describe('createSarangchae', () => {
  let fp: FirstPerson | null = null;
  afterEach(() => {
    fp?.dispose();
    fp = null;
  });

  it('spawn is in yard facing the hall', () => {
    const { loc } = built();
    const { pos, yaw } = loc.spawn;
    expect(loc.floorAt!(pos.x, pos.z)).toBe(0);
    // In the yard: in front of the hall's front edge, inside the yard walls, near the gate.
    expect(pos.z).toBeGreaterThan(SARANGCHAE.hall.frontZ + 5);
    expect(pos.z).toBeLessThan(SARANGCHAE.yard.gateZ);
    // Facing the hall: the table is straight ahead.
    const toTable = new THREE.Vector2(SARANGCHAE.table.x - pos.x, SARANGCHAE.table.z - pos.z).normalize();
    expect(forward(yaw).dot(toTable)).toBeGreaterThan(0.98);
    // The gate is behind.
    const toGate = new THREE.Vector2(0 - pos.x, SARANGCHAE.yard.gateZ - pos.z).normalize();
    expect(forward(yaw).dot(toGate)).toBeLessThan(-0.9);
  });

  it('floor: yard 0, 섬돌 between, 대청 raised about 0.45 m', () => {
    const { loc } = built();
    const f = loc.floorAt!;
    const { hall, step } = SARANGCHAE;
    expect(f(0, 4)).toBe(0);
    expect(hall.floorY).toBeCloseTo(0.45, 2);
    expect(f(0, hall.frontZ - 1)).toBeCloseTo(hall.floorY);
    expect(f(2.5, hall.frontZ - 3)).toBeCloseTo(hall.floorY);
    const s = f(0, hall.frontZ + step.depth / 2);
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(hall.floorY);
    // Each rise is climbable.
    expect(s).toBeLessThanOrEqual(FP.maxStepUp);
    expect(hall.floorY - s).toBeLessThanOrEqual(FP.maxStepUp);
  });

  it('seat is in front of tea table', () => {
    const { loc } = built();
    const { seat, jeong, letterAnchor } = loc;
    const table = SARANGCHAE.table;
    // On the 대청 floor, between the open front and the table, facing the table.
    expect(seat.pos.y).toBeCloseTo(loc.floorAt!(seat.pos.x, seat.pos.z));
    expect(seat.pos.y).toBeCloseTo(SARANGCHAE.hall.floorY);
    expect(seat.pos.z).toBeGreaterThan(table.z + table.depth / 2);
    expect(seat.pos.z - (table.z + table.depth / 2)).toBeLessThan(0.85);
    const toTable = new THREE.Vector2(table.x - seat.pos.x, table.z - seat.pos.z).normalize();
    expect(forward(seat.yaw).dot(toTable)).toBeGreaterThan(0.98);
    // 정언각 sits across the table, on the 대청 floor, facing the seat.
    const j = worldPos(jeong.root);
    expect(j.z).toBeLessThan(table.z - table.depth / 2);
    expect(Math.abs(j.x - seat.pos.x)).toBeLessThan(0.2);
    expect(j.y).toBeGreaterThanOrEqual(SARANGCHAE.hall.floorY - 1e-6);
    const facing = new THREE.Vector3(0, 0, 1).applyQuaternion(jeong.root.getWorldQuaternion(new THREE.Quaternion()));
    expect(facing.z).toBeGreaterThan(0.98);
    // The letter lies on the table top, between the two.
    const a = worldPos(letterAnchor);
    expect(a.z).toBeLessThan(seat.pos.z);
    expect(a.z).toBeGreaterThan(j.z);
    expect(a.y).toBeCloseTo(SARANGCHAE.hall.floorY + table.height, 2);
  });

  it('colliders block walking into the hall pillars', () => {
    const { loc } = built();
    const r = FP.bodyRadius;
    for (const p of SARANGCHAE.hall.frontPillarsX) {
      // From inside the hall, walking out toward the yard straight into a front pillar.
      const out = resolveMove({ x: p, z: SARANGCHAE.hall.frontZ - 1.5 }, { x: p, z: SARANGCHAE.hall.frontZ + 2 }, r, loc.colliders);
      expect(out.z).toBeLessThan(SARANGCHAE.hall.pillarZ - SARANGCHAE.hall.pillarR - r + 0.01);
    }
    // From the yard, the hall is reached only over the 섬돌: beside it the front edge is a wall.
    const beside = resolveMove({ x: 2.4, z: 3 }, { x: 2.4, z: -2 }, r, loc.colliders);
    expect(beside.z).toBeGreaterThan(SARANGCHAE.hall.frontZ);
  });

  it('walking straight from the spawn climbs the 섬돌 onto the 대청 and stops at the table', () => {
    const { loc } = built();
    fp = new FirstPerson(new THREE.PerspectiveCamera());
    fp.colliders = loc.colliders;
    fp.floorAt = (x, z) => loc.floorAt!(x, z);
    fp.place(loc.spawn.pos, loc.spawn.yaw);
    const el = document.createElement('div');
    document.body.append(el);
    fp.attach(el);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w' }));
    for (let i = 0; i < 300; i++) fp.update(0.05);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w' }));
    for (let i = 0; i < 20; i++) fp.update(0.05);
    expect(fp.pos.y).toBeCloseTo(SARANGCHAE.hall.floorY, 3);
    // Stopped by the table, past the seat cushion.
    expect(fp.pos.z).toBeGreaterThan(SARANGCHAE.table.z + SARANGCHAE.table.depth / 2);
    expect(fp.pos.z).toBeLessThan(loc.seat.pos.z + 0.2);
    el.remove();
  });

  it('exitGate disabled by default; the cushion can be used', () => {
    const { loc } = built();
    expect(loc.exitGate.enabled()).toBe(false);
    expect(loc.exitGate.label).toBe('나가기');
    loc.setExitEnabled(true);
    expect(loc.exitGate.enabled()).toBe(true);
    const cushion = loc.interactables.find((i) => i.id === 'cushion')!;
    expect(cushion.label).toBe('앉기');
    expect(cushion.enabled()).toBe(true);
    expect(loc.interactables).toContain(loc.exitGate);
    // Interactable objects are in the built scene.
    for (const i of loc.interactables) {
      let n: THREE.Object3D | null = i.object;
      while (n?.parent) n = n.parent;
      expect(n).toBeInstanceOf(THREE.Scene);
    }
  });

  it('use handlers given to createSarangchae are called', () => {
    const used: string[] = [];
    const loc = createSarangchae({ onSit: () => used.push('sit'), onExit: () => used.push('exit') });
    loc.build(new THREE.Scene());
    loc.interactables.find((i) => i.id === 'cushion')!.onUse();
    loc.exitGate.onUse();
    expect(used).toEqual(['sit', 'exit']);
  });

  it('props: 문갑 with a hinged door, 등잔, two cups and a teapot; pouring brings the pot over a cup', () => {
    const { loc, scene } = built();
    expect(loc.mungap.name).toBe('mungap');
    expect(loc.mungapDoor.parent).not.toBeNull();
    let inMungap = false;
    for (let n: THREE.Object3D | null = loc.mungapDoor; n; n = n.parent) if (n === loc.mungap) inMungap = true;
    expect(inMungap).toBe(true);
    expect(loc.lamp.name).toBe('lamp');
    expect(loc.cups).toHaveLength(2);
    // 문갑 at the back of the hall, 등잔 beside the table.
    expect(worldPos(loc.mungap).z).toBeLessThan(worldPos(loc.jeong.root).z);
    expect(Math.abs(worldPos(loc.lamp).z - SARANGCHAE.table.z)).toBeLessThan(0.6);

    loc.setJeongPose('pouringTea');
    scene.updateMatrixWorld(true);
    const spout = worldPos(loc.teapot.getObjectByName('spoutTip')!);
    const cup = worldPos(loc.cups[0]);
    expect(Math.hypot(spout.x - cup.x, spout.z - cup.z)).toBeLessThan(0.06);
    expect(spout.y).toBeGreaterThan(cup.y);
    expect(spout.y - cup.y).toBeLessThan(0.2);
    expect(loc.jeong.joints.spine.rotation.x).toBeCloseTo((POSES.pouringTea.spine![0] * Math.PI) / 180);

    loc.setJeongPose('seatedTea');
    scene.updateMatrixWorld(true);
    // Back on the table.
    expect(worldPos(loc.teapot).y).toBeCloseTo(SARANGCHAE.hall.floorY + SARANGCHAE.table.height, 2);
  });

  it('dispose frees the figure', () => {
    const { loc } = built();
    let freed = 0;
    loc.jeong.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.addEventListener('dispose', () => freed++);
    });
    loc.dispose!();
    expect(freed).toBeGreaterThan(10);
  });

  it('static shadows: an update is asked for after a pose change or a 문갑 door move, once each', () => {
    const { loc } = built();
    expect(loc.shadows).toBe('static');
    expect(SARANGCHAE.shadowMapSize).toBe(1024);
    loc.takeShadowUpdate!();
    expect(loc.takeShadowUpdate!()).toBe(false);
    loc.setJeongPose('pouringTea');
    expect(loc.takeShadowUpdate!()).toBe(true);
    expect(loc.takeShadowUpdate!()).toBe(false);
    loc.setMungapOpen(1);
    expect(loc.mungapDoor.rotation.y).toBeGreaterThan(1.5);
    expect(loc.takeShadowUpdate!()).toBe(true);
    expect(loc.takeShadowUpdate!()).toBe(false);
    // Turning the door directly (an animation) is noticed too.
    loc.mungapDoor.rotation.y = 0.4;
    expect(loc.takeShadowUpdate!()).toBe(true);
    expect(loc.takeShadowUpdate!()).toBe(false);
  });
});
