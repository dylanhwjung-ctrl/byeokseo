/**
 * Phase 3 룩데브 3D 조선 서재 & 서안(기억 공간 A안) 씬 빌더 — 2차 보정
 *
 * - 3D 한지 소품에는 내부 번호(2층-A 등)나 작은 한글 설명을 넣지 않고,
 *   먹글씨·먹줄·접힌 자국·낙관 등 순수 시각 상징만 깔끔하게 배치.
 * - 호롱불과 서안 조명을 보정해 저해상도 컬러 톤에서도 한지와 소품이 어둡게 묻히지 않게 조정.
 */
import * as THREE from 'three';

export type LightingMood = 'memory' | 'ch0' | 'ch1';
export type CameraFocusId = 'overview' | 'midA' | 'midB' | 'midC' | 'top' | 'letter';

export interface CameraTargetSpec {
  readonly id: CameraFocusId;
  /** Pure player-facing title (NO internal design IDs like 2층-A or C1) */
  readonly title: string;
  /** High-res crisp question shown when focused on this card */
  readonly question: string;
  readonly subnote: string;
  readonly pos: THREE.Vector3;
  readonly lookAt: THREE.Vector3;
  readonly anchor: THREE.Vector3;
  readonly fov: number;
}

export interface JoseonLookdevScene {
  readonly scene: THREE.Scene;
  readonly clickableCards: readonly THREE.Object3D[];
  readonly cameraTargets: Readonly<Record<CameraFocusId, CameraTargetSpec>>;
  setMood(mood: LightingMood): void;
  setActiveFocus(focus: CameraFocusId): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

function makeWoodTexture(baseHex: string, grainHex: string, plankCount: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 420; i += 1) {
    const y = (i / 420) * 512;
    ctx.strokeStyle = i % 3 === 0 ? grainHex : 'rgba(12, 9, 6, 0.14)';
    ctx.lineWidth = 1 + (i % 3) * 0.6;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 64) {
      const wave = Math.sin(x * 0.015 + i * 0.25) * 3.5;
      ctx.lineTo(x, y + wave);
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

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makePlasterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#686055';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1600; i += 1) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const v = 84 + ((i * 29) % 28);
    ctx.fillStyle = `rgba(${v}, ${v - 5}, ${v - 11}, 0.28)`;
    ctx.fillRect(x, y, 4 + (i % 5), 2 + (i % 3));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  return tex;
}

/**
 * Pure diegetic 3D hanji prop texture — NO tiny Hangul UI text, NO internal IDs.
 * Only bold brush calligraphy, ink redaction bars, fold lines, or vermilion seal
 * so the 3D prop reads cleanly even at low resolution.
 */
function makeDiegeticHanjiTexture(
  kind: 'top' | 'inkbar' | 'relation' | 'folds' | 'letter',
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 220;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 320, 220);
  grad.addColorStop(0, '#ebe2cf');
  grad.addColorStop(0.55, '#e0d5be');
  grad.addColorStop(1, '#d2c5ab');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 320, 220);

  // Subtle paper fibers
  ctx.strokeStyle = 'rgba(110, 95, 72, 0.14)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 55; i += 1) {
    const x = (i * 53) % 300;
    const y = (i * 37) % 205;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 14 + (i % 9), y + ((i % 3) - 1) * 3);
    ctx.stroke();
  }

  // Subtle inner margin border
  ctx.strokeStyle = 'rgba(72, 62, 48, 0.26)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, 296, 196);

  const drawCol = (x: number, y: number, glyphs: string, color: string, size: number, bold: boolean): void => {
    ctx.fillStyle = color;
    ctx.font = `${bold ? 700 : 400} ${size}px "AppleMyungjo", serif`;
    ctx.textAlign = 'center';
    for (let i = 0; i < glyphs.length; i += 1) {
      ctx.fillText(glyphs[i], x, y + i * (size * 1.24));
    }
  };

  if (kind === 'top') {
    // Summary seal sheet
    drawCol(248, 52, '師弟之間', '#1e1b18', 26, true);
    drawCol(190, 52, '再摺而出', '#1e1b18', 26, true);
    drawCol(132, 52, '弘文館', '#524b42', 26, false);
    // Bold vermilion seal
    ctx.strokeStyle = 'rgba(155, 48, 36, 0.85)';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(36, 138, 44, 44);
    ctx.fillStyle = 'rgba(155, 48, 36, 0.85)';
    ctx.font = '700 26px "AppleMyungjo", serif';
    ctx.textAlign = 'center';
    ctx.fillText('鑑', 58, 170);
  } else if (kind === 'inkbar') {
    // Dark text covered by pale rounded ink bars
    drawCol(246, 52, '今朝誰爲', '#1a1816', 25, true);
    drawCol(182, 52, '牝雞司晨', '#1a1816', 25, true);
    drawCol(118, 52, '權臣弄柄', '#1a1816', 25, true);
    ctx.strokeStyle = 'rgba(102, 95, 86, 0.78)';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    for (const cx of [182, 118]) {
      ctx.beginPath();
      ctx.moveTo(cx, 38);
      ctx.lineTo(cx, 178);
      ctx.stroke();
    }
  } else if (kind === 'relation') {
    // Right: sharp dark 「先生」 vs Left: pale rounded 「汝」
    drawCol(232, 72, '先生', '#191715', 38, true);
    // Subtle divider stroke
    ctx.strokeStyle = 'rgba(110, 98, 82, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(160, 28);
    ctx.lineTo(160, 192);
    ctx.stroke();
    ctx.setLineDash([]);
    drawCol(90, 72, '汝', '#6d665c', 42, false);
    drawCol(90, 136, '乙巳', '#6d665c', 22, false);
  } else if (kind === 'folds') {
    // Distinct long fold + small square refold creases
    ctx.strokeStyle = 'rgba(84, 64, 42, 0.82)';
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(160, 14);
    ctx.lineTo(160, 206);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(155, 52, 38, 0.78)';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([5, 5]);
    for (const fy of [76, 144]) {
      ctx.beginPath();
      ctx.moveTo(14, fy);
      ctx.lineTo(306, fy);
      ctx.stroke();
    }
    for (const fx of [82, 238]) {
      ctx.beginPath();
      ctx.moveTo(fx, 14);
      ctx.lineTo(fx, 206);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else {
    // Original unfolded letter: date + dark body + pale redaction + left margin scolding
    drawCol(282, 42, '九月十二', '#1a1816', 18, true);
    drawCol(238, 42, '先生昔稱', '#1a1816', 20, true);
    drawCol(198, 42, '牝雞司晨', '#1a1816', 20, true);
    ctx.strokeStyle = 'rgba(104, 97, 88, 0.72)';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(198, 36);
    ctx.lineTo(198, 165);
    ctx.stroke();
    drawCol(82, 48, '汝自乙巳', '#6b645a', 18, false);
    drawCol(46, 48, '身家俱滅', '#6b645a', 18, false);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 245, 224, 0.95)');
  grad.addColorStop(0.45, 'rgba(232, 214, 180, 0.35)');
  grad.addColorStop(1, 'rgba(232, 214, 180, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addThreadCurve(
  parent: THREE.Object3D,
  from: THREE.Vector3,
  to: THREE.Vector3,
  color: number,
  radius = 0.0042,
): THREE.Mesh {
  const mid = from.clone().lerp(to, 0.5);
  mid.y += 0.009;
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  const geo = new THREE.TubeGeometry(curve, 20, radius, 6, false);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0.05,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function createJoseonLookdevScene(): JoseonLookdevScene {
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0x13171d, 0.12);
  scene.fog = fog;
  scene.background = new THREE.Color(0x0d1014);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const deskWoodTex = track(makeWoodTexture('#47392c', 'rgba(20, 14, 9, 0.32)', 4));
  const floorWoodTex = track(makeWoodTexture('#332920', 'rgba(12, 9, 6, 0.42)', 7));
  floorWoodTex.repeat.set(3, 3);
  const plasterTex = track(makePlasterTexture());
  const particleTex = track(makeSoftParticleTexture());

  const darkTimberMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2b221a, roughness: 0.86, metalness: 0.04 }),
  );
  const deskMat = track(
    new THREE.MeshStandardMaterial({ map: deskWoodTex, roughness: 0.65, metalness: 0.05 }),
  );
  const floorMat = track(
    new THREE.MeshStandardMaterial({ map: floorWoodTex, roughness: 0.82, metalness: 0.04 }),
  );
  const wallMat = track(
    new THREE.MeshStandardMaterial({ map: plasterTex, roughness: 0.92, metalness: 0.0 }),
  );
  const brassMat = track(
    new THREE.MeshStandardMaterial({ color: 0xa4854d, roughness: 0.38, metalness: 0.78 }),
  );
  const celadonMat = track(
    new THREE.MeshStandardMaterial({ color: 0xa7b2a6, roughness: 0.32, metalness: 0.08 }),
  );
  const baekjaMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2dcd0, roughness: 0.24, metalness: 0.04 }),
  );
  const slateMat = track(
    new THREE.MeshStandardMaterial({ color: 0x282a2c, roughness: 0.54, metalness: 0.14 }),
  );

  // === 1. Hanok Room Shell ===
  const room = new THREE.Group();
  scene.add(room);

  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(7.2, 7.2)), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const backWallLeft = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 3.0, 0.12)), wallMat);
  backWallLeft.position.set(-2.55, 1.5, -2.05);
  backWallLeft.receiveShadow = true;
  const backWallRight = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 3.0, 0.12)), wallMat);
  backWallRight.position.set(2.55, 1.5, -2.05);
  backWallRight.receiveShadow = true;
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
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    room.add(pillar);
  }
  const lintel = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 0.14, 0.16)), darkTimberMat);
  lintel.position.set(0, 2.18, -2.0);
  room.add(lintel);

  // Changhoji Lattice Sliding Doors
  const changhojiMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdad6c9,
      emissive: new THREE.Color(0x405975),
      emissiveIntensity: 0.72,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0, 1.12, -2.04);
  room.add(doorGroup);

  const paperPane = new THREE.Mesh(track(new THREE.PlaneGeometry(2.92, 2.02)), changhojiMat);
  doorGroup.add(paperPane);

  const vCount = 12;
  for (let i = 0; i <= vCount; i += 1) {
    const x = -1.46 + (i / vCount) * 2.92;
    const thick = i === 0 || i === vCount || i === vCount / 2 ? 0.045 : 0.016;
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(thick, 2.04, 0.03)), darkTimberMat);
    bar.position.set(x, 0, 0.02);
    bar.castShadow = true;
    doorGroup.add(bar);
  }
  const hCount = 9;
  for (let j = 0; j <= hCount; j += 1) {
    const y = -1.01 + (j / hCount) * 2.02;
    const thick = j === 0 || j === hCount || j === 2 ? 0.042 : 0.015;
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(2.94, thick, 0.03)), darkTimberMat);
    bar.position.set(0, y, 0.02);
    bar.castShadow = true;
    doorGroup.add(bar);
  }

  // Guard silhouettes visible outside changhoji in Ch0 night
  const guardShadowGroup = new THREE.Group();
  guardShadowGroup.position.set(0, 0.95, -2.005);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x0b0f14,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
  );
  const makeSilhouette = (x: number, withSpear: boolean): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(x, 0, 0);
    const torso = new THREE.Mesh(track(new THREE.PlaneGeometry(0.46, 0.9)), shadowMat);
    torso.position.y = -0.15;
    const head = new THREE.Mesh(track(new THREE.CircleGeometry(0.11, 16)), shadowMat);
    head.position.y = 0.42;
    const brim = new THREE.Mesh(track(new THREE.PlaneGeometry(0.44, 0.045)), shadowMat);
    brim.position.y = 0.51;
    const crown = new THREE.Mesh(track(new THREE.PlaneGeometry(0.16, 0.14)), shadowMat);
    crown.position.y = 0.59;
    g.add(torso, head, brim, crown);
    if (withSpear) {
      const shaft = new THREE.Mesh(track(new THREE.PlaneGeometry(0.022, 1.75)), shadowMat);
      shaft.position.set(-0.28, 0.18, 0);
      shaft.rotation.z = 0.06;
      const tip = new THREE.Mesh(track(new THREE.PlaneGeometry(0.06, 0.22)), shadowMat);
      tip.position.set(-0.33, 1.05, 0);
      tip.rotation.z = 0.06;
      g.add(shaft, tip);
    }
    return g;
  };
  const guardA = makeSilhouette(-0.78, false);
  const guardB = makeSilhouette(0.84, true);
  guardShadowGroup.add(guardA, guardB);
  guardShadowGroup.visible = false;
  room.add(guardShadowGroup);

  // === 2. Large Scholar Desk (서안) ===
  const DESK_Y = 0.44;
  const deskGroup = new THREE.Group();
  scene.add(deskGroup);

  const tabletop = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.06, 1.24)), deskMat);
  tabletop.position.set(0, DESK_Y, 0);
  tabletop.castShadow = true;
  tabletop.receiveShadow = true;
  deskGroup.add(tabletop);

  for (const lx of [-0.94, 0.94]) {
    const panel = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, DESK_Y - 0.03, 1.08)), darkTimberMat);
    panel.position.set(lx, (DESK_Y - 0.03) / 2, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    deskGroup.add(panel);
  }
  const apron = new THREE.Mesh(track(new THREE.BoxGeometry(1.88, 0.09, 0.05)), darkTimberMat);
  apron.position.set(0, DESK_Y - 0.07, 0.52);
  deskGroup.add(apron);

  const TOP_SURFACE = DESK_Y + 0.031;

  // === 3. Physical 3D Hanji Slips (pure visual symbols, zero internal IDs) ===
  const clickableCards: THREE.Object3D[] = [];

  const placeSlip = (
    id: CameraFocusId,
    x: number,
    z: number,
    rotY: number,
    w: number,
    h: number,
    tex: THREE.CanvasTexture,
    withBrass: boolean,
  ): THREE.Vector3 => {
    const slipMat = track(
      new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.85,
        metalness: 0.02,
      }),
    );
    const slip = new THREE.Mesh(track(new THREE.BoxGeometry(w, 0.004, h)), slipMat);
    slip.position.set(x, TOP_SURFACE + 0.002, z);
    slip.rotation.y = rotY;
    slip.castShadow = true;
    slip.receiveShadow = true;
    slip.userData.focusId = id;
    deskGroup.add(slip);
    clickableCards.push(slip);

    if (withBrass) {
      const seojin = new THREE.Mesh(track(new THREE.BoxGeometry(w * 0.58, 0.016, 0.028)), brassMat);
      seojin.position.set(
        x - Math.sin(rotY) * (h * 0.42),
        TOP_SURFACE + 0.012,
        z - Math.cos(rotY) * (h * 0.42),
      );
      seojin.rotation.y = rotY;
      seojin.castShadow = true;
      seojin.receiveShadow = true;
      deskGroup.add(seojin);
    }

    return new THREE.Vector3(x, TOP_SURFACE + 0.005, z);
  };

  const pTop = placeSlip('top', -0.02, -0.25, 0.01, 0.42, 0.27, track(makeDiegeticHanjiTexture('top')), true);
  const pMidA = placeSlip('midA', -0.54, 0.16, 0.07, 0.38, 0.25, track(makeDiegeticHanjiTexture('inkbar')), true);
  const pMidB = placeSlip('midB', -0.02, 0.22, -0.02, 0.38, 0.25, track(makeDiegeticHanjiTexture('relation')), true);
  const pMidC = placeSlip('midC', 0.5, 0.16, -0.06, 0.38, 0.25, track(makeDiegeticHanjiTexture('folds')), true);
  const pLetter = placeSlip('letter', -0.84, -0.26, 0.18, 0.3, 0.4, track(makeDiegeticHanjiTexture('letter')), false);

  addThreadCurve(
    deskGroup,
    pMidA.clone().add(new THREE.Vector3(0.06, 0, -0.1)),
    pTop.clone().add(new THREE.Vector3(-0.14, 0, 0.1)),
    0x201d1a,
  );
  addThreadCurve(
    deskGroup,
    pMidB.clone().add(new THREE.Vector3(0, 0, -0.1)),
    pTop.clone().add(new THREE.Vector3(0, 0, 0.11)),
    0x9b392b,
    0.0046,
  );
  addThreadCurve(
    deskGroup,
    pMidC.clone().add(new THREE.Vector3(-0.06, 0, -0.1)),
    pTop.clone().add(new THREE.Vector3(0.14, 0, 0.1)),
    0x201d1a,
  );

  // === 4. Hero Props: Horongbul, Baekja Teacup, Inkstone & Brush ===
  const lampPos = new THREE.Vector3(0.68, TOP_SURFACE, -0.34);
  const lampGroup = new THREE.Group();
  lampGroup.position.copy(lampPos);
  deskGroup.add(lampGroup);

  const lampFoot = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.068, 0.045, 24)), celadonMat);
  lampFoot.position.y = 0.022;
  lampFoot.castShadow = true;
  const lampDish = new THREE.Mesh(track(new THREE.CylinderGeometry(0.095, 0.06, 0.042, 24)), celadonMat);
  lampDish.position.y = 0.064;
  lampDish.castShadow = true;
  const oilPool = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.082, 0.082, 0.006, 20)),
    track(new THREE.MeshStandardMaterial({ color: 0x3b2c1a, roughness: 0.15, metalness: 0.1 })),
  );
  oilPool.position.y = 0.083;
  lampGroup.add(lampFoot, lampDish, oilPool);

  const flameMat = track(new THREE.MeshBasicMaterial({ color: 0xffe09e }));
  const flameMesh = new THREE.Mesh(track(new THREE.ConeGeometry(0.015, 0.058, 12)), flameMat);
  flameMesh.position.set(-0.015, 0.115, 0.01);
  lampGroup.add(flameMesh);

  const haloMat = track(
    new THREE.SpriteMaterial({
      map: particleTex,
      color: 0xffc46b,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const flameHalo = new THREE.Sprite(haloMat);
  flameHalo.position.set(-0.015, 0.12, 0.01);
  flameHalo.scale.set(0.3, 0.3, 1);
  lampGroup.add(flameHalo);

  const cupGroup = new THREE.Group();
  cupGroup.position.set(-0.56, TOP_SURFACE, -0.36);
  const cupOuter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.046, 0.032, 0.068, 24)), baekjaMat);
  cupOuter.position.y = 0.034;
  cupOuter.castShadow = true;
  cupOuter.receiveShadow = true;
  const teaSurface = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.041, 20)),
    track(new THREE.MeshStandardMaterial({ color: 0x4b422e, roughness: 0.18 })),
  );
  teaSurface.rotation.x = -Math.PI / 2;
  teaSurface.position.y = 0.061;
  cupGroup.add(cupOuter, teaSurface);
  deskGroup.add(cupGroup);

  const steamSprites: Array<{ sprite: THREE.Sprite; phase: number }> = [];
  for (let i = 0; i < 6; i += 1) {
    const sMat = track(
      new THREE.SpriteMaterial({
        map: particleTex,
        color: 0xd6d2c8,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    const sp = new THREE.Sprite(sMat);
    sp.position.set(cupGroup.position.x, cupGroup.position.y + 0.08, cupGroup.position.z);
    scene.add(sp);
    steamSprites.push({ sprite: sp, phase: i / 6 });
  }

  const inkstone = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.022, 0.17)), slateMat);
  inkstone.position.set(0.84, TOP_SURFACE + 0.011, 0.22);
  inkstone.rotation.y = -0.12;
  inkstone.castShadow = true;
  inkstone.receiveShadow = true;
  const brushShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(0.005, 0.006, 0.24, 10)), darkTimberMat);
  brushShaft.position.set(0.75, TOP_SURFACE + 0.008, 0.28);
  brushShaft.rotation.z = Math.PI / 2;
  brushShaft.rotation.y = 0.35;
  brushShaft.castShadow = true;
  deskGroup.add(inkstone, brushShaft);

  // === 5. Volumetric Floating Dust Motes ===
  const DUST_COUNT = 180;
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustSpeeds = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    dustPositions[i * 3 + 0] = (Math.random() - 0.5) * 3.0;
    dustPositions[i * 3 + 1] = 0.35 + Math.random() * 1.5;
    dustPositions[i * 3 + 2] = -1.6 + Math.random() * 2.4;
    dustSpeeds[i] = 0.012 + Math.random() * 0.024;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = track(
    new THREE.PointsMaterial({
      map: particleTex,
      color: 0xe6d3b1,
      size: 0.032,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // === 6. Balanced Lights (bright enough for legible desk props, still moody) ===
  const hemiLight = new THREE.HemisphereLight(0x637b96, 0x241d16, 0.52);
  scene.add(hemiLight);

  const lampLight = new THREE.PointLight(0xffb566, 3.3, 6.5, 1.5);
  lampLight.position.set(lampPos.x - 0.015, lampPos.y + 0.18, lampPos.z + 0.01);
  lampLight.castShadow = true;
  lampLight.shadow.mapSize.set(1024, 1024);
  lampLight.shadow.bias = -0.0005;
  lampLight.shadow.radius = 4;
  scene.add(lampLight);

  // Soft warm bounce above the desk so left-side hanji cards stay comfortably legible
  const deskBounce = new THREE.PointLight(0xe6c79a, 0.85, 3.6, 1.6);
  deskBounce.position.set(-0.25, 1.25, 0.25);
  scene.add(deskBounce);

  const windowLight = new THREE.DirectionalLight(0x88a8cc, 1.05);
  windowLight.position.set(-0.8, 2.4, -3.8);
  windowLight.target.position.set(0.1, DESK_Y, 0.1);
  windowLight.castShadow = true;
  windowLight.shadow.mapSize.set(1024, 1024);
  windowLight.shadow.camera.near = 0.5;
  windowLight.shadow.camera.far = 9;
  windowLight.shadow.camera.left = -2.2;
  windowLight.shadow.camera.right = 2.2;
  windowLight.shadow.camera.top = 2.2;
  windowLight.shadow.camera.bottom = -2.2;
  windowLight.shadow.bias = -0.0008;
  scene.add(windowLight, windowLight.target);

  const focusSpot = new THREE.SpotLight(0xffe0ad, 0.0, 4.2, Math.PI / 5.2, 0.72, 1.4);
  focusSpot.position.set(0, 1.6, 0.4);
  focusSpot.target.position.set(0, TOP_SURFACE, 0);
  scene.add(focusSpot, focusSpot.target);

  // === 7. Camera Focus Targets (Player-Facing Copy ONLY) ===
  const cameraTargets: Record<CameraFocusId, CameraTargetSpec> = {
    overview: {
      id: 'overview',
      title: '서안 전체',
      question: '단서 카드를 둘씩 묶어 빈칸의 질문에 답하고, 머릿속에서 기억을 재생하라.',
      subnote: '서안 위의 한지를 누르면 가까이 다가가 살필 수 있습니다.',
      pos: new THREE.Vector3(0.04, 1.56, 1.32),
      lookAt: new THREE.Vector3(-0.02, TOP_SURFACE, -0.04),
      anchor: new THREE.Vector3(0, TOP_SURFACE, 0),
      fov: 42,
    },
    midA: {
      id: 'midA',
      title: '먹줄을 그은 사람',
      question: '본문에 먹줄을 그은 사람은 누구인가?',
      subnote: '먹 색과 붓끝의 모양이 닮은 단서를 함께 놓아 보라.',
      pos: new THREE.Vector3(-0.6, 0.94, 0.6),
      lookAt: new THREE.Vector3(-0.54, TOP_SURFACE, 0.15),
      anchor: pMidA.clone().add(new THREE.Vector3(0, 0.05, 0)),
      fov: 35,
    },
    midB: {
      id: 'midB',
      title: '두 필자의 사이',
      question: '본문 글쓴이와 여백에 꾸중을 적은 사람은 어떤 사이인가?',
      subnote: '서로를 부르는 호칭과 말투를 맞대어 보라.',
      pos: new THREE.Vector3(-0.02, 0.94, 0.66),
      lookAt: new THREE.Vector3(-0.02, TOP_SURFACE, 0.21),
      anchor: pMidB.clone().add(new THREE.Vector3(0, 0.05, 0)),
      fov: 35,
    },
    midC: {
      id: 'midC',
      title: '홍문관까지의 경로',
      question: '이 종이는 몇 차례 건네져 홍문관까지 올라갔는가?',
      subnote: '종이에 남은 흔적과 정언각의 말을 함께 살펴보라.',
      pos: new THREE.Vector3(0.56, 0.94, 0.6),
      lookAt: new THREE.Vector3(0.5, TOP_SURFACE, 0.15),
      anchor: pMidC.clone().add(new THREE.Vector3(0, 0.05, 0)),
      fov: 35,
    },
    top: {
      id: 'top',
      title: '사건의 윤곽',
      question: '종이 한 장으로 밝혀진 이 사건의 1차 윤곽은 무엇인가?',
      subnote: '아래에서 세운 세 가지 사실을 모아 결론을 내린다.',
      pos: new THREE.Vector3(0.02, 0.98, 0.26),
      lookAt: new THREE.Vector3(-0.02, TOP_SURFACE, -0.25),
      anchor: pTop.clone().add(new THREE.Vector3(0, 0.05, 0)),
      fov: 34,
    },
    letter: {
      id: 'letter',
      title: '원본 사서',
      question: '구월 십이일, 서명도 봉투도 없는 편지 한 장.',
      subnote: '본문과 먹줄, 왼쪽 여백의 꾸중, 두 겹의 접힌 자국이 남아 있다.',
      pos: new THREE.Vector3(-0.86, 0.86, 0.2),
      lookAt: new THREE.Vector3(-0.78, TOP_SURFACE + 0.01, -0.26),
      anchor: pLetter.clone().add(new THREE.Vector3(0, 0.05, 0)),
      fov: 32,
    },
  };

  let currentMood: LightingMood = 'memory';
  let lampBaseIntensity = 3.3;
  let activeFocus: CameraFocusId = 'overview';

  function setMood(mood: LightingMood): void {
    currentMood = mood;
    if (mood === 'memory') {
      scene.background = new THREE.Color(0x0d1014);
      fog.color.setHex(0x13171d);
      fog.density = 0.13;
      hemiLight.color.setHex(0x5c738c);
      hemiLight.groundColor.setHex(0x211a14);
      hemiLight.intensity = 0.52;
      lampBaseIntensity = 3.4;
      lampLight.color.setHex(0xffb566);
      lampLight.visible = true;
      deskBounce.intensity = 0.95;
      deskBounce.color.setHex(0xe8c99b);
      flameMesh.visible = true;
      flameHalo.visible = true;
      windowLight.color.setHex(0x88aad0);
      windowLight.intensity = 1.05;
      windowLight.position.set(-0.7, 2.3, -3.8);
      changhojiMat.emissive.setHex(0x435e7d);
      changhojiMat.emissiveIntensity = 0.72;
      guardShadowGroup.visible = false;
      dustMat.color.setHex(0xe9d2a8);
      dustMat.opacity = 0.44;
    } else if (mood === 'ch0') {
      scene.background = new THREE.Color(0x0a0f16);
      fog.color.setHex(0x101822);
      fog.density = 0.15;
      hemiLight.color.setHex(0x6085ad);
      hemiLight.groundColor.setHex(0x161a20);
      hemiLight.intensity = 0.54;
      lampBaseIntensity = 2.45;
      lampLight.color.setHex(0xffa652);
      lampLight.visible = true;
      deskBounce.intensity = 0.65;
      deskBounce.color.setHex(0x9fb5cc);
      flameMesh.visible = true;
      flameHalo.visible = true;
      windowLight.color.setHex(0x86b2e0);
      windowLight.intensity = 1.65;
      windowLight.position.set(0.2, 2.1, -3.9);
      changhojiMat.emissive.setHex(0x5a83ad);
      changhojiMat.emissiveIntensity = 1.15;
      guardShadowGroup.visible = true;
      dustMat.color.setHex(0xb8cbe0);
      dustMat.opacity = 0.38;
    } else {
      scene.background = new THREE.Color(0x2b2f33);
      fog.color.setHex(0x3a3f44);
      fog.density = 0.08;
      hemiLight.color.setHex(0xdfe7ef);
      hemiLight.groundColor.setHex(0x5c5247);
      hemiLight.intensity = 1.05;
      lampBaseIntensity = 0;
      lampLight.intensity = 0;
      lampLight.visible = false;
      deskBounce.intensity = 0.45;
      deskBounce.color.setHex(0xedeae0);
      flameMesh.visible = false;
      flameHalo.visible = false;
      windowLight.color.setHex(0xf5f0e4);
      windowLight.intensity = 2.75;
      windowLight.position.set(-1.35, 2.65, -3.4);
      changhojiMat.emissive.setHex(0xdedbd0);
      changhojiMat.emissiveIntensity = 1.4;
      guardShadowGroup.visible = false;
      dustMat.color.setHex(0xf2efe6);
      dustMat.opacity = 0.34;
    }
  }

  function setActiveFocus(focus: CameraFocusId): void {
    activeFocus = focus;
    const t = cameraTargets[focus];
    focusSpot.target.position.copy(t.lookAt);
    focusSpot.position.set(t.lookAt.x, 1.45, t.lookAt.z + 0.32);
  }

  setMood('memory');
  setActiveFocus('overview');

  return {
    scene,
    clickableCards,
    cameraTargets,
    setMood,
    setActiveFocus,
    update(dt, elapsed) {
      if (lampBaseIntensity > 0) {
        const flicker =
          Math.sin(elapsed * 7.3) * 0.055 +
          Math.sin(elapsed * 13.7) * 0.03 +
          Math.sin(elapsed * 23.1) * 0.018;
        lampLight.intensity = lampBaseIntensity * (1 + flicker);
        lampLight.position.x = lampPos.x - 0.015 + Math.sin(elapsed * 5.1) * 0.006;
        lampLight.position.z = lampPos.z + 0.01 + Math.cos(elapsed * 6.3) * 0.005;
        flameMesh.scale.set(1 + flicker * 0.5, 1 + flicker * 1.15, 1 + flicker * 0.5);
        flameMesh.rotation.z = Math.sin(elapsed * 6.4) * 0.08;
        const hs = 0.29 + flicker * 0.14;
        flameHalo.scale.set(hs, hs, 1);
      }

      const wantSpot = activeFocus === 'overview' ? 0.0 : currentMood === 'ch1' ? 0.55 : 1.45;
      focusSpot.intensity += (wantSpot - focusSpot.intensity) * Math.min(1, dt * 4.5);

      const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < DUST_COUNT; i += 1) {
        let y = attr.getY(i) + dustSpeeds[i] * dt;
        const x = attr.getX(i) + Math.sin(elapsed * 0.45 + i) * 0.006 * dt;
        if (y > 1.95) y = 0.35;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;

      for (const s of steamSprites) {
        const t = (elapsed * 0.24 + s.phase) % 1;
        s.sprite.position.set(
          cupGroup.position.x + Math.sin(elapsed * 1.2 + s.phase * 10) * 0.018 * t,
          cupGroup.position.y + 0.075 + t * 0.24,
          cupGroup.position.z + Math.cos(elapsed * 0.9 + s.phase * 8) * 0.012 * t,
        );
        const sc = 0.055 + t * 0.085;
        s.sprite.scale.set(sc, sc * 1.3, 1);
        const mat = s.sprite.material as THREE.SpriteMaterial;
        mat.opacity = Math.sin(t * Math.PI) * (currentMood === 'ch1' ? 0.22 : 0.16);
      }

      if (guardShadowGroup.visible) {
        guardA.position.x = -0.78 + Math.sin(elapsed * 0.4) * 0.015;
        guardB.rotation.z = Math.sin(elapsed * 0.55 + 1.2) * 0.012;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
