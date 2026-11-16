import * as THREE from 'three';
import { markNoOutlineNoRay } from '../engine/layers';

export type Joint =
  | 'pelvis'
  | 'spine'
  | 'neck'
  | 'head'
  | 'shoulderL'
  | 'elbowL'
  | 'wristL'
  | 'shoulderR'
  | 'elbowR'
  | 'wristR'
  | 'hipL'
  | 'kneeL'
  | 'hipR'
  | 'kneeR';

export const JOINTS: readonly Joint[] = [
  'pelvis',
  'spine',
  'neck',
  'head',
  'shoulderL',
  'elbowL',
  'wristL',
  'shoulderR',
  'elbowR',
  'wristR',
  'hipL',
  'kneeL',
  'hipR',
  'kneeR',
];

/** Euler angles in degrees (three's default 'XYZ' order), per joint. Unnamed joints rest. */
export type Pose = Partial<Record<Joint, [number, number, number]>>;
export type Hat = 'gat' | 'gwanmo' | 'none';
export type FaceMode = 'plain' | 'fog';

export interface FigureSpec {
  id: string;
  /** Metres, crown of the head (without hat). Default 1.65. */
  height: number;
  build: 'slim' | 'broad';
  hat: Hat;
  robe: 'dopo' | 'gwanbok';
  face: FaceMode;
  /** Only the forearm sleeves and hands (the joints all exist). */
  handsOnly?: boolean;
  /** Moustache and chin beard (older men). */
  beard?: boolean;
}

export interface Figure {
  root: THREE.Group;
  joints: Record<Joint, THREE.Object3D>;
  setPose(p: Pose): void;
  setFace(f: FaceMode): void;
  dispose(): void;
}

/**
 * Body measures in metres for a 1.65 m figure; other heights scale uniformly. Rest pose: standing,
 * arms down, facing +Z, the figure's left at +X. Limbs hang along -Y from their joint.
 */
export const BODY = {
  height: 1.65,
  pelvisY: 0.9,
  hip: { x: 0.09, y: -0.06 },
  thigh: 0.4,
  shin: 0.38,
  /** Ankle above the sole. */
  ankle: 0.06,
  neckY: 0.47,
  headY: 0.07,
  /** Head centre above the head joint, and its radius. */
  headC: 0.1,
  headR: 0.112,
  shoulderY: 0.42,
  shoulderX: { slim: 0.185, broad: 0.22 },
  upperArm: 0.29,
  forearm: 0.25,
  /** Clearance kept under each part when grounding a pose. */
  clear: { sole: 0, knee: 0.07, seat: 0.17 },
} as const;

const DEG = Math.PI / 180;

/** Greys for the one-bit pass: light robes read as paper, hats and shoes as ink. */
const GREY = {
  dopo: 0.86,
  gwanbok: 0.36,
  skin: 0.7,
  hat: 0.05,
  brim: 0.45,
  hair: 0.1,
  dark: 0.14,
  trousers: 0.9,
  badge: 0.82,
  collar: 0.97,
  feature: 0.04,
} as const;

/** Tone of the fog over a face: dense, mid-dark, unlit. */
const FOG_FACE = { grey: 0.2, opacity: 0.93, radius: 0.175 } as const;

/** A small noisy blotch texture so the fog reads as a smudge, not a flat disc. */
function smudgeTexture(seed: number): THREE.DataTexture {
  const n = 8;
  const data = new Uint8Array(n * n * 4);
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < n * n; i++) {
    const v = Math.round(255 * (0.35 + 0.65 * rnd()));
    data.set([v, v, v, 255], i * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A low-poly posable person in Joseon dress, built from simple solids: a lathe robe that flares
 * below the knee, a faceted head, a 갓 (gat: crown + wide brim) or 관모 (gwanmo: cap with side
 * wings), sleeved arms with elbow joints and box hands. The root sits at the feet (y = 0) and faces
 * +Z. `setPose` replaces the pose and then lowers or raises the pelvis so the lowest of soles,
 * knees and seat touches the floor (seated poses sit on the floor).
 */
export function createFigure(spec: FigureSpec): Figure {
  const root = new THREE.Group();
  root.name = `figure:${spec.id}`;
  const body = new THREE.Group();
  body.name = 'body';
  body.scale.setScalar((spec.height || BODY.height) / BODY.height);
  root.add(body);

  const broad = spec.build === 'broad';
  const sx = broad ? 1.2 : 1; // body width factor
  const shoulderX = broad ? BODY.shoulderX.broad : BODY.shoulderX.slim;

  const mats = new Map<string, THREE.MeshLambertMaterial>();
  const mat = (grey: number, opts: { double?: boolean } = {}) => {
    const key = `${grey}:${opts.double ? 2 : 1}`;
    let m = mats.get(key);
    if (!m) {
      m = new THREE.MeshLambertMaterial({
        color: new THREE.Color(grey, grey, grey),
        flatShading: true,
        side: opts.double ? THREE.DoubleSide : THREE.FrontSide,
      });
      mats.set(key, m);
    }
    return m;
  };
  const robeGrey = spec.robe === 'gwanbok' ? GREY.gwanbok : GREY.dopo;

  const joint = (name: Joint, parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const g = new THREE.Group();
    g.name = name;
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const mesh = (
    name: string,
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    material: THREE.Material,
    pos: [number, number, number] = [0, 0, 0],
    rot: [number, number, number] = [0, 0, 0],
    scale: [number, number, number] = [1, 1, 1],
  ) => {
    const m = new THREE.Mesh(geo, material);
    m.name = name;
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.scale.set(...scale);
    parent.add(m);
    return m;
  };
  /** Lathe from (radius, y) points, `segments` around. */
  const lathe = (pts: [number, number][], segments = 12, phiStart = 0, phiLength = Math.PI * 2) =>
    new THREE.LatheGeometry(
      pts.map(([r, y]) => new THREE.Vector2(r, y)),
      segments,
      phiStart,
      phiLength,
    );

  // -- Skeleton ----------------------------------------------------------------
  const pelvis = joint('pelvis', body, 0, BODY.pelvisY);
  const spine = joint('spine', pelvis, 0, 0);
  const neck = joint('neck', spine, 0, BODY.neckY);
  const head = joint('head', neck, 0, BODY.headY);
  const shoulderL = joint('shoulderL', spine, shoulderX, BODY.shoulderY);
  const elbowL = joint('elbowL', shoulderL, 0, -BODY.upperArm);
  const wristL = joint('wristL', elbowL, 0, -BODY.forearm);
  const shoulderR = joint('shoulderR', spine, -shoulderX, BODY.shoulderY);
  const elbowR = joint('elbowR', shoulderR, 0, -BODY.upperArm);
  const wristR = joint('wristR', elbowR, 0, -BODY.forearm);
  const hipL = joint('hipL', pelvis, BODY.hip.x, BODY.hip.y);
  const kneeL = joint('kneeL', hipL, 0, -BODY.thigh);
  const hipR = joint('hipR', pelvis, -BODY.hip.x, BODY.hip.y);
  const kneeR = joint('kneeR', hipR, 0, -BODY.thigh);
  const joints: Record<Joint, THREE.Object3D> = {
    pelvis,
    spine,
    neck,
    head,
    shoulderL,
    elbowL,
    wristL,
    shoulderR,
    elbowR,
    wristR,
    hipL,
    kneeL,
    hipR,
    kneeR,
  };

  // -- Hands and sleeves (always) ----------------------------------------------
  // Wide 도포 / 단령 sleeves: a cylinder flaring toward the cuff, flattened front to back.
  for (const [side, elbow, wrist] of [
    ['L', elbowL, wristL],
    ['R', elbowR, wristR],
  ] as const) {
    const sleeveLen = BODY.forearm - 0.02;
    const cuff = new THREE.CylinderGeometry(0.125, 0.085, sleeveLen, 10, 1, true);
    const sleeve = mesh(`sleeve${side}`, elbow, cuff, mat(robeGrey, { double: true }), [0, -sleeveLen / 2 + 0.01, 0], [0, 0, 0], [0.85, 1, 1.1]);
    if (spec.handsOnly) {
      // No upper arm hides the elbow end: close it, and darken the inside of the cuff so the
      // opening reads as a sleeve around the wrist rather than a hollow tube.
      mesh(`sleeveCap${side}`, sleeve, new THREE.CircleGeometry(0.125, 10), mat(robeGrey, { double: true }), [0, sleeveLen / 2, 0], [-Math.PI / 2, 0, 0]);
      mesh(`cuffInside${side}`, sleeve, new THREE.CircleGeometry(0.083, 10), mat(GREY.dark, { double: true }), [0, -sleeveLen / 2 + 0.025, 0], [-Math.PI / 2, 0, 0]);
    }
    const hand = mesh(`hand${side}`, wrist, new THREE.BoxGeometry(0.04, 0.11, 0.085), mat(GREY.skin), [0, -0.065, 0.005]);
    mesh(`thumb${side}`, hand, new THREE.BoxGeometry(0.03, 0.055, 0.03), mat(GREY.skin), [0, 0.01, 0.05], [0.5, 0, 0]);
  }

  // Derived parts that follow the pose (see setPose).
  let backPanel: THREE.Object3D | null = null;
  const sashEnds: THREE.Object3D[] = [];
  /** Skirt halves, back panel, trousers and shoes: hidden while seated (the lap mound covers them). */
  const legParts: THREE.Object3D[] = [];
  let lap: THREE.Object3D | null = null;
  let features: THREE.Group | null = null;
  let fog: THREE.Mesh | null = null;

  if (!spec.handsOnly) {
    // -- Torso: waist → shoulders → neck, wider than deep --------------------
    const torso = lathe(
      [
        [0, -0.03],
        [0.155, -0.03],
        [0.16, 0.1],
        [0.172, 0.25],
        [0.18, 0.33],
        [0.165, 0.4],
        [0.125, 0.448],
        [0.06, 0.48],
        [0, 0.48],
      ],
      12,
    );
    mesh('torso', spine, torso, mat(robeGrey), [0, 0, 0], [0, 0, 0], [sx, 1, broad ? 0.82 : 0.74]);
    const front = (broad ? 0.82 : 0.74) * 0.17; // chest surface, z

    if (spec.robe === 'dopo') {
      // Crossed collar (깃): a white V on the chest.
      for (const s of [1, -1]) {
        mesh('collar', spine, new THREE.BoxGeometry(0.035, 0.22, 0.02), mat(GREY.collar), [s * 0.045, 0.37, front + 0.01], [-0.12, 0, s * 0.5]);
      }
      // 세조대: a thin cord tied high on the chest, ends hanging.
      mesh('sash', spine, new THREE.TorusGeometry(0.17, 0.012, 4, 16), mat(GREY.dark), [0, 0.27, 0], [Math.PI / 2, 0, 0], [sx * 1.04, broad ? 0.86 : 0.78, 1]);
      for (const s of [1, -1]) {
        sashEnds.push(mesh('sashEnd', spine, new THREE.CylinderGeometry(0.01, 0.01, 0.42, 4), mat(GREY.dark), [s * 0.04, 0.06, front + 0.025], [0.08, 0, 0]));
      }
    } else {
      // 단령: round collar, rank badge (흉배), stiff belt (각대) slung low in front.
      mesh('collar', spine, new THREE.TorusGeometry(0.075, 0.018, 4, 12), mat(GREY.gwanbok), [0, 0.455, 0.02], [Math.PI / 2 - 0.25, 0, 0]);
      mesh('badge', spine, new THREE.BoxGeometry(0.17, 0.17, 0.015), mat(GREY.badge), [0, 0.28, front + 0.01]);
      mesh('belt', spine, new THREE.TorusGeometry(0.175, 0.02, 4, 16), mat(GREY.dark), [0, 0.1, 0.01], [Math.PI / 2 + 0.18, 0, 0], [sx * 1.08, broad ? 0.92 : 0.86, 1]);
    }

    // -- Arms: upper sleeve; hands and cuffs above ---------------------------
    for (const [side, shoulder] of [
      ['L', shoulderL],
      ['R', shoulderR],
    ] as const) {
      const upper = new THREE.CylinderGeometry(0.075, 0.07, BODY.upperArm + 0.04, 10);
      mesh(`upperArm${side}`, shoulder, upper, mat(robeGrey), [0, -(BODY.upperArm + 0.04) / 2 + 0.03, 0]);
    }

    // -- Neck and head -------------------------------------------------------
    mesh('neckMesh', neck, new THREE.CylinderGeometry(0.048, 0.055, 0.11, 8), mat(GREY.skin), [0, 0.04, 0]);
    mesh('headMesh', head, new THREE.IcosahedronGeometry(BODY.headR, 1), mat(GREY.skin), [0, BODY.headC, 0.005], [0, 0, 0], [0.9, 1.06, 0.98]);
    // Hair: a dark cap over the crown and the back of the head.
    mesh('hair', head, new THREE.SphereGeometry(BODY.headR * 1.04, 10, 5, 0, Math.PI * 2, 0, 1.25), mat(GREY.hair), [0, BODY.headC + 0.005, -0.006], [-0.55, 0, 0], [0.92, 1.05, 1.0]);
    // Ears, so the head reads from the front.
    for (const s of [1, -1]) {
      mesh('ear', head, new THREE.BoxGeometry(0.02, 0.05, 0.03), mat(GREY.skin), [s * 0.1, BODY.headC - 0.005, 0]);
    }
    // 망건: a dark band across the forehead.
    mesh('mang', head, new THREE.CylinderGeometry(0.106, 0.104, 0.03, 12, 1, true), mat(GREY.dark, { double: true }), [0, BODY.headC + 0.065, 0], [-0.12, 0, 0]);

    const hatY = BODY.headC + 0.075;
    if (spec.hat === 'gat') {
      // The brim is open horsehair: a mid grey, so it dithers instead of blotting out the face.
      mesh('gatBrim', head, new THREE.CylinderGeometry(0.215, 0.215, 0.008, 20), mat(GREY.brim), [0, hatY, 0]);
      mesh('gatCrown', head, new THREE.CylinderGeometry(0.07, 0.085, 0.15, 12), mat(GREY.hat), [0, hatY + 0.075, 0]);
      // 갓끈: strings under the chin.
      for (const s of [1, -1]) {
        mesh('gatString', head, new THREE.CylinderGeometry(0.005, 0.005, 0.2, 3), mat(GREY.hat), [s * 0.075, BODY.headC - 0.01, 0.05], [0.25, 0, s * 0.35]);
      }
    } else if (spec.hat === 'gwanmo') {
      mesh('gwanmoCrown', head, new THREE.CylinderGeometry(0.11, 0.115, 0.075, 12), mat(GREY.hat), [0, hatY - 0.005, 0]);
      mesh('gwanmoBack', head, new THREE.CylinderGeometry(0.075, 0.09, 0.13, 12), mat(GREY.hat), [0, hatY + 0.05, -0.04]);
      // 사모 날개: rounded wings sticking out to the sides at the back.
      for (const s of [1, -1]) {
        mesh('gwanmoWing', head, new THREE.CylinderGeometry(0.045, 0.045, 0.008, 10), mat(GREY.hat), [s * 0.17, hatY + 0.06, -0.06], [Math.PI / 2, 0, s * 0.12], [1.9, 1, 1]);
      }
    } else {
      // Bare head: the 상투 topknot.
      mesh('topknot', head, new THREE.CylinderGeometry(0.025, 0.032, 0.06, 6), mat(GREY.hair), [0, BODY.headC + 0.125, -0.01]);
    }

    // -- Face: a few marks that survive one bit at ~40 px -------------------
    features = new THREE.Group();
    features.name = 'faceFeatures';
    head.add(features);
    const fy = BODY.headC;
    const fz = 0.094;
    const ink = mat(GREY.feature);
    for (const s of [1, -1]) {
      mesh('eye', features, new THREE.BoxGeometry(0.034, 0.013, 0.02), ink, [s * 0.038, fy + 0.012, fz]);
      mesh('brow', features, new THREE.BoxGeometry(0.046, 0.013, 0.02), ink, [s * 0.04, fy + 0.042, fz - 0.004], [0, 0, s * -0.18]);
    }
    mesh('nose', features, new THREE.BoxGeometry(0.024, 0.045, 0.03), mat(GREY.skin), [0, fy - 0.012, fz + 0.012], [0.25, 0, 0]);
    if (spec.beard) {
      mesh('moustache', features, new THREE.BoxGeometry(0.06, 0.014, 0.02), ink, [0, fy - 0.045, fz + 0.002], [0, 0, 0]);
      mesh('beard', features, new THREE.ConeGeometry(0.035, 0.12, 6), ink, [0, fy - 0.11, fz - 0.02], [Math.PI + 0.25, 0, 0]);
    } else {
      mesh('mouth', features, new THREE.BoxGeometry(0.032, 0.01, 0.02), ink, [0, fy - 0.045, fz - 0.004]);
    }

    // Fog face: a dense, unlit, half-transparent blotch over the head. Colour pass only.
    const fogMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(FOG_FACE.grey, FOG_FACE.grey, FOG_FACE.grey),
      map: smudgeTexture(hashId(spec.id)),
      transparent: true,
      opacity: FOG_FACE.opacity,
      depthWrite: false,
    });
    fog = mesh('faceFog', head, new THREE.IcosahedronGeometry(FOG_FACE.radius, 1), fogMat, [0, BODY.headC - 0.01, 0.03], [0, 0, 0], [1, 1.05, 0.9]);
    fog.renderOrder = 10;
    markNoOutlineNoRay(fog);

    // -- Robe below the waist ------------------------------------------------
    // Hip cover around the joints.
    mesh('waist', pelvis, lathe([[0.16, 0.02], [0.185, -0.12], [0.2, -0.2]], 12), mat(robeGrey, { double: true }), [0, 0, 0], [0, 0, 0], [sx, 1, 0.82]);
    // Each thigh carries half the skirt: a flared tube to below the knee. Seated, they drape the lap.
    for (const [side, hip] of [
      ['L', hipL],
      ['R', hipR],
    ] as const) {
      const skirt = lathe([[0.12, 0.08], [0.14, -0.1], [0.18, -0.35], [0.215, -0.56]], 12);
      legParts.push(mesh(`skirt${side}`, hip, skirt, mat(robeGrey, { double: true }), [0, 0, 0], [0, 0, 0], [sx, 1, 0.95]));
    }
    // Back panel (뒷자락): hangs behind; seated, it swings back onto the floor.
    const panel = new THREE.Group();
    panel.name = 'backPanel';
    panel.position.set(0, -0.04, 0);
    pelvis.add(panel);
    mesh('backPanelMesh', panel, lathe([[0.19, 0], [0.22, -0.3], [0.26, -0.63]], 8, Math.PI / 2 + 0.25, Math.PI - 0.5), mat(robeGrey, { double: true }), [0, 0, 0], [0, 0, 0], [sx, 1, 0.85]);
    backPanel = panel;
    legParts.push(panel);
    // Seated on the floor, the robe falls over the folded legs as one wide low mound (unit
    // height, scaled to the pelvis height in setPose); the leg parts are hidden then.
    lap = mesh(
      'lap',
      pelvis,
      lathe([[0.17, 0.02], [0.2, -0.25], [0.3, -0.6], [0.4, -0.86], [0.42, -1]], 14),
      mat(robeGrey, { double: true }),
      [0, 0, 0.1],
      [0, 0, 0],
      [sx * 1.05, 1, 0.78],
    );
    lap.visible = false;

    // -- Legs: trousers and shoes, mostly under the robe ---------------------
    for (const [side, hip, knee] of [
      ['L', hipL, kneeL],
      ['R', hipR, kneeR],
    ] as const) {
      legParts.push(
        mesh(`thigh${side}`, hip, new THREE.CylinderGeometry(0.075, 0.065, BODY.thigh, 8), mat(GREY.trousers), [0, -BODY.thigh / 2, 0]),
        mesh(`shin${side}`, knee, new THREE.CylinderGeometry(0.062, 0.05, BODY.shin, 8), mat(GREY.trousers), [0, -BODY.shin / 2, 0]),
        mesh(`shoe${side}`, knee, new THREE.BoxGeometry(0.085, 0.06, 0.23), mat(GREY.dark), [0, -BODY.shin - BODY.ankle / 2, 0.05]),
      );
    }
  }

  // -- Pose ------------------------------------------------------------------
  const tmp = new THREE.Vector3();
  const inv = new THREE.Matrix4();
  const inBody = (o: THREE.Object3D, x: number, y: number, z: number) =>
    tmp.set(x, y, z).applyMatrix4(o.matrixWorld).applyMatrix4(inv).clone();

  const ground = () => {
    pelvis.position.y = BODY.pelvisY;
    body.updateMatrixWorld(true);
    inv.copy(body.matrixWorld).invert();
    const soleL = inBody(kneeL, 0, -BODY.shin - BODY.ankle, 0.05).y - BODY.clear.sole;
    const soleR = inBody(kneeR, 0, -BODY.shin - BODY.ankle, 0.05).y - BODY.clear.sole;
    const toeL = inBody(kneeL, 0, -BODY.shin - BODY.ankle, 0.16).y;
    const toeR = inBody(kneeR, 0, -BODY.shin - BODY.ankle, 0.16).y;
    const knL = inBody(kneeL, 0, 0, 0).y - BODY.clear.knee;
    const knR = inBody(kneeR, 0, 0, 0).y - BODY.clear.knee;
    const seat = inBody(pelvis, 0, 0, 0).y - BODY.clear.seat;
    const low = Math.min(soleL, soleR, toeL, toeR, knL, knR, seat);
    pelvis.position.y -= low;

    // How far the thighs have come forward (0 standing … 1 seated), from their direction.
    const thighZ = (hip: THREE.Object3D) => {
      const a = inBody(hip, 0, 0, 0);
      const b = inBody(hip, 0, -1, 0);
      return b.sub(a).z;
    };
    const seated = THREE.MathUtils.clamp((thighZ(hipL) + thighZ(hipR)) / 2 / 0.6, 0, 1);
    if (backPanel) {
      // Seated, the back of the robe folds under and pools a little behind.
      backPanel.rotation.x = seated * 80 * DEG;
      backPanel.scale.y = 1 - 0.55 * seated;
    }
    for (const end of sashEnds) end.visible = seated < 0.5;
    const sitting = seated > 0.5;
    if (lap) {
      lap.visible = sitting;
      lap.scale.y = Math.max(0.05, pelvis.position.y);
    }
    for (const part of legParts) part.visible = !sitting;
    body.updateMatrixWorld(true);
  };

  const setPose = (p: Pose) => {
    for (const j of JOINTS) joints[j].rotation.set(0, 0, 0);
    for (const j of JOINTS) {
      const r = p[j];
      if (r) joints[j].rotation.set(r[0] * DEG, r[1] * DEG, r[2] * DEG);
    }
    ground();
  };

  const setFace = (f: FaceMode) => {
    if (features) features.visible = f === 'plain';
    if (fog) fog.visible = f === 'fog';
  };

  const dispose = () => {
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      for (const x of [m.material].flat()) {
        const map = (x as THREE.MeshBasicMaterial).map;
        if (map) map.dispose();
        x.dispose();
      }
    });
  };

  setPose({});
  setFace(spec.face);
  return { root, joints, setPose, setFace, dispose };
}
