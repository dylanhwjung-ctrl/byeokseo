/**
 * 살아 있는 2.5D 시네마틱 컷신 스테이지 (Three.js 360p 파이프라인 통합)
 *
 * - 스타일 3 (360p 레트로 로우폴리) 통일 화풍의 컷신 플레이트 + 픽셀 정렬 표정 바리에이션 4종.
 * - 정지 그림이 아닌 '살아 있는 정적 연출':
 *   1) 샷별 의도된 카메라 돌리인 · 패닝 · 충격 흔들림 · 마우스 패럴랙스 · 미세 호흡
 *   2) 동일 컷 내 표정 변경 시 카메라 리셋 없이 부드러운 0.22초 크로스페이드
 *   3) 대사 음성에 맞춘 미세한 말하기 리듬 펄스
 *   4) 호롱불/횃불 정확한 좌표 위 실시간 흔들리는 불빛 할로 & 미세 밝기 맥동
 *   5) 백자 찻잔 위 피어오르는 반투명 김 파티클 + 실내 3D 먼지 패럴랙스
 */
import * as THREE from 'three';
import type { Ch0ShotId, Ch1ShotId, Ch2ShotId, ExpressionId } from './storyData';

export type Cutscene25dShotId =
  | Ch0ShotId
  | Exclude<Ch1ShotId, '1-O1' | '1-O2' | '1-O3' | '1-O4'>
  | Ch2ShotId;

interface Point2D {
  readonly x: number; // normalized plane coords: -0.5..+0.5
  readonly y: number; // normalized plane coords: -0.5..+0.5
}

interface Shot25dConfig {
  readonly image: string;
  readonly startZoom: number;
  readonly endZoom: number;
  readonly startPanX: number;
  readonly endPanX: number;
  readonly startPanY: number;
  readonly endPanY: number;
  readonly duration: number; // seconds for full drift
  readonly lamps?: readonly {
    readonly pos: Point2D;
    readonly color: number;
    readonly size: number;
    readonly strength: number;
  }[];
  readonly steams?: readonly Point2D[];
  readonly dustColor: number;
  readonly dustOpacity: number;
  readonly shakeOnEnter?: boolean;
  readonly transition: 'cut' | 'glide';
}

const EXPRESSION_IMAGE_MAP: Partial<Record<ExpressionId, string>> = {
  kang_scoff: 'ch0_kang_scoff.jpg',
  kang_grim: 'ch0_kang_grim.jpg',
  jeong_serious: 'ch1_jeong_serious.jpg',
  jeong_keen: 'ch1_jeong_keen.jpg',
};

const SHOT_CONFIGS: Record<Cutscene25dShotId, Shot25dConfig> = {
  // === Chapter 0 ===
  '0-S1': {
    image: 'ch0_pour.jpg',
    startZoom: 1.0,
    endZoom: 1.05,
    startPanX: -0.015,
    endPanX: 0.0,
    startPanY: 0.01,
    endPanY: 0.0,
    duration: 12,
    lamps: [{ pos: { x: -0.038, y: -0.095 }, color: 0xffb357, size: 0.34, strength: 0.52 }],
    steams: [{ x: 0.0, y: -0.24 }],
    dustColor: 0xe6cfa4,
    dustOpacity: 0.34,
    transition: 'cut',
  },
  '0-S2': {
    image: 'ch0_pour.jpg',
    startZoom: 1.02,
    endZoom: 1.09,
    startPanX: 0.01,
    endPanX: -0.01,
    startPanY: 0.0,
    endPanY: -0.02,
    duration: 10,
    lamps: [{ pos: { x: -0.038, y: -0.095 }, color: 0xffb357, size: 0.34, strength: 0.55 }],
    steams: [{ x: 0.0, y: -0.24 }],
    dustColor: 0xe6cfa4,
    dustOpacity: 0.36,
    transition: 'glide',
  },
  '0-S3': {
    image: 'ch0_kang.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    startPanX: 0.01,
    endPanX: -0.025,
    startPanY: 0.0,
    endPanY: 0.02,
    duration: 18,
    lamps: [{ pos: { x: -0.172, y: -0.135 }, color: 0xffb357, size: 0.32, strength: 0.55 }],
    steams: [{ x: -0.04, y: -0.21 }],
    dustColor: 0xe6cfa4,
    dustOpacity: 0.36,
    transition: 'cut',
  },
  '0-S3-man': {
    image: 'ch0_man.jpg',
    startZoom: 1.0,
    endZoom: 1.07,
    startPanX: 0.0,
    endPanX: 0.0,
    startPanY: -0.01,
    endPanY: 0.02,
    duration: 11,
    lamps: [{ pos: { x: -0.155, y: -0.18 }, color: 0xffae52, size: 0.36, strength: 0.58 }],
    steams: [{ x: 0.06, y: -0.22 }],
    dustColor: 0xdcc6a0,
    dustOpacity: 0.32,
    transition: 'cut',
  },
  '0-S4': {
    image: 'ch0_guards.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    startPanX: -0.03,
    endPanX: 0.04,
    startPanY: 0.0,
    endPanY: 0.015,
    duration: 10,
    lamps: [
      { pos: { x: 0.11, y: 0.145 }, color: 0xff8a36, size: 0.32, strength: 0.48 },
      { pos: { x: 0.34, y: 0.145 }, color: 0xff8a36, size: 0.32, strength: 0.48 },
    ],
    dustColor: 0xbcd0e6,
    dustOpacity: 0.26,
    transition: 'cut',
  },
  '0-S5': {
    image: 'ch0_kang.jpg',
    startZoom: 1.08,
    endZoom: 1.15,
    startPanX: -0.025,
    endPanX: -0.04,
    startPanY: 0.02,
    endPanY: 0.03,
    duration: 16,
    lamps: [{ pos: { x: -0.172, y: -0.135 }, color: 0xffb357, size: 0.32, strength: 0.6 }],
    steams: [{ x: -0.04, y: -0.21 }],
    dustColor: 0xe6cfa4,
    dustOpacity: 0.38,
    transition: 'cut',
  },
  '0-S5-spill': {
    image: 'ch0_kang.jpg',
    startZoom: 1.12,
    endZoom: 1.18,
    startPanX: -0.035,
    endPanX: -0.045,
    startPanY: 0.01,
    endPanY: 0.02,
    duration: 10,
    lamps: [{ pos: { x: -0.172, y: -0.135 }, color: 0xffa64a, size: 0.35, strength: 0.64 }],
    dustColor: 0xe6cfa4,
    dustOpacity: 0.38,
    shakeOnEnter: true,
    transition: 'cut',
  },
  '0-S6': {
    image: 'ch0_clink.jpg',
    startZoom: 1.01,
    endZoom: 1.09,
    startPanX: 0.01,
    endPanX: 0.03,
    startPanY: 0.0,
    endPanY: -0.02,
    duration: 8,
    lamps: [{ pos: { x: -0.22, y: -0.03 }, color: 0xffb55c, size: 0.42, strength: 0.62 }],
    steams: [{ x: 0.14, y: -0.17 }],
    dustColor: 0xe8d2a8,
    dustOpacity: 0.36,
    transition: 'cut',
  },
  '0-S7': {
    image: 'ch0_guards.jpg',
    startZoom: 1.06,
    endZoom: 1.24,
    startPanX: 0.03,
    endPanX: 0.06,
    startPanY: 0.01,
    endPanY: 0.02,
    duration: 0.9,
    lamps: [
      { pos: { x: 0.11, y: 0.145 }, color: 0xffcc88, size: 0.55, strength: 0.85 },
      { pos: { x: 0.34, y: 0.145 }, color: 0xffcc88, size: 0.55, strength: 0.85 },
    ],
    dustColor: 0xfff0d8,
    dustOpacity: 0.3,
    shakeOnEnter: true,
    transition: 'cut',
  },

  // === Chapter 1 ===
  '1-S1-pour': {
    image: 'ch1_pour.jpg',
    startZoom: 1.0,
    endZoom: 1.07,
    startPanX: 0.01,
    endPanX: -0.01,
    startPanY: -0.01,
    endPanY: 0.01,
    duration: 10,
    steams: [{ x: -0.04, y: -0.17 }],
    dustColor: 0xf4f0e4,
    dustOpacity: 0.32,
    transition: 'cut',
  },
  '1-S1-talk': {
    image: 'ch1_jeong.jpg',
    startZoom: 1.0,
    endZoom: 1.05,
    startPanX: 0.0,
    endPanX: -0.01,
    startPanY: 0.0,
    endPanY: 0.01,
    duration: 18,
    steams: [
      { x: -0.11, y: -0.16 },
      { x: -0.04, y: -0.18 },
    ],
    dustColor: 0xf4f0e4,
    dustOpacity: 0.32,
    transition: 'cut',
  },
  '1-S2': {
    image: 'ch1_jeong.jpg',
    startZoom: 1.05,
    endZoom: 1.1,
    startPanX: -0.01,
    endPanX: -0.02,
    startPanY: 0.015,
    endPanY: 0.025,
    duration: 20,
    steams: [{ x: -0.04, y: -0.18 }],
    dustColor: 0xf4f0e4,
    dustOpacity: 0.3,
    transition: 'glide',
  },
  '1-S2-cup': {
    image: 'ch1_cup.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    startPanX: 0.0,
    endPanX: 0.0,
    startPanY: 0.0,
    endPanY: -0.01,
    duration: 9,
    steams: [{ x: 0.0, y: -0.04 }],
    dustColor: 0xf4f0e4,
    dustOpacity: 0.28,
    transition: 'cut',
  },
  '1-S3-cabinet': {
    image: 'ch1_letter.jpg',
    startZoom: 1.14,
    endZoom: 1.06,
    startPanX: 0.06,
    endPanX: 0.02,
    startPanY: 0.045,
    endPanY: 0.01,
    duration: 6,
    dustColor: 0xf4f0e4,
    dustOpacity: 0.26,
    transition: 'cut',
  },
  '1-S3-paper': {
    image: 'ch1_letter.jpg',
    startZoom: 1.05,
    endZoom: 1.0,
    startPanX: 0.01,
    endPanX: -0.01,
    startPanY: 0.0,
    endPanY: -0.015,
    duration: 10,
    dustColor: 0xf4f0e4,
    dustOpacity: 0.26,
    transition: 'glide',
  },
  '1-S4': {
    image: 'ch1_jeong.jpg',
    startZoom: 1.13,
    endZoom: 1.18,
    startPanX: -0.01,
    endPanX: -0.015,
    startPanY: 0.045,
    endPanY: 0.055,
    duration: 20,
    dustColor: 0xf4f0e4,
    dustOpacity: 0.28,
    transition: 'cut',
  },
  '1-S5-retreat': {
    image: 'ch1_retreat.jpg',
    startZoom: 1.08,
    endZoom: 1.0,
    startPanX: 0.05,
    endPanX: -0.02,
    startPanY: 0.02,
    endPanY: -0.015,
    duration: 9,
    dustColor: 0xf4f0e4,
    dustOpacity: 0.3,
    transition: 'cut',
  },
  '1-S6': {
    image: 'ch1_jeong.jpg',
    startZoom: 1.01,
    endZoom: 1.05,
    startPanX: 0.0,
    endPanX: 0.0,
    startPanY: 0.0,
    endPanY: 0.01,
    duration: 10,
    dustColor: 0xf4f0e4,
    dustOpacity: 0.28,
    transition: 'cut',
  },
  '1-S7': {
    image: 'ch1_gate.jpg',
    startZoom: 1.0,
    endZoom: 1.07,
    startPanX: 0.01,
    endPanX: -0.02,
    startPanY: 0.0,
    endPanY: 0.015,
    duration: 12,
    dustColor: 0xf4f0e4,
    dustOpacity: 0.22,
    transition: 'cut',
  },

  // === Chapter 2 Prologue Bridge ===
  '2-S1-desk': {
    image: 'ch2_archive_dusk.jpg',
    startZoom: 1.0,
    endZoom: 1.05,
    startPanX: -0.01,
    endPanX: 0.015,
    startPanY: 0.0,
    endPanY: 0.01,
    duration: 16,
    dustColor: 0xf0d5a8,
    dustOpacity: 0.34,
    transition: 'cut',
  },
  '2-S1-close': {
    image: 'ch2_archive_dusk.jpg',
    startZoom: 1.05,
    endZoom: 1.14,
    startPanX: 0.005,
    endPanX: 0.01,
    startPanY: 0.015,
    endPanY: 0.045,
    duration: 14,
    dustColor: 0xf0d5a8,
    dustOpacity: 0.36,
    transition: 'glide',
  },
  '2-S2-eaves': {
    image: 'ch2_archive_night.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    startPanX: -0.02,
    endPanX: 0.025,
    startPanY: 0.0,
    endPanY: 0.015,
    duration: 14,
    lamps: [{ pos: { x: 0.3, y: 0.12 }, color: 0xffb357, size: 0.36, strength: 0.42 }],
    dustColor: 0xb8cde4,
    dustOpacity: 0.28,
    transition: 'cut',
  },
};

export interface Cinematic25dController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setShot(shot: Cutscene25dShotId, expression?: ExpressionId, forceReset?: boolean): void;
  pulseTalk(): void;
  update(dt: number, elapsed: number, pointerX: number, pointerY: number): { fade: number; flash: number };
  dispose(): void;
}

function makeSoftGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255, 245, 224, 0.95)');
  g.addColorStop(0.35, 'rgba(255, 210, 145, 0.42)');
  g.addColorStop(1, 'rgba(255, 190, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createCinematic25dStage(): Cinematic25dController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090d);

  const PLANE_H = 1.0;
  const PLANE_W = 16 / 9;
  const BASE_Z = 1.25;
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 10);
  camera.position.set(0, 0, BASE_Z);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Preload all base shots + all 4 pixel-aligned facial expression variants
  const texLoader = new THREE.TextureLoader();
  const texCache = new Map<string, THREE.Texture>();
  const uniqueImages = new Set<string>([
    ...Object.values(SHOT_CONFIGS).map((c) => c.image),
    ...Object.values(EXPRESSION_IMAGE_MAP).filter((v): v is string => Boolean(v)),
  ]);
  for (const imgName of uniqueImages) {
    const tex = texLoader.load(`${import.meta.env.BASE_URL}shots/${imgName}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.NearestFilter;
    texCache.set(imgName, track(tex));
  }

  const plateGeo = track(new THREE.PlaneGeometry(PLANE_W, PLANE_H));

  // Primary plate
  const plateMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: texCache.get('ch0_pour.jpg') ?? null,
    }),
  );
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  scene.add(plateMesh);

  // Overlay plate for seamless expression crossfades (pixel-locked variants)
  const prevPlateMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: null,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    }),
  );
  const prevPlateMesh = new THREE.Mesh(plateGeo, prevPlateMat);
  prevPlateMesh.position.z = 0.002;
  prevPlateMesh.visible = false;
  scene.add(prevPlateMesh);

  const glowTex = track(makeSoftGlowTexture());

  // Up to 2 live flickering lamp/torch halos
  const lampSprites: THREE.Sprite[] = [];
  for (let i = 0; i < 2; i += 1) {
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffb357,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      ),
    );
    sp.position.z = 0.02;
    scene.add(sp);
    lampSprites.push(sp);
  }

  // Rising steam wisps
  const steamSprites: Array<{ sp: THREE.Sprite; cupIdx: number; phase: number }> = [];
  for (let cIdx = 0; cIdx < 2; cIdx += 1) {
    for (let k = 0; k < 4; k += 1) {
      const sp = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xe6e1d5,
            transparent: true,
            opacity: 0,
            depthWrite: false,
          }),
        ),
      );
      sp.position.z = 0.03;
      scene.add(sp);
      steamSprites.push({ sp, cupIdx: cIdx, phase: k / 4 + cIdx * 0.37 });
    }
  }

  // Real 3D drifting dust motes
  const DUST_COUNT = 95;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustSpd = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    dustPos[i * 3 + 0] = (Math.random() - 0.5) * PLANE_W * 1.05;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * PLANE_H * 1.05;
    dustPos[i * 3 + 2] = 0.06 + Math.random() * 0.32;
    dustSpd[i] = 0.012 + Math.random() * 0.022;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xe6cfa4,
      size: 0.016,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  let currentShot: Cutscene25dShotId | null = null;
  let currentImageName = 'ch0_pour.jpg';
  let shotTime = 0;
  let crossfadeAlpha = 0;
  let talkEnergy = 0;

  let curZoom = 1.0;
  let curPanX = 0;
  let curPanY = 0;

  function resolveImage(shot: Cutscene25dShotId, expression?: ExpressionId): string {
    if (expression && EXPRESSION_IMAGE_MAP[expression]) {
      return EXPRESSION_IMAGE_MAP[expression]!;
    }
    return SHOT_CONFIGS[shot].image;
  }

  function applyShot(shot: Cutscene25dShotId, expression?: ExpressionId, forceReset = false): void {
    const nextImage = resolveImage(shot, expression);
    const sameShot = shot === currentShot && !forceReset;

    // Expression swap on the SAME shot -> smooth 0.22s crossfade, ZERO camera reset!
    if (sameShot) {
      if (nextImage !== currentImageName) {
        const nextTex = texCache.get(nextImage);
        if (nextTex) {
          prevPlateMat.map = plateMat.map;
          prevPlateMat.opacity = 1;
          prevPlateMat.needsUpdate = true;
          prevPlateMesh.visible = true;
          crossfadeAlpha = 1;

          plateMat.map = nextTex;
          plateMat.needsUpdate = true;
          currentImageName = nextImage;
        }
      }
      return;
    }

    currentShot = shot;
    shotTime = 0;

    const cfg = SHOT_CONFIGS[shot];
    const tex = texCache.get(nextImage);
    if (tex) {
      // If gliding between same character shots (e.g. 1-S1-talk -> 1-S2), crossfade cleanly
      if (cfg.transition === 'glide' && plateMat.map && plateMat.map !== tex && !forceReset) {
        prevPlateMat.map = plateMat.map;
        prevPlateMat.opacity = 1;
        prevPlateMat.needsUpdate = true;
        prevPlateMesh.visible = true;
        crossfadeAlpha = 1;
      } else {
        prevPlateMesh.visible = false;
        crossfadeAlpha = 0;
      }
      plateMat.map = tex;
      plateMat.needsUpdate = true;
      currentImageName = nextImage;
    }

    dustMat.color.setHex(cfg.dustColor);
    dustMat.opacity = cfg.dustOpacity;

    if (cfg.transition === 'cut' || forceReset) {
      curZoom = cfg.startZoom;
      curPanX = cfg.startPanX;
      curPanY = cfg.startPanY;
    }
  }

  applyShot('0-S1', undefined, true);

  return {
    scene,
    camera,
    setShot: applyShot,
    pulseTalk() {
      talkEnergy = 1.0;
    },
    update(dt, elapsed, pointerX, pointerY) {
      shotTime += dt;
      talkEnergy = Math.max(0, talkEnergy - dt * 5.2);

      // Update smooth expression crossfade
      if (crossfadeAlpha > 0) {
        crossfadeAlpha = Math.max(0, crossfadeAlpha - dt / 0.24);
        prevPlateMat.opacity = crossfadeAlpha;
        if (crossfadeAlpha <= 0.001) {
          prevPlateMesh.visible = false;
        }
      }

      const shot = currentShot ?? '0-S1';
      const cfg = SHOT_CONFIGS[shot];

      // Motivated Ken Burns zoom & pan
      const progress = Math.min(1, shotTime / Math.max(0.1, cfg.duration));
      const eased = 1 - Math.pow(1 - progress, 1.6);
      const wantZoom = THREE.MathUtils.lerp(cfg.startZoom, cfg.endZoom, eased);
      const wantPanX = THREE.MathUtils.lerp(cfg.startPanX, cfg.endPanX, eased);
      const wantPanY = THREE.MathUtils.lerp(cfg.startPanY, cfg.endPanY, eased);

      const damp = 1 - Math.exp(-dt * 4.5);
      curZoom += (wantZoom - curZoom) * damp;
      curPanX += (wantPanX - curPanX) * damp;
      curPanY += (wantPanY - curPanY) * damp;

      // Subtle living handheld breath + mouse parallax + speech cadence micro-motion + impact shake
      let shakeX = 0;
      let shakeY = 0;
      if (cfg.shakeOnEnter && shotTime < 0.35) {
        const mag = (1 - shotTime / 0.35) * 0.022;
        shakeX = Math.sin(shotTime * 68) * mag;
        shakeY = Math.cos(shotTime * 54) * mag;
      }

      const breathX = Math.sin(elapsed * 0.6) * 0.003;
      const breathY = Math.cos(elapsed * 0.85) * 0.0025 + Math.sin(elapsed * 19) * talkEnergy * 0.0014;

      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const fitZByH = PLANE_H / (2 * Math.tan(vFovRad / 2));
      const fitZByW = PLANE_W / (2 * Math.tan(vFovRad / 2) * Math.max(0.5, camera.aspect));
      const baseFitZ = Math.min(fitZByH, fitZByW) * 0.96;

      camera.position.set(
        curPanX * PLANE_W + pointerX * 0.028 + breathX + shakeX,
        curPanY * PLANE_H + pointerY * 0.016 + breathY + shakeY,
        baseFitZ / Math.max(1.0, curZoom),
      );
      camera.lookAt(
        curPanX * PLANE_W + pointerX * 0.008 + shakeX * 0.5,
        curPanY * PLANE_H + pointerY * 0.005 + shakeY * 0.5,
        0,
      );

      // Flickering horongbul / torch halos
      const flk =
        Math.sin(elapsed * 7.8) * 0.08 +
        Math.sin(elapsed * 14.7) * 0.045 +
        Math.sin(elapsed * 23.4) * 0.025;

      const lamps = cfg.lamps ?? [];
      for (let i = 0; i < lampSprites.length; i += 1) {
        const sp = lampSprites[i];
        const mat = sp.material as THREE.SpriteMaterial;
        const lSpec = lamps[i];
        if (lSpec) {
          sp.position.set(lSpec.pos.x * PLANE_W, lSpec.pos.y * PLANE_H, 0.02);
          const sc = lSpec.size * (1 + flk * 0.7);
          sp.scale.set(sc, sc, 1);
          mat.color.setHex(lSpec.color);
          mat.opacity = Math.max(0.08, lSpec.strength * (1 + flk * 1.1));
        } else {
          mat.opacity = 0;
        }
      }

      if (lamps.length > 0) {
        const bright = 0.97 + flk * 0.22;
        plateMat.color.setRGB(bright, bright * 0.99, bright * 0.97);
        prevPlateMat.color.setRGB(bright, bright * 0.99, bright * 0.97);
      } else {
        plateMat.color.setRGB(1, 1, 1);
        prevPlateMat.color.setRGB(1, 1, 1);
      }

      // Rising teacup steam wisps
      const steams = cfg.steams ?? [];
      for (const s of steamSprites) {
        const mat = s.sp.material as THREE.SpriteMaterial;
        const anchor = steams[s.cupIdx];
        if (!anchor) {
          mat.opacity = 0;
          continue;
        }
        const t = (elapsed * 0.22 + s.phase) % 1;
        s.sp.position.set(
          anchor.x * PLANE_W + Math.sin(elapsed * 1.2 + s.phase * 12) * 0.018 * t,
          anchor.y * PLANE_H + t * 0.16,
          0.03,
        );
        const sc = 0.045 + t * 0.075;
        s.sp.scale.set(sc, sc * 1.35, 1);
        mat.opacity = Math.sin(t * Math.PI) * 0.22;
      }

      // Drifting 3D dust motes
      const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < DUST_COUNT; i += 1) {
        let y = attr.getY(i) + dustSpd[i] * dt;
        const x = attr.getX(i) + Math.sin(elapsed * 0.5 + i) * 0.006 * dt;
        if (y > PLANE_H * 0.55) y = -PLANE_H * 0.55;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;

      const fade =
        shot === '0-S1'
          ? Math.max(0, 1 - shotTime * 0.85)
          : shot === '1-S1-pour'
            ? Math.max(0, 1 - shotTime * 1.3)
            : shot === '0-S7' && shotTime > 0.45
              ? Math.min(1, (shotTime - 0.45) * 3.2)
              : 0;
      const flash = shot === '0-S7' ? Math.max(0, 1 - Math.abs(shotTime - 0.22) * 3.5) : 0;
      return { fade, flash };
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
