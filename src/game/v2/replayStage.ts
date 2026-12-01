/**
 * 5막 기억 재현 & 6종 모순 프리즈 2.5D 리빙 스테이지 (Phase 5-2)
 *
 * - 스타일 3 (360p 레트로 로우폴리) 통일 화풍의 11개 기억 재현 플레이트(정답 5막 + 모순 6종)를
 *   살아 있는 2.5D 시네마 스테이지로 재생.
 * - 유지된 앞선 막(heldShots)은 2.4배 빠른 속도로 자동 넘김.
 * - 모순 발생 막에서는 1.05초 재생 후 하드 프리즈 + 붉은 충돌 플래시 + 핵심 모순 부위로 스냅 줌인!
 */
import * as THREE from 'three';
import type { ReplayArtKey } from '../memory/ch1Data';

interface ReplayPlateSpec {
  readonly image: string;
  readonly startZoom: number;
  readonly endZoom: number;
  readonly panX: number;
  readonly panY: number;
  /** Snap-zoom focus point when this shot freezes on a contradiction */
  readonly freezeZoom?: number;
  readonly freezePanX?: number;
  readonly freezePanY?: number;
  readonly lamp?: { readonly x: number; readonly y: number; readonly size: number };
}

const REPLAY_PLATES: Record<ReplayArtKey, ReplayPlateSpec> = {
  act1_write: {
    image: 'replay_act1_write.jpg',
    startZoom: 1.0,
    endZoom: 1.09,
    panX: 0.02,
    panY: -0.01,
    lamp: { x: -0.23, y: -0.08, size: 0.36 },
  },
  act2_inkbar_ok: {
    image: 'replay_act2_inkbar_ok.jpg',
    startZoom: 1.0,
    endZoom: 1.1,
    panX: 0.0,
    panY: -0.01,
    lamp: { x: -0.29, y: 0.25, size: 0.34 },
  },
  act2_inkbar_self: {
    image: 'replay_act2_inkbar_self.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    panX: 0.0,
    panY: 0.0,
    freezeZoom: 1.24,
    freezePanX: 0.02,
    freezePanY: -0.02,
    lamp: { x: -0.26, y: 0.2, size: 0.34 },
  },
  act3_scold_ok: {
    image: 'replay_act3_scold_ok.jpg',
    startZoom: 1.0,
    endZoom: 1.09,
    panX: -0.02,
    panY: 0.01,
    lamp: { x: -0.27, y: -0.2, size: 0.32 },
  },
  act3_scold_friend: {
    image: 'replay_act3_scold_friend.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    panX: 0.0,
    panY: 0.0,
    freezeZoom: 1.22,
    freezePanX: 0.0,
    freezePanY: 0.03,
    lamp: { x: 0.0, y: -0.14, size: 0.34 },
  },
  act3_scold_father: {
    image: 'replay_act3_scold_father.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    panX: 0.0,
    panY: 0.0,
    freezeZoom: 1.22,
    freezePanX: -0.02,
    freezePanY: 0.02,
    lamp: { x: -0.18, y: -0.14, size: 0.32 },
  },
  act4_refold_ok: {
    image: 'replay_act4_refold_ok.jpg',
    startZoom: 1.0,
    endZoom: 1.11,
    panX: 0.0,
    panY: 0.0,
  },
  act4_single_fold: {
    image: 'replay_act4_single_fold.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    panX: 0.0,
    panY: 0.0,
    freezeZoom: 1.26,
    freezePanX: 0.0,
    freezePanY: -0.01,
  },
  act4_conspire: {
    image: 'replay_act4_conspire.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    panX: 0.0,
    panY: 0.0,
    freezeZoom: 1.22,
    freezePanX: 0.0,
    freezePanY: 0.02,
  },
  act4_report: {
    image: 'replay_act4_report.jpg',
    startZoom: 1.0,
    endZoom: 1.08,
    panX: 0.0,
    panY: 0.0,
    freezeZoom: 1.22,
    freezePanX: 0.0,
    freezePanY: 0.0,
  },
  act5_hongmungwan: {
    image: 'replay_act5_hongmungwan.jpg',
    startZoom: 1.0,
    endZoom: 1.1,
    panX: -0.015,
    panY: 0.01,
  },
};

export interface ReplayStageController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setArt(artKey: ReplayArtKey, frozen?: boolean): void;
  triggerClashFreeze(): void;
  update(dt: number, elapsed: number, pointerX: number, pointerY: number): { fade: number; clash: number };
  dispose(): void;
}

function makeGlowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255, 245, 224, 0.95)');
  g.addColorStop(0.38, 'rgba(255, 206, 138, 0.42)');
  g.addColorStop(1, 'rgba(255, 190, 120, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createReplayStage(): ReplayStageController {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x07090e);

  const PLANE_H = 1.0;
  const PLANE_W = 16 / 9;
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 10);
  camera.position.set(0, 0, 1.25);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const loader = new THREE.TextureLoader();
  const cache = new Map<ReplayArtKey, THREE.Texture>();
  for (const [key, spec] of Object.entries(REPLAY_PLATES) as Array<[ReplayArtKey, ReplayPlateSpec]>) {
    const tex = loader.load(`${import.meta.env.BASE_URL}shots/${spec.image}`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.NearestFilter;
    cache.set(key, track(tex));
  }

  const plateMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: cache.get('act1_write') ?? null,
    }),
  );
  const plateMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(PLANE_W, PLANE_H)), plateMat);
  scene.add(plateMesh);

  const glowTex = track(makeGlowTex());
  const lampSprite = new THREE.Sprite(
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
  lampSprite.position.z = 0.02;
  scene.add(lampSprite);

  const DUST_COUNT = 75;
  const dustPos = new Float32Array(DUST_COUNT * 3);
  const dustSpd = new Float32Array(DUST_COUNT);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    dustPos[i * 3 + 0] = (Math.random() - 0.5) * PLANE_W * 1.05;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * PLANE_H * 1.05;
    dustPos[i * 3 + 2] = 0.06 + Math.random() * 0.28;
    dustSpd[i] = 0.012 + Math.random() * 0.02;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    track(
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xe6cfa4,
        size: 0.016,
        transparent: true,
        opacity: 0.3,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  scene.add(dustPoints);

  let currentKey: ReplayArtKey = 'act1_write';
  let shotTime = 0;
  let isFrozen = false;
  let clashTime = 99;
  let curZoom = 1.0;
  let curPanX = 0;
  let curPanY = 0;

  function setArt(artKey: ReplayArtKey, frozen = false): void {
    currentKey = artKey;
    shotTime = 0;
    isFrozen = frozen;
    clashTime = frozen ? 0 : 99;
    const spec = REPLAY_PLATES[artKey];
    const tex = cache.get(artKey);
    if (tex) {
      plateMat.map = tex;
      plateMat.needsUpdate = true;
    }
    curZoom = spec.startZoom;
    curPanX = 0;
    curPanY = 0;
  }

  function triggerClashFreeze(): void {
    isFrozen = true;
    clashTime = 0;
  }

  return {
    scene,
    camera,
    setArt,
    triggerClashFreeze,
    update(dt, elapsed, pointerX, pointerY) {
      const spec = REPLAY_PLATES[currentKey];
      if (!isFrozen) {
        shotTime += dt;
      } else {
        clashTime += dt;
      }

      let wantZoom: number;
      let wantPanX: number;
      let wantPanY: number;

      if (isFrozen) {
        wantZoom = spec.freezeZoom ?? 1.22;
        wantPanX = spec.freezePanX ?? 0;
        wantPanY = spec.freezePanY ?? 0;
      } else {
        const p = Math.min(1, shotTime / 5.5);
        wantZoom = THREE.MathUtils.lerp(spec.startZoom, spec.endZoom, p);
        wantPanX = spec.panX * p;
        wantPanY = spec.panY * p;
      }

      // Snap-zoom rapidly when frozen on contradiction; glide smoothly otherwise
      const damp = 1 - Math.exp(-dt * (isFrozen ? 11.0 : 3.2));
      curZoom += (wantZoom - curZoom) * damp;
      curPanX += (wantPanX - curPanX) * damp;
      curPanY += (wantPanY - curPanY) * damp;

      // Sharp camera jolt right at the clash freeze impact!
      let shakeX = 0;
      let shakeY = 0;
      if (isFrozen && clashTime < 0.3) {
        const mag = (1 - clashTime / 0.3) * 0.028;
        shakeX = Math.sin(clashTime * 84) * mag;
        shakeY = Math.cos(clashTime * 68) * mag;
      }

      const vFovRad = THREE.MathUtils.degToRad(camera.fov);
      const fitZByH = PLANE_H / (2 * Math.tan(vFovRad / 2));
      const fitZByW = PLANE_W / (2 * Math.tan(vFovRad / 2) * Math.max(0.5, camera.aspect));
      const baseFitZ = Math.min(fitZByH, fitZByW) * 0.96;

      const pScale = isFrozen ? 0.006 : 0.022;
      camera.position.set(
        curPanX * PLANE_W + pointerX * pScale + shakeX,
        curPanY * PLANE_H + pointerY * (pScale * 0.6) + shakeY,
        baseFitZ / Math.max(1.0, curZoom),
      );
      camera.lookAt(
        curPanX * PLANE_W + shakeX * 0.4,
        curPanY * PLANE_H + shakeY * 0.4,
        0,
      );

      // Lamp halo (freezes when contradiction stops!)
      const lMat = lampSprite.material as THREE.SpriteMaterial;
      if (spec.lamp) {
        const flk = isFrozen ? 0 : Math.sin(elapsed * 8.1) * 0.08 + Math.sin(elapsed * 15.2) * 0.04;
        lampSprite.position.set(spec.lamp.x * PLANE_W, spec.lamp.y * PLANE_H, 0.02);
        const sc = spec.lamp.size * (1 + flk * 0.6);
        lampSprite.scale.set(sc, sc, 1);
        lMat.opacity = 0.52 * (1 + flk);
      } else {
        lMat.opacity = 0;
      }

      // Dust pauses dramatically during hard freeze!
      if (!isFrozen) {
        const attr = dustGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < DUST_COUNT; i += 1) {
          let y = attr.getY(i) + dustSpd[i] * dt;
          if (y > PLANE_H * 0.55) y = -PLANE_H * 0.55;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }

      const fade = Math.max(0, 1 - shotTime * 4.2);
      const clash = isFrozen ? Math.max(0, 1 - clashTime * 2.2) : 0;
      return { fade, clash };
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}
