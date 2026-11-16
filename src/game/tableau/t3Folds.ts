import * as THREE from 'three';
import { LETTER_PAPER } from '../inspect/letterPaper';
import { POSES } from '../figures/poses';
import { fogPuff, fogRing, momentFigure, tableauShell, type TableauContext, type TableauFigure, type TableauModule, toneColor } from './tableau';

/**
 * T3 · the two foldings (evidence, K08): the same sheet folded twice, two different ways. Two
 * small places 3 m apart in the fog, each with only a pair of forearms and hands (`handsOnly`,
 * `foldingPaper`) coming out of a column of fog, and the sheet between them half folded:
 * - A (left, seen from the entry): lengthwise into four strips, an accordion half closed (the
 *   creases of set a: the way it went up to the teacher);
 * - B (right): across into thirds, hastily, the creases a few degrees off square (set b: the way
 *   it went on to a friend), the bottom third turned up over the middle.
 * Whose hands they are is not in the evidence: fog.
 */
export const T3 = {
  bounds: { minX: -2.3, maxX: 2.3, minZ: -1.3, maxZ: 2.7 },
  fogTone: 0.72,
  /** Where a person would be: darker fog, like a fogged face. */
  holderTone: 0.3,
  fogDensity: 0.26,
  spots: [
    { x: -1.5, z: -0.3, fold: 'strips' as const },
    { x: 1.5, z: -0.3, fold: 'thirds' as const },
  ],
  spawn: { x: 0, z: 2.2, pitch: -0.12 },
  /** Set b's creases run this far off square (letterPaper: 4.6°). */
  skewDeg: 4.6,
} as const;

const G = { paper: 0.9 } as const;

function paperMat(): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(G.paper, G.paper, G.paper), side: THREE.DoubleSide });
}

/**
 * Set a, half folded: four vertical strips in a zigzag (each strip turned ±`open`° from the
 * sheet's plane), centred on the origin, facing +z.
 */
function stripsSheet(open = 48): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sheetStrips';
  const n = 4;
  const w = LETTER_PAPER.width / n;
  const h = LETTER_PAPER.height;
  const a = (open * Math.PI) / 180;
  const m = paperMat();
  const run = w * Math.cos(a);
  let x = (-n * run) / 2;
  for (let i = 0; i < n; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    strip.position.set(x + run / 2, 0, (sign * w * Math.sin(a)) / 2);
    strip.rotation.y = -sign * a;
    g.add(strip);
    x += run;
  }
  return g;
}

/**
 * Set b, half done: three horizontal panels, the middle in the sheet's plane, the top standing a
 * little back, the bottom turned up toward the front; the whole fold set skewed by `skewDeg`.
 */
function thirdsSheet(skewDeg: number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sheetThirds';
  const w = LETTER_PAPER.width;
  const h = LETTER_PAPER.height / 3;
  const m = paperMat();
  const middle = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  g.add(middle);
  // Top third: hinged on the middle's top edge, leaning back a little.
  const topHinge = new THREE.Group();
  topHinge.position.y = h / 2;
  topHinge.rotation.x = -0.3;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  top.position.y = h / 2;
  topHinge.add(top);
  // Bottom third: hinged on the middle's bottom edge, being turned up toward the front (about 100°).
  const botHinge = new THREE.Group();
  botHinge.position.y = -h / 2;
  botHinge.rotation.x = -1.75;
  const bot = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  bot.position.y = -h / 2;
  botHinge.add(bot);
  g.add(topHinge, botHinge);
  g.rotation.z = (skewDeg * Math.PI) / 180;
  return g;
}

export function createT3(ctx: TableauContext): TableauModule {
  const layer = 'evidence' as const;
  const figures: TableauFigure[] = [];
  const props: THREE.Object3D[] = [];

  T3.spots.forEach((spot, i) => {
    // Facing the entry, turned a little toward the middle.
    const yaw = spot.x < 0 ? 0.75 : -0.75;
    const f = momentFigure(
      { id: `folder_${i + 1}`, height: 1.65, build: 'slim', hat: 'none', robe: 'dopo', handsOnly: true },
      layer,
      ctx,
      POSES.foldingPaper,
      { x: spot.x, z: spot.z, yaw },
    );
    figures.push(f);
    const { wristL, wristR } = f.figure.joints;
    const l = wristL.localToWorld(new THREE.Vector3(0, -0.07, 0.01));
    const r = wristR.localToWorld(new THREE.Vector3(0, -0.07, 0.01));
    const mid = l.clone().add(r).multiplyScalar(0.5);

    const sheet = spot.fold === 'strips' ? stripsSheet() : thirdsSheet(T3.skewDeg);
    // Held up between the hands, its face toward the holder's eyes (leaning back from the viewer).
    const holder = new THREE.Group();
    holder.name = `sheet_${i + 1}`;
    holder.position.copy(mid).add(new THREE.Vector3(0, 0.07, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw));
    holder.rotation.set(-0.5, yaw, 0, 'YXZ');
    holder.add(sheet);
    props.push(holder);

    // Where the person would be: a column of fog the forearms come out of.
    // Lumps for head, shoulders and body, thinning toward the floor: someone, not anyone.
    const back = new THREE.Vector3(0, 0, -0.1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const someone = new THREE.Group();
    someone.name = `holderFog_${i + 1}`;
    const lumps: [[number, number, number], number, number][] = [
      [[0.15, 0.17, 0.15], 1.6, 0.85],
      [[0.3, 0.3, 0.2], 1.22, 0.9],
      [[0.26, 0.38, 0.19], 0.78, 0.65],
      [[0.22, 0.3, 0.17], 0.3, 0.35],
    ];
    lumps.forEach(([size, y, opacity], k) => {
      const lump = fogPuff(size, T3.holderTone, opacity, 40 + i * 10 + k);
      lump.position.set(spot.x + back.x, y, spot.z + back.z);
      lump.rotation.y = yaw;
      someone.add(lump);
    });
    props.push(someone);

  });

  const colliders = T3.spots.map((s) => ({ minX: s.x - 0.35, maxX: s.x + 0.35, minZ: s.z - 0.3, maxZ: s.z + 0.4 }));
  return tableauShell({
    id: 'T3',
    layer,
    ctx,
    bounds: T3.bounds,
    colliders,
    spawn: { pos: { x: T3.spawn.x, y: 0, z: T3.spawn.z }, yaw: 0, pitch: T3.spawn.pitch },
    fogTarget: T3.fogTone,
    figures,
    build(scene) {
      const root = new THREE.Group();
      root.name = 'T3';
      for (const f of figures) root.add(f.figure.root);
      root.add(...props);
      root.add(fogRing(T3.bounds, T3.fogTone, { height: 3.5, seed: 51 }));
      scene.add(root);
      const sky = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.6);
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(1.5, 4, 3.5);
      scene.add(sky, key);
      // The void is the fog itself (see OneBitPass: a colour background keeps its tone).
      scene.background = toneColor(T3.fogTone);
      scene.fog = new THREE.FogExp2(0xffffff, T3.fogDensity);
    },
  });
}
