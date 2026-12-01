/**
 * 제1장 편지 관찰 4컷 반자동 실시간 3D 컷신 (1-O1 ~ 1-O4)
 * (실제 닥종이 한지 앞면/역광 붓글씨 원화 + 3D 물리 접힘 메쉬 + 가을 아침 창호지 역광)
 */
import * as THREE from 'three';
import type { Ch1ShotId } from './storyData';

export interface Ch1SceneController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setShot(shot: Ch1ShotId, forceReset?: boolean): void;
  update(dt: number, elapsed: number, pointerX: number, pointerY: number): { fade: number };
  dispose(): void;
}

function makeWoodTex(baseHex: string, grainHex: string, planks: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 360; i += 1) {
    const y = (i / 360) * 512;
    ctx.strokeStyle = i % 3 === 0 ? grainHex : 'rgba(12,9,6,0.12)';
    ctx.lineWidth = 1 + (i % 3) * 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 64) {
      ctx.lineTo(x, y + Math.sin(x * 0.015 + i * 0.25) * 3);
    }
    ctx.stroke();
  }
  if (planks > 1) {
    ctx.strokeStyle = 'rgba(14,11,8,0.42)';
    ctx.lineWidth = 2.5;
    for (let p = 1; p < planks; p += 1) {
      const y = (p / planks) * 512;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(512, y);
      ctx.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeSoftDot(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,252,240,0.95)');
  g.addColorStop(0.5, 'rgba(235,230,215,0.32)');
  g.addColorStop(1, 'rgba(235,230,215,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeLetterTexture(backlit: boolean): THREE.CanvasTexture {
  const W = 1280;
  const H = 854;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  // Immediate warm parchment fallback while high-res museum hand-brushed scan loads
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, backlit ? '#f2dfba' : '#e4d5b6');
  g.addColorStop(1, backlit ? '#d8b477' : '#c6b28d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    // Trim 1.6% inset so outer edges are 100% pure aged hanji with zero white border
    const crop = 0.016;
    const sx = img.naturalWidth * crop;
    const sy = img.naturalHeight * crop;
    const sw = img.naturalWidth * (1 - crop * 2);
    const sh = img.naturalHeight * (1 - crop * 2);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
    tex.needsUpdate = true;
  };
  img.src = `${import.meta.env.BASE_URL}shots/${backlit ? 'letter_full_backlit.jpg' : 'letter_full_front.jpg'}`;

  return tex;
}

export function createCh1Scene(): Ch1SceneController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2a2e32);
  scene.fog = new THREE.FogExp2(0x363b40, 0.068);

  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.03, 30);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const floorTex = track(makeWoodTex('#5b4c3d', 'rgba(26,20,14,0.28)', 8));
  floorTex.repeat.set(3, 3);
  const tableTex = track(makeWoodTex('#4a3a2b', 'rgba(16,12,8,0.32)', 3));
  const dotTex = track(makeSoftDot());
  const letterNormalTex = track(makeLetterTexture(false));
  const letterBacklitTex = track(makeLetterTexture(true));

  const timberMat = track(new THREE.MeshStandardMaterial({ color: 0x31271e, roughness: 0.84, flatShading: true }));
  const wallMat = track(new THREE.MeshStandardMaterial({ color: 0x8e877b, roughness: 0.94 }));
  const baekjaMat = track(new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.24, flatShading: true }));
  const kettleMat = track(new THREE.MeshStandardMaterial({ color: 0x3f3933, roughness: 0.42, metalness: 0.25, flatShading: true }));

  // === Sarangchae Interior ===
  const floor = new THREE.Mesh(
    track(new THREE.PlaneGeometry(7.0, 7.0)),
    track(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.78 })),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const backWallL = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 3.0, 0.12)), wallMat);
  backWallL.position.set(-2.5, 1.5, -2.0);
  const backWallR = new THREE.Mesh(track(new THREE.BoxGeometry(2.0, 3.0, 0.12)), wallMat);
  backWallR.position.set(2.5, 1.5, -2.0);
  const backWallTop = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.85, 0.12)), wallMat);
  backWallTop.position.set(0, 2.58, -2.0);
  const leftWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 3.0, 7.0)), wallMat);
  leftWall.position.set(-3.4, 1.5, 0);
  const rightWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 3.0, 7.0)), wallMat);
  rightWall.position.set(3.4, 1.5, 0);
  scene.add(backWallL, backWallR, backWallTop, leftWall, rightWall);

  for (const px of [-3.32, -1.5, 1.5, 3.32]) {
    const p = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 3.0, 0.14)), timberMat);
    p.position.set(px, 1.5, -1.96);
    scene.add(p);
  }

  // Tall Changhoji Lattice Sliding Doors
  const changhojiMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf0ece0,
      emissive: new THREE.Color(0xdad5c6),
      emissiveIntensity: 1.25,
      roughness: 0.9,
    }),
  );
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0, 1.12, -1.98);
  scene.add(doorGroup);

  const paperPane = new THREE.Mesh(track(new THREE.PlaneGeometry(2.96, 2.08)), changhojiMat);
  doorGroup.add(paperPane);

  for (let i = 0; i <= 12; i += 1) {
    const x = -1.48 + (i / 12) * 2.96;
    const bar = new THREE.Mesh(
      track(new THREE.BoxGeometry(i === 0 || i === 6 || i === 12 ? 0.042 : 0.015, 2.1, 0.03)),
      timberMat,
    );
    bar.position.set(x, 0, 0.02);
    bar.castShadow = true;
    doorGroup.add(bar);
  }
  for (let j = 0; j <= 9; j += 1) {
    const y = -1.04 + (j / 9) * 2.08;
    const bar = new THREE.Mesh(
      track(new THREE.BoxGeometry(2.98, j === 0 || j === 9 ? 0.042 : 0.015, 0.03)),
      timberMat,
    );
    bar.position.set(0, y, 0.02);
    bar.castShadow = true;
    doorGroup.add(bar);
  }

  // === Low Tea Table (다탁) ===
  const TABLE_Y = 0.25;
  const tableTop = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.16, 0.048, 0.70)),
    track(new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.62, flatShading: true })),
  );
  tableTop.position.set(0, TABLE_Y, 0);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  scene.add(tableTop);

  for (const [lx, lz] of [
    [-0.48, -0.26],
    [0.48, -0.26],
    [-0.48, 0.26],
    [0.48, 0.26],
  ] as const) {
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.048, TABLE_Y, 0.048)), timberMat);
    leg.position.set(lx, TABLE_Y / 2, lz);
    scene.add(leg);
  }
  const SURFACE = TABLE_Y + 0.025;

  // Wooden Cabinet (문갑) with hinged brass-ring door
  const cabinet = new THREE.Group();
  cabinet.position.set(0.84, 0.22, -0.78);
  const cabBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.70, 0.44, 0.36)), timberMat);
  cabBody.castShadow = true;
  cabBody.receiveShadow = true;
  const cabDoorPivot = new THREE.Group();
  cabDoorPivot.position.set(-0.33, 0, 0.185);
  const cabDoor = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.33, 0.38, 0.02)),
    track(new THREE.MeshStandardMaterial({ color: 0x3b2f24, roughness: 0.72, flatShading: true })),
  );
  cabDoor.position.set(0.165, 0, 0);
  const brassRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.02, 0.004, 6, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0xa6894b, roughness: 0.35, metalness: 0.8 })),
  );
  brassRing.position.set(0.27, 0, 0.015);
  cabDoorPivot.add(cabDoor, brassRing);
  cabinet.add(cabBody, cabDoorPivot);
  scene.add(cabinet);

  // Faceted Baekja Teacups & Teapot
  const makeCup = (): THREE.Group => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.029, 0.058, 10)), baekjaMat);
    body.position.y = 0.029;
    body.castShadow = true;
    body.receiveShadow = true;
    const tea = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.036, 10)),
      track(new THREE.MeshStandardMaterial({ color: 0x4b422d, roughness: 0.16 })),
    );
    tea.rotation.x = -Math.PI / 2;
    tea.position.y = 0.052;
    g.add(body, tea);
    return g;
  };
  const seohaCup = makeCup();
  seohaCup.position.set(0.32, SURFACE, 0.12);
  const jeongCup = makeCup();
  jeongCup.position.set(0.36, SURFACE, -0.15);
  scene.add(seohaCup, jeongCup);

  const kettleGroup = new THREE.Group();
  kettleGroup.position.set(0.45, SURFACE, -0.02);
  const kBody = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.068, 1)), kettleMat);
  kBody.scale.set(1, 0.82, 1);
  kBody.position.y = 0.06;
  const spout = new THREE.Mesh(track(new THREE.CylinderGeometry(0.008, 0.015, 0.088, 6)), kettleMat);
  spout.position.set(-0.072, 0.082, 0);
  spout.rotation.z = 0.85;
  kettleGroup.add(kBody, spout);
  scene.add(kettleGroup);

  const pourStream = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.003, 0.004, 0.14, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xd9cfba, transparent: true, opacity: 0.0 })),
  );
  pourStream.position.set(0.32, SURFACE + 0.11, 0.12);
  scene.add(pourStream);

  const steam: Array<{ sp: THREE.Sprite; phase: number }> = [];
  for (let i = 0; i < 6; i += 1) {
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: dotTex,
          color: 0xf0ede4,
          transparent: true,
          opacity: 0.2,
          depthWrite: false,
        }),
      ),
    );
    scene.add(sp);
    steam.push({ sp, phase: i / 6 });
  }

  // Inkstone & brush
  const inkstone = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.09, 0.02, 0.14)),
    track(new THREE.MeshStandardMaterial({ color: 0x242629, roughness: 0.52, flatShading: true })),
  );
  inkstone.position.set(-0.45, SURFACE + 0.01, -0.18);
  inkstone.castShadow = true;
  scene.add(inkstone);

  // Original 3D Letter (physical 3D relief matching worn 33%/67% horizontal long-folds + crisp 50% H & 25/50/75% V square-folds!)
  const letterGeo = track(new THREE.PlaneGeometry(0.54, 0.36, 32, 24));
  const lPos = letterGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < lPos.count; i += 1) {
    const vx = lPos.getX(i); // -0.27 .. +0.27
    const vy = lPos.getY(i); // -0.18 .. +0.18
    const u = (vx + 0.27) / 0.54; // 0..1
    const v = (vy + 0.18) / 0.36; // 0..1
    // Worn softer horizontal long-strip valleys (v = 0.333 & 0.667)
    const wornLongH =
      (Math.exp(-Math.pow((v - 0.333) * 18, 2)) + Math.exp(-Math.pow((v - 0.667) * 18, 2))) * -0.0042;
    // Crisp newly-pinched narrow pocket-fold ridges (v = 0.5 and u = 0.25/0.5/0.75)
    const sharpH = Math.exp(-Math.pow((v - 0.5) * 44, 2)) * 0.0024;
    const sharpV =
      (Math.exp(-Math.pow((u - 0.25) * 42, 2)) +
        Math.exp(-Math.pow((u - 0.5) * 42, 2)) +
        Math.exp(-Math.pow((u - 0.75) * 42, 2))) *
      0.0022;
    const curl = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.0025;
    lPos.setZ(i, wornLongH + sharpH + sharpV + curl);
  }
  letterGeo.computeVertexNormals();

  const letterMat = track(
    new THREE.MeshStandardMaterial({
      map: letterNormalTex,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    }),
  );
  const letterMesh = new THREE.Mesh(letterGeo, letterMat);
  letterMesh.position.set(-0.04, SURFACE + 0.006, 0.02);
  letterMesh.rotation.x = -Math.PI / 2;
  letterMesh.castShadow = true;
  letterMesh.receiveShadow = true;
  letterMesh.visible = false;
  scene.add(letterMesh);

  // Morning Dust Motes
  const DUST = 140;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i += 1) {
    dustPos[i * 3 + 0] = (Math.random() - 0.5) * 3.4;
    dustPos[i * 3 + 1] = 0.25 + Math.random() * 1.8;
    dustPos[i * 3 + 2] = -1.6 + Math.random() * 2.4;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    track(
      new THREE.PointsMaterial({
        map: dotTex,
        color: 0xf4f0e4,
        size: 0.028,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  scene.add(dustPoints);

  // === Cool Crisp Autumn Morning Lights ===
  const hemi = new THREE.HemisphereLight(0xe0e8f0, 0x5c5145, 0.96);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xf6f0e2, 2.55);
  sun.position.set(-1.5, 2.75, -3.5);
  sun.target.position.set(0.1, TABLE_Y, 0.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 10;
  sun.shadow.camera.left = -2.4;
  sun.shadow.camera.right = 2.4;
  sun.shadow.camera.top = 2.4;
  sun.shadow.camera.bottom = -2.4;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  // Warm morning bounce light off the maru floor & front wall so Jeong's face is clearly lit against the bright window
  const fillLight = new THREE.PointLight(0xf2ead9, 2.0, 4.8, 1.4);
  fillLight.position.set(-0.15, 0.95, 0.35);
  scene.add(fillLight);

  // === Cinematic Shot List (Hard Film Cuts vs Deliberate Glides) ===
  interface CamSpec {
    pos: THREE.Vector3;
    look: THREE.Vector3;
    fov: number;
    transition: 'cut' | 'glide';
  }

  const SHOTS: Record<Ch1ShotId, CamSpec> = {
    // 1-S1-pour: Starts low on teacup (match-cut from Ch0 0-S6!), tilts smoothly UP ONCE to Jeong's face!
    '1-S1-pour': { pos: new THREE.Vector3(0.08, 0.78, 0.88), look: new THREE.Vector3(0.0, 0.66, -0.76), fov: 36, transition: 'glide' },
    // 1-S1-talk: Settled dignified conversation frame (NO reset!)
    '1-S1-talk': { pos: new THREE.Vector3(0.08, 0.78, 0.88), look: new THREE.Vector3(0.0, 0.66, -0.76), fov: 36, transition: 'glide' },
    // 1-S2: Clean medium-close reverse on Jeong
    '1-S2': { pos: new THREE.Vector3(-0.22, 0.76, 0.84), look: new THREE.Vector3(0.0, 0.67, -0.76), fov: 35, transition: 'cut' },
    // 1-S2-cup: Tight film insert on steaming baekja teacup
    '1-S2-cup': { pos: new THREE.Vector3(0.14, 0.48, 0.48), look: new THREE.Vector3(0.32, 0.30, 0.12), fov: 30, transition: 'cut' },
    // 1-S3-cabinet: Cut to cabinet door swinging open
    '1-S3-cabinet': { pos: new THREE.Vector3(-0.08, 0.68, 0.84), look: new THREE.Vector3(0.68, 0.32, -0.72), fov: 36, transition: 'cut' },
    // 1-S3-paper: Overhead desk cut on unfolded letter
    '1-S3-paper': { pos: new THREE.Vector3(-0.04, 0.92, 0.54), look: new THREE.Vector3(-0.04, SURFACE, 0.02), fov: 36, transition: 'cut' },
    // 1-S4: Direct eye-level face-off with Jeong
    '1-S4': { pos: new THREE.Vector3(0.0, 0.76, 0.68), look: new THREE.Vector3(0.0, 0.68, -0.76), fov: 33, transition: 'cut' },
    // 1-S5-retreat: Wide shot showing Jeong retreated to rear corner
    '1-S5-retreat': { pos: new THREE.Vector3(-0.34, 0.88, 0.84), look: new THREE.Vector3(0.45, 0.56, -1.2), fov: 42, transition: 'cut' },

    // 4-Shot Semi-Auto 3D Letter Observation Cutscene
    '1-O1': { pos: new THREE.Vector3(0.15, 0.60, 0.16), look: new THREE.Vector3(0.13, SURFACE, -0.03), fov: 32, transition: 'cut' },
    '1-O2': { pos: new THREE.Vector3(0.05, 0.52, 0.20), look: new THREE.Vector3(0.05, SURFACE, 0.0), fov: 29, transition: 'glide' },
    '1-O3': { pos: new THREE.Vector3(-0.22, 0.55, 0.20), look: new THREE.Vector3(-0.21, SURFACE, 0.01), fov: 30, transition: 'glide' },
    '1-O4': { pos: new THREE.Vector3(-0.04, 0.84, 0.55), look: new THREE.Vector3(-0.04, 0.86, -0.22), fov: 35, transition: 'glide' },

    // Return & [1-8] Ending
    '1-S6': { pos: new THREE.Vector3(-0.18, 0.78, 0.96), look: new THREE.Vector3(0.26, 0.48, -0.72), fov: 38, transition: 'cut' },
    '1-S7': { pos: new THREE.Vector3(-0.42, 1.08, 1.72), look: new THREE.Vector3(0.0, 0.92, -0.9), fov: 44, transition: 'cut' },
  };

  let currentShot: Ch1ShotId | null = null;
  let shotTime = 0;

  const camPos = new THREE.Vector3(0.26, 0.50, 0.52);
  const camLook = new THREE.Vector3(0.32, 0.30, 0.12);
  let camFov = 32;

  function applyShot(shot: Ch1ShotId, forceReset = false): void {
    // CRITICAL FIX: Never reset camera or replay pour when consecutive lines share the same shot!
    if (shot === currentShot && !forceReset) return;
    currentShot = shot;
    shotTime = 0;

    if (shot === '1-S1-pour') {
      // Begin ONCE on Ch0's exact teacup angle, then tilt smoothly up to Jeong!
      camPos.set(0.26, 0.50, 0.52);
      camLook.set(0.32, 0.30, 0.12);
      camFov = 32;
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      camera.fov = camFov;
      camera.updateProjectionMatrix();
      letterMesh.visible = false;
      return;
    }

    const showLetter =
      shot === '1-S3-paper' ||
      shot === '1-S4' ||
      shot === '1-S5-retreat' ||
      shot === '1-O1' ||
      shot === '1-O2' ||
      shot === '1-O3' ||
      shot === '1-O4';
    letterMesh.visible = showLetter;

    const spec = SHOTS[shot];
    if (spec.transition === 'cut' || forceReset) {
      camPos.copy(spec.pos);
      camLook.copy(spec.look);
      camFov = spec.fov;
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    }
  }

  applyShot('1-S1-pour', true);

  return {
    scene,
    camera,
    setShot: applyShot,
    update(dt, elapsed, pointerX, pointerY) {
      shotTime += dt;
      const shot = currentShot ?? '1-S1-pour';

      // Pour animation runs ONCE during 1-S1-pour only!
      const pouring = shot === '1-S1-pour' && shotTime < 1.45;
      const pourT = pouring ? Math.sin(Math.min(1, shotTime / 1.45) * Math.PI) : 0;
      kettleGroup.position.set(
        THREE.MathUtils.lerp(0.45, 0.42, pourT),
        SURFACE + pourT * 0.14,
        THREE.MathUtils.lerp(-0.02, 0.12, pourT),
      );
      kettleGroup.rotation.z = pourT * 0.54;
      (pourStream.material as THREE.MeshBasicMaterial).opacity = pourT * 0.56;

      // Cabinet door open at 1-S3-cabinet
      const wantCabOpen = shot === '1-S3-cabinet' ? -1.1 : 0;
      cabDoorPivot.rotation.y += (wantCabOpen - cabDoorPivot.rotation.y) * Math.min(1, dt * 4.5);

      // Letter backlit lift at 1-O4
      const isBacklit = shot === '1-O4';
      letterMesh.position.y += ((isBacklit ? 0.88 : SURFACE + 0.004) - letterMesh.position.y) * Math.min(1, dt * 4.2);
      letterMesh.position.z += ((isBacklit ? -0.22 : 0.02) - letterMesh.position.z) * Math.min(1, dt * 4.2);
      letterMesh.rotation.x += ((isBacklit ? -0.06 : -Math.PI / 2) - letterMesh.rotation.x) * Math.min(1, dt * 4.2);

      const wantTex = isBacklit ? letterBacklitTex : letterNormalTex;
      if (letterMat.map !== wantTex) {
        letterMat.map = wantTex;
        letterMat.emissive.setHex(isBacklit ? 0x614e30 : 0x000000);
        letterMat.emissiveIntensity = isBacklit ? 0.34 : 0;
        letterMat.needsUpdate = true;
      }

      // Steam
      for (const s of steam) {
        const t = (elapsed * 0.24 + s.phase) % 1;
        s.sp.position.set(
          seohaCup.position.x + Math.sin(elapsed * 1.1 + s.phase * 10) * 0.015 * t,
          SURFACE + 0.06 + t * 0.22,
          seohaCup.position.z,
        );
        const sc = 0.045 + t * 0.075;
        s.sp.scale.set(sc, sc * 1.3, 1);
        (s.sp.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.2;
      }

      // Dust drift
      const dAttr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < DUST; i += 1) {
        let y = dAttr.getY(i) + 0.014 * dt;
        if (y > 2.0) y = 0.25;
        dAttr.setY(i, y);
      }
      dAttr.needsUpdate = true;

      // Camera choreography
      const spec = SHOTS[shot];
      const targetPos = spec.pos.clone();
      const targetLook = spec.look.clone();

      // Hold low on teacup during the first 1.1s of 1-S1-pour, then tilt smoothly up to Jeong!
      if (shot === '1-S1-pour' && shotTime < 1.1) {
        targetPos.set(0.26, 0.50, 0.52);
        targetLook.set(0.32, 0.30, 0.12);
      }
      if (shot === '1-O1') {
        const panZ = Math.min(0.048, shotTime * 0.014);
        targetPos.z += panZ;
        targetLook.z += panZ;
      }

      const pScale = shot.startsWith('1-O') ? 0.012 : 0.024;
      targetPos.x += pointerX * pScale + Math.sin(elapsed * 0.65) * 0.004;
      targetPos.y += pointerY * (pScale * 0.6) + Math.cos(elapsed * 0.9) * 0.003;

      const dampRate = shot === '1-S1-pour' ? 1.8 : 4.2;
      const damp = 1 - Math.exp(-dt * dampRate);
      camPos.lerp(targetPos, damp);
      camLook.lerp(targetLook, damp);
      camFov += (spec.fov - camFov) * damp;
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      if (Math.abs(camera.fov - camFov) > 0.02) {
        camera.fov = camFov;
        camera.updateProjectionMatrix();
      }

      const fade = shot === '1-S1-pour' ? Math.max(0, 1 - shotTime * 1.4) : 0;
      return { fade };
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
