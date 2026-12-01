/**
 * 제2장 서막 — 야간 의금부 문서방 잠입 세션 (순수 3D 인월드 + 조선 먹·한지·주홍 낙관 UI)
 *
 * - 자물쇠 따기(E 길게 누름), 그림자 은신(근접 심박음), 추격전 모두 3D 안에서 끊김 없이 진행.
 * - 첫 발각 시에만 본편 사극 톤의 대면 컷신 + 2글자 낙관 선택(권위 / 기지 / 도주)으로 분기.
 */
import './stealthV2.css';
import type { V2AudioEngine } from './audioEngine';
import type { StealthSceneController } from './sceneStealth';
import {
  type PebbleTrajectory,
  StealthEngine,
  type StealthEvent,
  type StealthPhase,
  type StealthSnapshot,
} from './stealthEngine';

export interface StealthSessionOptions {
  readonly audio: V2AudioEngine;
  readonly scene: StealthSceneController;
  readonly onComplete: (result: { gotOptionalLedger: boolean }) => void;
  readonly onExit: () => void;
}

export class StealthSession {
  readonly engine = new StealthEngine();

  private readonly audio: V2AudioEngine;
  private readonly scene: StealthSceneController;
  private readonly onComplete: (result: { gotOptionalLedger: boolean }) => void;
  private readonly onExit: () => void;

  private root: HTMLElement | null = null;
  private objMainEl: HTMLElement | null = null;
  private cautionTagEl: HTMLElement | null = null;
  private pipEulsaEl: HTMLElement | null = null;
  private pipOptEl: HTMLElement | null = null;
  private pipExitEl: HTMLElement | null = null;
  private chestPeekEl: HTMLElement | null = null;
  private evasionBannerEl: HTMLElement | null = null;
  private evasionSecEl: HTMLElement | null = null;
  private evasionWickEl: HTMLElement | null = null;
  private calloutEl: HTMLElement | null = null;
  private stanceTagEl: HTMLElement | null = null;
  private pebbleTagEl: HTMLElement | null = null;
  private alertTagEl: HTMLElement | null = null;
  private markersRoot: HTMLElement | null = null;
  private promptBtn: HTMLButtonElement | null = null;
  private closeupHost: HTMLElement | null = null;
  private modalHost: HTMLElement | null = null;

  private readonly guardMarkerEls = new Map<string, HTMLElement>();
  private readonly keysDown = new Set<string>();
  private pointerHoldingPrompt = false;
  private aimingPebble = false;
  private pointerNdcX = 0;
  private pointerNdcY = 0;
  private pointerHasMoved = false;
  private crouchToggled = false;
  private briefingOpen = true;
  private modalKind: 'briefing' | 'reading' | 'caught' | 'complete' | null = null;
  private mountedCloseupPhase: StealthPhase | null = null;
  private heartbeatAccum = 0;

  constructor(opts: StealthSessionOptions) {
    this.audio = opts.audio;
    this.scene = opts.scene;
    this.onComplete = opts.onComplete;
    this.onExit = opts.onExit;
  }

  mount(host: HTMLElement): void {
    this.unmount();

    const root = document.createElement('div');
    root.className = 'stl-layer';
    root.innerHTML = `
      <div class="stl-obj-box stl-plaque">
        <div class="stl-obj-row">
          <p class="stl-obj-main"></p>
          <span class="stl-seal-stamp" style="display:none;">경계</span>
        </div>
        <div class="stl-pips-row">
          <span class="stl-pip" data-pip="eulsa"><i class="stl-pip-box"></i>을사년 기록</span>
          <span class="stl-pip" data-pip="opt"><i class="stl-pip-box"></i>장부</span>
          <span class="stl-pip" data-pip="exit"><i class="stl-pip-box"></i>탈출</span>
        </div>
      </div>
      <div class="stl-chest-peek" style="display:none;">
        <div class="stl-chest-slat stl-chest-slat-top"></div>
        <div class="stl-chest-slat stl-chest-slat-bot"></div>
        <div class="stl-chest-hint"><span class="stl-key-mark">E</span><span>목궤에서 나오기</span></div>
      </div>
      <div class="stl-evasion-banner" style="display:none;">
        <div class="stl-evasion-top">
          <span>추격 · 숨어라</span>
          <span class="stl-evasion-sec">10.0</span>
        </div>
        <div class="stl-wick-track"><div class="stl-wick-fill" style="width:100%"></div></div>
      </div>
      <div class="stl-callout" style="display:none;"></div>
      <div class="stl-markers"></div>
      <button type="button" class="stl-prompt" style="display:none;"></button>
      <div class="stl-dock">
        <div class="stl-tag-btn" data-pill="stance"><span class="stl-key-mark">Shift</span><span class="stl-pill-lbl">은신</span></div>
        <div class="stl-tag-btn is-ready" data-pill="pebble"><span class="stl-key-mark">F</span><span class="stl-pill-lbl">돌</span></div>
        <div class="stl-tag-btn is-warn" data-pill="alert" style="display:none;">위험</div>
      </div>
      <div class="stl-closeup-host"></div>
      <div class="stl-modal-host"></div>
    `;

    this.root = root;
    this.objMainEl = root.querySelector('.stl-obj-main');
    this.cautionTagEl = root.querySelector('.stl-seal-stamp');
    this.pipEulsaEl = root.querySelector('[data-pip="eulsa"]');
    this.pipOptEl = root.querySelector('[data-pip="opt"]');
    this.pipExitEl = root.querySelector('[data-pip="exit"]');
    this.chestPeekEl = root.querySelector('.stl-chest-peek');
    this.evasionBannerEl = root.querySelector('.stl-evasion-banner');
    this.evasionSecEl = root.querySelector('.stl-evasion-sec');
    this.evasionWickEl = root.querySelector('.stl-wick-fill');
    this.calloutEl = root.querySelector('.stl-callout');
    this.stanceTagEl = root.querySelector('[data-pill="stance"]');
    this.pebbleTagEl = root.querySelector('[data-pill="pebble"]');
    this.alertTagEl = root.querySelector('[data-pill="alert"]');
    this.markersRoot = root.querySelector('.stl-markers');
    this.promptBtn = root.querySelector('.stl-prompt');
    this.closeupHost = root.querySelector('.stl-closeup-host');
    this.modalHost = root.querySelector('.stl-modal-host');

    // 프롬프트 버튼 클릭(단발) + 길게 누름(문서함 자물쇠) 모두 지원
    this.promptBtn?.addEventListener('pointerdown', () => {
      this.pointerHoldingPrompt = true;
      this.triggerInteract();
    });
    this.promptBtn?.addEventListener('pointerup', () => {
      this.pointerHoldingPrompt = false;
    });
    this.promptBtn?.addEventListener('pointerleave', () => {
      this.pointerHoldingPrompt = false;
    });

    host.appendChild(root);

    this.audio.setAmbience('ch0Night');
    this.audio.setMusicTrack('stealth');
    this.audio.setTension(0.28);

    this.briefingOpen = true;
    this.showBriefingModal();
    this.syncHud(this.engine.getSnapshot());
  }

  unmount(): void {
    this.keysDown.clear();
    this.pointerHoldingPrompt = false;
    this.guardMarkerEls.clear();
    this.mountedCloseupPhase = null;
    this.root?.remove();
    this.root = null;
  }

  handleKeyDown(ev: KeyboardEvent): boolean {
    const code = ev.code;
    const key = ev.key.toLowerCase();

    if (this.modalKind === 'briefing') {
      if (key === 'enter' || key === ' ') {
        ev.preventDefault();
        this.startMission();
        return true;
      }
      if (key === 'escape') {
        ev.preventDefault();
        this.onExit();
        return true;
      }
      return true;
    }

    if (this.modalKind === 'reading') {
      if (key === 'enter' || key === ' ' || key === 'e' || key === 'escape') {
        ev.preventDefault();
        this.closeModalAndResume();
        return true;
      }
      return true;
    }

    if (this.modalKind === 'caught') {
      if (key === 'enter' || key === ' ' || key === 'r') {
        ev.preventDefault();
        this.retryCheckpoint();
        return true;
      }
      return true;
    }

    if (this.modalKind === 'complete') {
      if (key === 'enter' || key === ' ') {
        ev.preventDefault();
        const snap = this.engine.getSnapshot();
        this.onComplete({ gotOptionalLedger: snap.gotOptionalLedger });
        return true;
      }
      return true;
    }

    const snap = this.engine.getSnapshot();

    if (snap.phase === 'confront') {
      if (code === 'Digit1') {
        ev.preventDefault();
        this.processEvents(this.engine.resolveConfront('authority'));
        return true;
      }
      if (code === 'Digit2') {
        ev.preventDefault();
        this.processEvents(this.engine.resolveConfront('distract'));
        return true;
      }
      if (code === 'Digit3' || code === 'Space' || code === 'Escape') {
        ev.preventDefault();
        this.processEvents(this.engine.resolveConfront('flee'));
        return true;
      }
      return true;
    }

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    ) {
      ev.preventDefault();
      this.keysDown.add(code);
      return true;
    }

    if (code === 'KeyC') {
      ev.preventDefault();
      this.crouchToggled = !this.crouchToggled;
      this.audio.playSfx('uiClick');
      return true;
    }

    if (code === 'KeyE' || code === 'Space') {
      ev.preventDefault();
      if (!this.keysDown.has(code)) {
        this.triggerInteract();
      }
      this.keysDown.add(code);
      return true;
    }

    if (code === 'KeyF') {
      ev.preventDefault();
      const s = this.engine.getSnapshot();
      if (s.pebbleCooldown <= 0 && !s.hiddenInChestId) {
        this.aimingPebble = true;
      }
      return true;
    }

    if (code === 'Escape' && this.aimingPebble) {
      ev.preventDefault();
      this.aimingPebble = false;
      this.audio.playSfx('uiClick');
      return true;
    }

    if (code === 'KeyR') {
      ev.preventDefault();
      this.retryCheckpoint();
      return true;
    }

    return false;
  }

  handleKeyUp(ev: KeyboardEvent): void {
    this.keysDown.delete(ev.code);
    if (ev.code === 'KeyF' && this.aimingPebble) {
      this.aimingPebble = false;
      this.throwAimedPebble();
    }
  }

  setPointerNdc(ndcX: number, ndcY: number): void {
    this.pointerNdcX = ndcX;
    this.pointerNdcY = ndcY;
    this.pointerHasMoved = true;
  }

  handleCanvasClick(ndcX: number, ndcY: number): void {
    if (!this.aimingPebble) return;
    this.pointerNdcX = ndcX;
    this.pointerNdcY = ndcY;
    this.pointerHasMoved = true;
    this.aimingPebble = false;
    this.throwAimedPebble();
  }

  clearKeys(): void {
    this.keysDown.clear();
    this.pointerHoldingPrompt = false;
    this.aimingPebble = false;
  }

  private computeCurrentAimPreview(snap: StealthSnapshot): PebbleTrajectory | null {
    if (!this.aimingPebble || snap.pebbleCooldown > 0 || snap.hiddenInChestId) return null;
    if (snap.phase !== 'playing' && snap.phase !== 'evasion') return null;
    if (this.pointerHasMoved) {
      const floorPt = this.scene.unprojectFloorPoint(this.pointerNdcX, this.pointerNdcY);
      if (floorPt) {
        return this.engine.previewPebbleTrajectory(floorPt.x, floorPt.z);
      }
    }
    return this.engine.previewPebbleTrajectory(
      snap.playerX + Math.sin(snap.playerYaw) * 3.8,
      snap.playerZ + Math.cos(snap.playerYaw) * 3.8,
    );
  }

  private throwAimedPebble(): void {
    const snap = this.engine.getSnapshot();
    if (this.pointerHasMoved) {
      const floorPt = this.scene.unprojectFloorPoint(this.pointerNdcX, this.pointerNdcY);
      if (floorPt) {
        this.processEvents(this.engine.tossPebble(floorPt));
        return;
      }
    }
    this.processEvents(
      this.engine.tossPebble({
        x: snap.playerX + Math.sin(snap.playerYaw) * 3.8,
        z: snap.playerZ + Math.cos(snap.playerYaw) * 3.8,
      }),
    );
  }

  update(dt: number, elapsed: number, viewW: number, viewH: number): { clash: number } {
    let moveX = 0;
    let moveZ = 0;
    if (!this.briefingOpen && this.modalKind === null) {
      if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveX -= 1;
      if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveX += 1;
      if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveZ -= 1;
      if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveZ += 1;
    }
    const crouchHeld =
      this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight') || this.crouchToggled;
    const holdInteract =
      this.keysDown.has('KeyE') || this.keysDown.has('Space') || this.pointerHoldingPrompt;

    const events = this.briefingOpen
      ? []
      : this.engine.step(dt, { moveX, moveZ, crouch: crouchHeld, holdInteract });

    this.processEvents(events);

    const snap = this.engine.getSnapshot();
    const aimPreview = this.briefingOpen || this.modalKind !== null
      ? null
      : this.computeCurrentAimPreview(snap);
    const fx = this.scene.update(snap, dt, elapsed, aimPreview);

    const baseTension = snap.phase === 'evasion' ? 0.85 : snap.cautionMode ? 0.42 : 0.24;
    this.audio.setTension(Math.min(1, baseTension + snap.maxAwareness * 0.55));

    // 나졸이 바로 코앞(2.6m 이내)을 스칠 때 인월드 심장박동 음향으로 긴장감 전달!
    const closeInShadow =
      snap.phase === 'playing' &&
      (snap.inShadow || snap.hiddenInChestId !== null) &&
      snap.nearestGuardDist < 2.65;
    if (snap.phase === 'confront' || closeInShadow) {
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= 0.76) {
        this.heartbeatAccum = 0;
        this.audio.playSfx('heartbeat');
      }
    } else {
      this.heartbeatAccum = 0.65;
    }

    this.syncHud(snap);
    this.syncConfrontOverlay(snap);
    this.syncProjectedOverlays(snap, viewW, viewH);
    return fx;
  }

  private triggerInteract(): void {
    this.processEvents(this.engine.interact());
  }

  private processEvents(events: StealthEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'footstep') {
        this.audio.playSfx(ev.loud ? 'footstepWood' : 'footstepSoft');
      } else if (ev.type === 'creakBoard') {
        this.audio.playSfx('creakBoard');
      } else if (ev.type === 'pebbleThrow') {
        this.audio.playSfx('uiClick');
      } else if (ev.type === 'pebbleBounce') {
        this.audio.playSfx('lockFail');
      } else if (ev.type === 'pebble') {
        this.audio.playSfx('pebbleToss');
      } else if (ev.type === 'doorToggle') {
        this.audio.playSfx('doorSlide');
      } else if (ev.type === 'lanternSnuff') {
        this.audio.playSfx('lanternSnuff');
      } else if (ev.type === 'lanternRelit') {
        this.audio.playSfx('flintRelight');
      } else if (ev.type === 'hideEnter' || ev.type === 'hideExit') {
        this.aimingPebble = false;
        this.audio.playSfx('chestHide');
      } else if (ev.type === 'guardSuspicious') {
        this.audio.playSfx('guardHmm');
      } else if (ev.type === 'guardShout' || ev.type === 'cautionEscalated') {
        this.audio.playSfx('guardShout');
      } else if (ev.type === 'lockTick') {
        this.audio.playSfx('lockClick');
      } else if (ev.type === 'lockOpen') {
        this.audio.playSfx('lockOpen');
      } else if (ev.type === 'bluffSuccess' || ev.type === 'evasionClear') {
        this.audio.playSfx('evasionClear');
      } else if (ev.type === 'confrontStart' || ev.type === 'evasionStart') {
        this.clearKeys();
        this.audio.playSfx('guardAlert');
      } else if (ev.type === 'guardCaught') {
        this.clearKeys();
        this.audio.playSfx('guardAlert');
        this.showCaughtModal(ev.line);
      } else if (ev.type === 'documentFound') {
        this.clearKeys();
        this.audio.playSfx('paperInspect');
        this.showDocumentModal(ev.title, ev.body, ev.note, ev.isDecoy);
      } else if (ev.type === 'missionComplete') {
        this.clearKeys();
        this.audio.playSfx('stealthClear');
        this.showCompleteModal(ev.gotOptionalLedger);
      }
    }
  }

  private syncHud(snap: StealthSnapshot): void {
    if (this.objMainEl) this.objMainEl.textContent = snap.objectiveText;
    if (this.cautionTagEl) {
      this.cautionTagEl.style.display = snap.cautionMode ? '' : 'none';
    }
    this.pipEulsaEl?.classList.toggle('is-done', snap.gotEulsaRecord);
    this.pipOptEl?.classList.toggle('is-done', snap.gotOptionalLedger);
    this.pipExitEl?.classList.toggle('is-done', snap.phase === 'complete');

    if (this.chestPeekEl) {
      const showPeek = snap.hiddenInChestId !== null && snap.phase !== 'caught' && snap.phase !== 'confront';
      this.chestPeekEl.style.display = showPeek ? '' : 'none';
    }

    if (this.evasionBannerEl && this.evasionSecEl && this.evasionWickEl) {
      const showEv = snap.phase === 'evasion';
      this.evasionBannerEl.style.display = showEv ? '' : 'none';
      if (showEv) {
        this.evasionSecEl.textContent = snap.evasionTimer.toFixed(1);
        this.evasionWickEl.style.width = `${Math.max(0, (snap.evasionTimer / 10) * 100).toFixed(1)}%`;
      }
    }

    if (this.calloutEl) {
      const showCallout = Boolean(snap.calloutText) && snap.phase !== 'confront';
      this.calloutEl.style.display = showCallout ? '' : 'none';
      if (showCallout && snap.calloutText) {
        this.calloutEl.textContent = snap.calloutText;
      }
    }

    if (this.stanceTagEl) {
      this.stanceTagEl.className = 'stl-tag-btn';
      const lbl = this.stanceTagEl.querySelector('.stl-pill-lbl');
      if (snap.hiddenInChestId !== null) {
        this.stanceTagEl.classList.add('is-dark');
        if (lbl) lbl.textContent = '목궤 안';
      } else if (snap.inDarkZone) {
        this.stanceTagEl.classList.add('is-dark');
        if (lbl) lbl.textContent = '어둠 속';
      } else if (snap.inShadow) {
        this.stanceTagEl.classList.add('is-shadow');
        if (lbl) lbl.textContent = '은신 중';
      } else if (snap.crouching) {
        this.stanceTagEl.classList.add('is-crouch');
        if (lbl) lbl.textContent = '웅크림';
      } else {
        if (lbl) lbl.textContent = '은신';
      }
    }

    if (this.pebbleTagEl) {
      this.pebbleTagEl.className = 'stl-tag-btn';
      const lbl = this.pebbleTagEl.querySelector('.stl-pill-lbl');
      if (this.aimingPebble && snap.pebbleCooldown <= 0.05) {
        this.pebbleTagEl.classList.add('is-warn');
        if (lbl) lbl.textContent = '조준 중 (떼면 투척)';
      } else if (snap.pebbleCooldown <= 0.05) {
        this.pebbleTagEl.classList.add('is-ready');
        if (lbl) lbl.textContent = '돌 (꾹 조준)';
      } else {
        this.pebbleTagEl.classList.add('is-cool');
        if (lbl) lbl.textContent = `${Math.ceil(snap.pebbleCooldown)}초`;
      }
    }

    if (this.alertTagEl) {
      if (snap.maxAwareness >= 0.4) {
        this.alertTagEl.style.display = '';
        this.alertTagEl.textContent = snap.maxAwareness >= 0.72 ? '발각 임박' : '의심';
      } else {
        this.alertTagEl.style.display = 'none';
      }
    }
  }

  /** 유일한 사극 대면 컷신: 2글자 낙관 선택지 3개 + 타들어가는 초롱 심지선 */
  private syncConfrontOverlay(snap: StealthSnapshot): void {
    if (!this.closeupHost) return;

    if (snap.phase !== 'confront' || !snap.confront) {
      if (this.mountedCloseupPhase !== null) {
        this.closeupHost.innerHTML = '';
        this.mountedCloseupPhase = null;
      }
      return;
    }

    const cf = snap.confront;
    if (this.mountedCloseupPhase !== 'confront') {
      this.mountedCloseupPhase = 'confront';
      this.closeupHost.innerHTML = `
        <div class="stl-cine">
          <img class="stl-cine-img" src="./shots/stealth_confront.jpg" alt="당직 나졸 대면" />
          <div class="stl-cine-vignette"></div>
          <div class="stl-bar-top"></div>
          <div class="stl-seals-col">
            <button type="button" class="stl-seal-choice ${cf.authorityAvailable ? '' : 'is-dim'}" data-act="authority">
              <span class="stl-seal-num">1</span><span>「부제학 나리 심부름이네.」</span>
            </button>
            <button type="button" class="stl-seal-choice ${cf.cautionActive ? 'is-dim' : ''}" data-act="distract">
              <span class="stl-seal-num">2</span><span>「발밑을 보게, 기름이 새네.」</span>
            </button>
            <button type="button" class="stl-seal-choice is-flee" data-act="flee">
              <span class="stl-seal-num">3</span><span>초롱불을 밀치고 어둠으로 도주한다</span>
            </button>
          </div>
          <div class="stl-bar-bot">
            <div class="stl-cine-wick"><i data-cf-wick style="width:100%"></i></div>
            <p class="stl-cine-line">${cf.line}</p>
          </div>
        </div>
      `;
      this.closeupHost.querySelector('[data-act="authority"]')?.addEventListener('click', () => {
        this.processEvents(this.engine.resolveConfront('authority'));
      });
      this.closeupHost.querySelector('[data-act="distract"]')?.addEventListener('click', () => {
        this.processEvents(this.engine.resolveConfront('distract'));
      });
      this.closeupHost.querySelector('[data-act="flee"]')?.addEventListener('click', () => {
        this.processEvents(this.engine.resolveConfront('flee'));
      });
    }

    const wick = this.closeupHost.querySelector<HTMLElement>('[data-cf-wick]');
    if (wick) {
      const pct = Math.max(0, (cf.timer / cf.maxTimer) * 100);
      wick.style.width = `${pct.toFixed(1)}%`;
    }
  }

  private syncProjectedOverlays(snap: StealthSnapshot, viewW: number, viewH: number): void {
    const projected = this.scene.projectOverlays(snap, viewW, viewH);

    if (this.markersRoot) {
      for (const el of this.guardMarkerEls.values()) {
        el.style.display = 'none';
      }
      for (const gm of projected.guards) {
        let el = this.guardMarkerEls.get(gm.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'stl-guard-marker';
          el.innerHTML = `<span class="stl-guard-sym">?</span><span class="stl-guard-bar"><i></i></span>`;
          this.markersRoot.appendChild(el);
          this.guardMarkerEls.set(gm.id, el);
        }
        if (!gm.visible) continue;
        el.style.display = '';
        el.style.left = `${gm.x.toFixed(1)}px`;
        el.style.top = `${gm.y.toFixed(1)}px`;
        const isAlert = gm.state === 'alerted' || gm.state === 'hunt' || gm.awareness >= 0.65;
        const sym = el.querySelector('.stl-guard-sym');
        const bar = el.querySelector('.stl-guard-bar');
        const fill = el.querySelector<HTMLElement>('.stl-guard-bar > i');
        if (sym) {
          sym.textContent = isAlert ? '!' : '?';
          sym.classList.toggle('is-alert', isAlert);
        }
        if (bar) bar.classList.toggle('is-alert', isAlert);
        if (fill) fill.style.width = `${Math.max(12, Math.round(gm.awareness * 100))}%`;
      }
    }

    if (this.promptBtn) {
      const pr = projected.prompt;
      // 목궤 안에 숨었을 때는 상단/하단 틈새 안내가 뜨므로 월드 프롬프트 중복 숨김
      if (pr && pr.visible && this.modalKind === null && snap.hiddenInChestId === null) {
        this.promptBtn.style.display = '';
        this.promptBtn.style.left = `${pr.x.toFixed(1)}px`;
        this.promptBtn.style.top = `${pr.y.toFixed(1)}px`;

        if (pr.isLockedChest) {
          const pct = Math.round(snap.chestLockProgress * 100);
          const lbl = snap.pickingChest ? '자물쇠 여는 중…' : `${pr.label} (${pr.actionText})`;
          this.promptBtn.innerHTML = `
            <div class="stl-prompt-row"><span class="stl-key-mark">E</span><span>${lbl}</span></div>
            <div class="stl-lock-bar">
              <div class="stl-lock-fill" style="width:${pct}%"></div>
              <i class="stl-lock-notch" style="left:33.3%"></i>
              <i class="stl-lock-notch" style="left:66.6%"></i>
            </div>
          `;
        } else {
          this.promptBtn.innerHTML = `<div class="stl-prompt-row"><span class="stl-key-mark">E</span><span>${pr.label} ${pr.actionText}</span></div>`;
        }
      } else {
        this.promptBtn.style.display = 'none';
      }
    }
  }

  private startMission(): void {
    this.briefingOpen = false;
    this.modalKind = null;
    if (this.modalHost) this.modalHost.innerHTML = '';
    this.audio.unlock();
    this.audio.playSfx('uiClick');
  }

  private closeModalAndResume(): void {
    this.engine.closeReading();
    this.modalKind = null;
    if (this.modalHost) this.modalHost.innerHTML = '';
    this.audio.playSfx('paperClose');
  }

  private retryCheckpoint(): void {
    this.engine.retryFromCheckpoint();
    this.modalKind = null;
    if (this.modalHost) this.modalHost.innerHTML = '';
    this.audio.playSfx('uiClick');
  }

  private showBriefingModal(): void {
    this.modalKind = 'briefing';
    if (!this.modalHost) return;
    this.modalHost.innerHTML = `
      <div class="stl-modal-backdrop">
        <div class="stl-modal-card">
          <div class="stl-modal-eyebrow">제2장 서막 · 자정 의금부</div>
          <h2 class="stl-modal-title">야간 문서방 잠입</h2>
          <p class="stl-modal-body">의금부 문서방에서 을사년 기록을 찾아 남쪽 문으로 빠져나가라.</p>
          <div class="stl-keys-grid">
            <div class="stl-key-item"><span class="stl-key-mark">WASD</span><span>이동</span></div>
            <div class="stl-key-item"><span class="stl-key-mark">Shift</span><span>은신 · 무음</span></div>
            <div class="stl-key-item"><span class="stl-key-mark">F</span><span>돌 조준·투척</span></div>
            <div class="stl-key-item"><span class="stl-key-mark">E</span><span>문·불·궤짝·열람</span></div>
          </div>
          <div class="stl-modal-actions">
            <button type="button" class="stl-btn-ghost" data-act="back">돌아가기</button>
            <button type="button" class="stl-btn-primary" data-act="go">시작</button>
          </div>
        </div>
      </div>
    `;
    this.modalHost.querySelector('[data-act="go"]')?.addEventListener('click', () => this.startMission());
    this.modalHost.querySelector('[data-act="back"]')?.addEventListener('click', () => this.onExit());
  }

  private showDocumentModal(title: string, body: string, note: string, isDecoy: boolean): void {
    this.modalKind = 'reading';
    if (!this.modalHost) return;
    const eyebrow = isDecoy ? '문서 확인 · 헛짚음' : '기록 확보';
    const cardCls = isDecoy ? 'stl-modal-card is-paper is-decoy' : 'stl-modal-card is-paper';
    this.modalHost.innerHTML = `
      <div class="stl-modal-backdrop">
        <div class="${cardCls}">
          <div class="stl-modal-eyebrow">${eyebrow}</div>
          <h2 class="stl-modal-title">${title}</h2>
          <p class="stl-modal-body">${body}</p>
          <div class="stl-modal-note">${note}</div>
          <div class="stl-modal-actions">
            <button type="button" class="stl-btn-primary" data-act="ok">닫기</button>
          </div>
        </div>
      </div>
    `;
    this.modalHost.querySelector('[data-act="ok"]')?.addEventListener('click', () => this.closeModalAndResume());
  }

  private showCaughtModal(line: string): void {
    this.modalKind = 'caught';
    if (!this.modalHost) return;
    this.modalHost.innerHTML = `
      <div class="stl-modal-backdrop">
        <div class="stl-modal-card is-caught">
          <div class="stl-modal-eyebrow">발각</div>
          <h2 class="stl-modal-title">나졸에게 붙잡혔다</h2>
          <p class="stl-modal-body">${line}</p>
          <div class="stl-modal-actions">
            <button type="button" class="stl-btn-ghost" data-act="reset">처음부터</button>
            <button type="button" class="stl-btn-primary" data-act="retry">다시 시도</button>
          </div>
        </div>
      </div>
    `;
    this.modalHost.querySelector('[data-act="retry"]')?.addEventListener('click', () => this.retryCheckpoint());
    this.modalHost.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
      this.engine.resetAll();
      this.modalKind = null;
      if (this.modalHost) this.modalHost.innerHTML = '';
      this.audio.playSfx('uiClick');
    });
  }

  private showCompleteModal(gotOptionalLedger: boolean): void {
    this.modalKind = 'complete';
    if (!this.modalHost) return;
    const bonusLine = gotOptionalLedger
      ? '추가 단서 · 홍문관 9월 14일 장부 확보'
      : '곁방 장부 미획득';
    this.modalHost.innerHTML = `
      <div class="stl-modal-backdrop">
        <div class="stl-modal-card">
          <div class="stl-modal-eyebrow">제2장 서막 완료</div>
          <h2 class="stl-modal-title">무사 탈출</h2>
          <p class="stl-modal-body">오경수·신도겸 을사년 기록을 수첩에 담았다.</p>
          <div class="stl-modal-note">${bonusLine}</div>
          <div class="stl-modal-actions">
            <button type="button" class="stl-btn-ghost" data-act="replay">다시 하기</button>
            <button type="button" class="stl-btn-primary" data-act="done">완료</button>
          </div>
        </div>
      </div>
    `;
    this.modalHost.querySelector('[data-act="replay"]')?.addEventListener('click', () => {
      this.engine.resetAll();
      this.modalKind = null;
      if (this.modalHost) this.modalHost.innerHTML = '';
      this.audio.playSfx('uiClick');
    });
    this.modalHost.querySelector('[data-act="done"]')?.addEventListener('click', () => {
      this.onComplete({ gotOptionalLedger });
    });
  }
}
