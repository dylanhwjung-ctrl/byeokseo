/**
 * Dev `?lab=lookdev` — Phase 3 실시간 Three.js 3D 룩데브 (2차 보정)
 *
 * - 확정 방향: 저해상도 컬러 스릴러(270p/360p/480p 비교) + 읽는 글씨는 고해상도 선명한 레이어 분리.
 * - 내부 설계 번호(2층-A, C1 등) 전면 제거 — 플레이어에게 자연스러운 제목과 질문만 노출.
 * - 서안 위 한지 클릭 / 호버 / 줌인 시 고해상도 질문 레이어 + 3층 공간 사운드 체험.
 */
import { markDev } from './sentinel';
markDev();
import * as THREE from 'three';
import { LookdevAudio } from './lookdev/ambientAudio';
import {
  createJoseonLookdevScene,
  type CameraFocusId,
  type LightingMood,
} from './lookdev/joseonScene';
import { LookdevPostPass, type LookdevResPreset } from './lookdev/postPass';

const RES_INFO: Record<LookdevResPreset, string> = {
  '270p': '270p 저해상도',
  '360p': '360p 저해상도',
  '480p': '480p 저해상도',
  native: '원본 비교',
};

const MOOD_INFO: Record<LightingMood, string> = {
  memory: '기억 공간 · 호롱불',
  ch0: '유배지 밤 (달빛 · 나장)',
  ch1: '사랑채 가을 아침',
};

const FOCUS_ORDER: readonly CameraFocusId[] = [
  'overview',
  'midA',
  'midB',
  'midC',
  'top',
  'letter',
];

const DESK_CARD_IDS: readonly CameraFocusId[] = ['top', 'midA', 'midB', 'midC', 'letter'];

export async function runLookdevLab(app: HTMLElement): Promise<void> {
  document.body.style.margin = '0';
  app.style.cssText =
    'position:fixed;inset:0;overflow:hidden;background:#0d1014;font-family:"Apple SD Gothic Neo",sans-serif;user-select:none;';

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const canvas = renderer.domElement;
  canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:pointer;';
  app.replaceChildren(canvas);

  const world = createJoseonLookdevScene();
  const post = new LookdevPostPass();
  const audio = new LookdevAudio();

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 30);
  const camPos = world.cameraTargets.overview.pos.clone();
  const camLook = world.cameraTargets.overview.lookAt.clone();
  let camFov = world.cameraTargets.overview.fov;

  let currentRes: LookdevResPreset = '360p';
  let currentMood: LightingMood = 'memory';
  let currentFocus: CameraFocusId = 'overview';
  let hoveredCard: CameraFocusId | null = null;
  let devBarVisible = true;

  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;

  // === 1. Crisp High-Res Projected Labels Layer (separate from low-res 3D!) ===
  const labelLayer = document.createElement('div');
  labelLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;overflow:hidden;';
  app.appendChild(labelLayer);

  const labelEls = new Map<CameraFocusId, HTMLButtonElement>();
  for (const cid of DESK_CARD_IDS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = world.cameraTargets[cid].title;
    btn.style.cssText = [
      'position:absolute;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;',
      'padding:5px 11px;border-radius:4px;',
      'font-family:"AppleMyungjo","Nanum Myeongjo",serif;font-size:13.5px;font-weight:700;letter-spacing:0.02em;',
      'color:#f3ead9;background:rgba(18,15,12,0.84);',
      'border:1px solid rgba(206,189,158,0.42);',
      'box-shadow:0 6px 18px rgba(0,0,0,0.55);',
      'transition:border-color 0.15s ease, background 0.15s ease, opacity 0.2s ease;',
      'white-space:nowrap;',
    ].join('');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectFocus(cid);
    });
    btn.addEventListener('pointerenter', () => {
      hoveredCard = cid;
    });
    btn.addEventListener('pointerleave', () => {
      if (hoveredCard === cid) hoveredCard = null;
    });
    labelLayer.appendChild(btn);
    labelEls.set(cid, btn);
  }

  // === 2. Crisp High-Res Question Panel (bottom center, razor-sharp typography) ===
  const questionPanel = document.createElement('div');
  questionPanel.style.cssText = [
    'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:8;',
    'width:min(680px, calc(100vw - 32px));',
    'background:rgba(19,16,13,0.92);backdrop-filter:blur(6px);',
    'border:1px solid rgba(206,189,158,0.38);border-radius:6px;',
    'padding:14px 20px;box-shadow:0 16px 40px rgba(0,0,0,0.65);',
    'display:flex;flex-direction:column;gap:6px;',
  ].join('');
  app.appendChild(questionPanel);

  // === 3. Compact Dev Lookdev Bar (top, toggleable with H) ===
  const devBar = document.createElement('div');
  devBar.style.cssText = [
    'position:fixed;left:16px;right:16px;top:12px;z-index:10;',
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;',
    'padding:8px 12px;border-radius:6px;',
    'background:rgba(15,13,11,0.82);backdrop-filter:blur(6px);',
    'border:1px solid rgba(206,189,158,0.22);color:#ebe3d3;font-size:12px;',
  ].join('');
  app.appendChild(devBar);

  function btnStyle(active: boolean): string {
    return [
      'appearance:none;cursor:pointer;border-radius:4px;padding:4px 9px;font-size:12px;',
      'font-family:"Apple SD Gothic Neo",sans-serif;transition:all 0.15s ease;',
      active
        ? 'background:rgba(198,159,89,0.28);border:1px solid #c69f59;color:#f7eedc;font-weight:700;'
        : 'background:rgba(36,31,26,0.88);border:1px solid rgba(206,189,158,0.22);color:#c4b8a3;',
    ].join('');
  }

  function renderUI(): void {
    devBar.style.display = devBarVisible ? 'flex' : 'none';
    devBar.innerHTML = '';

    const makeGroup = (label: string): HTMLElement => {
      const g = document.createElement('div');
      g.style.cssText = 'display:flex;align-items:center;gap:5px;flex-wrap:wrap;';
      const sp = document.createElement('span');
      sp.textContent = label;
      sp.style.cssText = 'color:#c69f59;font-weight:700;margin-right:2px;font-size:11px;';
      g.appendChild(sp);
      return g;
    };

    const gRes = makeGroup('3D 해상도 (1~4)');
    (['270p', '360p', '480p', 'native'] as const).forEach((r) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.cssText = btnStyle(currentRes === r);
      b.textContent = RES_INFO[r];
      b.addEventListener('click', () => selectRes(r));
      gRes.appendChild(b);
    });

    const gMood = makeGroup('조명 (Q/W/E)');
    (['memory', 'ch0', 'ch1'] as const).forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.style.cssText = btnStyle(currentMood === m);
      b.textContent = MOOD_INFO[m];
      b.addEventListener('click', () => selectMood(m));
      gMood.appendChild(b);
    });

    const gUtil = document.createElement('div');
    gUtil.style.cssText = 'display:flex;align-items:center;gap:6px;';
    const bAudio = document.createElement('button');
    bAudio.type = 'button';
    bAudio.style.cssText = btnStyle(audio.isEnabled());
    bAudio.textContent = audio.isEnabled() ? '사운드 ON (M)' : '사운드 켜기 (M)';
    bAudio.addEventListener('click', () => {
      audio.toggle();
      audio.setMood(currentMood);
      audio.setZoomed(currentFocus !== 'overview');
      renderUI();
    });
    const bHide = document.createElement('button');
    bHide.type = 'button';
    bHide.style.cssText = btnStyle(false);
    bHide.textContent = '상단 바 숨김 (H)';
    bHide.addEventListener('click', () => {
      devBarVisible = !devBarVisible;
      renderUI();
    });
    gUtil.append(bAudio, bHide);
    devBar.append(gRes, gMood, gUtil);

    // Crisp High-Res Question Panel
    const spec = world.cameraTargets[currentFocus];
    const isZoomed = currentFocus !== 'overview';
    questionPanel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <span style="font-family:'AppleMyungjo','Nanum Myeongjo',serif;font-size:13px;font-weight:700;color:#c69f59;letter-spacing:0.04em;">
          ${spec.title}
        </span>
        <div style="display:flex;gap:6px;">
          ${
            isZoomed
              ? '<button type="button" data-nav="prev" style="' +
                btnStyle(false) +
                '">← 옆 질문</button><button type="button" data-nav="overview" style="' +
                btnStyle(true) +
                '">서안 전체 (ESC)</button><button type="button" data-nav="next" style="' +
                btnStyle(false) +
                '">옆 질문 →</button>'
              : '<span style="font-size:11.5px;color:#9e927f;">서안 위 한지를 클릭해 가까이 살피기</span>'
          }
        </div>
      </div>
      <div style="font-family:'AppleMyungjo','Nanum Myeongjo',serif;font-size:18px;line-height:1.5;color:#f5ede0;font-weight:700;">
        ${spec.question}
      </div>
      <div style="font-size:13px;color:#bfb39e;">
        ${spec.subnote}
      </div>
    `;

    questionPanel.querySelector('[data-nav="overview"]')?.addEventListener('click', () => {
      selectFocus('overview');
    });
    questionPanel.querySelector('[data-nav="prev"]')?.addEventListener('click', () => {
      stepFocus(-1);
    });
    questionPanel.querySelector('[data-nav="next"]')?.addEventListener('click', () => {
      stepFocus(1);
    });
  }

  function stepFocus(dir: -1 | 1): void {
    const idx = FOCUS_ORDER.indexOf(currentFocus);
    selectFocus(FOCUS_ORDER[(idx + dir + FOCUS_ORDER.length) % FOCUS_ORDER.length]);
  }

  function selectRes(r: LookdevResPreset): void {
    currentRes = r;
    post.setPreset(r);
    renderUI();
  }

  function selectMood(m: LightingMood): void {
    currentMood = m;
    world.setMood(m);
    audio.setMood(m);
    renderUI();
  }

  function selectFocus(f: CameraFocusId): void {
    if (currentFocus !== f) {
      currentFocus = f;
      world.setActiveFocus(f);
      audio.setZoomed(f !== 'overview');
      audio.playCameraZoom();
      renderUI();
    }
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  canvas.addEventListener('pointermove', (ev) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = -(((ev.clientY - rect.top) / rect.height) * 2 - 1);

    ndc.set(pointerX, pointerY);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([...world.clickableCards], false);
    hoveredCard =
      hits.length > 0
        ? ((hits[0].object.userData.focusId as CameraFocusId | undefined) ?? null)
        : null;
  });

  canvas.addEventListener('click', (ev) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      ((ev.clientX - rect.left) / rect.width) * 2 - 1,
      -(((ev.clientY - rect.top) / rect.height) * 2 - 1),
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects([...world.clickableCards], false);
    if (hits.length > 0) {
      const fid = hits[0].object.userData.focusId as CameraFocusId | undefined;
      if (fid) selectFocus(fid);
    }
  });

  canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    selectFocus('overview');
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === '1') selectRes('270p');
    else if (ev.key === '2') selectRes('360p');
    else if (ev.key === '3') selectRes('480p');
    else if (ev.key === '4') selectRes('native');
    else if (ev.key === 'q' || ev.key === 'Q') selectMood('memory');
    else if (ev.key === 'w' || ev.key === 'W') selectMood('ch0');
    else if (ev.key === 'e' || ev.key === 'E') selectMood('ch1');
    else if (ev.key === 'Escape') selectFocus('overview');
    else if (ev.key === 'm' || ev.key === 'M') {
      audio.toggle();
      audio.setMood(currentMood);
      audio.setZoomed(currentFocus !== 'overview');
      renderUI();
    } else if (ev.key === 'h' || ev.key === 'H') {
      devBarVisible = !devBarVisible;
      renderUI();
    } else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') {
      stepFocus(1);
    } else if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') {
      stepFocus(-1);
    }
  });

  const resize = () => {
    const w = app.clientWidth || window.innerWidth;
    const h = app.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(w, h, false);
    post.setSize(w, h, dpr);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(app);

  post.setPreset(currentRes);
  renderUI();

  const projVec = new THREE.Vector3();
  let lastTime = performance.now();
  const startTime = lastTime;

  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = (now - startTime) / 1000;

    world.update(dt, elapsed);

    const target = world.cameraTargets[currentFocus];
    const damp = 1 - Math.exp(-dt * 4.2);

    smoothPointerX += (pointerX - smoothPointerX) * (1 - Math.exp(-dt * 4));
    smoothPointerY += (pointerY - smoothPointerY) * (1 - Math.exp(-dt * 4));

    const parallaxScale = currentFocus === 'overview' ? 0.08 : 0.028;
    const breathX = Math.sin(elapsed * 0.65) * 0.008;
    const breathY = Math.cos(elapsed * 0.92) * 0.007;

    const desiredPos = target.pos.clone();
    desiredPos.x += smoothPointerX * parallaxScale + breathX;
    desiredPos.y += smoothPointerY * (parallaxScale * 0.55) + breathY;

    camPos.lerp(desiredPos, damp);
    camLook.lerp(target.lookAt, damp);
    camFov += (target.fov - camFov) * damp;

    camera.position.copy(camPos);
    camera.lookAt(camLook);
    if (Math.abs(camera.fov - camFov) > 0.02) {
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    }

    post.render(renderer, world.scene, camera, elapsed);

    // Project crisp high-DPI floating titles above each 3D card when in overview mode
    const w = app.clientWidth || window.innerWidth;
    const h = app.clientHeight || window.innerHeight;
    const showLabels = currentFocus === 'overview';
    for (const cid of DESK_CARD_IDS) {
      const el = labelEls.get(cid)!;
      if (!showLabels) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }
      projVec.copy(world.cameraTargets[cid].anchor).project(camera);
      const sx = (projVec.x * 0.5 + 0.5) * w;
      const sy = (-projVec.y * 0.5 + 0.5) * h - 8;
      el.style.left = `${sx.toFixed(1)}px`;
      el.style.top = `${sy.toFixed(1)}px`;
      el.style.opacity = '1';
      el.style.pointerEvents = 'auto';
      const isHot = hoveredCard === cid;
      el.style.borderColor = isHot ? '#d9b166' : 'rgba(206,189,158,0.42)';
      el.style.background = isHot ? 'rgba(42,34,25,0.94)' : 'rgba(18,15,12,0.82)';
    }
  };

  requestAnimationFrame(tick);
}
