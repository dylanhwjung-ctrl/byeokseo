import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { createFigure, JOINTS, type FigureSpec } from '../../src/game/figures/Figure';
import { POSES, withPose } from '../../src/game/figures/poses';
import { faceFor } from '../../src/game/figures/face';
import { LAYER_NO_OUTLINE_NO_RAY } from '../../src/game/engine/layers';

const spec = (over: Partial<FigureSpec> = {}): FigureSpec => ({
  id: 'test',
  height: 1.65,
  build: 'slim',
  hat: 'gat',
  robe: 'dopo',
  face: 'plain',
  ...over,
});

const worldY = (o: THREE.Object3D, local = new THREE.Vector3()) => {
  o.updateWorldMatrix(true, false);
  return o.localToWorld(local.clone()).y;
};

describe('createFigure', () => {
  it('figure has all joints', () => {
    const f = createFigure(spec());
    expect(Object.keys(f.joints).sort()).toEqual([...JOINTS].sort());
    expect(JOINTS).toHaveLength(14);
    for (const j of JOINTS) {
      let n: THREE.Object3D | null = f.joints[j];
      while (n && n !== f.root) n = n.parent;
      expect(n, j).toBe(f.root);
    }
    // Root at the feet; the head is near the given height.
    expect(f.root.position.toArray()).toEqual([0, 0, 0]);
    const headTop = f.root.getObjectByName('headMesh')!;
    expect(worldY(headTop)).toBeGreaterThan(1.4);
    expect(worldY(headTop)).toBeLessThan(1.65);
  });

  it('setPose rotates named joints only', () => {
    const f = createFigure(spec());
    f.setPose({ elbowR: [-60, 0, 0], neck: [0, 20, 0] });
    expect(f.joints.elbowR.rotation.x).toBeCloseTo(-Math.PI / 3);
    expect(f.joints.neck.rotation.y).toBeCloseTo((20 * Math.PI) / 180);
    for (const j of JOINTS) {
      if (j === 'elbowR' || j === 'neck') continue;
      expect(f.joints[j].quaternion.angleTo(new THREE.Quaternion()), j).toBeCloseTo(0);
    }
    // A new pose replaces the old one: unnamed joints go back to rest.
    f.setPose({ kneeL: [30, 0, 0] });
    expect(f.joints.elbowR.quaternion.angleTo(new THREE.Quaternion())).toBeCloseTo(0);
    expect(f.joints.kneeL.rotation.x).toBeCloseTo(Math.PI / 6);
  });

  it('every pose keeps the body on the floor; seated poses sit low', () => {
    const f = createFigure(spec());
    for (const [name, pose] of Object.entries(POSES)) {
      f.setPose(pose);
      const lowest = Math.min(
        ...(['kneeL', 'kneeR'] as const).map((k) => worldY(f.joints[k], new THREE.Vector3(0, -0.4, 0))),
      );
      expect(lowest, name).toBeGreaterThan(-0.02);
      const pelvis = worldY(f.joints.pelvis);
      if (name.startsWith('seated') || name === 'pouringTea' || name === 'drawingLine') {
        expect(pelvis, name).toBeLessThan(0.4);
      } else {
        expect(pelvis, name).toBeGreaterThan(0.8);
      }
    }
  });

  it('withPose merges overrides over a base pose without changing either', () => {
    const base = POSES.seatedTea;
    const before = JSON.stringify(base);
    const p = withPose(base, { head: [0, 30, 0], wristR: [10, 0, 0] });
    expect(p.head).toEqual([0, 30, 0]);
    expect(p.wristR).toEqual([10, 0, 0]);
    expect(p.hipL).toEqual(base.hipL);
    expect(p.spine).toEqual(base.spine);
    expect(JSON.stringify(base)).toBe(before);
    expect(p).not.toBe(base);
  });

  it('a raised root (figure on a 대청 floor) keeps grounding relative to the root', () => {
    const flat = createFigure(spec());
    flat.setPose(POSES.seatedTea);
    const raised = createFigure(spec());
    raised.root.position.y = 0.45;
    raised.setPose(POSES.seatedTea);
    expect(worldY(raised.joints.pelvis)).toBeCloseTo(worldY(flat.joints.pelvis) + 0.45, 4);
    // Moving the root after posing carries the figure along.
    flat.root.position.y = 0.45;
    expect(worldY(flat.joints.head)).toBeCloseTo(worldY(raised.joints.head), 4);
  });

  it('height scales the figure; broad is wider than slim', () => {
    const tall = createFigure(spec({ height: 1.8 }));
    const short = createFigure(spec({ height: 1.5 }));
    const top = (f: ReturnType<typeof createFigure>) => worldY(f.root.getObjectByName('headMesh')!);
    expect(top(tall) / top(short)).toBeCloseTo(1.8 / 1.5, 2);
    const width = (f: ReturnType<typeof createFigure>) => new THREE.Box3().setFromObject(f.root).getSize(new THREE.Vector3()).x;
    expect(width(createFigure(spec({ build: 'broad' })))).toBeGreaterThan(width(createFigure(spec({ build: 'slim' }))) * 1.08);
  });

  it('fog face hides the features and shows a smudge on the no-outline / no-ray layer', () => {
    const f = createFigure(spec({ beard: true }));
    const features = f.root.getObjectByName('faceFeatures')!;
    const fog = f.root.getObjectByName('faceFog')!;
    expect(features.visible).toBe(true);
    expect(fog.visible).toBe(false);
    f.setFace('fog');
    expect(features.visible).toBe(false);
    expect(fog.visible).toBe(true);
    fog.traverse((o) => {
      expect(o.layers.isEnabled(LAYER_NO_OUTLINE_NO_RAY)).toBe(true);
      expect(o.layers.isEnabled(0)).toBe(false);
    });
    const mat = (fog as THREE.Mesh).material as THREE.Material;
    expect(mat.depthWrite).toBe(false);
    f.setFace('plain');
    expect(features.visible).toBe(true);
    expect(fog.visible).toBe(false);
    // The spec's face is applied at creation.
    expect(createFigure(spec({ face: 'fog' })).root.getObjectByName('faceFog')!.visible).toBe(true);
  });

  it('handsOnly figure has no head mesh', () => {
    const f = createFigure(spec({ handsOnly: true }));
    expect(f.root.getObjectByName('headMesh')).toBeUndefined();
    expect(f.root.getObjectByName('handL')).toBeInstanceOf(THREE.Mesh);
    expect(f.root.getObjectByName('handR')).toBeInstanceOf(THREE.Mesh);
    const names: string[] = [];
    f.root.traverse((o) => (o as THREE.Mesh).isMesh && names.push(o.name));
    expect(names.sort()).toEqual(['cuffInsideL', 'cuffInsideR', 'handL', 'handR', 'sleeveCapL', 'sleeveCapR', 'sleeveL', 'sleeveR', 'thumbL', 'thumbR']);
    // The sleeve is closed at the elbow (no hollow tube end) and dark inside the cuff.
    for (const side of ['L', 'R']) {
      const sleeve = f.root.getObjectByName(`sleeve${side}`) as THREE.Mesh;
      const cap = f.root.getObjectByName(`sleeveCap${side}`) as THREE.Mesh;
      const inside = f.root.getObjectByName(`cuffInside${side}`) as THREE.Mesh;
      const elbow = f.joints[side === 'L' ? 'elbowL' : 'elbowR'];
      const wrist = f.joints[side === 'L' ? 'wristL' : 'wristR'];
      f.root.updateMatrixWorld(true);
      const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
      expect(at(cap).distanceTo(at(elbow))).toBeLessThan(0.03);
      expect(at(inside).distanceTo(at(wrist))).toBeLessThan(0.07);
      const grey = (m: THREE.Mesh) => (m.material as THREE.MeshLambertMaterial).color.r;
      expect(grey(cap)).toBeCloseTo(grey(sleeve));
      expect(grey(inside)).toBeLessThan(0.2);
    }
    expect(() => f.setFace('fog')).not.toThrow();
    expect(Object.keys(f.joints)).toHaveLength(14);
  });

  it('dispose frees geometries', () => {
    const f = createFigure(spec({ hat: 'gwanmo', robe: 'gwanbok', beard: true }));
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    f.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      geos.add(m.geometry);
      for (const x of [m.material].flat()) mats.add(x);
    });
    expect(geos.size).toBeGreaterThan(20);
    const geoSpies = [...geos].map((g) => vi.spyOn(g, 'dispose'));
    const matSpies = [...mats].map((m) => vi.spyOn(m, 'dispose'));
    f.dispose();
    expect(geoSpies.filter((s) => s.mock.calls.length > 0)).toHaveLength(geos.size);
    expect(matSpies.filter((s) => s.mock.calls.length > 0)).toHaveLength(mats.size);
  });
});

describe('faceFor', () => {
  it('jeong is always fogged in a rebuilt moment; others only until identified', () => {
    expect(faceFor('jeong', 'evidence', true)).toBe('fog');
    expect(faceFor('jeong', 'testimony', true)).toBe('fog');
    expect(faceFor('jeong', 'present', true)).toBe('plain');
    expect(faceFor('writer', 'evidence', false)).toBe('fog');
    expect(faceFor('writer', 'evidence', true)).toBe('plain');
    expect(faceFor('writer', 'present', false)).toBe('plain');
  });
});
