/**
 * 제0장 → 제1장 통합 3D 본편 플레이어 (Phase 5-2 완료)
 *
 * - 360p 저해상도 컬러 2.5D 리빙 컷신 + 3D 편지 관찰 4컷 + 3D 기억의 공간 서안 + 5막 기억 재현/모순 6종 + 1장 결말.
 * - 장면별 캐릭터 표정 크로스페이드 + 조선 실내악 다중 BGM + 동물의 숲 스타일 포먼트 음성 블립 + 리듬 타자기 자막.
 */
import * as THREE from 'three';
import './v2.css';
import {
  V2AudioEngine,
  getVoiceCharDelayMs,
  resolveVoiceProfile,
} from './audioEngine';
import {
  createCinematic25dStage,
  type Cinematic25dController,
  type Cutscene25dShotId,
} from './cinematic25d';
import { LowresPipeline } from './lowresPipeline';
import {
  createMemorySession,
  type MemorySessionController,
} from './memoryOverlay';
import { createReplayStage, type ReplayStageController } from './replayStage';
import { createCh1Scene, type Ch1SceneController } from './sceneCh1';
import {
  createMemoryDeskScene,
  type MemoryDeskController,
} from './sceneMemoryDesk';
import {
  createStealthScene,
  type StealthSceneController,
} from './sceneStealth';
import { StealthSession } from './stealthOverlay';
import {
  clearV2Save,
  describeSaveLocation,
  readV2Save,
  writeV2Save,
  type V2SaveData,
} from './saveV2';
import type { PyramidState } from '../memory/pyramidEngine';
import {
  BEAT_MAP,
  GLOSSARY,
  type Ch1ShotId,
  type GlossaryEntry,
  type StoryBeat,
} from './storyData';

interface TypewriterUnit {
  readonly ch: string;
  readonly el: HTMLSpanElement | null;
}

function buildTypewriterTokens(
  container: HTMLElement,
  text: string,
  onShowTip: (entry: GlossaryEntry, rect: DOMRect) => void,
  onHideTip: () => void,
): TypewriterUnit[] {
  container.replaceChildren();
  const aliasPairs: Array<{ alias: string; entry: GlossaryEntry }> = [];
  for (const entry of GLOSSARY) {
    for (const alias of entry.aliases) {
      aliasPairs.push({ alias, entry });
    }
  }
  aliasPairs.sort((a, b) => b.alias.length - a.alias.length);

  const units: TypewriterUnit[] = [];

  const appendChars = (parent: HTMLElement, str: string): void => {
    for (const ch of str) {
      if (ch === '\n') {
        parent.appendChild(document.createElement('br'));
        units.push({ ch: '\n', el: null });
      } else {
        const sp = document.createElement('span');
        sp.className = 'v2-ch';
        sp.textContent = ch;
        parent.appendChild(sp);
        units.push({ ch, el: sp });
      }
    }
  };

  let idx = 0;
  while (idx < text.length) {
    let matched: { alias: string; entry: GlossaryEntry } | null = null;
    for (const pair of aliasPairs) {
      if (text.startsWith(pair.alias, idx)) {
        matched = pair;
        break;
      }
    }
    if (matched) {
      const termSpan = document.createElement('span');
      termSpan.className = 'v2-term';
      const entry = matched.entry;
      termSpan.addEventListener('pointerenter', () => {
        onShowTip(entry, termSpan.getBoundingClientRect());
      });
      termSpan.addEventListener('pointerleave', () => {
        onHideTip();
      });
      termSpan.addEventListener('click', (e) => {
        e.stopPropagation();
        onShowTip(entry, termSpan.getBoundingClientRect());
      });
      appendChars(termSpan, matched.alias);
      container.appendChild(termSpan);
      idx += matched.alias.length;
    } else {
      let nextIdx = idx + 1;
      while (
        nextIdx < text.length &&
        !aliasPairs.some((p) => text.startsWith(p.alias, nextIdx))
      ) {
        nextIdx += 1;
      }
      appendChars(container, text.slice(idx, nextIdx));
      idx = nextIdx;
    }
  }

  return units;
}

export function mountV2Game(host: HTMLElement): () => void {
  const root = document.createElement('div');
  root.className = 'v2-root';
  host.replaceChildren(root);

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const canvas = renderer.domElement;
  canvas.className = 'v2-canvas';
  root.appendChild(canvas);

  const uiLayer = document.createElement('div');
  root.appendChild(uiLayer);

  const pipeline = new LowresPipeline();
  const audio = new V2AudioEngine();

  const stage25d: Cinematic25dController = createCinematic25dStage();
  let ch1Letter3d: Ch1SceneController | null = null;
  let memoryDesk: MemoryDeskController | null = null;
  let replayStage: ReplayStageController | null = null;
  let memorySession: MemorySessionController | null = null;
  let stealthScene: StealthSceneController | null = null;
  let stealthSession: StealthSession | null = null;

  let activeMode: '25d' | 'letter3d' | 'memoryDesk' | 'memoryReplay' | 'stealth3d' = '25d';

  let started = false;
  let currentBeatId = '0_title';
  const flags = { ch0Spilled: false, askedWhy: false };
  let savedMemoryState: PyramidState | null = null;

  // Support `?reset=1` to wipe saved progress cleanly
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('reset') === '1') {
    clearV2Save();
  }

  function persistProgress(): void {
    if (!started) return;
    if (currentBeatId === '0_door_burst') return;
    writeV2Save({
      beatId: currentBeatId,
      flags,
      memoryState: currentBeatId === '1_enter_memory' ? savedMemoryState : null,
    });
  }

  function restoreAudioForBeat(beatId: string): void {
    if (beatId === '2_stealth_archive' || beatId.startsWith('2_b2_')) {
      audio.setAmbience('ch0Night');
      audio.setMusicTrack('stealth');
      audio.setTension(0.32);
    } else if (beatId === '2_bridge_title' || beatId.startsWith('2_b1_')) {
      audio.setAmbience('ch1Morning');
      audio.setMusicTrack('ch1Investigate');
      audio.setTension(0.24);
    } else if (beatId === '1_enter_memory') {
      audio.setAmbience('memoryDesk');
      audio.setMusicTrack('memoryDesk');
      audio.setTension(0.24);
    } else if (beatId.startsWith('1_obs_')) {
      audio.setAmbience('ch1Morning');
      audio.setMusicTrack('ch1Investigate');
      audio.setTension(0.25);
    } else if (beatId === '1_8_out' || beatId === '1_end') {
      audio.setAmbience('ch1Morning');
      audio.setMusicTrack('ch1Ending');
      audio.setTension(0.0);
    } else if (beatId.startsWith('1_')) {
      audio.setAmbience('ch1Morning');
      audio.setMusicTrack('ch1Morning');
      audio.setTension(0.08);
    } else if (beatId === '0_guards_outside' || beatId.startsWith('0_branch') || beatId === '0_merge' || beatId === '0_choice') {
      audio.setAmbience('ch0Night');
      audio.setMusicTrack('ch0Climax');
      audio.setTension(0.65);
    } else {
      audio.setAmbience('ch0Night');
      audio.setMusicTrack('ch0Night');
      audio.setTension(0.15);
    }
  }

  let clueToastTimer: number | null = null;
  let tooltipEl: HTMLElement | null = null;

  let typingTimer: number | null = null;
  let isTyping = false;
  let activeUnits: TypewriterUnit[] = [];
  let activeFootEl: HTMLElement | null = null;

  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;
  let viewWidth = host.clientWidth || window.innerWidth;
  let viewHeight = host.clientHeight || window.innerHeight;
  let rafId = 0;

  function stopTyping(): void {
    if (typingTimer !== null) {
      window.clearTimeout(typingTimer);
      typingTimer = null;
    }
    isTyping = false;
  }

  function finishTypingInstantly(): void {
    stopTyping();
    for (const u of activeUnits) {
      u.el?.classList.add('is-shown');
    }
    activeFootEl?.classList.add('is-ready');
  }

  function startTypewriter(
    units: TypewriterUnit[],
    footEl: HTMLElement,
    speaker?: string,
    isThought?: boolean,
  ): void {
    stopTyping();
    activeUnits = units;
    activeFootEl = footEl;
    if (units.length === 0) {
      footEl.classList.add('is-ready');
      return;
    }

    const profile = resolveVoiceProfile(speaker, Boolean(isThought));
    isTyping = true;
    let cursor = 0;

    const step = (): void => {
      if (!isTyping) return;
      if (cursor >= units.length) {
        isTyping = false;
        typingTimer = null;
        footEl.classList.add('is-ready');
        return;
      }

      const unit = units[cursor];
      unit.el?.classList.add('is-shown');

      if (unit.ch !== '\n') {
        audio.playVoiceBlip(profile, unit.ch, cursor);
        if (!isThought && activeMode === '25d' && !/[\s.,?!…·'"“”‘’()]/.test(unit.ch)) {
          stage25d.pulseTalk();
        }
      }

      const delay = getVoiceCharDelayMs(profile, unit.ch);
      cursor += 1;
      typingTimer = window.setTimeout(step, delay);
    };

    typingTimer = window.setTimeout(step, 55);
  }

  function isLetter3dShot(shot: string): shot is '1-O1' | '1-O2' | '1-O3' | '1-O4' {
    return shot === '1-O1' || shot === '1-O2' || shot === '1-O3' || shot === '1-O4';
  }

  function ensureLetter3d(): Ch1SceneController {
    if (!ch1Letter3d) {
      ch1Letter3d = createCh1Scene();
      ch1Letter3d.camera.aspect = viewWidth / viewHeight;
      ch1Letter3d.camera.updateProjectionMatrix();
    }
    return ch1Letter3d;
  }

  function ensureMemorySystems(): { desk: MemoryDeskController; replay: ReplayStageController } {
    if (!memoryDesk) {
      memoryDesk = createMemoryDeskScene();
      memoryDesk.camera.aspect = viewWidth / viewHeight;
      memoryDesk.camera.updateProjectionMatrix();
    }
    if (!replayStage) {
      replayStage = createReplayStage();
      replayStage.camera.aspect = viewWidth / viewHeight;
      replayStage.camera.updateProjectionMatrix();
    }
    return { desk: memoryDesk, replay: replayStage };
  }

  function ensureStealthScene(): StealthSceneController {
    if (!stealthScene) {
      stealthScene = createStealthScene();
      stealthScene.camera.aspect = viewWidth / viewHeight;
      stealthScene.camera.updateProjectionMatrix();
    }
    return stealthScene;
  }

  function disposeMemorySession(): void {
    memorySession?.dispose();
    memorySession = null;
  }

  function disposeStealthSession(): void {
    stealthSession?.unmount();
    stealthSession = null;
  }

  function showTooltip(entry: GlossaryEntry, anchor: DOMRect): void {
    hideTooltip();
    const tip = document.createElement('div');
    tip.className = 'v2-tooltip-card';
    tip.innerHTML = `
      <div class="v2-tooltip-head">${entry.reading}</div>
      <div class="v2-tooltip-body">${entry.summary}</div>
    `;
    root.appendChild(tip);
    const tipRect = tip.getBoundingClientRect();
    const left = Math.max(
      14,
      Math.min(
        window.innerWidth - tipRect.width - 14,
        anchor.left + anchor.width / 2 - tipRect.width / 2,
      ),
    );
    const top = Math.max(14, anchor.top - tipRect.height - 10);
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    tooltipEl = tip;
  }

  function hideTooltip(): void {
    tooltipEl?.remove();
    tooltipEl = null;
  }

  function showClueToast(clueTitle: string): void {
    root.querySelector('.v2-clue-toast')?.remove();
    if (clueToastTimer !== null) window.clearTimeout(clueToastTimer);
    const el = document.createElement('div');
    el.className = 'v2-clue-toast';
    el.textContent = `수첩에 기록됨 · ${clueTitle}`;
    root.appendChild(el);
    clueToastTimer = window.setTimeout(() => {
      el.remove();
      clueToastTimer = null;
    }, 3600);
  }

  function goToBeat(beatId: string, forceReset = false): void {
    hideTooltip();
    stopTyping();
    disposeMemorySession();
    disposeStealthSession();
    const beat = BEAT_MAP.get(beatId);
    if (!beat) return;
    currentBeatId = beatId;

    if (beat.kind === 'title' || beat.kind === 'line' || beat.kind === 'choice') {
      if (isLetter3dShot(beat.shot)) {
        activeMode = 'letter3d';
        ensureLetter3d().setShot(beat.shot as Ch1ShotId, forceReset);
      } else {
        activeMode = '25d';
        stage25d.setShot(beat.shot as Cutscene25dShotId, beat.expression, forceReset);
      }
      if ('ambience' in beat && beat.ambience) {
        audio.setAmbience(beat.ambience);
      }
      if ('music' in beat && beat.music) {
        audio.setMusicTrack(beat.music);
      }
      if ('tension' in beat && beat.tension !== undefined) {
        audio.setTension(beat.tension);
      }
      if ('sfx' in beat && beat.sfx) {
        audio.playSfx(beat.sfx);
      }
      if (beat.kind === 'line' && beat.recordClue) {
        showClueToast(beat.recordClue);
      }
    }

    renderUI();
    persistProgress();

    if (beat.kind === 'line' && beat.flashWhite) {
      window.setTimeout(() => {
        if (currentBeatId === beat.id) {
          goToBeat(beat.next);
        }
      }, 950);
    }
  }

  function advanceCurrent(): void {
    if (!started) return;
    const beat = BEAT_MAP.get(currentBeatId);
    if (!beat) return;
    if (beat.kind === 'line') {
      if (beat.flashWhite) return;
      if (isTyping) {
        finishTypingInstantly();
        return;
      }
      audio.playSfx('uiClick');
      goToBeat(beat.next);
    } else if (beat.kind === 'title') {
      audio.playSfx('uiClick');
      goToBeat(beat.next);
    }
  }

  function startFrom(beatId: string, clearSaved = false): void {
    audio.unlock();
    if (clearSaved) {
      clearV2Save();
      flags.ch0Spilled = false;
      flags.askedWhy = false;
      savedMemoryState = null;
    }
    started = true;
    restoreAudioForBeat(beatId);
    goToBeat(beatId, true);
  }

  function resumeFromSave(save: V2SaveData): void {
    audio.unlock();
    flags.ch0Spilled = save.flags.ch0Spilled;
    flags.askedWhy = save.flags.askedWhy;
    savedMemoryState = save.memoryState;
    started = true;
    restoreAudioForBeat(save.beatId);
    goToBeat(save.beatId, true);
  }

  function returnToTitle(): void {
    audio.playSfx('uiClick');
    stopTyping();
    disposeMemorySession();
    disposeStealthSession();
    started = false;
    activeMode = '25d';
    stage25d.setShot('0-S1', undefined, true);
    audio.setMusicTrack('silence');
    audio.setAmbience('silence');
    renderUI();
  }

  function renderTopUtil(): HTMLElement {
    const bar = document.createElement('div');
    bar.className = 'v2-top-util';

    const titleBtn = document.createElement('button');
    titleBtn.type = 'button';
    titleBtn.className = 'v2-pill-btn';
    titleBtn.textContent = '처음 화면';
    titleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      returnToTitle();
    });

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'v2-pill-btn';
    muteBtn.textContent = audio.isMuted() ? '사운드 꺼짐 (M)' : '사운드 켜짐 (M)';
    muteBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.unlock();
      audio.toggleMute();
      muteBtn.textContent = audio.isMuted() ? '사운드 꺼짐 (M)' : '사운드 켜짐 (M)';
    });
    bar.append(titleBtn, muteBtn);
    return bar;
  }

  function renderUI(): void {
    stopTyping();
    uiLayer.replaceChildren();

    if (!started) {
      const existingSave = readV2Save();
      const canResume =
        existingSave !== null &&
        existingSave.beatId !== '0_title' &&
        existingSave.beatId !== '1_end';

      const landing = document.createElement('div');
      landing.className = 'v2-landing';
      landing.innerHTML = `
        <h1 class="v2-logo">벽서</h1>
        <p class="v2-logo-sub">1547년 명종 2년 · 양재역 벽서 사건</p>
        ${
          canResume
            ? `<button type="button" class="v2-start-btn" data-resume="1">이어하기 · ${describeSaveLocation(existingSave.beatId)}</button>`
            : ''
        }
        <button type="button" class="${canResume ? 'v2-pill-btn' : 'v2-start-btn'}" data-start="0_title" data-fresh="1" ${
          canResume ? 'style="padding:9px 22px;font-size:14px;"' : ''
        }>처음부터 시작</button>
        <div class="v2-dev-jumps">
          <button type="button" class="v2-pill-btn" data-start="1_title">1장 사랑채부터</button>
          <button type="button" class="v2-pill-btn" data-start="1_obs_1a">편지 관찰 4컷부터</button>
          <button type="button" class="v2-pill-btn" data-start="1_enter_memory">기억의 공간부터</button>
          <button type="button" class="v2-pill-btn" data-start="2_bridge_title">2장 서막 · 야간 잠입</button>
        </div>
      `;
      if (canResume && existingSave) {
        landing.querySelector<HTMLButtonElement>('[data-resume]')?.addEventListener('click', () => {
          resumeFromSave(existingSave);
        });
      }
      landing.querySelectorAll<HTMLButtonElement>('[data-start]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.start!;
          startFrom(target, btn.dataset.fresh === '1' || target === '1_enter_memory');
        });
      });
      uiLayer.appendChild(landing);
      return;
    }

    uiLayer.appendChild(renderTopUtil());

    const beat: StoryBeat | undefined = BEAT_MAP.get(currentBeatId);
    if (!beat) return;

    if (beat.kind === 'title') {
      const card = document.createElement('div');
      card.className = 'v2-titlecard';
      for (const l of beat.lines) {
        const div = document.createElement('div');
        div.className = 'v2-titlecard-line';
        div.textContent = l;
        card.appendChild(div);
      }
      const hint = document.createElement('div');
      hint.className = 'v2-titlecard-hint';
      hint.textContent = '클릭 또는 Space로 계속';
      card.appendChild(hint);
      card.addEventListener('click', () => advanceCurrent());
      uiLayer.appendChild(card);
      return;
    }

    if (beat.kind === 'line') {
      if (beat.flashWhite) return;
      const wrap = document.createElement('div');
      wrap.className = 'v2-dialogue-wrap';

      const box = document.createElement('div');
      box.className = beat.isThought ? 'v2-dialogue-box is-thought' : 'v2-dialogue-box';

      if (beat.speaker) {
        const badge = document.createElement('div');
        badge.className = 'v2-speaker-badge';
        badge.dataset.speaker = beat.speaker;
        badge.textContent = beat.isThought ? `${beat.speaker} · 속마음` : beat.speaker;
        box.appendChild(badge);
      }

      const txt = document.createElement('div');
      txt.className = 'v2-text';
      const units = buildTypewriterTokens(txt, beat.text, showTooltip, hideTooltip);
      box.appendChild(txt);

      const foot = document.createElement('div');
      foot.className = 'v2-dialogue-foot';
      foot.innerHTML = '<span>클릭 또는 Space</span><span class="v2-next-arrow">▼</span>';
      box.appendChild(foot);

      box.addEventListener('click', () => advanceCurrent());
      wrap.appendChild(box);
      uiLayer.appendChild(wrap);

      startTypewriter(units, foot, beat.speaker, beat.isThought);
      return;
    }

    if (beat.kind === 'choice') {
      const wrap = document.createElement('div');
      wrap.className = 'v2-dialogue-wrap';

      const choices = document.createElement('div');
      choices.className = 'v2-choices';
      for (const opt of beat.options) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'v2-choice-btn';
        btn.textContent = opt.label;
        btn.addEventListener('click', () => {
          audio.playSfx('uiClick');
          if (opt.flag) {
            flags[opt.flag.key] = opt.flag.value;
          }
          goToBeat(opt.next);
        });
        choices.appendChild(btn);
      }
      wrap.appendChild(choices);
      uiLayer.appendChild(wrap);
      return;
    }

    if (beat.kind === 'enterMemory') {
      const { desk, replay } = ensureMemorySystems();
      activeMode = 'memoryDesk';
      audio.setAmbience('memoryDesk');
      audio.setMusicTrack('memoryDesk');
      audio.setTension(0.24);

      memorySession = createMemorySession({
        desk,
        replayStage: replay,
        audio,
        initialState: savedMemoryState,
        onStateChange: (nextState) => {
          savedMemoryState = nextState;
          persistProgress();
        },
        onSubModeChange: (m) => {
          activeMode = m === 'desk' ? 'memoryDesk' : 'memoryReplay';
        },
        onCompleteAndReturn: () => {
          savedMemoryState = null;
          goToBeat(beat.nextAfterMemory, true);
        },
      });
      memorySession.mount(uiLayer);
      return;
    }

    if (beat.kind === 'enterStealth') {
      activeMode = 'stealth3d';
      const stScene = ensureStealthScene();
      stealthSession = new StealthSession({
        audio,
        scene: stScene,
        onComplete: () => {
          goToBeat(beat.nextAfterStealth, true);
        },
        onExit: () => {
          goToBeat(beat.nextAfterStealth, true);
        },
      });
      stealthSession.mount(uiLayer);
      return;
    }

    if (beat.kind === 'chapterEnd') {
      const overlay = document.createElement('div');
      overlay.className = 'v2-bridge-card';
      overlay.innerHTML = `
        <div class="v2-bridge-inner">
          <h2 class="v2-bridge-title">${beat.heading}</h2>
          <p class="v2-bridge-desc" style="white-space:pre-line;">${beat.subtitle}</p>
          <div class="v2-bridge-actions">
            <button type="button" class="v2-start-btn" style="padding:9px 22px;font-size:14px;" data-act="stealth">제2장 서막으로 ▶</button>
            <button type="button" class="v2-pill-btn" data-act="mem">기억의 공간 다시 해보기</button>
            <button type="button" class="v2-pill-btn" data-act="again">0장부터 다시 플레이</button>
          </div>
        </div>
      `;
      overlay.querySelector('[data-act="stealth"]')?.addEventListener('click', () => goToBeat('2_bridge_title', true));
      overlay.querySelector('[data-act="mem"]')?.addEventListener('click', () => goToBeat('1_enter_memory', true));
      overlay.querySelector('[data-act="again"]')?.addEventListener('click', () => goToBeat('0_title', true));
      uiLayer.appendChild(overlay);
    }
  }

  const onPointerMove = (ev: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    pointerX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointerY = -(((ev.clientY - rect.top) / rect.height) * 2 - 1);
    if (activeMode === 'stealth3d') {
      stealthSession?.setPointerNdc(pointerX, pointerY);
    }
  };

  const onCanvasClick = (ev: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const ndcX = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((ev.clientY - rect.top) / rect.height) * 2 - 1);
    if (activeMode === 'memoryDesk' && memorySession) {
      memorySession.handleCanvasClick(ndcX, ndcY);
    } else if (activeMode === 'stealth3d' && stealthSession) {
      stealthSession.handleCanvasClick(ndcX, ndcY);
    }
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'm' || ev.key === 'M') {
      audio.unlock();
      audio.toggleMute();
      const btn = uiLayer.querySelector<HTMLButtonElement>('.v2-top-util .v2-pill-btn:last-child');
      if (btn) btn.textContent = audio.isMuted() ? '사운드 꺼짐 (M)' : '사운드 켜짐 (M)';
      return;
    }

    if (memorySession && (activeMode === 'memoryDesk' || activeMode === 'memoryReplay')) {
      if (memorySession.handleKeyDown(ev)) return;
    }

    if (stealthSession && activeMode === 'stealth3d') {
      if (stealthSession.handleKeyDown(ev)) return;
    }

    if (ev.key === ' ' || ev.key === 'Enter') {
      if (!started) {
        ev.preventDefault();
        startFrom('0_title');
        return;
      }
      const beat = BEAT_MAP.get(currentBeatId);
      if (beat && (beat.kind === 'title' || beat.kind === 'line')) {
        ev.preventDefault();
        advanceCurrent();
      }
    }
  };

  const onKeyUp = (ev: KeyboardEvent) => {
    stealthSession?.handleKeyUp(ev);
  };

  const onWindowBlur = () => {
    stealthSession?.clearKeys();
  };

  const resize = () => {
    viewWidth = host.clientWidth || window.innerWidth;
    viewHeight = host.clientHeight || window.innerHeight;
    renderer.setSize(viewWidth, viewHeight, false);
    pipeline.setSize(viewWidth, viewHeight);
    stage25d.camera.aspect = viewWidth / viewHeight;
    stage25d.camera.updateProjectionMatrix();
    if (ch1Letter3d) {
      ch1Letter3d.camera.aspect = viewWidth / viewHeight;
      ch1Letter3d.camera.updateProjectionMatrix();
    }
    if (memoryDesk) {
      memoryDesk.camera.aspect = viewWidth / viewHeight;
      memoryDesk.camera.updateProjectionMatrix();
    }
    if (replayStage) {
      replayStage.camera.aspect = viewWidth / viewHeight;
      replayStage.camera.updateProjectionMatrix();
    }
    if (stealthScene) {
      stealthScene.camera.aspect = viewWidth / viewHeight;
      stealthScene.camera.updateProjectionMatrix();
    }
  };

  window.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('click', onCanvasClick);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();
  renderUI();

  // Optional direct jump via `?stealth=1`
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('stealth') === '1') {
    startFrom('2_stealth_archive', false);
  }

  let lastTime = performance.now();
  const startTime = lastTime;

  const tick = (now: number) => {
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = (now - startTime) / 1000;

    smoothPointerX += (pointerX - smoothPointerX) * (1 - Math.exp(-dt * 4));
    smoothPointerY += (pointerY - smoothPointerY) * (1 - Math.exp(-dt * 4));

    if (activeMode === 'stealth3d' && stealthScene && stealthSession) {
      const fx = stealthSession.update(dt, elapsed, viewWidth, viewHeight);
      pipeline.setEffects({ fade: 0, flash: 0, clash: fx.clash, pregraded: false });
      pipeline.render(renderer, stealthScene.scene, stealthScene.camera);
    } else if (activeMode === 'memoryDesk' && memoryDesk) {
      memoryDesk.update(dt, elapsed, smoothPointerX, smoothPointerY);
      pipeline.setEffects({ fade: 0, flash: 0, clash: 0, pregraded: false });
      pipeline.render(renderer, memoryDesk.scene, memoryDesk.camera);
      memorySession?.updateAnchors(viewWidth, viewHeight);
    } else if (activeMode === 'memoryReplay' && replayStage) {
      const fx = replayStage.update(dt, elapsed, smoothPointerX, smoothPointerY);
      pipeline.setEffects({ fade: fx.fade, flash: 0, clash: fx.clash, pregraded: true });
      pipeline.render(renderer, replayStage.scene, replayStage.camera);
    } else if (activeMode === 'letter3d' && ch1Letter3d) {
      const fx = ch1Letter3d.update(dt, elapsed, smoothPointerX, smoothPointerY);
      pipeline.setEffects({ fade: fx.fade, flash: 0, clash: 0, pregraded: false });
      pipeline.render(renderer, ch1Letter3d.scene, ch1Letter3d.camera);
    } else {
      const fx = stage25d.update(dt, elapsed, smoothPointerX, smoothPointerY);
      pipeline.setEffects({ fade: fx.fade, flash: fx.flash, clash: 0, pregraded: true });
      pipeline.render(renderer, stage25d.scene, stage25d.camera);
    }
  };
  rafId = requestAnimationFrame(tick);

  return () => {
    cancelAnimationFrame(rafId);
    stopTyping();
    disposeMemorySession();
    disposeStealthSession();
    window.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('click', onCanvasClick);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    ro.disconnect();
    if (clueToastTimer !== null) window.clearTimeout(clueToastTimer);
    hideTooltip();
    stage25d.dispose();
    ch1Letter3d?.dispose();
    memoryDesk?.dispose();
    replayStage?.dispose();
    stealthScene?.dispose();
    pipeline.dispose();
    audio.dispose();
    renderer.dispose();
    root.remove();
  };
}
