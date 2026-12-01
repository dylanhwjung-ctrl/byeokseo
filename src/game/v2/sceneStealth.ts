/**
 * 제2장 서막 — 야간 의금부 문서방 3D 무대 v3 (다이이제틱 조명 · 치트 UI 완전 제거)
 *
 * - 바닥 시야 원뿔 폴리곤 / 발소리 파동 원 / 정답 빛나는 링 / 방향 화살표 전면 제거!
 * - 순찰 나졸의 청사초롱에 실제 그림자를 드리우는 전방 THREE.SpotLight를 장착해
 *   마루에 비치는 실제 초롱불 빛줄기와 기둥 그림자만으로 시야를 읽는다.
 * - 22m × 18m 한옥 3중 동선(서쪽 곁방 · 중앙 회랑/본서고 · 동쪽 달빛 툇마루),
 *   열고 닫히는 창호지 미닫이문 4개, 끄고 다시 켜지는 벽걸이 호롱불 3개,
 *   숨을 수 있는 빈 대형 목궤 2개, 6종 문서함·서안(진짜 2 + 꽝 4).
 */
import * as THREE from 'three';
import {
  CREAK_BOARDS,
  EXIT_DOOR_POS,
  type GuardState,
  HIDE_CHESTS,
  type NearbyPrompt,
  type PebbleTrajectory,
  STEALTH_OBSTACLES,
  type StealthSnapshot,
  type Vec2,
} from './stealthEngine';

export interface ProjectedGuardMarker {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly state: GuardState['state'];
  readonly awareness: number;
}

export interface ProjectedPrompt {
  readonly kind: NearbyPrompt['kind'];
  readonly id: string;
  readonly label: string;
  readonly actionText: string;
  readonly isLockedChest?: boolean;
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
}

export interface StealthSceneController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  unprojectFloorPoint(ndcX: number, ndcY: number): Vec2 | null;
  update(
    snap: StealthSnapshot,
    dt: number,
    elapsed: number,
    aimPreview?: PebbleTrajectory | null,
  ): { clash: number };
  projectOverlays(
    snap: StealthSnapshot,
    viewW: number,
    viewH: number,
  ): {
    guards: ProjectedGuardMarker[];
    prompt: ProjectedPrompt | null;
  };
  dispose(): void;
}

function makeWoodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#33281e';
  ctx.fillRect(0, 0, 256, 256);

  const plankCount = 8;
  const pw = 256 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const x = i * pw;
    const tone = 78 + ((i * 13) % 18);
    ctx.fillStyle = `rgb(${tone + 16}, ${tone + 5}, ${tone - 8})`;
    ctx.fillRect(x + 1.5, 0, pw - 3, 256);

    for (let g = 0; g < 18; g++) {
      const gx = x + 3 + ((g * 7 + i * 5) % (pw - 6));
      ctx.fillStyle = g % 2 === 0 ? 'rgba(18,12,8,0.25)' : 'rgba(138,108,78,0.14)';
      ctx.fillRect(gx, 0, 1.5, 256);
    }

    const jy = ((i * 89 + 40) % 220) + 18;
    ctx.fillStyle = '#1d150f';
    ctx.fillRect(x, jy, pw, 2.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHanjiLatticeTexture(repeatX = 2): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#6a7c94');
  grad.addColorStop(0.55, '#526276');
  grad.addColorStop(1, '#2b3440');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 50; i++) {
    ctx.fillStyle = 'rgba(220, 232, 245, 0.1)';
    ctx.fillRect((i * 37) % 256, (i * 53) % 256, 18, 2);
  }

  ctx.fillStyle = '#201812';
  for (let x = 0; x <= 256; x += 32) ctx.fillRect(x - 2, 0, 4, 256);
  for (let y = 0; y <= 256; y += 42) ctx.fillRect(0, y - 2, 256, 4);
  ctx.fillRect(0, 0, 256, 10);
  ctx.fillRect(0, 244, 256, 12);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSeohaRig(): {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  cloakMat: THREE.MeshStandardMaterial;
} {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x627ea0,
    emissive: 0x121e2e,
    emissiveIntensity: 0.45,
    roughness: 0.78,
  });
  const sashMat = new THREE.MeshStandardMaterial({ color: 0x263242, roughness: 0.82 });
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0xebe2d0,
    emissive: 0x2c2720,
    emissiveIntensity: 0.35,
    roughness: 0.78,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9b38f, roughness: 0.76 });
  const gatMat = new THREE.MeshStandardMaterial({
    color: 0x222630,
    emissive: 0x0e121a,
    emissiveIntensity: 0.45,
    roughness: 0.6,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x26201c, roughness: 0.86 });

  const selfRim = new THREE.PointLight(0x88b0d8, 1.35, 3.6, 1.6);
  selfRim.position.set(0, 1.85, 0.15);
  root.add(selfRim);

  const legGeo = new THREE.BoxGeometry(0.16, 0.44, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, shoeMat);
  leftLeg.position.set(-0.11, 0.22, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, shoeMat);
  rightLeg.position.set(0.11, 0.22, 0);
  rightLeg.castShadow = true;
  body.add(leftLeg, rightLeg);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 0.74, 8), cloakMat);
  skirt.position.y = 0.62;
  skirt.castShadow = true;
  body.add(skirt);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.26), cloakMat);
  torso.position.y = 1.1;
  torso.castShadow = true;
  body.add(torso);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.08, 0.28), sashMat);
  belt.position.y = 0.94;
  body.add(belt);

  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.05), innerMat);
  collar.position.set(0, 1.24, 0.125);
  body.add(collar);

  const sleeveGeo = new THREE.BoxGeometry(0.15, 0.44, 0.18);
  const leftArm = new THREE.Mesh(sleeveGeo, cloakMat);
  leftArm.position.set(-0.3, 1.06, 0.04);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(sleeveGeo, cloakMat);
  rightArm.position.set(0.3, 1.06, 0.04);
  rightArm.castShadow = true;
  body.add(leftArm, rightArm);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), skinMat);
  head.position.y = 1.48;
  head.castShadow = true;
  body.add(head);

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 12), gatMat);
  brim.position.y = 1.59;
  brim.castShadow = true;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.19, 8), gatMat);
  crown.position.y = 1.69;
  crown.castShadow = true;
  body.add(brim, crown);

  return { root, body, leftLeg, rightLeg, cloakMat };
}

/** 순찰 나졸 + 실제 그림자 드리우는 전방 초롱불 SpotLight (바닥 가짜 삼각형 메쉬 0개!) */
interface GuardRig {
  readonly id: string;
  readonly root: THREE.Group;
  readonly body: THREE.Group;
  readonly lanternPivot: THREE.Group;
  readonly localGlow: THREE.PointLight;
  readonly spotLight: THREE.SpotLight;
  readonly spotTarget: THREE.Object3D;
  readonly lanternCoreMat: THREE.MeshBasicMaterial;
  readonly leftLeg: THREE.Mesh;
  readonly rightLeg: THREE.Mesh;
}

function buildGuardRig(id: string): GuardRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const robeMat = new THREE.MeshStandardMaterial({
    color: 0x4e4139,
    emissive: 0x120d0a,
    emissiveIntensity: 0.3,
    roughness: 0.84,
  });
  const sashMat = new THREE.MeshStandardMaterial({
    color: 0xa83d32,
    emissive: 0x260c09,
    emissiveIntensity: 0.4,
    roughness: 0.76,
  });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4ae86, roughness: 0.78 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x262321, roughness: 0.7 });

  const legGeo = new THREE.BoxGeometry(0.16, 0.46, 0.16);
  const leftLeg = new THREE.Mesh(legGeo, hatMat);
  leftLeg.position.set(-0.11, 0.23, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, hatMat);
  rightLeg.position.set(0.11, 0.23, 0);
  rightLeg.castShadow = true;
  body.add(leftLeg, rightLeg);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.74, 8), robeMat);
  skirt.position.y = 0.64;
  skirt.castShadow = true;
  body.add(skirt);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.28), robeMat);
  torso.position.y = 1.12;
  torso.castShadow = true;
  body.add(torso);

  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.3), sashMat);
  sash.position.y = 0.94;
  body.add(sash);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.25, 0.24), skinMat);
  head.position.y = 1.5;
  head.castShadow = true;
  body.add(head);

  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.04, 10), hatMat);
  hatBrim.position.y = 1.6;
  hatBrim.castShadow = true;
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.175, 0.05, 8), sashMat);
  hatBand.position.y = 1.635;
  const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
  hatTop.position.y = 1.62;
  hatTop.castShadow = true;
  body.add(hatBrim, hatBand, hatTop);

  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(0.34, 1.14, 0.28);
  body.add(lanternPivot);

  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 5), hatMat);
  stick.rotation.x = Math.PI / 2;
  stick.position.set(0, 0, 0.2);
  lanternPivot.add(stick);

  const lanternCoreMat = new THREE.MeshBasicMaterial({ color: 0xffcb78 });
  const lanternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 8), lanternCoreMat);
  lanternBody.position.set(0, -0.18, 0.42);
  lanternPivot.add(lanternBody);

  // Local warm lantern aura around the guard
  const localGlow = new THREE.PointLight(0xffb458, 4.8, 5.4, 1.45);
  localGlow.position.set(0, -0.05, 0.46);
  lanternPivot.add(localGlow);

  // REAL forward-aimed shadow-casting SpotLight = natural diegetic guard sightline!
  const spotLight = new THREE.SpotLight(0xffbe68, 60, 10.6, 0.62, 0.35, 1.05);
  spotLight.position.set(0, 1.55, 0.35);
  spotLight.castShadow = true;
  spotLight.shadow.mapSize.set(512, 512);
  spotLight.shadow.bias = -0.0018;
  spotLight.shadow.camera.near = 0.4;
  spotLight.shadow.camera.far = 11;

  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0.0, 5.2);
  root.add(spotLight, spotTarget);
  spotLight.target = spotTarget;

  return {
    id,
    root,
    body,
    lanternPivot,
    localGlow,
    spotLight,
    spotTarget,
    lanternCoreMat,
    leftLeg,
    rightLeg,
  };
}

export function createStealthScene(): StealthSceneController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x131b28);
  scene.fog = new THREE.FogExp2(0x131b28, 0.01);

  const camera = new THREE.PerspectiveCamera(37, 16 / 9, 0.5, 70);
  camera.position.set(0, 10.6, 15.5);
  camera.lookAt(0, 0.6, 6.5);

  const disposables: Array<{ dispose(): void }> = [];

  // Cool indigo moonlight balanced for 360p Bayer dithering — silhouettes clear, amber SpotLights vivid!
  const hemi = new THREE.HemisphereLight(0x9bc0e8, 0x4c3c2e, 2.05);
  scene.add(hemi);

  const moon = new THREE.DirectionalLight(0xb8d4f5, 1.95);
  moon.position.set(16, 19, 4);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 2;
  moon.shadow.camera.far = 48;
  moon.shadow.camera.left = -14;
  moon.shadow.camera.right = 14;
  moon.shadow.camera.top = 14;
  moon.shadow.camera.bottom = -14;
  moon.shadow.bias = -0.0012;
  scene.add(moon);

  const rimFill = new THREE.DirectionalLight(0xd4b088, 0.72);
  rimFill.position.set(-12, 10, 12);
  scene.add(rimFill);

  // Subtle exit threshold moon-spill
  const exitLamp = new THREE.PointLight(0xaac4d8, 2.4, 6.6, 1.5);
  exitLamp.position.set(EXIT_DOOR_POS.x, 2.2, EXIT_DOOR_POS.z);
  scene.add(exitLamp);

  // Floor: Indoor dark maru + brighter moonlit East Veranda deck!
  const floorTex = makeWoodFloorTexture();
  disposables.push(floorTex);
  const indoorFloorGeo = new THREE.PlaneGeometry(18.0, 18.0);
  indoorFloorGeo.rotateX(-Math.PI / 2);
  const indoorFloorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.82,
    metalness: 0.04,
  });
  const indoorFloor = new THREE.Mesh(indoorFloorGeo, indoorFloorMat);
  indoorFloor.position.set(-2.0, 0, 0);
  indoorFloor.receiveShadow = true;
  scene.add(indoorFloor);

  // East Moonlit Veranda (동쪽 툇마루 x = 6.8..10.9)
  const verandaGeo = new THREE.PlaneGeometry(4.2, 18.0);
  verandaGeo.rotateX(-Math.PI / 2);
  const verandaMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    color: 0xaac2dc,
    roughness: 0.84,
  });
  const verandaFloor = new THREE.Mesh(verandaGeo, verandaMat);
  verandaFloor.position.set(8.9, 0.01, 0);
  verandaFloor.receiveShadow = true;
  scene.add(verandaFloor);
  disposables.push(indoorFloorGeo, indoorFloorMat, verandaGeo, verandaMat);

  // Creaking loose floorboards (visually distinct pale warped planks)
  const creakWoodMat = new THREE.MeshStandardMaterial({ color: 0x8a7052, roughness: 0.86 });
  const creakGapMat = new THREE.MeshStandardMaterial({ color: 0x17110d, roughness: 0.95 });
  disposables.push(creakWoodMat, creakGapMat);

  for (const cb of CREAK_BOARDS) {
    const gapGeo = new THREE.BoxGeometry(cb.halfW * 2 + 0.12, 0.016, cb.halfD * 2 + 0.1);
    disposables.push(gapGeo);
    const gap = new THREE.Mesh(gapGeo, creakGapMat);
    gap.position.set(cb.x, 0.01, cb.z);
    gap.receiveShadow = true;
    scene.add(gap);

    const slatCount = 3;
    const slatW = (cb.halfW * 2) / slatCount - 0.05;
    for (let s = 0; s < slatCount; s++) {
      const slatGeo = new THREE.BoxGeometry(slatW, 0.032, cb.halfD * 2 - 0.04);
      disposables.push(slatGeo);
      const slat = new THREE.Mesh(slatGeo, creakWoodMat);
      const sx = cb.x - cb.halfW + (s + 0.5) * ((cb.halfW * 2) / slatCount);
      slat.position.set(sx, 0.025, cb.z);
      slat.rotation.z = s === 1 ? 0.035 : -0.02;
      slat.receiveShadow = true;
      scene.add(slat);
    }
  }

  // Materials
  const wallDarkMat = new THREE.MeshStandardMaterial({ color: 0x6b6258, roughness: 0.88 });
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x82573c, roughness: 0.8 });
  const chestMat = new THREE.MeshStandardMaterial({ color: 0x74533c, roughness: 0.7 });
  const hideChestMat = new THREE.MeshStandardMaterial({ color: 0x5c4230, roughness: 0.72 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe6c072,
    emissive: 0x3d2a0d,
    emissiveIntensity: 0.32,
    roughness: 0.4,
    metalness: 0.55,
  });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x6c513c, roughness: 0.82 });
  const scrollMat = new THREE.MeshStandardMaterial({ color: 0xdccdb2, roughness: 0.86 });
  const latticeTex = makeHanjiLatticeTexture(2);
  const latticeMat = new THREE.MeshStandardMaterial({
    map: latticeTex,
    emissive: 0x3b5068,
    emissiveIntensity: 0.52,
    roughness: 0.84,
  });
  const doorTex = makeHanjiLatticeTexture(1);
  const doorMat = new THREE.MeshStandardMaterial({
    map: doorTex,
    emissive: 0x40546a,
    emissiveIntensity: 0.45,
    roughness: 0.82,
  });
  disposables.push(
    wallDarkMat,
    pillarMat,
    chestMat,
    hideChestMat,
    brassMat,
    shelfMat,
    scrollMat,
    latticeTex,
    latticeMat,
    doorTex,
    doorMat,
  );

  const addStaticBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    cast = true,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    disposables.push(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // Perimeter walls (North, West, cutaway South, East Veranda Railing)
  addStaticBox(22.2, 3.4, 0.35, 0, 1.7, -8.95, wallDarkMat);
  addStaticBox(0.35, 3.4, 18.0, -10.95, 1.7, 0, wallDarkMat);
  addStaticBox(9.2, 1.1, 0.32, -6.2, 0.55, 8.85, wallDarkMat);
  addStaticBox(9.2, 1.1, 0.32, 6.2, 0.55, 8.85, wallDarkMat);

  // East Veranda traditional wooden railing (난간)
  addStaticBox(0.18, 0.14, 17.6, 10.85, 0.88, 0, pillarMat);
  addStaticBox(0.12, 0.08, 17.6, 10.85, 0.44, 0, pillarMat);
  for (let rz = -8.2; rz <= 8.2; rz += 2.75) {
    addStaticBox(0.22, 0.96, 0.22, 10.85, 0.48, rz, pillarMat);
  }

  // Doorway overhead timber lintels (strong Joseon doorway cues)
  addStaticBox(2.3, 0.22, 0.42, -7.2, 2.98, 1.22, pillarMat, false);
  addStaticBox(2.6, 0.22, 0.42, 0.0, 2.98, 1.22, pillarMat, false);
  addStaticBox(0.42, 0.22, 2.3, -5.2, 2.98, -3.4, pillarMat, false);
  addStaticBox(0.42, 0.22, 2.3, 6.8, 2.98, 4.4, pillarMat, false);
  addStaticBox(0.42, 0.22, 2.3, 6.8, 2.98, -4.2, pillarMat, false);

  // Interior obstacles
  for (const box of STEALTH_OBSTACLES) {
    const w = box.maxX - box.minX;
    const d = box.maxZ - box.minZ;
    const cx = (box.minX + box.maxX) / 2;
    const cz = (box.minZ + box.maxZ) / 2;

    if (box.kind === 'pillar') {
      addStaticBox(w, box.height, d, cx, box.height / 2, cz, pillarMat);
      addStaticBox(w + 0.14, 0.22, d + 0.14, cx, 0.11, cz, wallDarkMat);
    } else if (box.kind === 'wall') {
      addStaticBox(w, box.height, d, cx, box.height / 2, cz, wallDarkMat);
      addStaticBox(w + 0.06, 0.14, d + 0.08, cx, box.height + 0.07, cz, pillarMat);
    } else if (box.kind === 'lattice') {
      addStaticBox(w, box.height, d, cx, box.height / 2, cz, latticeMat);
      addStaticBox(w + 0.08, 0.16, d + 0.08, cx, box.height + 0.08, cz, pillarMat);
    } else if (box.kind === 'shelf') {
      addStaticBox(w, box.height, d, cx, box.height / 2, cz, shelfMat);
      for (let tier = 0; tier < 3; tier++) {
        addStaticBox(w + 0.08, 0.24, d - 0.35, cx, 0.55 + tier * 0.62, cz, scrollMat);
      }
    } else if (box.kind === 'chest') {
      addStaticBox(w, box.height, d, cx, box.height / 2, cz, chestMat);
      addStaticBox(0.24, 0.18, 0.05, cx, box.height * 0.65, box.maxZ + 0.02, brassMat, false);
      addStaticBox(w + 0.05, 0.07, d + 0.05, cx, box.height + 0.03, cz, pillarMat);
    } else {
      addStaticBox(w, box.height, d, cx, box.height / 2, cz, chestMat);
      addStaticBox(0.55, 0.06, 0.42, cx, box.height + 0.04, cz, scrollMat, false);
    }
  }

  // 2 Large Hiding Wooden Chests (빈 목궤)
  const hideChestLids = new Map<string, THREE.Mesh>();
  for (const hc of HIDE_CHESTS) {
    const w = hc.maxX - hc.minX;
    const d = hc.maxZ - hc.minZ;
    const cx = (hc.minX + hc.maxX) / 2;
    const cz = (hc.minZ + hc.maxZ) / 2;
    addStaticBox(w, 1.08, d, cx, 0.54, cz, hideChestMat);
    const lid = addStaticBox(w + 0.08, 0.1, d + 0.08, cx, 1.12, cz, pillarMat);
    addStaticBox(0.26, 0.16, 0.05, cx, 0.85, hc.maxZ + 0.02, brassMat, false);
    hideChestLids.set(hc.id, lid);
  }

  // 4 Dynamic Sliding Changhoji Doors (created lazily from snapshot)
  const doorMeshes = new Map<string, { mesh: THREE.Mesh; baseX: number; baseZ: number; axis: 'x' | 'z' }>();

  // 3 Dynamic Extinguishable Wall Lanterns (created lazily from snapshot)
  const wallLanternRigs = new Map<
    string,
    { light: THREE.PointLight; bulbMat: THREE.MeshBasicMaterial }
  >();

  // Subtle floating dust motes
  const dustCount = 100;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 20;
    dustPos[i * 3 + 1] = 0.5 + Math.random() * 2.8;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 16.5;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xd9cbb4,
    size: 0.08,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  disposables.push(dustGeo, dustMat);
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  const seoha = buildSeohaRig();
  scene.add(seoha.root);

  const guardRigs = new Map<string, GuardRig>();

  // Subtle Pebble Aiming Arc (ONLY while holding F!) + Flying 3D Stones
  const AIM_SAMPLES = 22;
  const aimArcPos = new Float32Array(AIM_SAMPLES * 3);
  const aimArcGeo = new THREE.BufferGeometry();
  aimArcGeo.setAttribute('position', new THREE.BufferAttribute(aimArcPos, 3));
  const aimArcMat = new THREE.LineBasicMaterial({
    color: 0xc9a468,
    transparent: true,
    opacity: 0.65,
  });
  const aimArcLine = new THREE.Line(aimArcGeo, aimArcMat);
  aimArcLine.visible = false;
  aimArcLine.frustumCulled = false;
  scene.add(aimArcLine);

  const ricochetPos = new Float32Array(10 * 3);
  const ricochetGeo = new THREE.BufferGeometry();
  ricochetGeo.setAttribute('position', new THREE.BufferAttribute(ricochetPos, 3));
  const ricochetMat = new THREE.LineBasicMaterial({
    color: 0xc4513f,
    transparent: true,
    opacity: 0.58,
  });
  const ricochetLine = new THREE.Line(ricochetGeo, ricochetMat);
  ricochetLine.visible = false;
  ricochetLine.frustumCulled = false;
  scene.add(ricochetLine);

  const bounceSparkGeo = new THREE.OctahedronGeometry(0.14, 0);
  const bounceSparkMat = new THREE.MeshBasicMaterial({ color: 0xd95a46 });
  const bounceSparkMesh = new THREE.Mesh(bounceSparkGeo, bounceSparkMat);
  bounceSparkMesh.visible = false;
  scene.add(bounceSparkMesh);

  const stoneGeo = new THREE.DodecahedronGeometry(0.11, 0);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd9cbb4,
    emissive: 0x5c4a2e,
    emissiveIntensity: 0.55,
    roughness: 0.72,
  });
  const stonePool: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const sm = new THREE.Mesh(stoneGeo, stoneMat);
    sm.visible = false;
    sm.castShadow = true;
    scene.add(sm);
    stonePool.push(sm);
  }
  disposables.push(
    aimArcGeo,
    aimArcMat,
    ricochetGeo,
    ricochetMat,
    bounceSparkGeo,
    bounceSparkMat,
    stoneGeo,
    stoneMat,
  );

  const raycaster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
  const ndcVec = new THREE.Vector2();
  const hitFloor = new THREE.Vector3();

  function unprojectFloorPoint(ndcX: number, ndcY: number): Vec2 | null {
    ndcVec.set(ndcX, ndcY);
    raycaster.setFromCamera(ndcVec, camera);
    if (!raycaster.ray.intersectPlane(floorPlane, hitFloor)) return null;
    return { x: hitFloor.x, z: hitFloor.z };
  }

  const camTarget = new THREE.Vector3(0, 0.8, 7.0);
  const camPos = new THREE.Vector3(0, 10.6, 15.5);

  function ensureDynamicObjects(snap: StealthSnapshot) {
    for (const g of snap.guards) {
      if (!guardRigs.has(g.id)) {
        const rig = buildGuardRig(g.id);
        scene.add(rig.root);
        guardRigs.set(g.id, rig);
      }
    }

    for (const d of snap.doors) {
      if (!doorMeshes.has(d.id)) {
        const w = Math.max(0.14, d.maxX - d.minX);
        const depth = Math.max(0.14, d.maxZ - d.minZ);
        const geo = new THREE.BoxGeometry(w, 2.85, depth);
        disposables.push(geo);
        const mesh = new THREE.Mesh(geo, doorMat);
        mesh.position.set(d.cx, 1.425, d.cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        scene.add(mesh);
        doorMeshes.set(d.id, { mesh, baseX: d.cx, baseZ: d.cz, axis: d.axis });
      }
    }

    for (const lan of snap.lanterns) {
      if (!wallLanternRigs.has(lan.id)) {
        const light = new THREE.PointLight(0xeba654, 4.4, 8.6, 1.48);
        light.position.set(lan.x, 2.15, lan.z);
        scene.add(light);

        const bulbGeo = new THREE.BoxGeometry(0.22, 0.32, 0.22);
        const capGeo = new THREE.BoxGeometry(0.3, 0.06, 0.3);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffcb78 });
        disposables.push(bulbGeo, capGeo, bulbMat);
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(lan.x, 2.25, lan.z);
        const cap = new THREE.Mesh(capGeo, pillarMat);
        cap.position.set(lan.x, 2.44, lan.z);
        scene.add(bulb, cap);

        wallLanternRigs.set(lan.id, { light, bulbMat });
      }
    }
  }

  function update(
    snap: StealthSnapshot,
    dt: number,
    elapsed: number,
    aimPreview: PebbleTrajectory | null = null,
  ): { clash: number } {
    ensureDynamicObjects(snap);

    // 1) Yoon Seo-ha rig (hidden when inside wooden chest!)
    seoha.root.visible = snap.hiddenInChestId === null;
    seoha.root.position.set(snap.playerX, 0, snap.playerZ);
    seoha.root.rotation.y = snap.playerYaw;

    const targetScaleY = snap.crouching ? 0.7 : 1.0;
    const targetLeanX = snap.crouching ? 0.22 : 0.0;
    seoha.body.scale.y += (targetScaleY - seoha.body.scale.y) * (1 - Math.exp(-dt * 12));
    seoha.body.rotation.x += (targetLeanX - seoha.body.rotation.x) * (1 - Math.exp(-dt * 12));

    const swing = snap.moving ? Math.sin(snap.walkPhase) * (snap.crouching ? 0.24 : 0.42) : 0;
    seoha.leftLeg.rotation.x = swing;
    seoha.rightLeg.rotation.x = -swing;

    if (snap.inShadow) {
      seoha.cloakMat.color.setHex(0x3a506b);
    } else if (snap.crouching) {
      seoha.cloakMat.color.setHex(0x526d8c);
    } else {
      seoha.cloakMat.color.setHex(0x6b8ab0);
    }

    // Slightly crack open chest lid when hidden inside
    for (const [id, lid] of hideChestLids.entries()) {
      const inside = snap.hiddenInChestId === id;
      lid.position.y = inside ? 1.17 : 1.12;
      lid.rotation.z = inside ? 0.06 : 0;
    }

    // 2) Sliding Changhoji Doors
    for (const d of snap.doors) {
      const entry = doorMeshes.get(d.id);
      if (!entry) continue;
      const offset = d.slideT * 1.78;
      if (entry.axis === 'x') {
        entry.mesh.position.x = entry.baseX + offset;
      } else {
        entry.mesh.position.z = entry.baseZ + offset;
      }
    }

    // 3) Extinguishable Wall Lanterns
    for (const lan of snap.lanterns) {
      const rig = wallLanternRigs.get(lan.id);
      if (!rig) continue;
      if (lan.lit) {
        rig.light.intensity = 7.2 + Math.sin(elapsed * 6.5 + lan.x) * 0.45;
        rig.bulbMat.color.setHex(0xffd284);
      } else {
        rig.light.intensity = 0;
        rig.bulbMat.color.setHex(0x2a241f);
      }
    }

    // 4) Guards + REAL SpotLight lantern beams (no floor cone polygons!)
    for (const g of snap.guards) {
      const rig = guardRigs.get(g.id)!;
      rig.root.position.set(g.x, 0, g.z);
      rig.root.rotation.y = g.yaw;

      const isKneeling = g.state === 'relight';
      const targetGY = isKneeling ? 0.74 : 1.0;
      rig.body.scale.y += (targetGY - rig.body.scale.y) * (1 - Math.exp(-dt * 10));

      const still = (g.waitTimer > 0 && g.state === 'patrol') || g.state === 'chat' || isKneeling;
      const gSwing = still ? 0 : Math.sin(g.walkPhase) * 0.34;
      rig.leftLeg.rotation.x = gSwing;
      rig.rightLeg.rotation.x = -gSwing;
      rig.lanternPivot.rotation.z = Math.sin(elapsed * 3.2 + g.walkPhase) * 0.1;

      const flicker = Math.sin(elapsed * 9.5 + g.x) * 3.0;
      if (g.state === 'alerted' || g.state === 'hunt' || g.awareness >= 0.72) {
        rig.spotLight.color.setHex(0xff6b4d);
        rig.spotLight.intensity = 76 + flicker;
        rig.localGlow.color.setHex(0xff5e42);
        rig.lanternCoreMat.color.setHex(0xff846e);
      } else if (g.state === 'investigate' || g.state === 'suspicious' || g.awareness >= 0.25) {
        rig.spotLight.color.setHex(0xff9c45);
        rig.spotLight.intensity = 66 + flicker;
        rig.localGlow.color.setHex(0xff963d);
        rig.lanternCoreMat.color.setHex(0xffbc68);
      } else if (isKneeling) {
        // 부싯돌 스파크 깜빡임!
        const spark = Math.sin(elapsed * 22) > 0.6 ? 26 : 6;
        rig.spotLight.color.setHex(0xffc978);
        rig.spotLight.intensity = 20 + spark;
        rig.lanternCoreMat.color.setHex(0xffe1a8);
      } else {
        rig.spotLight.color.setHex(0xffbe68);
        rig.spotLight.intensity = 58 + flicker;
        rig.localGlow.color.setHex(0xffb458);
        rig.lanternCoreMat.color.setHex(0xffd288);
      }
    }

    // 5) Subtle Pebble Aim Arc + Flying Stones
    if (aimPreview && (snap.phase === 'playing' || snap.phase === 'evasion')) {
      aimArcLine.visible = true;
      const endPt = aimPreview.bounced && aimPreview.bouncePoint ? aimPreview.bouncePoint : aimPreview.landing;
      const endY = aimPreview.bounced ? 0.85 : 0.08;
      const arcPosAttr = aimArcGeo.getAttribute('position') as THREE.BufferAttribute;
      const arr = arcPosAttr.array as Float32Array;
      for (let i = 0; i < AIM_SAMPLES; i++) {
        const t = i / (AIM_SAMPLES - 1);
        arr[i * 3] = aimPreview.start.x + (endPt.x - aimPreview.start.x) * t;
        arr[i * 3 + 1] = 1.05 * (1 - t) + endY * t + Math.sin(t * Math.PI) * 1.15;
        arr[i * 3 + 2] = aimPreview.start.z + (endPt.z - aimPreview.start.z) * t;
      }
      arcPosAttr.needsUpdate = true;

      if (aimPreview.bounced && aimPreview.bouncePoint) {
        aimArcMat.color.setHex(0xc96c44);
        bounceSparkMesh.visible = true;
        bounceSparkMesh.position.set(aimPreview.bouncePoint.x, 0.9, aimPreview.bouncePoint.z);
        bounceSparkMesh.rotation.y = elapsed * 4.5;

        ricochetLine.visible = true;
        const rAttr = ricochetGeo.getAttribute('position') as THREE.BufferAttribute;
        const rArr = rAttr.array as Float32Array;
        for (let i = 0; i < 10; i++) {
          const t = i / 9;
          rArr[i * 3] = aimPreview.bouncePoint.x + (aimPreview.landing.x - aimPreview.bouncePoint.x) * t;
          rArr[i * 3 + 1] = 0.85 * (1 - t) + 0.08 * t + Math.sin(t * Math.PI) * 0.45;
          rArr[i * 3 + 2] = aimPreview.bouncePoint.z + (aimPreview.landing.z - aimPreview.bouncePoint.z) * t;
        }
        rAttr.needsUpdate = true;
      } else {
        aimArcMat.color.setHex(0xc9a468);
        bounceSparkMesh.visible = false;
        ricochetLine.visible = false;
      }
    } else {
      aimArcLine.visible = false;
      ricochetLine.visible = false;
      bounceSparkMesh.visible = false;
    }

    for (let i = 0; i < stonePool.length; i++) {
      const mesh = stonePool[i]!;
      const p = snap.flyingPebbles[i];
      if (!p) {
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const tr = p.trajectory;
      const frac = Math.min(1, p.age / p.duration);
      if (tr.bounced && tr.bouncePoint) {
        if (frac < 0.48) {
          const t = frac / 0.48;
          mesh.position.set(
            tr.start.x + (tr.bouncePoint.x - tr.start.x) * t,
            1.05 * (1 - t) + 0.9 * t + Math.sin(t * Math.PI) * 0.95,
            tr.start.z + (tr.bouncePoint.z - tr.start.z) * t,
          );
        } else {
          const t = (frac - 0.48) / 0.52;
          mesh.position.set(
            tr.bouncePoint.x + (tr.landing.x - tr.bouncePoint.x) * t,
            0.9 * (1 - t) + 0.1 * t + Math.sin(t * Math.PI) * 0.52,
            tr.bouncePoint.z + (tr.landing.z - tr.bouncePoint.z) * t,
          );
        }
      } else {
        mesh.position.set(
          tr.start.x + (tr.landing.x - tr.start.x) * frac,
          1.05 * (1 - frac) + 0.1 * frac + Math.sin(frac * Math.PI) * 1.15,
          tr.start.z + (tr.landing.z - tr.start.z) * frac,
        );
      }
      mesh.rotation.x = elapsed * 14;
      mesh.rotation.y = elapsed * 11;
    }

    dust.position.y = Math.sin(elapsed * 0.45) * 0.12;

    // 6) Smooth High-Angle Follow Camera
    const lookAheadX = snap.hiddenInChestId ? 0 : Math.sin(snap.playerYaw) * 0.85;
    const lookAheadZ = snap.hiddenInChestId ? 0 : Math.cos(snap.playerYaw) * 0.85;
    const desiredTargetX = Math.max(-7.4, Math.min(7.4, snap.playerX + lookAheadX));
    const desiredTargetZ = Math.max(-6.4, Math.min(6.4, snap.playerZ + lookAheadZ));

    const zoomY = snap.hiddenInChestId ? 8.6 : snap.crouching ? 9.5 : 10.6;
    const zoomZ = snap.hiddenInChestId ? 6.6 : snap.crouching ? 7.5 : 8.5;

    const k = 1 - Math.exp(-dt * 4.5);
    camTarget.x += (desiredTargetX - camTarget.x) * k;
    camTarget.y += (0.85 - camTarget.y) * k;
    camTarget.z += (desiredTargetZ - camTarget.z) * k;

    const desiredPosX = camTarget.x * 0.9;
    const desiredPosZ = camTarget.z + zoomZ;
    camPos.x += (desiredPosX - camPos.x) * k;
    camPos.y += (zoomY - camPos.y) * k;
    camPos.z += (desiredPosZ - camPos.z) * k;

    camera.position.copy(camPos);
    camera.lookAt(camTarget);

    const clash =
      snap.phase === 'caught' || snap.phase === 'confront'
        ? 0.85
        : snap.phase === 'evasion'
          ? 0.45 + Math.sin(elapsed * 7) * 0.15
          : snap.maxAwareness > 0.38
            ? (snap.maxAwareness - 0.38) * 0.72
            : 0;
    return { clash };
  }

  const tmpVec = new THREE.Vector3();

  function projectToScreen(wx: number, wy: number, wz: number, viewW: number, viewH: number) {
    tmpVec.set(wx, wy, wz).project(camera);
    const visible = tmpVec.z >= -1 && tmpVec.z <= 1;
    const x = (tmpVec.x * 0.5 + 0.5) * viewW;
    const y = (-tmpVec.y * 0.5 + 0.5) * viewH;
    return { x, y, visible };
  }

  function projectOverlays(
    snap: StealthSnapshot,
    viewW: number,
    viewH: number,
  ): { guards: ProjectedGuardMarker[]; prompt: ProjectedPrompt | null } {
    if (snap.phase === 'confront') {
      return { guards: [], prompt: null };
    }

    const guards: ProjectedGuardMarker[] = snap.guards.map((g) => {
      const p = projectToScreen(g.x, 2.05, g.z, viewW, viewH);
      return {
        id: g.id,
        x: p.x,
        y: p.y,
        visible: p.visible && (g.awareness > 0.12 || g.state === 'investigate' || g.state === 'relight' || g.state === 'hunt'),
        state: g.state,
        awareness: g.awareness,
      };
    });

    let prompt: ProjectedPrompt | null = null;
    if ((snap.phase === 'playing' || snap.phase === 'evasion') && snap.nearbyPrompt) {
      const np = snap.nearbyPrompt;
      const p = projectToScreen(np.x, 1.45, np.z, viewW, viewH);
      prompt = {
        kind: np.kind,
        id: np.id,
        label: np.label,
        actionText: np.actionText,
        isLockedChest: np.isLockedChest,
        x: Math.max(120, Math.min(viewW - 120, p.x)),
        y: Math.max(88, Math.min(viewH - 110, p.y)),
        visible: p.visible,
      };
    }

    return { guards, prompt };
  }

  function dispose(): void {
    for (const d of disposables) d.dispose();
    guardRigs.clear();
    doorMeshes.clear();
    wallLanternRigs.clear();
  }

  return {
    scene,
    camera,
    unprojectFloorPoint,
    update,
    projectOverlays,
    dispose,
  };
}
