import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Box2, Interactable, Location, Vec3 } from '../engine/World';
import { createFigure, type Figure } from '../figures/Figure';
import { POSES, withPose } from '../figures/poses';

/**
 * 사랑채 of 부제학 정언각, morning of 9/15 (chapter 1). Loose 고증: readable silhouettes over detail.
 *
 * Layout (metres; x to the right seen from the gate, z toward the gate, y up; yaw 0 looks down −Z):
 * - 마당 (yard): packed earth at y = 0, from the hall's front edge (z = 0) to the 대문 in the low
 *   wall at z ≈ 9. The player spawns just inside the gate, facing the hall.
 * - 섬돌: one long stone step in front of the middle bay, 0.22 m high.
 * - 대청: raised wooden floor at 0.45 m, 3 bays wide (x ±3.6) and 4.6 m deep, open to the yard with
 *   its 들어열개 doors lifted and hung under the ceiling, exposed rafters (연등천장) above. Side
 *   rooms (closed) flank it. The front edge is a wall except over the 섬돌.
 * - 다탁 in the middle; the player's cushion on the yard side; 정언각 across it on a 보료 in front
 *   of a 병풍; 문갑 against the back wall to his left; 등잔 beside the table.
 * - Morning sun low from the yard side (east-south-east): the yard is bright, the hall interior in
 *   shade except a slanting band near its front edge.
 */
export const SARANGCHAE = {
  hall: {
    floorY: 0.45,
    frontZ: 0,
    /** Inner face of the back wall. */
    backZ: -4.6,
    halfW: 3.6,
    /** Side rooms reach this far out. */
    wingHalfW: 6.5,
    pillarZ: -0.15,
    pillarR: 0.13,
    frontPillarsX: [-3.6, -1.2, 1.2, 3.6],
    backPillarZ: -4.65,
    /** Underside of the front beam (창방). */
    beamY: 2.78,
    /** Top of the eave purlins (도리), where the rafters rest. */
    purlinTopY: 3.3,
    ridgeZ: -2.4,
    ridgeTopY: 4.6,
    eaveOut: 1.5,
  },
  step: { halfW: 0.8, depth: 0.6, y: 0.22 },
  yard: { gateZ: 9.0, wallX: 6.8, wallH: 1.75, gateHalfW: 1.4 },
  table: { x: 0, z: -2.63, width: 0.8, depth: 0.42, height: 0.27 },
  seat: { x: 0, z: -1.65 },
  host: { x: 0, z: -3.25, cushion: 0.1 },
  spawn: { x: 0, z: 7.6 },
  /** The sun's shadow map (static: drawn on demand). */
  shadowMapSize: 1024,
} as const;

const DEG = Math.PI / 180;
const { hall: HALL, step: STEP, yard: YARD, table: TABLE, seat: SEAT, host: HOST } = SARANGCHAE;
const TABLE_TOP = HALL.floorY + TABLE.height;
/** 문갑 door angle when wide open (radians). */
const MUNGAP_OPEN = 1.7;
/** Rafter slope (rise per metre) from the eave purlin up to the ridge. */
const SLOPE = (HALL.ridgeTopY - HALL.purlinTopY) / (HALL.pillarZ - HALL.ridgeZ);
/** Height of the rafter line (its underside) at depth z, front or back slope. */
const rafterY = (z: number) => HALL.ridgeTopY - SLOPE * Math.abs(z - HALL.ridgeZ);

/** Greys (linear) for the one-bit pass: earth and paper read as paper; tiles, shade and lacquer as ink. */
const G = {
  earth: 0.8,
  wallBody: 0.82,
  wallBase: 0.5,
  tile: 0.13,
  tileRow: 0.2,
  stone: 0.62,
  void: 0.1,
  wood: 0.55,
  woodDark: 0.26,
  maru: 0.3,
  maruLine: 0.18,
  plaster: 0.86,
  /** The 대청's back wall: old plaster in shade, a mid tone so the white robe stands out against it. */
  backWall: 0.3,
  screenPaper: 0.26,
  tableWood: 0.66,
  paper: 0.92,
  lattice: 0.38,
  boards: 0.62,
  gate: 0.28,
  gateBatten: 0.42,
  lacquer: 0.24,
  brass: 0.88,
  porcelain: 0.95,
  pot: 0.28,
  cushion: 0.2,
  boryo: 0.3,
  screenFrame: 0.2,
  ink: 0.06,
} as const;

/** One material per grey (three re-uploads a material used again after the World disposed it). */
const materials = new Map<number, THREE.MeshLambertMaterial>();
function mat(grey: number): THREE.MeshLambertMaterial {
  let m = materials.get(grey);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color: new THREE.Color(grey, grey, grey) });
    materials.set(grey, m);
  }
  return m;
}

const ONE = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Collects static geometry by grey and merges it into one mesh per grey (a few draw calls for
 * the whole building). `frame` (if set) is applied to everything added while it is set.
 */
class Kit {
  private readonly parts = new Map<number, THREE.BufferGeometry[]>();
  frame: THREE.Matrix4 | null = null;

  add(grey: number, g: THREE.BufferGeometry, pos?: THREE.Vector3, quat?: THREE.Quaternion): void {
    g.applyMatrix4(new THREE.Matrix4().compose(pos ?? new THREE.Vector3(), quat ?? new THREE.Quaternion(), ONE));
    if (this.frame) g.applyMatrix4(this.frame);
    const list = this.parts.get(grey) ?? [];
    list.push(g);
    this.parts.set(grey, list);
  }

  /** Axis-aligned box spanning [x0, x1] × [y0, y1] × [z0, z1]. */
  span(grey: number, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    this.add(
      grey,
      new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)),
      new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2),
    );
  }

  /** A box of size w × h × d centred at p, rotated by Euler (radians). */
  box(grey: number, w: number, h: number, d: number, p: THREE.Vector3, rot?: THREE.Euler): void {
    this.add(grey, new THREE.BoxGeometry(w, h, d), p, rot ? new THREE.Quaternion().setFromEuler(rot) : undefined);
  }

  /** A round rod of radius r from a to b. */
  rod(grey: number, r: number, a: THREE.Vector3, b: THREE.Vector3, seg = 8): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    this.add(
      grey,
      new THREE.CylinderGeometry(r, r, len, seg),
      a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()),
    );
  }

  /** A flat board w wide (along x), t thick, laid from a to b (both on x = a.x) and lifted by `lift` along its normal. */
  board(grey: number, w: number, t: number, a: THREE.Vector3, b: THREE.Vector3, lift: number): void {
    const dir = b.clone().sub(a);
    const len = dir.length();
    dir.normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    const normal = UP.clone().applyQuaternion(q);
    if (normal.y < 0) {
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI));
      normal.negate();
    }
    const c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(normal, lift);
    this.add(grey, new THREE.BoxGeometry(w, t, len), c, q);
  }

  build(name: string, shadows = true): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [grey, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      for (const g of list) g.dispose();
      if (!merged) throw new Error(`sarangchae: could not merge ${name} geometry`);
      const mesh = new THREE.Mesh(merged, mat(grey));
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

/**
 * A 띠살 lattice panel (paper behind thin bars, bars banded at top, middle and bottom), in the
 * local xy plane: x in [−w/2, w/2], y in [0, h], facing +z.
 */
function latticePanel(kit: Kit, w: number, h: number): void {
  const f = 0.05;
  kit.span(G.paper, -w / 2 + f, w / 2 - f, f, h - f, -0.008, 0.002);
  kit.span(G.lattice, -w / 2, w / 2, 0, f, -0.02, 0.02);
  kit.span(G.lattice, -w / 2, w / 2, h - f, h, -0.02, 0.02);
  kit.span(G.lattice, -w / 2, -w / 2 + f, 0, h, -0.02, 0.02);
  kit.span(G.lattice, w / 2 - f, w / 2, 0, h, -0.02, 0.02);
  const n = Math.max(2, Math.round((w - 2 * f) / 0.11));
  for (let i = 1; i < n; i++) {
    const x = -w / 2 + f + ((w - 2 * f) * i) / n;
    kit.span(G.lattice, x - 0.009, x + 0.009, f, h - f, -0.004, 0.014);
  }
  for (const yc of [f + 0.12, h / 2, h - f - 0.12]) {
    for (const dy of [-0.05, 0, 0.05]) kit.span(G.lattice, -w / 2 + f, w / 2 - f, yc + dy - 0.009, yc + dy + 0.009, -0.004, 0.016);
  }
}

/** Places a lattice panel: its bottom-centre at `p`, turned by `rot`. */
function placePanel(kit: Kit, w: number, h: number, p: THREE.Vector3, rot: THREE.Euler): void {
  const prev = kit.frame;
  kit.frame = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(rot), ONE);
  if (prev) kit.frame.premultiply(prev);
  latticePanel(kit, w, h);
  kit.frame = prev;
}

/** A low wall with a stone base and a dark tiled cap, along x (from x0 to x1) or z. */
function wallRun(kit: Kit, along: 'x' | 'z', a0: number, a1: number, c: number): void {
  const t = 0.4;
  const seg = (grey: number, y0: number, y1: number, half: number) =>
    along === 'x' ? kit.span(grey, a0, a1, y0, y1, c - half, c + half) : kit.span(grey, c - half, c + half, y0, y1, a0, a1);
  seg(G.wallBase, 0, 0.5, t / 2 + 0.02);
  seg(G.wallBody, 0.5, YARD.wallH - 0.15, t / 2);
  seg(G.tile, YARD.wallH - 0.15, YARD.wallH + 0.02, t / 2 + 0.14);
  seg(G.tile, YARD.wallH + 0.02, YARD.wallH + 0.12, 0.12);
}

/** 다관: a squat lathe body, a lid with a knob, a spout toward +x and a loop handle toward −x. Origin at the base. */
function makeTeapot(): { pot: THREE.Group; grip: THREE.Vector3 } {
  const pot = new THREE.Group();
  pot.name = 'teapot';
  const m = mat(G.pot);
  const prof = [
    [0.0, 0.0],
    [0.042, 0.0],
    [0.06, 0.014],
    [0.066, 0.038],
    [0.058, 0.062],
    [0.036, 0.074],
    [0.0, 0.074],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 12), m);
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.012, 12), m);
  lid.position.y = 0.08;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), m);
  knob.position.y = 0.094;
  const spoutA = new THREE.Vector3(0.05, 0.028, 0);
  const tip = new THREE.Vector3(0.05 + 0.085 * Math.cos(38 * DEG), 0.028 + 0.085 * Math.sin(38 * DEG), 0);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.016, spoutA.distanceTo(tip), 8), m);
  spout.position.copy(spoutA).add(tip).multiplyScalar(0.5);
  spout.quaternion.setFromUnitVectors(UP, tip.clone().sub(spoutA).normalize());
  const spoutTip = new THREE.Object3D();
  spoutTip.name = 'spoutTip';
  spoutTip.position.copy(tip);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.008, 6, 10, Math.PI), m);
  handle.rotation.z = Math.PI / 2;
  handle.position.set(-0.06, 0.04, 0);
  for (const o of [body, lid, knob, spout, handle]) o.castShadow = o.receiveShadow = true;
  pot.add(body, lid, knob, spout, handle, spoutTip);
  return { pot, grip: new THREE.Vector3(-0.094, 0.04, 0) };
}

function makeCup(name: string): THREE.Mesh {
  const g = new THREE.CylinderGeometry(0.034, 0.022, 0.045, 12);
  g.translate(0, 0.0225, 0);
  const cup = new THREE.Mesh(g, mat(G.porcelain));
  cup.name = name;
  cup.castShadow = cup.receiveShadow = true;
  return cup;
}

function makeTable(): THREE.Group {
  const kit = new Kit();
  const { width: w, depth: d, height: h } = TABLE;
  kit.span(G.tableWood, -w / 2, w / 2, h - 0.035, h, -d / 2, d / 2);
  kit.span(G.tableWood, -w / 2 + 0.03, w / 2 - 0.03, h - 0.08, h - 0.035, -d / 2 + 0.03, d / 2 - 0.03);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.span(G.tableWood, sx * (w / 2 - 0.07) - 0.022, sx * (w / 2 - 0.07) + 0.022, 0, h - 0.08, sz * (d / 2 - 0.06) - 0.022, sz * (d / 2 - 0.06) + 0.022);
  const g = kit.build('table');
  g.position.set(TABLE.x, HALL.floorY, TABLE.z);
  return g;
}

/** 등잔대: a round foot, a thin post, a tray halfway and an oil dish on top (unlit in the morning). */
function makeLamp(): THREE.Group {
  const kit = new Kit();
  kit.add(G.woodDark, new THREE.CylinderGeometry(0.1, 0.13, 0.04, 12), new THREE.Vector3(0, 0.02, 0));
  kit.rod(G.woodDark, 0.014, new THREE.Vector3(0, 0.04, 0), new THREE.Vector3(0, 0.64, 0), 6);
  kit.add(G.woodDark, new THREE.CylinderGeometry(0.085, 0.07, 0.02, 12), new THREE.Vector3(0, 0.38, 0));
  kit.add(G.woodDark, new THREE.CylinderGeometry(0.05, 0.03, 0.025, 10), new THREE.Vector3(0, 0.655, 0));
  kit.add(G.porcelain, new THREE.CylinderGeometry(0.038, 0.022, 0.03, 10), new THREE.Vector3(0, 0.682, 0));
  kit.rod(G.ink, 0.004, new THREE.Vector3(0.02, 0.69, 0), new THREE.Vector3(0.034, 0.71, 0), 4);
  const g = kit.build('lamp');
  g.position.set(TABLE.x + TABLE.width / 2 + 0.32, HALL.floorY, TABLE.z);
  return g;
}

/**
 * 문갑: a long low document chest of dark lacquered wood with brass fittings. Two drawers on the
 * left, a hinged door on the right (`mungapDoor`, hinged on its right edge: rotation.y 0 = closed,
 * 1.7 = wide open). Front faces +z.
 */
function makeMungap(): { mungap: THREE.Group; door: THREE.Group } {
  const w = 1.1;
  const h = 0.5;
  const d = 0.34;
  const kit = new Kit();
  kit.span(G.lacquer, -w / 2, w / 2, 0.06, h, -d / 2, d / 2);
  kit.span(G.lacquer, -w / 2 + 0.04, w / 2 - 0.04, 0, 0.06, -d / 2 + 0.03, d / 2 - 0.03);
  kit.span(G.lacquer, -w / 2 - 0.02, w / 2 + 0.02, h, h + 0.025, -d / 2 - 0.02, d / 2 + 0.02);
  // Drawers (left half), each with a round brass pull.
  for (const yc of [0.18, 0.37]) {
    kit.span(G.woodDark, -w / 2 + 0.04, -0.02, yc - 0.075, yc + 0.075, d / 2, d / 2 + 0.012);
    kit.add(G.brass, new THREE.CylinderGeometry(0.024, 0.024, 0.01, 10), new THREE.Vector3(-w / 4, yc, d / 2 + 0.017), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
  }
  // Brass corner plates on the front.
  for (const sx of [-1, 1]) for (const y of [0.075, h - 0.015]) kit.span(G.brass, sx * (w / 2) - 0.035, sx * (w / 2) + 0.035, y - 0.03, y + 0.03, d / 2, d / 2 + 0.006);
  // Behind the door: a paper-lined compartment, so an open door shows a pale opening.
  kit.span(G.paper, 0.04, w / 2 - 0.06, 0.11, h - 0.04, d / 2 + 0.001, d / 2 + 0.004);
  const mungap = kit.build('mungap');
  mungap.name = 'mungap';

  // The door: pivot on its right edge.
  const doorKit = new Kit();
  const dw = w / 2 - 0.06;
  doorKit.span(G.woodDark, -dw, 0, 0.1, h - 0.03, 0.006, 0.02);
  doorKit.add(G.brass, new THREE.CylinderGeometry(0.042, 0.042, 0.008, 12), new THREE.Vector3(-dw + 0.05, (h + 0.07) / 2, 0.024), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
  for (const y of [0.15, h - 0.08]) doorKit.span(G.brass, -0.07, 0.01, y - 0.022, y + 0.022, 0.02, 0.027);
  const door = doorKit.build('mungapDoor');
  door.name = 'mungapDoor';
  door.position.set(w / 2 - 0.03, 0, d / 2);
  mungap.add(door);
  mungap.position.set(1.75, HALL.floorY, HALL.backZ + d / 2 + 0.04);
  return { mungap, door };
}

/** 대문: two closed plank leaves with battens and brass rings (the interactable part). */
function makeGateLeaves(): THREE.Group {
  const kit = new Kit();
  const half = YARD.gateHalfW - 0.1;
  for (const sx of [-1, 1]) {
    const x0 = -sx * 0.01; // the leaves overlap a little: no seam for the centre ray to slip through
    const x1 = sx * half;
    kit.span(G.gate, Math.min(x0, x1), Math.max(x0, x1), 0.12, 2.36, YARD.gateZ - 0.04, YARD.gateZ + 0.04);
    for (const y of [0.45, 1.25, 2.05]) kit.span(G.gateBatten, Math.min(x0, x1) + 0.05, Math.max(x0, x1) - 0.05, y - 0.06, y + 0.06, YARD.gateZ - 0.075, YARD.gateZ - 0.04);
    kit.add(G.brass, new THREE.TorusGeometry(0.05, 0.01, 6, 12), new THREE.Vector3(sx * 0.16, 1.15, YARD.gateZ - 0.09));
  }
  return kit.build('gateLeaves');
}

/** Footprint of a box of half-size hx × hz centred at (x, z). */
const around = (x: number, z: number, hx: number, hz = hx): Box2 => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

export type JeongPose = 'seatedTea' | 'pouringTea';

export type Sarangchae = Location & {
  floorAt(x: number, z: number): number;
  /** The player's cushion: floor point (on the 대청) and the yaw that faces the table. */
  seat: { pos: Vec3; yaw: number };
  jeong: Figure;
  /** On the table between the seat and 정언각: where the letter lies. */
  letterAnchor: THREE.Object3D;
  mungap: THREE.Object3D;
  /** The 문갑's door pivot (rotation.y 0 = closed). */
  mungapDoor: THREE.Object3D;
  lamp: THREE.Object3D;
  teapot: THREE.Object3D;
  /** [guest cup (the player's), host cup]. */
  cups: [THREE.Object3D, THREE.Object3D];
  cushion: Interactable;
  exitGate: Interactable;
  setExitEnabled(on: boolean): void;
  /** Poses 정언각 and moves the teapot with him (on the table, or in his hand over the guest cup). */
  setJeongPose(p: JeongPose): void;
  /** Opens the 문갑 door: 0 = closed, 1 = wide open (turning `mungapDoor` directly also works). */
  setMungapOpen(amount: number): void;
  /** Static shadows: true once after 정언각, the teapot or the 문갑 door moved. */
  takeShadowUpdate(): boolean;
};

/** `onSit` / `onExit` run when the cushion ("앉기") / the gate ("나가기") is used. */
export function createSarangchae(opts: { onSit?: () => void; onExit?: () => void } = {}): Sarangchae {
  let exitEnabled = false;
  /** Static shadows: something that casts a shadow moved since the last `takeShadowUpdate`. */
  let shadowDirty = true;
  let doorSeen = NaN;

  const jeong = createFigure({ id: 'jeong', height: 1.68, build: 'broad', hat: 'none', robe: 'dopo', face: 'plain', beard: true });
  jeong.root.position.set(HOST.x, HALL.floorY + HOST.cushion, HOST.z);

  const table = makeTable();
  const lamp = makeLamp();
  const { mungap, door: mungapDoor } = makeMungap();
  const { pot: teapot, grip } = makeTeapot();
  const guestCup = makeCup('guestCup');
  const hostCup = makeCup('hostCup');
  const letterAnchor = new THREE.Object3D();
  letterAnchor.name = 'letterAnchor';
  letterAnchor.position.set(TABLE.x + 0.08, TABLE_TOP, TABLE.z + 0.02);

  // Pouring: the pot's handle in 정언각's right hand, tilted so the spout leans down toward the
  // guest side; the guest cup stands right under the spout. Measured once on the posed figure.
  const pourQuat = new THREE.Quaternion();
  const pourPos = new THREE.Vector3();
  {
    jeong.setPose(POSES.pouringTea);
    jeong.root.updateMatrixWorld(true);
    const hand = jeong.joints.wristR.localToWorld(new THREE.Vector3(0, -0.07, 0));
    const dir = new THREE.Vector3(0.3, 0, 1).normalize();
    pourQuat.setFromEuler(new THREE.Euler(0, Math.atan2(-dir.z, dir.x), -24 * DEG, 'YZX'));
    pourPos.copy(hand).sub(grip.clone().applyQuaternion(pourQuat));
    teapot.position.copy(pourPos);
    teapot.quaternion.copy(pourQuat);
    teapot.updateMatrixWorld(true);
    const tip = teapot.getObjectByName('spoutTip')!.getWorldPosition(new THREE.Vector3());
    guestCup.position.set(tip.x, TABLE_TOP, tip.z);
  }
  hostCup.position.set(TABLE.x + 0.2, TABLE_TOP, TABLE.z - 0.1);

  // Seated, he looks at his guest across the table rather than down at it.
  const seated = withPose(POSES.seatedTea, { neck: [0, 0, 0], head: [-3, 0, 0] });
  const setJeongPose = (p: JeongPose) => {
    jeong.setPose(p === 'seatedTea' ? seated : POSES.pouringTea);
    if (p === 'pouringTea') {
      teapot.position.copy(pourPos);
      teapot.quaternion.copy(pourQuat);
    } else {
      teapot.position.set(TABLE.x - 0.24, TABLE_TOP, TABLE.z - 0.08);
      teapot.quaternion.setFromEuler(new THREE.Euler(0, -15 * DEG, 0));
    }
    shadowDirty = true;
  };
  setJeongPose('seatedTea');

  const cushionMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.62), mat(G.cushion));
  cushionMesh.name = 'cushion';
  cushionMesh.position.set(SEAT.x, HALL.floorY + 0.035, SEAT.z);
  cushionMesh.castShadow = cushionMesh.receiveShadow = true;

  const gateLeaves = makeGateLeaves();

  const cushion: Interactable = { id: 'cushion', object: cushionMesh, label: '앉기', enabled: () => true, onUse: () => opts.onSit?.() };
  const exitGate: Interactable = { id: 'exitGate', object: gateLeaves, label: '나가기', enabled: () => exitEnabled, onUse: () => opts.onExit?.() };

  const floorAt = (x: number, z: number): number => {
    if (z <= HALL.frontZ && z >= HALL.backZ - 0.3 && Math.abs(x) <= HALL.halfW) return HALL.floorY;
    if (z > HALL.frontZ && z <= HALL.frontZ + STEP.depth && Math.abs(x) <= STEP.halfW) return STEP.y;
    return 0;
  };

  const mirror = (b: Box2): Box2[] => [b, { minX: -b.maxX, maxX: -b.minX, minZ: b.minZ, maxZ: b.maxZ }];
  const colliders: Box2[] = [
    // Yard walls (sides and the gate wall; the closed gate is part of it).
    ...mirror({ minX: YARD.wallX - 0.2, maxX: YARD.wallX + 0.3, minZ: -1, maxZ: YARD.gateZ + 0.3 }),
    { minX: -YARD.wallX, maxX: YARD.wallX, minZ: YARD.gateZ - 0.2, maxZ: YARD.gateZ + 0.3 },
    // Side rooms and the back wall.
    ...mirror({ minX: HALL.halfW, maxX: YARD.wallX, minZ: -7, maxZ: 0.1 }),
    { minX: -HALL.halfW - 0.1, maxX: HALL.halfW + 0.1, minZ: -7, maxZ: HALL.backZ },
    // The 대청's front edge, open only over the 섬돌.
    ...mirror({ minX: STEP.halfW, maxX: HALL.halfW, minZ: -0.05, maxZ: 0.1 }),
    // Front pillars.
    ...HALL.frontPillarsX.map((x) => around(x, HALL.pillarZ, 0.15)),
    // Furniture and 정언각.
    around(TABLE.x, TABLE.z, TABLE.width / 2, TABLE.depth / 2),
    around(HOST.x, HOST.z - 0.05, 0.55, 0.45),
    { minX: -1.15, maxX: 1.15, minZ: HALL.backZ, maxZ: HALL.backZ + 0.3 },
    around(mungap.position.x, mungap.position.z, 0.57, 0.19),
    around(lamp.position.x, lamp.position.z, 0.13),
  ];

  const loc: Sarangchae = {
    id: 'sarangchae',
    layer: 'present',
    shadows: 'static',
    colliders,
    spawn: { pos: { x: SARANGCHAE.spawn.x, y: 0, z: SARANGCHAE.spawn.z }, yaw: 0 },
    floorAt,
    seat: { pos: { x: SEAT.x, y: HALL.floorY, z: SEAT.z }, yaw: 0 },
    jeong,
    letterAnchor,
    mungap,
    mungapDoor,
    lamp,
    teapot,
    cups: [guestCup, hostCup],
    cushion,
    exitGate,
    interactables: [cushion, exitGate],
    setExitEnabled: (on) => {
      exitEnabled = on;
    },
    setJeongPose,
    setMungapOpen: (amount) => {
      mungapDoor.rotation.y = THREE.MathUtils.clamp(amount, 0, 1) * MUNGAP_OPEN;
    },
    takeShadowUpdate: () => {
      const door = mungapDoor.rotation.y;
      const moved = shadowDirty || door !== doorSeen;
      shadowDirty = false;
      doorSeen = door;
      return moved;
    },
    build(scene) {
      const root = new THREE.Group();
      root.name = 'sarangchae';
      root.add(buildArchitecture(), buildRoof(), buildYard(), buildFurnishings());
      root.add(table, lamp, mungap, teapot, guestCup, hostCup, letterAnchor, cushionMesh, gateLeaves, jeong.root);
      jeong.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
      });
      scene.add(root);
      addLights(scene);
      shadowDirty = true;
      scene.background = new THREE.Color(1, 1, 1);
      scene.fog = new THREE.FogExp2(0xffffff, 0.012);
    },
    dispose() {
      jeong.dispose();
    },
  };
  return loc;
}

function addLights(scene: THREE.Scene): void {
  // Morning sun, low from the yard side (east-south-east = +x, +z).
  const sun = new THREE.DirectionalLight(0xffffff, 4.2);
  const dir = new THREE.Vector3(0.5, 0.6, 0.62).normalize();
  sun.target.position.set(0, 0, 1);
  sun.position.copy(sun.target.position).addScaledVector(dir, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(SARANGCHAE.shadowMapSize, SARANGCHAE.shadowMapSize);
  const cam = sun.shadow.camera;
  cam.left = -12;
  cam.right = 12;
  cam.top = 12;
  cam.bottom = -12;
  cam.near = 1;
  cam.far = 60;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.03;
  const sky = new THREE.HemisphereLight(0xffffff, 0x9a9a9a, 1.3);
  // 마당 반사광: the sunlit yard throws light up and into the hall (no shadows: it is a fill),
  // lighting what faces the yard - the back wall, 정언각's face, the undersides of the eaves.
  const bounce = new THREE.DirectionalLight(0xffffff, 1.6);
  bounce.position.set(0, -0.35, 1).multiplyScalar(20);
  bounce.target.position.set(0, 0, 0);
  scene.add(sun, sun.target, sky, bounce, bounce.target);
}

/** 대청 floor, 섬돌, pillars, beams, walls, lifted doors, side rooms. */
function buildArchitecture(): THREE.Group {
  const kit = new Kit();
  const fy = HALL.floorY;
  const hw = HALL.halfW;
  const ww = HALL.wingHalfW;
  const pz = HALL.pillarZ;

  // 대청 floor (우물마루 read as a grid of darker 귀틀 lines), front edge board and the dark void under it.
  kit.span(G.maru, -hw, hw, fy - 0.03, fy, HALL.backZ, HALL.frontZ);
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) kit.span(G.maruLine, x - 0.03, x + 0.03, fy, fy + 0.004, HALL.backZ, HALL.frontZ - 0.1);
  for (const z of [-1.2, -2.4, -3.6]) kit.span(G.maruLine, -hw, hw, fy, fy + 0.004, z - 0.03, z + 0.03);
  kit.span(G.wood, -ww, ww, fy - 0.12, fy, HALL.frontZ - 0.12, HALL.frontZ);
  kit.span(G.void, -ww, ww, 0, fy - 0.12, HALL.frontZ - 0.2, HALL.frontZ - 0.1);
  // 섬돌.
  kit.span(G.stone, -STEP.halfW, STEP.halfW, 0, STEP.y, HALL.frontZ, HALL.frontZ + STEP.depth);

  // Pillars on 주춧돌: four along the front, and the back corners of the 대청.
  const pillar = (x: number, z: number, r = HALL.pillarR) => {
    kit.span(G.stone, x - 0.22, x + 0.22, 0, 0.18, z - 0.22, z + 0.22);
    kit.rod(G.wood, r, new THREE.Vector3(x, 0.18, z), new THREE.Vector3(x, HALL.beamY + 0.22, z), 12);
  };
  for (const x of HALL.frontPillarsX) pillar(x, pz);
  for (const x of [-ww, ww]) pillar(x, pz);
  for (const x of [-hw, hw]) pillar(x, HALL.backPillarZ);

  // Beams: 창방 along the front and back, 도리 on top, 대들보 front to back over each bay line.
  for (const z of [pz, HALL.backPillarZ]) {
    kit.span(G.wood, -ww - 0.1, ww + 0.1, HALL.beamY, HALL.beamY + 0.24, z - 0.11, z + 0.11);
    kit.rod(G.wood, 0.12, new THREE.Vector3(-7.1, HALL.purlinTopY - 0.12, z), new THREE.Vector3(7.1, HALL.purlinTopY - 0.12, z), 8);
  }
  for (const x of [-hw, -1.2, 1.2, hw]) {
    kit.span(G.wood, x - 0.15, x + 0.15, HALL.beamY + 0.12, HALL.beamY + 0.5, HALL.backPillarZ - 0.1, pz + 0.12);
    // 동자주 under the middle purlins, 판대공 under the ridge.
    for (const z of [-1.3, -3.5]) kit.span(G.wood, x - 0.08, x + 0.08, HALL.beamY + 0.5, rafterY(z) - 0.2, z - 0.08, z + 0.08);
    kit.span(G.wood, x - 0.07, x + 0.07, HALL.beamY + 0.5, HALL.ridgeTopY - 0.2, HALL.ridgeZ - 0.2, HALL.ridgeZ + 0.2);
  }
  for (const z of [-1.3, -3.5]) kit.rod(G.wood, 0.11, new THREE.Vector3(-7.1, rafterY(z) - 0.11, z), new THREE.Vector3(7.1, rafterY(z) - 0.11, z), 8);
  kit.rod(G.wood, 0.13, new THREE.Vector3(-7.1, HALL.ridgeTopY - 0.13, HALL.ridgeZ), new THREE.Vector3(7.1, HALL.ridgeTopY - 0.13, HALL.ridgeZ), 8);

  // Back wall of the 대청: plaster in a dark timber frame.
  const bz0 = HALL.backZ - 0.2;
  const bz1 = HALL.backZ;
  kit.span(G.backWall, -hw, hw, fy, HALL.beamY, bz0, bz1 - 0.02);
  for (const [y0, y1] of [
    [fy, fy + 0.12],
    [1.55, 1.63],
    [2.45, 2.55],
  ]) kit.span(G.woodDark, -hw, hw, y0, y1, bz1 - 0.03, bz1 + 0.01);
  for (const x of [-1.2, 1.2]) kit.span(G.woodDark, x - 0.08, x + 0.08, fy, HALL.beamY, bz1 - 0.03, bz1 + 0.01);

  // Side walls of the 대청: four 분합 lattice doors each side, closed.
  for (const sx of [-1, 1]) {
    const x = sx * hw;
    kit.span(G.woodDark, x - 0.08, x + 0.08, fy, fy + 0.07, HALL.backZ, pz);
    kit.span(G.woodDark, x - 0.08, x + 0.08, 2.45, 2.55, HALL.backZ, pz);
    kit.span(G.plaster, x - 0.06, x + 0.06, 2.55, HALL.beamY + 0.5, HALL.backZ, pz);
    const n = 4;
    const len = pz - HALL.backZ - 0.2;
    for (let i = 0; i < n; i++) {
      const zc = HALL.backZ + 0.1 + (len * (i + 0.5)) / n;
      placePanel(kit, len / n - 0.01, 2.45 - fy - 0.07, new THREE.Vector3(x, fy + 0.07, zc), new THREE.Euler(0, -sx * Math.PI / 2, 0));
    }
  }

  // The front: sill and lintel between the pillars; the 들어열개 doors folded in pairs and lifted
  // to lie flat under the ceiling, hung on 들쇠.
  kit.span(G.woodDark, -hw, hw, fy, fy + 0.06, pz - 0.08, pz + 0.08);
  kit.span(G.woodDark, -hw, hw, 2.5, 2.6, pz - 0.08, pz + 0.08);
  kit.span(G.plaster, -hw, hw, 2.6, HALL.beamY, pz - 0.06, pz + 0.04);
  const doorH = 2.5 - fy - 0.06;
  for (const xc of [-2.4, 0, 2.4]) {
    for (const s of [-1, 1]) {
      const x = xc + s * 0.56;
      placePanel(kit, 1.06, doorH, new THREE.Vector3(x, 2.62, pz - 0.05), new THREE.Euler(-Math.PI / 2, 0, 0));
      kit.span(G.lattice, x - 0.5, x + 0.5, 2.645, 2.665, pz - 0.05 - doorH, pz - 0.05 + 0.02); // the second leaf of the pair
      const hookZ = pz - 0.05 - doorH + 0.08;
      kit.rod(G.ink, 0.012, new THREE.Vector3(x, 2.6, hookZ), new THREE.Vector3(x, rafterY(hookZ) - 0.05, hookZ), 4);
    }
  }

  // Side rooms (closed): under-floor void, 머름 panel, two lattice doors, plaster up to the beam.
  for (const sx of [-1, 1]) {
    const x0 = sx * (hw + 0.13);
    const x1 = sx * (ww - 0.13);
    const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)];
    kit.span(G.wood, a, b, fy - 0.05, fy + 0.07, pz - 0.08, pz + 0.08);
    kit.span(G.wood, a, b, fy + 0.07, 0.88, pz - 0.05, pz + 0.03);
    kit.span(G.woodDark, a, b, 0.86, 0.92, pz - 0.08, pz + 0.08);
    kit.span(G.woodDark, a, b, 2.45, 2.55, pz - 0.08, pz + 0.08);
    kit.span(G.plaster, a, b, 2.55, HALL.beamY, pz - 0.06, pz + 0.04);
    const w = (b - a) / 2;
    for (const k of [0, 1]) placePanel(kit, w - 0.04, 2.45 - 0.92, new THREE.Vector3(a + w * (k + 0.5), 0.92, pz), new THREE.Euler(0, 0, 0));
    // Their side walls toward the yard edge, plaster.
    kit.span(G.plaster, sx * ww - 0.1, sx * ww + 0.1, 0, HALL.beamY, HALL.backPillarZ, pz);
  }
  const g = kit.build('architecture');
  g.add(gableFills());
  return g;
}

/** Plaster triangles closing the gables over the 대청's side walls and the building's ends. */
function gableFills(): THREE.Group {
  const shape = new THREE.Shape();
  const y0 = HALL.beamY + 0.5;
  // In the zy plane, as (−z, y).
  shape.moveTo(-HALL.pillarZ, y0);
  shape.lineTo(-HALL.pillarZ, rafterY(HALL.pillarZ));
  shape.lineTo(-HALL.ridgeZ, HALL.ridgeTopY);
  shape.lineTo(-HALL.backPillarZ, rafterY(HALL.backPillarZ));
  shape.lineTo(-HALL.backPillarZ, y0);
  shape.lineTo(-HALL.pillarZ, y0);
  const geom = new THREE.ShapeGeometry(shape);
  const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(G.plaster, G.plaster, G.plaster), side: THREE.DoubleSide });
  const g = new THREE.Group();
  for (const x of [-HALL.halfW, HALL.halfW, -HALL.wingHalfW, HALL.wingHalfW]) {
    const mesh = new THREE.Mesh(geom, m);
    mesh.rotation.y = Math.PI / 2;
    mesh.position.x = x;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    g.add(mesh);
  }
  return g;
}

/** Rafters (서까래) under board sheathing and a dark tiled 맞배 roof with tile rows and a ridge. */
function buildRoof(): THREE.Group {
  const kit = new Kit();
  const x0 = -7.1;
  const x1 = 7.1;
  const ridge = new THREE.Vector3(0, HALL.ridgeTopY, HALL.ridgeZ);
  for (const side of [1, -1]) {
    const eaveZ = side > 0 ? HALL.pillarZ + HALL.eaveOut : HALL.backPillarZ - HALL.eaveOut;
    const eaveY = rafterY(eaveZ);
    const r = 0.055;
    for (let x = x0 + 0.1; x <= x1 - 0.05; x += 0.3) {
      kit.rod(G.wood, r, new THREE.Vector3(x, ridge.y + r, ridge.z), new THREE.Vector3(x, eaveY + r, eaveZ), 6);
    }
    const a = new THREE.Vector3(0, ridge.y, ridge.z);
    const b = new THREE.Vector3(0, eaveY, eaveZ);
    kit.board(G.boards, x1 - x0, 0.03, a, b, 2 * r + 0.015);
    kit.board(G.tile, x1 - x0 + 0.1, 0.16, a, b, 2 * r + 0.03 + 0.08);
    for (let x = x0 + 0.1; x <= x1; x += 0.27) {
      kit.board(G.tileRow, 0.1, 0.07, new THREE.Vector3(x, a.y, a.z), new THREE.Vector3(x, b.y, b.z), 2 * r + 0.03 + 0.16 + 0.035);
    }
  }
  kit.span(G.tile, x0 - 0.15, x1 + 0.15, HALL.ridgeTopY + 0.15, HALL.ridgeTopY + 0.6, HALL.ridgeZ - 0.22, HALL.ridgeZ + 0.22);
  kit.span(G.tile, x0 - 0.1, x1 + 0.1, HALL.ridgeTopY + 0.6, HALL.ridgeTopY + 0.7, HALL.ridgeZ - 0.12, HALL.ridgeZ + 0.12);
  // The ridge ends sweep up a little.
  for (const sx of [-1, 1]) kit.box(G.tile, 0.6, 0.4, 0.42, new THREE.Vector3(sx * (x1 + 0.2), HALL.ridgeTopY + 0.5, HALL.ridgeZ), new THREE.Euler(0, 0, sx * 18 * DEG));
  return kit.build('roof');
}

/** Packed-earth yard, low walls with tiled caps, and the 대문 frame with its little roof. */
function buildYard(): THREE.Group {
  const kit = new Kit();
  kit.add(G.earth, new THREE.PlaneGeometry(24, 26).rotateX(-Math.PI / 2), new THREE.Vector3(0, 0, 0));
  // 디딤돌: flat stepping stones from the gate to the 섬돌 (flush enough to walk over).
  for (let i = 0; i < 6; i++) {
    const z = 1.3 + i * 1.15;
    const x = (i % 2 === 0 ? 1 : -1) * 0.12;
    kit.box(G.stone, 0.62 - (i % 3) * 0.05, 0.05, 0.48 + (i % 2) * 0.06, new THREE.Vector3(x, 0.025, z), new THREE.Euler(0, (i % 3 - 1) * 9 * DEG, 0));
  }
  const wx = YARD.wallX;
  const gz = YARD.gateZ;
  const gh = YARD.gateHalfW;
  for (const sx of [-1, 1]) {
    wallRun(kit, 'z', HALL.pillarZ - 0.3, gz + 0.2, sx * wx);
    wallRun(kit, 'x', Math.min(sx * (gh + 0.12), sx * (wx + 0.2)), Math.max(sx * (gh + 0.12), sx * (wx + 0.2)), gz);
  }
  // Gate frame, threshold and its little gabled roof.
  for (const sx of [-1, 1]) kit.span(G.gate, sx * gh - 0.12, sx * gh + 0.12, 0, 2.7, gz - 0.12, gz + 0.12);
  kit.span(G.gate, -gh - 0.2, gh + 0.2, 2.36, 2.54, gz - 0.1, gz + 0.1);
  kit.span(G.gate, -gh, gh, 0, 0.12, gz - 0.1, gz + 0.1);
  for (const side of [1, -1]) {
    const a = new THREE.Vector3(0, 3.15, gz);
    const b = new THREE.Vector3(0, 2.62, gz + side * 0.95);
    kit.board(G.tile, 2 * gh + 1.0, 0.14, a, b, 0.07);
    for (let x = -gh - 0.4; x <= gh + 0.45; x += 0.27) kit.board(G.tileRow, 0.09, 0.06, new THREE.Vector3(x, a.y, a.z), new THREE.Vector3(x, b.y, b.z), 0.17);
  }
  kit.span(G.tile, -gh - 0.6, gh + 0.6, 3.15, 3.32, gz - 0.12, gz + 0.12);
  return kit.build('yard');
}

/** 보료 with an 안석 for the host, and the 병풍 behind him. */
function buildFurnishings(): THREE.Group {
  const kit = new Kit();
  const fy = HALL.floorY;
  kit.span(G.boryo, HOST.x - 0.55, HOST.x + 0.55, fy, fy + HOST.cushion, HOST.z - 0.45, HOST.z + 0.35);
  kit.box(G.boryo, 0.85, 0.5, 0.16, new THREE.Vector3(HOST.x, fy + HOST.cushion + 0.24, HOST.z - 0.5), new THREE.Euler(-12 * DEG, 0, 0));

  // 병풍: six panels in a zigzag, dark frames round pale paper, an ink bamboo stalk on each.
  const n = 6;
  const pw = 0.36;
  const ph = 1.55;
  const z0 = HALL.backZ + 0.18;
  for (let i = 0; i < n; i++) {
    const x = -((n - 1) * pw) / 2 + i * pw;
    const turn = (i % 2 === 0 ? 1 : -1) * 18 * DEG;
    const prev = kit.frame;
    kit.frame = new THREE.Matrix4().compose(new THREE.Vector3(x, fy, z0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), ONE);
    const w = pw / Math.cos(18 * DEG) / 2;
    kit.span(G.screenFrame, -w, w, 0, 0.12, -0.02, 0.02);
    kit.span(G.screenFrame, -w, w, ph - 0.05, ph, -0.02, 0.02);
    kit.span(G.screenFrame, -w, -w + 0.035, 0, ph, -0.02, 0.02);
    kit.span(G.screenFrame, w - 0.035, w, 0, ph, -0.02, 0.02);
    kit.span(G.screenPaper, -w + 0.035, w - 0.035, 0.12, ph - 0.05, -0.012, 0.012);
    const sx = (i % 3) * 0.04 - 0.04;
    kit.span(G.ink, sx - 0.008, sx + 0.008, 0.25, ph - 0.25 - (i % 2) * 0.2, 0.012, 0.02);
    for (const [ly, dx] of [
      [0.75, 1],
      [1.0, -1],
      [1.15, 1],
    ]) kit.box(G.ink, 0.12, 0.012, 0.006, new THREE.Vector3(sx + dx * 0.055, ly + i * 0.02, 0.018), new THREE.Euler(0, 0, -dx * 25 * DEG));
    kit.frame = prev;
  }
  return kit.build('furnishings');
}
