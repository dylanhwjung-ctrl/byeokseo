import { describe, it, expect, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import { resolveMove, type Box2 } from '../../src/game/engine/colliders';
import { clampLook, FirstPerson, FP, isTypingTarget, readInput } from '../../src/game/engine/FirstPerson';

const DEG = Math.PI / 180;

describe('resolveMove', () => {
  // A wall whose near face is the line z = -1 (the room is at z > -1).
  const wall: Box2 = { minX: -10, maxX: 10, minZ: -3, maxZ: -1 };

  it('slides along a wall', () => {
    // Walking diagonally into the wall: the part along the wall (x) survives, the part into it stops.
    const out = resolveMove({ x: 0, z: 0 }, { x: 0.5, z: -1.2 }, 0.25, [wall]);
    expect(out.x).toBeCloseTo(0.5);
    expect(out.z).toBeCloseTo(-0.75);
    // Already touching the wall: pushing into it keeps only the parallel part.
    const along = resolveMove(out, { x: out.x + 0.3, z: out.z - 0.3 }, 0.25, [wall]);
    expect(along.x).toBeCloseTo(0.8);
    expect(along.z).toBeCloseTo(-0.75);
  });

  it('cannot pass through box', () => {
    const thin: Box2 = { minX: 1, maxX: 1.1, minZ: -1, maxZ: 1 };
    // Even a step much longer than the box is thick stops at the box.
    expect(resolveMove({ x: 0, z: 0 }, { x: 5, z: 0 }, 0.25, [thin])).toEqual({ x: 0.75, z: 0 });
    expect(resolveMove({ x: 3, z: 0.2 }, { x: -3, z: 0.2 }, 0.25, [thin]).x).toBeCloseTo(1.35);
  });

  it('moves freely past boxes that are not in the way, and lets a body inside a box walk out', () => {
    const box: Box2 = { minX: 1, maxX: 2, minZ: 1, maxZ: 2 };
    expect(resolveMove({ x: 0, z: 0 }, { x: 0.3, z: -0.4 }, 0.25, [box])).toEqual({ x: 0.3, z: -0.4 });
    expect(resolveMove({ x: 1.5, z: 1.5 }, { x: 0.5, z: 1.5 }, 0.25, [box])).toEqual({ x: 0.5, z: 1.5 });
  });
});

describe('clampLook', () => {
  it('clampLook seated limits', () => {
    const seat = 0.5;
    expect(clampLook(seat + 100 * DEG, 50 * DEG, 'seated', seat)).toEqual({ yaw: seat + 70 * DEG, pitch: 35 * DEG });
    const low = clampLook(seat - 100 * DEG, -50 * DEG, 'seated', seat);
    expect(low.yaw).toBeCloseTo(seat - 70 * DEG);
    expect(low.pitch).toBeCloseTo(-35 * DEG);
    const inside = clampLook(seat + 30 * DEG, 10 * DEG, 'seated', seat);
    expect(inside.yaw).toBeCloseTo(seat + 30 * DEG);
    expect(inside.pitch).toBeCloseTo(10 * DEG);
    // A full turn away is the same direction: measured relative to the seat, wrapped.
    expect(clampLook(seat + 2 * Math.PI + 20 * DEG, 0, 'seated', seat).yaw).toBeCloseTo(seat + 20 * DEG);
  });

  it('walk mode clamps pitch only (±85°)', () => {
    expect(clampLook(5, 1.0, 'walk', 0)).toEqual({ yaw: 5, pitch: 1.0 });
    expect(clampLook(-7, 2, 'walk', 0)).toEqual({ yaw: -7, pitch: 85 * DEG });
    expect(clampLook(0, -2, 'walk', 0).pitch).toBeCloseTo(-85 * DEG);
  });
});

describe('key handling', () => {
  it('maps WASD and arrows by physical key (works under a Korean IME)', () => {
    expect(readInput(new Set(['KeyW', 'KeyD']))).toEqual({ forward: 1, right: 1, turn: 0, tilt: 0 });
    expect(readInput(new Set(['KeyS', 'KeyA', 'KeyW']))).toEqual({ forward: 0, right: -1, turn: 0, tilt: 0 });
    expect(readInput(new Set(['ArrowLeft', 'ArrowDown']))).toEqual({ forward: 0, right: 0, turn: 1, tilt: -1 });
  });

  it('typing targets are recognised', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true);
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true);
    expect(isTypingTarget(document.createElement('select'))).toBe(true);
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const inner = document.createElement('span');
    editable.append(inner);
    expect(isTypingTarget(inner)).toBe(true);
    expect(isTypingTarget(document.createElement('div'))).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('FirstPerson', () => {
  let fp: FirstPerson | null = null;
  afterEach(() => {
    fp?.dispose();
    fp = null;
    document.body.innerHTML = '';
  });

  const make = () => {
    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 60);
    const el = document.createElement('div');
    document.body.append(el);
    fp = new FirstPerson(camera);
    fp.attach(el);
    fp.place({ x: 0, y: 0, z: 0 }, 0);
    return { fp, camera, el };
  };
  const key = (type: 'keydown' | 'keyup', code: string, target: EventTarget = window) =>
    target.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  const run = (f: FirstPerson, seconds: number, step = 0.05) => {
    for (let t = 0; t < seconds - 1e-9; t += step) f.update(step);
  };

  it('arrow keys look without pointer lock', () => {
    const { fp, camera } = make();
    expect(fp.locked).toBe(false);
    key('keydown', 'ArrowLeft');
    run(fp, 0.5);
    expect(fp.yaw).toBeCloseTo(45 * DEG, 5); // 90°/s
    key('keyup', 'ArrowLeft');
    run(fp, 0.5);
    expect(fp.yaw).toBeCloseTo(45 * DEG, 5);
    key('keydown', 'ArrowUp');
    run(fp, 0.2);
    expect(fp.pitch).toBeCloseTo(18 * DEG, 5);
    expect(camera.rotation.y).toBeCloseTo(fp.yaw);
    expect(camera.rotation.x).toBeCloseTo(fp.pitch);
  });

  it('walks at 1.4 m/s with W, eye at 1.55 m, and ignores keys typed into inputs', () => {
    const { fp, camera } = make();
    key('keydown', 'KeyW');
    run(fp, 1);
    key('keyup', 'KeyW');
    expect(fp.pos.z).toBeCloseTo(-1.4, 5); // yaw 0 looks down -Z
    expect(fp.pos.x).toBeCloseTo(0, 5);
    expect(camera.position.y).toBeCloseTo(1.55);

    const input = document.createElement('input');
    document.body.append(input);
    key('keydown', 'KeyW', input);
    run(fp, 1);
    expect(fp.pos.z).toBeCloseTo(-1.4, 5);
  });

  it('collides with the colliders it is given', () => {
    const { fp } = make();
    fp.colliders = [{ minX: -5, maxX: 5, minZ: -3, maxZ: -1 }];
    key('keydown', 'KeyW');
    run(fp, 2);
    expect(fp.pos.z).toBeCloseTo(-1 + FP.bodyRadius, 5);
  });

  it('seated: eye at 0.95 m, WASD does nothing, look clamped; stand keeps x/z', () => {
    const { fp, camera } = make();
    fp.sit({ x: 2, y: 0, z: 3 }, 1.0);
    expect(fp.mode).toBe('seated');
    expect(camera.position.x).toBeCloseTo(2);
    expect(camera.position.y).toBeCloseTo(0.95);
    expect(camera.position.z).toBeCloseTo(3);
    expect(fp.yaw).toBeCloseTo(1.0);
    key('keydown', 'KeyW');
    key('keydown', 'ArrowLeft');
    run(fp, 2);
    key('keyup', 'KeyW');
    key('keyup', 'ArrowLeft');
    expect(fp.pos.x).toBeCloseTo(2);
    expect(fp.pos.z).toBeCloseTo(3);
    expect(fp.yaw).toBeCloseTo(1.0 + 70 * DEG);
    fp.stand();
    fp.update(0.016);
    expect(fp.mode).toBe('walk');
    expect(camera.position.y).toBeCloseTo(1.55);
    expect(camera.position.x).toBeCloseTo(2);
    expect(camera.position.z).toBeCloseTo(3);
  });

  it('lookToward eases the view without moving, respects the seat clamp, and input cancels it', () => {
    const { fp, camera } = make();
    // Target straight to the left at eye height.
    fp.lookToward({ x: -5, y: 1.55, z: 0 }, 1);
    run(fp, 0.5);
    expect(fp.yaw).toBeGreaterThan(0);
    expect(fp.yaw).toBeLessThan(90 * DEG);
    run(fp, 0.6);
    expect(fp.yaw).toBeCloseTo(90 * DEG, 5);
    expect(fp.pitch).toBeCloseTo(0, 5);
    expect(camera.position.x).toBeCloseTo(0);
    expect(camera.position.z).toBeCloseTo(0);

    // Seated facing -Z: a target behind-left is clamped to +70°, a low target to -35°.
    fp.sit({ x: 0, y: 0, z: 0 }, 0);
    fp.lookToward({ x: -1, y: -10, z: 1 }, 0.3);
    run(fp, 0.5);
    expect(fp.yaw).toBeCloseTo(70 * DEG, 5);
    expect(fp.pitch).toBeCloseTo(-35 * DEG, 5);

    // Input during the ease cancels it.
    fp.lookToward({ x: 5, y: 0.95, z: -1 }, 1);
    run(fp, 0.2);
    key('keydown', 'ArrowUp');
    fp.update(0.05);
    key('keyup', 'ArrowUp');
    expect(fp.easing).toBe(false);
    const frozen = fp.yaw;
    run(fp, 1);
    expect(fp.yaw).toBeCloseTo(frozen, 6);
  });

  it('snapshot / restore round-trips', () => {
    const { fp, camera } = make();
    fp.sit({ x: 1, y: 0, z: -2 }, 0.3);
    fp.restore({ ...fp.snapshot(), pitch: -0.2 });
    const snap = fp.snapshot();
    fp.stand();
    fp.place({ x: 9, y: 0, z: 9 }, 2);
    fp.restore(snap);
    expect(fp.snapshot()).toEqual(snap);
    expect(camera.position.y).toBeCloseTo(0.95);
    expect(camera.rotation.x).toBeCloseTo(-0.2);
  });

  it('floorAt: the eye follows the floor smoothly up and down a 0.45 m step', () => {
    const { fp, camera } = make();
    fp.floorAt = (_x, z) => (z < -1 ? 0.45 : 0);
    key('keydown', 'KeyW');
    let prev = camera.position.y;
    let maxJump = 0;
    for (let i = 0; i < 40; i++) {
      fp.update(0.05);
      maxJump = Math.max(maxJump, Math.abs(camera.position.y - prev));
      prev = camera.position.y;
    }
    key('keyup', 'KeyW');
    expect(fp.pos.z).toBeLessThan(-1.5);
    run(fp, 1);
    expect(fp.pos.y).toBeCloseTo(0.45, 3);
    expect(camera.position.y).toBeCloseTo(0.45 + FP.eyeHeight, 3);
    // Smooth: never the whole step in one frame.
    expect(maxJump).toBeLessThan(0.25);
    expect(maxJump).toBeGreaterThan(0);

    // And back down.
    key('keydown', 'KeyS');
    run(fp, 2);
    key('keyup', 'KeyS');
    run(fp, 1);
    expect(fp.pos.y).toBeCloseTo(0, 3);
    expect(camera.position.y).toBeCloseTo(FP.eyeHeight, 3);
  });

  it('floorAt: a rise higher than the max step blocks walking (and slides along it)', () => {
    const { fp } = make();
    expect(FP.maxStepUp).toBe(0.5);
    fp.floorAt = (_x, z) => (z < -1 ? 0.8 : 0);
    key('keydown', 'KeyW');
    run(fp, 2);
    key('keyup', 'KeyW');
    expect(fp.pos.z).toBeGreaterThanOrEqual(-1);
    expect(fp.pos.y).toBeCloseTo(0, 5);
    // Diagonal into the ledge keeps the sideways part.
    key('keydown', 'KeyW');
    key('keydown', 'KeyD');
    run(fp, 1);
    key('keyup', 'KeyW');
    key('keyup', 'KeyD');
    expect(fp.pos.x).toBeGreaterThan(0.5);
    expect(fp.pos.z).toBeGreaterThanOrEqual(-1);
  });

  it('floorAt: place and sit take the floor height there; seated eye is relative to it', () => {
    const { fp, camera } = make();
    fp.floorAt = (_x, z) => (z < 0 ? 0.45 : 0);
    fp.sit({ x: 0, y: 0, z: -2 }, 0);
    expect(fp.pos.y).toBeCloseTo(0.45);
    expect(camera.position.y).toBeCloseTo(0.45 + FP.seatEyeHeight);
    fp.stand();
    expect(camera.position.y).toBeCloseTo(0.45 + FP.eyeHeight);
    fp.place({ x: 0, y: 0, z: 3 }, 0);
    expect(fp.pos.y).toBeCloseTo(0);
    // Without floorAt, the given y is kept (flat floor at that height).
    fp.floorAt = null;
    fp.place({ x: 0, y: 1.2, z: 3 }, 0);
    expect(camera.position.y).toBeCloseTo(1.2 + FP.eyeHeight);
  });

  it('handled keys call preventDefault (not in typing targets, not with modifiers, not while disabled)', () => {
    make();
    const press = (code: string, target: EventTarget = window, init: KeyboardEventInit = {}) => {
      const ev = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true, ...init });
      target.dispatchEvent(ev);
      target.dispatchEvent(new KeyboardEvent('keyup', { code, key: code, bubbles: true }));
      return ev.defaultPrevented;
    };
    expect(press('ArrowLeft')).toBe(true);
    expect(press('ArrowDown', document.body)).toBe(true);
    expect(press('KeyW')).toBe(true);
    expect(press('KeyQ')).toBe(false);
    const input = document.createElement('input');
    document.body.append(input);
    expect(press('ArrowLeft', input)).toBe(false);
    expect(press('ArrowLeft', window, { ctrlKey: true })).toBe(false);
    fp!.setInputEnabled(false);
    expect(press('ArrowLeft')).toBe(false);
  });

  it('restore applies the look clamp immediately', () => {
    const { fp, camera } = make();
    fp.restore({ mode: 'seated', pos: { x: 0, y: 0, z: 0 }, yaw: 2.5, pitch: 1.2, seatYaw: 0 });
    expect(fp.yaw).toBeCloseTo(70 * DEG);
    expect(fp.pitch).toBeCloseTo(35 * DEG);
    expect(camera.rotation.y).toBeCloseTo(70 * DEG);
    expect(camera.rotation.x).toBeCloseTo(35 * DEG);
  });

  it('ignores input while input is disabled (inspect mode)', () => {
    const { fp } = make();
    fp.setInputEnabled(false);
    key('keydown', 'KeyW');
    key('keydown', 'ArrowLeft');
    run(fp, 1);
    expect(fp.pos.z).toBeCloseTo(0);
    expect(fp.yaw).toBeCloseTo(0);
    fp.setInputEnabled(true);
    // Keys held while disabled are forgotten: a fresh press is needed.
    run(fp, 1);
    expect(fp.yaw).toBeCloseTo(0);
  });

  it('lock() asks for no pointer lock while input is off, or after the world failed (frozen)', () => {
    const { fp, el } = make();
    const req = vi.fn();
    (el as unknown as { requestPointerLock: () => void }).requestPointerLock = req;
    fp.setInputEnabled(false);
    fp.lock();
    expect(req).not.toHaveBeenCalled();
    fp.setInputEnabled(true);
    fp.lock();
    expect(req).toHaveBeenCalledTimes(1);
    // The world failed: no lock under the fatal notice, and input cannot come back on.
    fp.freeze();
    expect(fp.inputOn).toBe(false);
    fp.setInputEnabled(true);
    expect(fp.inputOn).toBe(false);
    fp.lock();
    expect(req).toHaveBeenCalledTimes(1);
  });
});
