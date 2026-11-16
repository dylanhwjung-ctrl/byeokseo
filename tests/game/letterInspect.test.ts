// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { World, WORLD } from '../../src/game/engine/World';
import { createSarangchae } from '../../src/game/locations/sarangchae';
import { INSPECT, LetterInspect, clampTilt, createLetterInspection } from '../../src/game/inspect/LetterInspect';
import { markDef } from '../../src/game/inspect/letterContent';
import { regionCenter, type MarkId } from '../../src/game/inspect/marks';

const DEG = Math.PI / 180;
let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
});

function setup() {
  const world = new World();
  const loc = createSarangchae();
  world.setLocation(loc);
  world.fp.sit(loc.seat.pos, loc.seat.yaw);
  world.fp.lookToward({ x: 0, y: 0.6, z: -2.6 }, 0);
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const li = new LetterInspect(world, { drawInk: false });
  const found: MarkId[] = [];
  const open = () => li.open(host, (id) => found.push(id));
  const key = (code: string, type: 'keydown' | 'keyup' = 'keydown', target: EventTarget = window, key = '') =>
    target.dispatchEvent(new KeyboardEvent(type, { code, key, bubbles: true }));
  const lookAt = (id: MarkId, zoom: number) => {
    const [u, v] = regionCenter(markDef(id));
    li.focus(u, v, zoom);
    li.update(1 / 60);
  };
  cleanups.push(() => {
    if (li.isOpen) li.close();
    world.dispose();
  });
  return { world, loc, host, li, found, open, key, lookAt };
}

const lights = (scene: THREE.Scene) => {
  const out: THREE.Light[] = [];
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) out.push(o as THREE.Light);
  });
  return out;
};

describe('clampTilt', () => {
  it('keeps the paper from going edge-on beyond 75°', () => {
    for (const [y, p] of [[80, 0], [0, -90], [60, 60], [-75, 75], [10, 5]] as const) {
      const [cy, cp] = clampTilt(y * DEG, p * DEG, 75);
      const tilt = Math.acos(Math.cos(cy) * Math.cos(cp)) / DEG;
      expect(tilt).toBeLessThanOrEqual(75 + 1e-6);
      expect(Math.sign(cy)).toBe(Math.sign(y));
      expect(Math.sign(cp)).toBe(Math.sign(p));
    }
    expect(clampTilt(10 * DEG, 5 * DEG, 75)).toEqual([10 * DEG, 5 * DEG]);
  });
});

describe('LetterInspect', () => {
  it('opens in front of a dedicated view and restores the seated view, mode, lights and layer on close', () => {
    const t = setup();
    const before = t.world.fp.snapshot();
    const camPos = t.world.camera.position.clone();
    const camQuat = t.world.camera.quaternion.clone();
    const intensities = lights(t.world.scene).map((l) => l.intensity);

    t.open();
    expect(t.world.inputMode).toBe('inspect');
    expect(t.world.layer).toBe('evidence');
    expect(t.world.scene.getObjectByName('letterPaper')).toBeTruthy();
    expect(t.host.querySelector('.letter-inspect')).toBeTruthy();
    // The location's lights are dimmed so the lamp's raking light dominates.
    const dimmed = lights(t.world.scene).filter((l) => !t.li.owns(l));
    expect(dimmed.length).toBe(intensities.length);
    dimmed.forEach((l, i) => expect(l.intensity).toBeCloseTo(intensities[i]! * INSPECT.dimScene));
    t.li.update(1 / 60);
    // The camera stays at the seated eye and turns to the held sheet (30° down, square to it).
    expect(t.world.camera.position.distanceTo(camPos)).toBeLessThan(1e-9);
    expect(t.world.camera.quaternion.angleTo(camQuat)).toBeGreaterThan(3 * DEG); // from −35° (seat clamp) to −30°
    const paper = t.world.scene.getObjectByName('letterPaper')!.getWorldPosition(new THREE.Vector3());
    expect(paper.distanceTo(camPos)).toBeCloseTo(INSPECT.distance, 5);

    t.li.close();
    expect(t.world.inputMode).toBe('fp');
    expect(t.world.layer).toBe('present');
    expect(t.world.fp.snapshot()).toEqual(before);
    expect(t.world.camera.position.distanceTo(camPos)).toBeLessThan(1e-9);
    expect(t.world.camera.quaternion.angleTo(camQuat)).toBeLessThan(1e-9);
    expect(t.world.camera.fov).toBe(WORLD.fov);
    expect(lights(t.world.scene).map((l) => l.intensity)).toEqual(intensities);
    expect(t.world.scene.getObjectByName('letterPaper')).toBeUndefined();
    expect(t.host.querySelector('.letter-inspect')).toBeNull();
    expect((t.world as unknown as { override: unknown }).override).toBeNull();
  });

  it('a mark is found by looking at it, once', () => {
    const t = setup();
    t.open();
    t.li.update(1 / 60);
    expect(t.found).toEqual([]);
    t.lookAt('K01', 1.7);
    expect(t.found).toEqual([]);
    t.lookAt('K01', 2);
    expect(t.li.view.zoom).toBe(2);
    expect(t.found).toEqual(['K01']);
    t.li.update(1 / 60);
    t.lookAt('K01', 3);
    expect(t.found.filter((id) => id === 'K01')).toEqual(['K01']);
    expect([...t.li.found]).toContain('K01');
  });

  it('the margin and the strike lines seen up close give K05', () => {
    const t = setup();
    t.open();
    t.lookAt('K04', 2.4);
    expect(t.found).toEqual(['K04']);
    t.lookAt('K05', 2.4);
    expect(t.found).toContain('K05');
  });

  it('lowering the lamp (↓) reveals the folds (K08) at 20° and stops at 5°', () => {
    const t = setup();
    t.open();
    expect(t.li.view.lightElevationDeg).toBe(INSPECT.lightDefaultDeg);
    t.key('ArrowDown');
    for (let i = 0; i < 100 && t.li.view.lightElevationDeg > 21; i++) t.li.update(0.02);
    expect(t.li.view.lightElevationDeg).toBeGreaterThan(20);
    expect(t.found).not.toContain('K08');
    for (let i = 0; i < 40; i++) t.li.update(0.1);
    t.key('ArrowDown', 'keyup');
    expect(t.li.view.lightElevationDeg).toBe(5);
    expect(t.found).toEqual(['K08']);
    t.key('ArrowUp');
    for (let i = 0; i < 40; i++) t.li.update(0.1);
    t.key('ArrowUp', 'keyup');
    expect(t.li.view.lightElevationDeg).toBe(80);
    const handle = t.host.querySelector<HTMLElement>('[role="slider"]')!;
    expect(handle.getAttribute('aria-valuenow')).toBe('80');
  });

  it('F flips to the blank back: nothing to find there; Esc does not close', () => {
    const t = setup();
    t.open();
    t.key('KeyF', 'keydown', window, 'f');
    for (let i = 0; i < 20; i++) t.li.update(0.05);
    expect(t.li.view.flipped).toBe(true);
    t.lookAt('K01', 3.5);
    expect(t.found).toEqual([]);
    t.key('Escape', 'keydown', window, 'Escape');
    expect(t.li.isOpen).toBe(true);
    expect(t.host.querySelector('.letter-inspect')).toBeTruthy();
    t.key('KeyF', 'keydown', window, 'f');
    for (let i = 0; i < 20; i++) t.li.update(0.05);
    expect(t.li.view.flipped).toBe(false);
  });

  it('+ / − zoom within 1.0–3.5', () => {
    const t = setup();
    t.open();
    for (let i = 0; i < 30; i++) t.key('Equal', 'keydown', window, '+');
    t.li.update(1 / 60);
    expect(t.li.view.zoom).toBe(3.5);
    for (let i = 0; i < 30; i++) t.key('Minus', 'keydown', window, '-');
    t.li.update(1 / 60);
    expect(t.li.view.zoom).toBe(1);
  });

  it('keys typed into a text field are ignored', () => {
    const t = setup();
    t.open();
    const input = document.createElement('input');
    document.body.append(input);
    t.key('KeyF', 'keydown', input, 'f');
    t.key('ArrowDown', 'keydown', input);
    for (let i = 0; i < 20; i++) t.li.update(0.05);
    expect(t.li.view.flipped).toBe(false);
    expect(t.li.view.lightElevationDeg).toBe(INSPECT.lightDefaultDeg);
  });

  it('dragging rotates the paper, never beyond 75° from facing the view', () => {
    const t = setup();
    t.open();
    const surface = t.host.querySelector<HTMLElement>('.li-surface')!;
    const ev = (type: string, x: number, y: number) =>
      surface.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: 0, buttons: 1, bubbles: true }));
    ev('pointerdown', 100, 100);
    ev('pointermove', 160, 100);
    expect(Math.abs(t.li.pose.yaw)).toBeGreaterThan(0.1);
    ev('pointermove', 3000, 3000);
    ev('pointerup', 3000, 3000);
    const { yaw, pitch } = t.li.pose;
    expect(Math.acos(Math.cos(yaw) * Math.cos(pitch)) / DEG).toBeLessThanOrEqual(75 + 1e-6);
  });
});

describe('createLetterInspection', () => {
  it('reports each trace once and closes cleanly; the notebook is the chapter\'s', () => {
    const t = setup();
    const screen = createLetterInspection(t.world, t.host, { drawInk: false });
    const onFound = vi.fn();
    screen.open(vi.fn(), onFound);
    expect(t.host.querySelector('.found-panel')).toBeNull();
    expect(t.host.querySelector('.inspect-confirm')).toBeNull();
    const look = (id: MarkId, zoom: number) => {
      const [u, v] = regionCenter(markDef(id));
      screen.inspect.focus(u, v, zoom);
      screen.inspect.update(1 / 60);
    };
    look('K01', 2);
    look('K01', 2);
    look('K04', 1.6);
    expect(onFound.mock.calls.map((c) => c[0])).toEqual(['K01', 'K04']);
    screen.close();
    expect(t.host.querySelector('.letter-inspect')).toBeNull();
  });

  it('the hint bar lists every control', () => {
    const t = setup();
    t.open();
    const hint = t.host.querySelector('.li-hint')!.textContent!;
    for (const part of ['끌기', '휠', '확대', 'Shift', 'WASD', '두 번 클릭', '↑', '↓', 'F']) expect(hint).toContain(part);
    t.li.close();
  });

  it('digits and Enter are not inspect controls (the notebook uses them)', () => {
    const t = setup();
    t.open();
    t.li.update(1 / 60);
    const before = JSON.stringify(t.li.view);
    for (const code of ['Digit1', 'Digit4', 'Enter', 'Backspace']) t.key(code);
    t.li.update(1 / 60);
    expect(JSON.stringify(t.li.view)).toBe(before);
    t.li.close();
  });
});
