/**
 * 제1장 기억의 공간 — 실시간 3D 조선 서재 & 서안 (Phase 5-2)
 *
 * - 승인된 ?lab=lookdev (A안 360p 저해상도 컬러 서안)을 본편 추리 엔진(PyramidState)과 직결.
 * - 정적인 화면이 아닌 '살아 있는 정적 연출': 흔들리는 호롱불·그림자, 찻잔 김, 3D 먼지, 호흡/패럴랙스.
 * - 내부 설계 번호(2층-A, C1 등) 완전 비노출 — 순수 시각 상징 한지 + 실제 붓글씨 사서 원본 텍스처.
 * - 추리 진행에 따라 3D 먹줄/주묵 실이 살아나고, 모순 지목 칸은 주묵빛 테두리로 표시됨.
 */
import * as THREE from 'three';
import type { MidSlotId } from '../memory/ch1Data';
import { allMidFilled, type PyramidState } from '../memory/pyramidEngine';

export type DeskFocusId = 'overview' | MidSlotId | 'top' | 'letter';

export interface ProjectedAnchor {
  readonly id: Exclude<DeskFocusId, 'overview'>;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export interface MemoryDeskController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setFocus(focus: DeskFocusId): void;
  getFocus(): DeskFocusId;
  syncState(state: PyramidState, hintSlot: MidSlotId | 'top' | null): void;
  pick(ndcX: number, ndcY: number): Exclude<DeskFocusId, 'overview'> | null;
  projectAnchors(width: number, height: number): readonly ProjectedAnchor[];
  update(dt: number, elapsed: number, pointerX: number, pointerY: number): void;
  dispose(): void;
}

function makeWoodTexture(baseHex: string, grainHex: string, plankCount: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 400; i += 1) {
    const y = (i / 400) * 512;
    ctx.strokeStyle = i % 3 === 0 ? grainHex : 'rgba(12, 9, 6, 0.14)';
    ctx.lineWidth = 1 + (i % 3) * 0.55;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 64) {
      ctx.lineTo(x, y + Math.sin(x * 0.015 + i * 0.25) * 3.2);
    }
    ctx.stroke();
  }
  if (plankCount > 1) {
    const step = 512 / plankCount;
    ctx.strokeStyle = 'rgba(8, 6, 4, 0.55)';
    ctx.lineWidth = 3;
    for (let p = 1; p < plankCount; p += 1) {
      ctx.beginPath();
      ctx.moveTo(0, p * step);
      ctx.lineTo(512, p * step);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makePlasterTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#625a50';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1400; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const v = 80 + ((i * 29) % 26);
    ctx.fillStyle = `rgba(${v}, ${v - 5}, ${v - 11}, 0.28)`;
    ctx.fillRect(x, y, 4 + (i % 5), 2 + (i % 3));
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

function makeSoftParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 245, 224, 0.95)');
  grad.addColorStop(0.45, 'rgba(232, 214, 180, 0.35)');
  grad.addColorStop(1, 'rgba(232, 214, 180, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function loadSlipTexture(
  loader: THREE.TextureLoader,
  filename: string,
): THREE.Texture {
  const tex = loader.load(`${import.meta.env.BASE_URL}shots/${filename}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createMemoryDeskScene(): MemoryDeskController {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x13171d, 0.125);
  scene.background = new THREE.Color(0x0c0f14);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 25);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const deskWoodTex = track(makeWoodTexture('#493b2d', 'rgba(20, 14, 9, 0.32)', 4));
  const floorWoodTex = track(makeWoodTexture('#332920', 'rgba(12, 9, 6, 0.42)', 7));
  floorWoodTex.repeat.set(3, 3);
  const plasterTex = track(makePlasterTexture());
  const particleTex = track(makeSoftParticleTexture());

  const darkTimberMat = track(new THREE.MeshStandardMaterial({ color: 0x2b221a, roughness: 0.86, metalness: 0.04 }));
  const deskMat = track(new THREE.MeshStandardMaterial({ map: deskWoodTex, roughness: 0.64, metalness: 0.05 }));
  const floorMat = track(new THREE.MeshStandardMaterial({ map: floorWoodTex, roughness: 0.82, metalness: 0.04 }));
  const wallMat = track(new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92 }));
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xaf8f54, roughness: 0.34, metalness: 0.78 }));
  const celadonMat = track(new THREE.MeshStandardMaterial({ color: 0xa7b2a6, roughness: 0.32, metalness: 0.08 }));
  const baekjaMat = track(new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.24, metalness: 0.04 }));
  const slateMat = track(new THREE.MeshStandardMaterial({ color: 0x282a2c, roughness: 0.54, metalness: 0.14 }));

  // === 1. Quiet Night Study Room Shell ===
  const room = new THREE.Group();
  scene.add(room);

  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(7.2, 7.2)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const backWallLeft = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 3.0, 0.12)), wallMat);
  backWallLeft.position.set(-2.55, 1.5, -2.05);
  const backWallRight = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 3.0, 0.12)), wallMat);
  backWallRight.position.set(2.55, 1.5, -2.05);
  const backWallTop = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.85, 0.12)), wallMat);
  backWallTop.position.set(0, 2.57, -2.05);
  const leftWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 3.0, 7.2)), wallMat);
  leftWall.position.set(-3.55, 1.5, 0);
  const rightWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 3.0, 7.2)), wallMat);
  rightWall.position.set(3.55, 1.5, 0);
  room.add(backWallLeft, backWallRight, backWallTop, leftWall, rightWall);

  for (const px of [-3.48, -1.52, 1.52, 3.48]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 3.0, 0.14)), darkTimberMat);
    pillar.position.set(px, 1.5, -2.0);
    room.add(pillar);
  }
  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 0.14, 0.16)), darkTimberMat);
  lintel.position.set(0, 2.18, -2.0);
  room.add(lintel);

  const changhojiMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdad6c9,
      emissive: new THREE.Color(0x435e7d),
      emissiveIntensity: 0.72,
      roughness: 0.9,
    }),
  );
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0, 1.12, -2.04);
  room.add(doorGroup);
  doorGroup.add(new THREE.Mesh(track(new THREE.PlaneGeometry(2.92, 2.02)), changhojiMat));

  for (let i = 0; i <= 12; i += 1) {
    const x = -1.46 + (i / 12) * 2.92;
    const bar = new THREE.Mesh(
      track(new THREE.BoxGeometry(i === 0 || i === 6 || i === 12 ? 0.045 : 0.016, 2.04, 0.03)),
      darkTimberMat,
    );
    bar.position.set(x, 0, 0.02);
    doorGroup.add(bar);
  }
  for (let j = 0; j <= 9; j += 1) {
    const y = -1.01 + (j / 9) * 2.02;
    const bar = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.94, j === 0 || j === 9 || j === 2 ? 0.042 : 0.015, 0.03)),
      darkTimberMat,
    );
    bar.position.set(0, y, 0.02);
    doorGroup.add(bar);
  }

  // === 2. Wide Scholar Desk (서안) ===
  const DESK_Y = 0.44;
  const TOP_SURFACE = DESK_Y + 0.031;
  const deskGroup = new THREE.Group();
  scene.add(deskGroup);

  const tabletop = new THREE.Mesh(track(new THREE.BoxGeometry(2.22, 0.06, 1.28)), deskMat);
  tabletop.position.set(0, DESK_Y, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  deskGroup.add(tabletop);

  for (const lx of [-0.96, 0.96]) {
    const panel = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, DESK_Y - 0.03, 1.1)), darkTimberMat);
    panel.position.set(lx, (DESK_Y - 0.03) / 2, 0);
    deskGroup.add(panel);
  }

  // === 3. Interactive 3D Hanji Slips + Real Museum Brush Letter Prop ===
  const clickableMeshes: THREE.Object3D[] = [];
  const slipMats = new Map<Exclude<DeskFocusId, 'overview'>, THREE.MeshStandardMaterial>();
  const ringMats = new Map<Exclude<DeskFocusId, 'overview'>, THREE.MeshBasicMaterial>();
  const anchorPoints = new Map<Exclude<DeskFocusId, 'overview'>, THREE.Vector3>();

  const placeSlip = (
    id: Exclude<DeskFocusId, 'overview'>,
    x: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    tex: THREE.Texture,
    withBrass: boolean,
  ): THREE.Vector3 => {
    const mat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    slipMats.set(id, mat);

    const mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.004, h)), mat);
    mesh.position.set(x, TOP_SURFACE + 0.002, z);
    mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.focusId = id;
    deskGroup.add(mesh);
    clickableMeshes.push(mesh);

    // Subtle status border frame under the slip (vermilion on blame, warm gold on filled/hint)
    const borderMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xd2ab66,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      }),
    );
    ringMats.set(id, borderMat);
    const border = new THREE.Mesh(track(new THREE.PlaneGeometry(w + 0.035, h + 0.035)), borderMat);
    border.rotation.x = -Math.PI / 2;
    border.rotation.z = -rotY;
    border.position.set(x, TOP_SURFACE + 0.001, z);
    deskGroup.add(border);

    if (withBrass) {
      const seojin = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.56, 0.015, 0.026)), brassMat);
      seojin.position.set(
        x - Math.sin(rotY) * (h * 0.42),
        TOP_SURFACE + 0.011,
        z - Math.cos(rotY) * (h * 0.42),
      );
      seojin.rotation.y = rotY;
      seojin.castShadow = true;
      deskGroup.add(seojin);
    }

    const pos = new THREE.Vector3(x, TOP_SURFACE + 0.005, z);
    anchorPoints.set(id, pos.clone().add(new THREE.Vector3(0, 0.04, 0)));
    return pos;
  };

  // Load museum-grade hand-brushed hanji textures for ALL 5 3D desk documents (zero procedural Canvas2D!)
  const texLoader = new THREE.TextureLoader();
  const realLetterTex = track(loadSlipTexture(texLoader, 'letter_full_front.jpg'));

  const pTop = placeSlip('top', 0.0, -0.24, 0.01, 0.44, 0.27, track(loadSlipTexture(texLoader, 'slip_top.jpg')), true);
  const pWho = placeSlip('whoStruck', -0.52, 0.16, 0.07, 0.38, 0.25, track(loadSlipTexture(texLoader, 'slip_whoStruck.jpg')), true);
  const pRel = placeSlip('relation', 0.0, 0.22, -0.02, 0.38, 0.25, track(loadSlipTexture(texLoader, 'slip_relation.jpg')), true);
  const pRoute = placeSlip('route', 0.52, 0.16, -0.06, 0.38, 0.25, track(loadSlipTexture(texLoader, 'slip_route.jpg')), true);
  placeSlip('letter', -0.64, -0.26, 0.14, 0.36, 0.25, realLetterTex, false);

  // Dynamic 3D threads connecting each Layer 2 slip up to the Apex slip!
  const makeThread = (from: THREE.Vector3, to: THREE.Vector3): THREE.MeshStandardMaterial => {
    const mid = from.clone().lerp(to, 0.5);
    mid.y += 0.011;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    const geo = track(new THREE.TubeGeometry(curve, 20, 0.0046, 6, false));
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: 0x3b3328,
        emissive: new THREE.Color(0x000000),
        roughness: 0.72,
        transparent: true,
        opacity: 0.28,
      }),
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    deskGroup.add(mesh);
    return mat;
  };

  const threadMats: Record<MidSlotId, THREE.MeshStandardMaterial> = {
    whoStruck: makeThread(
      pWho.clone().add(new THREE.Vector3(0.06, 0, -0.1)),
      pTop.clone().add(new THREE.Vector3(-0.15, 0, 0.1)),
    ),
    relation: makeThread(
      pRel.clone().add(new THREE.Vector3(0, 0, -0.1)),
      pTop.clone().add(new THREE.Vector3(0, 0, 0.11)),
    ),
    route: makeThread(
      pRoute.clone().add(new THREE.Vector3(-0.06, 0, -0.1)),
      pTop.clone().add(new THREE.Vector3(0.15, 0, 0.1)),
    ),
  };

  // === 4. Living Hero Props: Horongbul, Baekja Cup + Steam, Inkstone & Brush ===
  const lampPos = new THREE.Vector3(0.7, TOP_SURFACE, -0.35);
  const lampGroup = new THREE.Group();
  lampGroup.position.copy(lampPos);
  deskGroup.add(lampGroup);

  const lampFoot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.068, 0.045, 16)), celadonMat);
  lampFoot.position.y = 0.022;
  const lampDish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.06, 0.042, 16)), celadonMat);
  lampDish.position.y = 0.064;
  const oilPool = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.082, 0.082, 0.006, 16)),
    track(new THREE.MeshStandardMaterial({ color: 0x3b2c1a, roughness: 0.15 })),
  );
  oilPool.position.y = 0.083;
  lampGroup.add(lampFoot, lampDish, oilPool);

  const flameMesh = new THREE.Mesh(
    track(new THREE.ConeGeometry(0.015, 0.058, 10)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe09e })),
  );
  flameMesh.position.set(-0.015, 0.115, 0.01);
  lampGroup.add(flameMesh);

  const flameHalo = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: particleTex,
        color: 0xffc46b,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  flameHalo.position.set(-0.015, 0.12, 0.01);
  flameHalo.scale.set(0.3, 0.3, 1);
  lampGroup.add(flameHalo);

  const cupGroup = new THREE.Group();
  cupGroup.position.set(-0.36, TOP_SURFACE, -0.44);
  const cupOuter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.046, 0.032, 0.068, 16)), baekjaMat);
  cupOuter.position.y = 0.034;
  cupOuter.castShadow = true;
  const teaSurface = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.041, 14)),
    track(new THREE.MeshStandardMaterial({ color: 0x4b422e, roughness: 0.18 })),
  );
  teaSurface.rotation.x = -Math.PI / 2;
  teaSurface.position.y = 0.061;
  cupGroup.add(cupOuter, teaSurface);
  deskGroup.add(cupGroup);

  const steamSprites: Array<{ sp: THREE.Sprite; phase: number }> = [];
  for (let i = 0; i < 6; i += 1) {
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: particleTex,
          color: 0xd6d2c8,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        }),
      ),
    );
    scene.add(sp);
    steamSprites.push({ sp, phase: i / 6 });
  }

  const inkstone = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.022, 0.17)), slateMat);
  inkstone.position.set(0.88, TOP_SURFACE + 0.011, 0.24);
  inkstone.rotation.y = -0.12;
  const brushShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.005, 0.006, 0.24, 8)), darkTimberMat);
  brushShaft.position.set(0.79, TOP_SURFACE + 0.008, 0.3);
  brushShaft.rotation.z = Math.PI / 2;
  brushShaft.rotation.y = 0.35;
  deskGroup.add(inkstone, brushShaft);

  // Floating 3D dust motes
  const DUST_COUNT = 160;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustSpd = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    dustPos[i * 3 + 0] = (Math.random() - 0.5) * 3.0;
    dustPos[i * 3 + 1] = 0.35 + Math.random() * 1.5;
    dustPos[i * 3 + 2] = -1.6 + Math.random() * 2.4;
    dustSpd[i] = 0.012 + Math.random() * 0.022;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    track(
      new THREE.PointsMaterial({
        map: particleTex,
        color: 0xe9d2a8,
        size: 0.03,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  scene.add(dustPoints);

  // === 5. Balanced Nocturnal Horongbul Lighting ===
  scene.add(new THREE.HemisphereLight(0x5e7690, 0x221b15, 0.56));

  const lampLight = new THREE.PointLight(0xffb566, 3.5, 6.5, 1.5);
  lampLight.position.set(lampPos.x - 0.015, lampPos.y + 0.19, lampPos.z + 0.01);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0005;
  scene.add(lampLight);

  const deskBounce = new THREE.PointLight(0xe8c99b, 1.0, 3.8, 1.5);
  deskBounce.position.set(-0.25, 1.25, 0.25);
  scene.add(deskBounce);

  const windowLight = new THREE.DirectionalLight(0x88aad0, 1.05);
  windowLight.position.set(-0.7, 2.3, -3.8);
  windowLight.target.position.set(0.1, DESK_Y, 0.1);
  scene.add(windowLight, windowLight.target);

  const focusSpot = new THREE.SpotLight(0xffe0ad, 0.0, 4.2, Math.PI / 5.2, 0.72, 1.4);
  focusSpot.position.set(0, 1.6, 0.4);
  focusSpot.target.position.set(0, TOP_SURFACE, 0);
  scene.add(focusSpot, focusSpot.target);

  // === 6. Camera Focus Choreography ===
  const TARGETS: Record<DeskFocusId, { pos: THREE.Vector3; look: THREE.Vector3; fov: number }> = {
    overview: {
      pos: new THREE.Vector3(0.02, 1.66, 1.48),
      look: new THREE.Vector3(0.0, TOP_SURFACE, -0.02),
      fov: 43,
    },
    whoStruck: {
      pos: new THREE.Vector3(-0.58, 0.98, 0.68),
      look: new THREE.Vector3(-0.52, TOP_SURFACE, 0.16),
      fov: 35,
    },
    relation: {
      pos: new THREE.Vector3(0.0, 0.98, 0.74),
      look: new THREE.Vector3(0.0, TOP_SURFACE, 0.22),
      fov: 35,
    },
    route: {
      pos: new THREE.Vector3(0.58, 0.98, 0.68),
      look: new THREE.Vector3(0.52, TOP_SURFACE, 0.16),
      fov: 35,
    },
    top: {
      pos: new THREE.Vector3(0.0, 1.02, 0.3),
      look: new THREE.Vector3(0.0, TOP_SURFACE, -0.24),
      fov: 34,
    },
    letter: {
      pos: new THREE.Vector3(-0.64, 0.92, 0.18),
      look: new THREE.Vector3(-0.64, TOP_SURFACE, -0.26),
      fov: 32,
    },
  };

  let activeFocus: DeskFocusId = 'overview';
  const camPos = TARGETS.overview.pos.clone();
  const camLook = TARGETS.overview.look.clone();
  let camFov = TARGETS.overview.fov;
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // Track reactive visual state for pulsing borders
  let blamedId: MidSlotId | 'top' | null = null;
  let hintedId: MidSlotId | 'top' | null = null;
  const filledSet = new Set<MidSlotId | 'top'>();
  let topUnlocked = false;

  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  const projVec = new THREE.Vector3();

  function setFocus(focus: DeskFocusId): void {
    activeFocus = focus;
    const t = TARGETS[focus];
    focusSpot.target.position.copy(t.look);
    focusSpot.position.set(t.look.x, 1.48, t.look.z + 0.34);
  }

  function syncState(state: PyramidState, hintSlot: MidSlotId | 'top' | null): void {
    filledSet.clear();
    const mids: MidSlotId[] = ['whoStruck', 'relation', 'route'];
    for (const id of mids) {
      if (state.mid[id] !== null) filledSet.add(id);
    }
    if (state.top !== null) filledSet.add('top');
    topUnlocked = allMidFilled(state);
    blamedId = state.lastStop && !state.blameEdited ? state.lastStop.blameSlot : null;
    hintedId = hintSlot;

    // Update 3D threads visually
    for (const id of mids) {
      const mat = threadMats[id];
      const isFilled = filledSet.has(id);
      const isBlamed = blamedId === id;
      if (isBlamed) {
        mat.color.setHex(0xc94232);
        mat.emissive.setHex(0x6b1c12);
        mat.opacity = 0.95;
      } else if (isFilled) {
        mat.color.setHex(0xc49c58);
        mat.emissive.setHex(0x3a2a12);
        mat.opacity = 0.9;
      } else {
        mat.color.setHex(0x3b3328);
        mat.emissive.setHex(0x000000);
        mat.opacity = 0.25;
      }
    }

    // Dim apex slip gently when locked so player naturally fills the 3 lower slips first
    const topMat = slipMats.get('top');
    if (topMat) {
      topMat.color.setHex(topUnlocked ? 0xffffff : 0x999084);
    }
  }

  function pick(ndcX: number, ndcY: number): Exclude<DeskFocusId, 'overview'> | null {
    ndcVec.set(ndcX, ndcY);
    raycaster.setFromCamera(ndcVec, camera);
    const hits = raycaster.intersectObjects(clickableMeshes, false);
    if (hits.length === 0) return null;
    return (hits[0].object.userData.focusId as Exclude<DeskFocusId, 'overview'>) ?? null;
  }

  function projectAnchors(width: number, height: number): readonly ProjectedAnchor[] {
    const out: ProjectedAnchor[] = [];
    for (const [id, worldPos] of anchorPoints.entries()) {
      projVec.copy(worldPos).project(camera);
      const visible = projVec.z >= -1 && projVec.z <= 1;
      out.push({
        id,
        x: (projVec.x * 0.5 + 0.5) * width,
        y: (-projVec.y * 0.5 + 0.5) * height,
        visible,
      });
    }
    return out;
  }

  return {
    scene,
    camera,
    setFocus,
    getFocus: () => activeFocus,
    syncState,
    pick,
    projectAnchors,
    update(dt, elapsed, pointerX, pointerY) {
      // Horongbul flame flicker
      const flk =
        Math.sin(elapsed * 7.3) * 0.055 +
        Math.sin(elapsed * 13.7) * 0.03 +
        Math.sin(elapsed * 23.1) * 0.018;
      lampLight.intensity = 3.5 * (1 + flk);
      lampLight.position.x = lampPos.x - 0.015 + Math.sin(elapsed * 5.1) * 0.006;
      lampLight.position.z = lampPos.z + 0.01 + Math.cos(elapsed * 6.3) * 0.005;
      flameMesh.scale.set(1 + flk * 0.5, 1 + flk * 1.15, 1 + flk * 0.5);
      flameMesh.rotation.z = Math.sin(elapsed * 6.4) * 0.08;
      const hs = 0.29 + flk * 0.14;
      flameHalo.scale.set(hs, hs, 1);

      const wantSpot = activeFocus === 'overview' ? 0.0 : 1.5;
      focusSpot.intensity += (wantSpot - focusSpot.intensity) * Math.min(1, dt * 4.5);

      // Update pulsing status glow frames around 3D slips
      const pulse = 0.55 + 0.45 * Math.sin(elapsed * 4.2);
      for (const [id, mat] of ringMats.entries()) {
        if (id === 'letter') {
          mat.color.setHex(0xc8a464);
          mat.opacity = activeFocus === 'letter' ? 0.42 : 0.12;
          continue;
        }
        if (blamedId === id) {
          mat.color.setHex(0xd44736);
          mat.opacity = 0.38 + pulse * 0.34;
        } else if (hintedId === id) {
          mat.color.setHex(0xe8c474);
          mat.opacity = 0.3 + pulse * 0.38;
        } else if (activeFocus === id) {
          mat.color.setHex(0xd8b26a);
          mat.opacity = 0.44;
        } else if (filledSet.has(id)) {
          mat.color.setHex(0xb89658);
          mat.opacity = 0.22;
        } else {
          mat.opacity = 0.0;
        }
      }

      // Dust motes drift
      const dAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < DUST_COUNT; i += 1) {
        let y = dAttr.getY(i) + dustSpd[i] * dt;
        const x = dAttr.getX(i) + Math.sin(elapsed * 0.45 + i) * 0.006 * dt;
        if (y > 1.95) y = 0.35;
        dAttr.setXY(i, x, y);
      }
      dAttr.needsUpdate = true;

      // Rising teacup steam
      for (const s of steamSprites) {
        const t = (elapsed * 0.24 + s.phase) % 1;
        s.sp.position.set(
          cupGroup.position.x + Math.sin(elapsed * 1.2 + s.phase * 10) * 0.018 * t,
          cupGroup.position.y + 0.075 + t * 0.24,
          cupGroup.position.z + Math.cos(elapsed * 0.9 + s.phase * 8) * 0.012 * t,
        );
        const sc = 0.055 + t * 0.085;
        s.sp.scale.set(sc, sc * 1.3, 1);
        (s.sp.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.18;
      }

      // Smooth damped camera glide + subtle living breath & pointer parallax
      const t = TARGETS[activeFocus];
      const pScale = activeFocus === 'overview' ? 0.045 : 0.016;
      const targetPos = t.pos
        .clone()
        .add(
          new THREE.Vector3(
            pointerX * pScale + Math.sin(elapsed * 0.55) * 0.006,
            pointerY * (pScale * 0.5) + Math.cos(elapsed * 0.8) * 0.004,
            0,
          ),
        );
      const damp = 1 - Math.exp(-dt * 4.8);
      camPos.lerp(targetPos, damp);
      camLook.lerp(t.look, damp);
      camFov += (t.fov - camFov) * damp;

      camera.position.copy(camPos);
      camera.lookAt(camLook);
      if (Math.abs(camera.fov - camFov) > 0.02) {
        camera.fov = camFov;
        camera.updateProjectionMatrix();
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
