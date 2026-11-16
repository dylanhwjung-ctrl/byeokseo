import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { corridorScene, createCorridorScene, MAX_SWAY } from '../../src/scenes/corridor';

const IDS = ['corridor_entry', 'corridor_center_two_shot', 'jeong_closeup', 'yun_closeup', 'courtyard_dark'];

describe('corridor scene', () => {
  it('is the corridor_night set with exactly the five viewpoints', () => {
    expect(corridorScene.id).toBe('corridor_night');
    expect(Object.keys(corridorScene.viewpoints).sort()).toEqual([...IDS].sort());
  });

  it('builds with at most four point lights and declares 정언각 and 윤서하', () => {
    const mod = createCorridorScene();
    const scene = new THREE.Scene();
    mod.build(scene);
    const lights: THREE.PointLight[] = [];
    scene.traverse((o) => {
      if ((o as THREE.PointLight).isPointLight) lights.push(o as THREE.PointLight);
    });
    expect(lights.length).toBeGreaterThanOrEqual(3);
    expect(lights.length).toBeLessThanOrEqual(4);
    for (const l of lights) expect(l.castShadow).toBe(false);

    const chars = mod.defaultCharacters ?? [];
    expect(chars.map((c) => c.id).sort()).toEqual(['jeong', 'yun']);
    for (const c of chars) {
      expect(c.portrait).toMatch(/^data:image\/svg\+xml|portraits\/placeholder_(jeong|yun)\.svg$/);
      expect(mod.slots?.[c.slot]).toBeDefined();
    }
  });

  it('places the two characters facing each other near the center lantern', () => {
    const mod = createCorridorScene();
    const [a, b] = (mod.defaultCharacters ?? []).map((c) => mod.slots![c.slot]!);
    const d = [b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]];
    // a looks towards b and b towards a.
    expect(a.facing![0] * d[0] + a.facing![2] * d[1]).toBeGreaterThan(0);
    expect(b.facing![0] * d[0] + b.facing![2] * d[1]).toBeLessThan(0);
    expect(Math.hypot(d[0], d[1])).toBeLessThan(2.5);
  });

  it('keeps the lantern sway bounded over many steps', () => {
    const mod = createCorridorScene();
    const scene = new THREE.Scene();
    mod.build(scene);
    const pivots: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o.name === 'lantern-pivot') pivots.push(o);
    });
    expect(pivots.length).toBeGreaterThanOrEqual(3);
    let moved = 0;
    for (let i = 0; i < 20000; i++) {
      mod.update!(i % 7 === 0 ? 0.1 : 1 / 60);
      for (const p of pivots) {
        expect(Math.abs(p.rotation.z)).toBeLessThan(MAX_SWAY);
        expect(Math.abs(p.rotation.x)).toBeLessThan(MAX_SWAY);
        moved = Math.max(moved, Math.abs(p.rotation.z));
      }
    }
    // It actually swings.
    expect(moved).toBeGreaterThan(0.03);
  });
});
