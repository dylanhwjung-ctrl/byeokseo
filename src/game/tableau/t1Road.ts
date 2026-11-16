import * as THREE from 'three';
import { POSES, withPose } from '../figures/poses';
import { applyTestimonyTones, fogMaterial, fogPuff, fogRing, mirrorPose, momentFigure, tableauShell, type TableauContext, type TableauFigure, type TableauModule, toneColor } from './tableau';
import { markNoOutlineNoRay } from '../engine/layers';

/**
 * T1 · 9/10 양재 역로 (testimony: the letter writer's own account, K01). A stretch of road (20 m
 * along x), filled by a procession going +x: a palanquin on two poles with four bearers, an
 * attendant before and behind it; a young man stands on the verge watching (`watchingRoad`).
 * Every face is fog, and so is whoever sits in the palanquin. The procession's head and tail run
 * into fog banks across the road: how long it was, the account does not say.
 *
 * Testimony draws without outlines, in sparse stipple: the road is left light and clean, the verges
 * and the people darker (see `TESTIMONY_TONE`), so the shapes hold as dotted silhouettes.
 */
export const T1 = {
  bounds: { minX: -6.5, maxX: 6.5, minZ: -4, maxZ: 5.5 },
  road: { halfW: 1.7, length: 28 },
  fogTone: 0.86,
  fogDensity: 0.07,
  /** Fog banks across the road at the procession's head and tail (|x|, m). */
  banks: [4.3, 5.0, 5.8],
  palanquin: { x: 0, poleZ: 0.55, poleHalfLen: 2.25, cabin: { w: 0.95, d: 0.88, h: 1.0 } },
  bearerX: 1.6,
  attendantX: 3.5,
  watcher: { x: -1.2, z: 2.75 },
  spawn: { x: -3.6, z: 4.4 },
} as const;

/** Greys before the testimony darkening (the people and the palanquin get `TESTIMONY_TONE`). */
const G = {
  road: 0.85,
  rut: 0.36,
  verge: 0.2,
  stone: 0.12,
  pole: 0.5,
  cabin: 0.55,
  roof: 0.2,
  blind: 0.15,
  shadow: 0.35,
} as const;

function lambert(grey: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(grey, grey, grey) });
}

/** A soft dark patch on the ground under a figure or the palanquin (no shadow maps). */
function blobShadow(rx: number, rz: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(G.shadow, G.shadow, G.shadow), transparent: true, opacity: 0.55, depthWrite: false }),
  );
  m.name = 'blobShadow';
  m.scale.set(rx, 1, rz);
  m.position.y = 0.006;
  m.renderOrder = 1;
  return m;
}

/** 사인교: a closed cabin with a low roof on a base frame, carried on two long poles. */
function makePalanquin(poleY: number): THREE.Group {
  const { poleZ, poleHalfLen, cabin } = T1.palanquin;
  const g = new THREE.Group();
  g.name = 'palanquin';
  const base = poleY - 0.08;
  const body = new THREE.Mesh(new THREE.BoxGeometry(cabin.d, cabin.h, cabin.w), lambert(G.cabin));
  body.position.y = base + cabin.h / 2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(cabin.d + 0.12, 0.08, cabin.w + 0.1), lambert(G.roof));
  frame.position.y = base + 0.04;
  // A low hipped roof: a flattened four-sided pyramid with eaves.
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.32, 4, 1), lambert(G.roof));
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1, 1, cabin.w / cabin.d);
  roof.position.y = base + cabin.h + 0.16;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), lambert(G.roof));
  knob.position.y = base + cabin.h + 0.34;
  // Side windows behind blinds (발).
  for (const s of [-1, 1]) {
    const blind = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.02), lambert(G.blind));
    blind.position.set(0, base + cabin.h * 0.6, s * (cabin.w / 2 + 0.01));
    g.add(blind);
  }
  g.add(body, frame, roof, knob);
  for (const s of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, poleHalfLen * 2, 8), lambert(G.pole));
    pole.rotation.z = Math.PI / 2;
    pole.position.set(0, poleY, s * poleZ);
    g.add(pole);
  }
  applyTestimonyTones(g);
  // Whoever rides in it is not in the account: the cabin's front opening is fog.
  const rider = fogPuff([0.3, 0.42, 0.36], 0.35, 0.95, 61);
  rider.name = 'riderFog';
  rider.position.set(cabin.d / 2 + 0.06, base + cabin.h * 0.55, 0);
  g.add(rider);
  g.position.x = T1.palanquin.x;
  return g;
}

export function createT1(ctx: TableauContext): TableauModule {
  const layer = 'testimony' as const;
  const figures: TableauFigure[] = [];
  const east = Math.PI / 2; // facing +x, the way the procession goes
  // Bearers: the right-pole pair carry on the right shoulder, the left-pole pair on the left (mirrored).
  const bearerPose = POSES.bearingPalanquin;
  const leftPose = mirrorPose(bearerPose);
  let poleY = 0;
  const { poleZ } = T1.palanquin;
  let n = 0;
  for (const x of [T1.bearerX, -T1.bearerX]) {
    for (const side of [1, -1] as const) {
      const pose = side > 0 ? bearerPose : leftPose;
      // With the figure facing +x its right shoulder is toward +z.
      const shoulderOff = 0.185;
      const z = side > 0 ? poleZ - shoulderOff : -poleZ + shoulderOff;
      const f = momentFigure({ id: `bearer_${++n}`, height: 1.66, build: 'broad', hat: 'none', robe: 'dopo' }, layer, ctx, pose, { x, z, yaw: east });
      figures.push(f);
      const shoulder = (side > 0 ? f.figure.joints.shoulderR : f.figure.joints.shoulderL).getWorldPosition(new THREE.Vector3());
      poleY += shoulder.y + 0.1;
    }
  }
  poleY /= 4;
  for (const [i, x] of [T1.attendantX, -T1.attendantX].entries()) {
    figures.push(
      momentFigure(
        { id: `attendant_${i + 1}`, height: 1.68, build: 'slim', hat: 'gat', robe: 'dopo' },
        layer,
        ctx,
        withPose(POSES.standing, { hipL: [-14, 0, 0], kneeL: [10, 0, 0], hipR: [10, 0, 0] }),
        { x, z: i === 0 ? 0.2 : -0.2, yaw: east },
      ),
    );
  }
  // The young man on the verge, watching it go by.
  const watcher = momentFigure(
    { id: 'sin_dogyeom', height: 1.67, build: 'slim', hat: 'gat', robe: 'dopo' },
    layer,
    ctx,
    POSES.watchingRoad,
    { x: T1.watcher.x, z: T1.watcher.z, yaw: Math.PI - 0.35 },
  );
  figures.push(watcher);

  const palanquin = makePalanquin(poleY);
  const colliders = [
    { minX: -T1.palanquin.poleHalfLen - 0.05, maxX: T1.palanquin.poleHalfLen + 0.05, minZ: -poleZ - 0.25, maxZ: poleZ + 0.25 },
    ...[T1.attendantX, -T1.attendantX].map((x) => ({ minX: x - 0.3, maxX: x + 0.3, minZ: -0.5, maxZ: 0.5 })),
    { minX: T1.watcher.x - 0.3, maxX: T1.watcher.x + 0.3, minZ: T1.watcher.z - 0.3, maxZ: T1.watcher.z + 0.3 },
  ];

  return tableauShell({
    id: 'T1',
    layer,
    ctx,
    bounds: T1.bounds,
    colliders,
    spawn: { pos: { x: T1.spawn.x, y: 0, z: T1.spawn.z }, yaw: Math.atan2(T1.spawn.x - 0.4, T1.spawn.z - 0.3) },
    fogTarget: T1.fogTone,
    figures,
    build(scene) {
      const root = new THREE.Group();
      root.name = 'T1';
      const { halfW, length } = T1.road;
      // Verges either side (darker, rough), the road itself light packed earth.
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(length + 20, 40).rotateX(-Math.PI / 2), lambert(G.verge));
      ground.name = 'verge';
      const road = new THREE.Mesh(new THREE.PlaneGeometry(length, halfW * 2).rotateX(-Math.PI / 2), lambert(G.road));
      road.name = 'road';
      road.position.y = 0.004;
      root.add(ground, road);
      // Wheel and foot ruts: two darker bands along the road.
      for (const z of [-0.55, 0.55]) {
        const rut = new THREE.Mesh(new THREE.PlaneGeometry(length, 0.22).rotateX(-Math.PI / 2), lambert(G.rut));
        rut.position.set(0, 0.006, z);
        root.add(rut);
      }
      // Edge stones every metre or so on both sides, a little irregular.
      const stoneMat = lambert(G.stone);
      for (const s of [-1, 1]) {
        for (let x = -length / 2 + 0.4; x < length / 2; x += 0.9 + ((x * 7.3) % 0.4)) {
          const r = 0.09 + ((x * 3.1 + s) % 0.06);
          const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), stoneMat);
          stone.position.set(x, r * 0.4, s * (halfW + 0.12));
          stone.scale.set(1.3, 0.7, 1);
          root.add(stone);
        }
      }
      for (const f of figures) {
        root.add(f.figure.root);
        const b = blobShadow(0.32, 0.26);
        b.position.x = f.figure.root.position.x + 0.12;
        b.position.z = f.figure.root.position.z - 0.08;
        root.add(b);
      }
      const ps = blobShadow(1.4, 0.75);
      ps.position.set(T1.palanquin.x + 0.15, 0.006, -0.1);
      root.add(palanquin, ps);

      // The head and the tail of the procession go into fog banks across the road.
      const banks = new THREE.Group();
      banks.name = 'fogBanks';
      let seed = 70;
      for (const s of [-1, 1]) {
        T1.banks.forEach((bx, i) => {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 4.5), fogMaterial(T1.fogTone, 0.4 + i * 0.2, seed++, [5, 2]));
          m.rotation.y = Math.PI / 2;
          m.position.set(s * bx, 2.2, 0);
          m.renderOrder = 4;
          banks.add(m);
        });
      }
      markNoOutlineNoRay(banks);
      root.add(banks);
      root.add(fogRing(T1.bounds, T1.fogTone, { height: 4.5, seed: 81 }));

      scene.add(root);
      const sky = new THREE.HemisphereLight(0xffffff, 0x9a9a9a, 1.4);
      const sun = new THREE.DirectionalLight(0xffffff, 3.2);
      sun.position.set(3, 6, 4);
      scene.add(sky, sun);
      // The void is the fog itself (see OneBitPass: a colour background keeps its tone).
      scene.background = toneColor(T1.fogTone);
      scene.fog = new THREE.FogExp2(0xffffff, T1.fogDensity);
    },
  });
}
