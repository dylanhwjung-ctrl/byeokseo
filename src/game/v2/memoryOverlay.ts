/**
 * 제1장 3D 기억의 공간 서안 + 5막 기억 재현 고해상도 인터랙션 컨트롤러 (Phase 5-2)
 *
 * - 순수 추리 엔진(pyramidEngine.ts + ch1Data.ts)에 직결.
 * - 내부 설계 번호(2층-A, C1 등) 완전 비노출.
 * - 서안 전체(3D 한지 클릭/부유 라벨) ↔ 질문 줌인(←/→ 이동, ESC 복귀) ↔ 원본 사서 앞/역광 확대 ↔ 5막 기억 재현 & 모순 프리즈.
 */
import './memoryV2.css';
import {
  BOARD_GUIDE_DEFAULT,
  CARD_MAP,
  CLUE_CARDS,
  COMPLETION_MONOLOGUE,
  MID_SLOTS,
  MID_SLOT_ORDER,
  type CardId,
  type MidOption,
  type MidSlotId,
  type ReplayArtKey,
} from '../memory/ch1Data';
import {
  allMidFilled,
  applyReplayOutcome,
  buildReplay,
  canPlayReplay,
  clearMid,
  clearTop,
  computeStars,
  emptyState,
  evaluateBundle,
  heldShots,
  placeMid,
  placeTop,
  remainingHints,
  topSpecOf,
  useHint,
  type HintHighlight,
  type PyramidState,
  type ReplayPlan,
} from '../memory/pyramidEngine';
import type { V2AudioEngine } from './audioEngine';
import type { ReplayStageController } from './replayStage';
import type { DeskFocusId, MemoryDeskController } from './sceneMemoryDesk';

const REPLAY_ART_FILE: Record<ReplayArtKey, string> = {
  act1_write: 'replay_act1_write.jpg',
  act2_inkbar_ok: 'replay_act2_inkbar_ok.jpg',
  act2_inkbar_self: 'replay_act2_inkbar_self.jpg',
  act3_scold_ok: 'replay_act3_scold_ok.jpg',
  act3_scold_friend: 'replay_act3_scold_friend.jpg',
  act3_scold_father: 'replay_act3_scold_father.jpg',
  act4_refold_ok: 'replay_act4_refold_ok.jpg',
  act4_single_fold: 'replay_act4_single_fold.jpg',
  act4_conspire: 'replay_act4_conspire.jpg',
  act4_report: 'replay_act4_report.jpg',
  act5_hongmungwan: 'replay_act5_hongmungwan.jpg',
};

export interface MemorySessionCallbacks {
  readonly desk: MemoryDeskController;
  readonly replayStage: ReplayStageController;
  readonly audio: V2AudioEngine;
  readonly initialState?: PyramidState | null;
  readonly onStateChange?: (state: PyramidState) => void;
  readonly onSubModeChange: (mode: 'desk' | 'replay') => void;
  readonly onCompleteAndReturn: () => void;
}

export interface MemorySessionController {
  mount(host: HTMLElement): void;
  updateAnchors(width: number, height: number): void;
  handleCanvasClick(ndcX: number, ndcY: number): void;
  handleKeyDown(ev: KeyboardEvent): boolean;
  dispose(): void;
}

export function createMemorySession(cb: MemorySessionCallbacks): MemorySessionController {
  let state: PyramidState = cb.initialState ?? emptyState();
  let subMode: 'desk' | 'replay' = 'desk';
  let hostEl: HTMLElement | null = null;
  let rootEl: HTMLElement | null = null;

  // Desk interaction state
  let pickedCards: CardId[] = [];
  let slotFeedback: string | null = null;
  let activeHint: HintHighlight | null = null;
  let modal:
    | { readonly kind: 'none' }
    | { readonly kind: 'card'; readonly cardId: CardId }
    | { readonly kind: 'letter'; readonly backlit: boolean }
    | { readonly kind: 'lastStop' } = { kind: 'none' };

  // Replay playback state
  let replayPlan: ReplayPlan | null = null;
  let replayIdx = 0;
  let replayFastCount = 0;
  let replayPhase: 'playing' | 'frozen' | 'completeMonologue' = 'playing';
  let replayTimer: number | null = null;

  // Projected DOM anchor pills cache (updated smoothly every rAF)
  const anchorEls = new Map<Exclude<DeskFocusId, 'overview'>, HTMLElement>();

  function clearReplayTimer(): void {
    if (replayTimer !== null) {
      window.clearTimeout(replayTimer);
      replayTimer = null;
    }
  }

  function sanitizeHintMessage(hint: HintHighlight): string {
    // Strip any internal badge like '2층-A' -> player-facing short title!
    if (hint.slot && hint.slot !== 'top') {
      const spec = MID_SLOTS[hint.slot];
      return hint.message.replace(spec.badge, `「${spec.shortTitle}」`);
    }
    return hint.message;
  }

  function syncDeskVisuals(): void {
    cb.desk.syncState(state, activeHint?.slot ?? null);
    cb.onStateChange?.(state);
  }

  function focusSlip(id: DeskFocusId): void {
    if (id === 'letter') {
      cb.audio.playSfx('paperInspect');
      cb.desk.setFocus('letter');
      modal = { kind: 'letter', backlit: false };
      render();
      return;
    }
    if (id === 'top' && !allMidFilled(state)) {
      cb.audio.playSfx('nudgeSoft');
      slotFeedback = '아래 세 가지 사실을 먼저 모두 채워야 사건의 윤곽을 정리할 수 있군.';
      activeHint = {
        kind: 'slot',
        cards: [],
        message: '아래 세 가지 질문(먹줄을 그은 사람 · 두 필자의 관계 · 편지의 이동 경로)을 먼저 채우시오.',
      };
      render();
      return;
    }

    cb.audio.playSfx('deskFocus');
    cb.desk.setFocus(id);
    pickedCards = [];
    slotFeedback = null;

    // Pre-populate already placed cards if re-opening a filled Layer 2 slip
    if (id === 'whoStruck' || id === 'relation' || id === 'route') {
      const existing = state.mid[id];
      if (existing) {
        pickedCards = [...existing.cards];
      }
    }
    render();
  }

  function returnToOverview(): void {
    cb.audio.playSfx('paperClose');
    cb.desk.setFocus('overview');
    pickedCards = [];
    slotFeedback = null;
    render();
  }

  function glideAdjacentMid(dir: -1 | 1): void {
    const focus = cb.desk.getFocus();
    const idx = MID_SLOT_ORDER.indexOf(focus as MidSlotId);
    if (idx < 0) return;
    const next = MID_SLOT_ORDER[(idx + dir + MID_SLOT_ORDER.length) % MID_SLOT_ORDER.length];
    focusSlip(next);
  }

  function toggleCardForBundle(cardId: CardId): void {
    const focus = cb.desk.getFocus();
    if (focus === 'overview' || focus === 'top' || focus === 'letter') {
      cb.audio.playSfx('paperInspect');
      modal = { kind: 'card', cardId };
      render();
      return;
    }

    slotFeedback = null;
    const existingIdx = pickedCards.indexOf(cardId);
    if (existingIdx >= 0) {
      pickedCards.splice(existingIdx, 1);
      cb.audio.playSfx('cardUnpick');
    } else if (pickedCards.length < 2) {
      pickedCards.push(cardId);
      cb.audio.playSfx('cardPick');
    } else {
      pickedCards = [pickedCards[1], cardId];
      cb.audio.playSfx('cardPick');
    }

    if (pickedCards.length === 2) {
      const ev = evaluateBundle(focus, pickedCards[0], pickedCards[1]);
      if (ev.kind === 'options') {
        cb.audio.playSfx('bundleMatch');
      } else if (ev.kind === 'partial' || ev.kind === 'none' || ev.kind === 'duplicate') {
        slotFeedback = ev.line;
        cb.audio.playSfx('nudgeSoft');
        cb.audio.playVoiceBlip('seohaThought', ev.line[0] ?? '음', 1);
      }
    }
    render();
  }

  function chooseMidOption(slotId: MidSlotId, opt: MidOption): void {
    if (opt.nudgeLine) {
      cb.audio.playSfx('nudgeSoft');
      cb.audio.playVoiceBlip('seohaThought', opt.nudgeLine[0] ?? '본', 2);
      slotFeedback = opt.nudgeLine;
      render();
      return;
    }
    if (pickedCards.length !== 2) return;
    state = placeMid(state, slotId, [pickedCards[0], pickedCards[1]], opt);
    activeHint = null;
    slotFeedback = null;
    cb.audio.playSfx('stampSeal');
    syncDeskVisuals();

    // Auto-return to overview so the player sees the newly lit 3D thread on the desk!
    cb.desk.setFocus('overview');
    pickedCards = [];
    render();
  }

  function startReplay(): void {
    if (!canPlayReplay(state)) return;
    clearReplayTimer();
    cb.audio.playSfx('stampSeal');
    const plan = buildReplay(state);
    replayFastCount = heldShots(state.lastReplayShots, plan.shots);
    replayPlan = plan;
    replayIdx = 0;
    replayPhase = 'playing';
    modal = { kind: 'none' };
    subMode = 'replay';
    cb.onSubModeChange('replay');
    cb.audio.setMusicTrack('ch1Investigate');
    cb.audio.setTension(0.42);
    playCurrentReplayShot();
  }

  function playCurrentReplayShot(): void {
    clearReplayTimer();
    if (!replayPlan) return;
    const shot = replayPlan.shots[replayIdx];
    if (!shot) return;

    replayPhase = 'playing';
    cb.replayStage.setArt(shot.artKey, false);
    const isFast = !shot.isStop && replayIdx < replayFastCount;
    render();

    if (shot.isStop) {
      // Play briefly, then HARD FREEZE + clash SFX + snap-zoom!
      replayTimer = window.setTimeout(() => {
        replayPhase = 'frozen';
        cb.replayStage.triggerClashFreeze();
        cb.audio.playSfx('clashFreeze');
        cb.audio.playVoiceBlip('seoha', '음', 0);
        render();
      }, 1050);
    } else if (isFast) {
      // Unchanged earlier act -> rapid 2.4x skip
      cb.audio.playSfx('paperRustle');
      replayTimer = window.setTimeout(() => {
        advanceReplay();
      }, 850);
    } else {
      cb.audio.playSfx('pageTurn');
    }
  }

  function advanceReplay(): void {
    if (!replayPlan) return;
    if (replayPhase === 'completeMonologue') {
      cb.audio.playSfx('uiClick');
      clearReplayTimer();
      cb.onCompleteAndReturn();
      return;
    }

    const shot = replayPlan.shots[replayIdx];
    if (!shot) return;

    if (shot.isStop) {
      if (replayPhase !== 'frozen') {
        // Clicking during the brief pre-freeze triggers immediate freeze
        clearReplayTimer();
        replayPhase = 'frozen';
        cb.replayStage.triggerClashFreeze();
        cb.audio.playSfx('clashFreeze');
        render();
        return;
      }
      // Return to 3D Memory Desk with contradiction applied & blamed slip glowing red
      state = applyReplayOutcome(state, replayPlan);
      activeHint = null;
      subMode = 'desk';
      cb.onSubModeChange('desk');
      cb.audio.setAmbience('memoryDesk');
      cb.audio.setMusicTrack('memoryDesk');
      cb.audio.setTension(0.28);
      cb.desk.setFocus('overview');
      syncDeskVisuals();
      render();
      return;
    }

    // Advance to next act or completion monologue
    if (replayIdx + 1 < replayPlan.shots.length) {
      replayIdx += 1;
      playCurrentReplayShot();
    } else {
      state = applyReplayOutcome(state, replayPlan);
      replayPhase = 'completeMonologue';
      cb.audio.setMusicTrack('ch1Ending');
      cb.audio.playSfx('noteRecord');
      render();
    }
  }

  function triggerHint(): void {
    const res = useHint(state);
    if (!res) return;
    state = res.state;
    activeHint = res.hint;
    cb.audio.playSfx('noteRecord');
    syncDeskVisuals();
    render();
  }

  function renderDeskView(container: HTMLElement): void {
    const focus = cb.desk.getFocus();
    const isOverview = focus === 'overview' || focus === 'letter';
    const hintsLeft = remainingHints(state);
    const replayReady = canPlayReplay(state);

    // 1) Top Command Bar
    const topbar = document.createElement('div');
    topbar.className = 'mem-topbar';

    const left = document.createElement('div');
    left.className = 'mem-top-left';
    const tag = document.createElement('div');
    tag.className = 'mem-header-tag';
    tag.textContent = '기억의 공간 · 서안';
    left.appendChild(tag);

    if (!isOverview) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'mem-btn';
      backBtn.textContent = '← 서안 전체 (ESC)';
      backBtn.addEventListener('click', () => returnToOverview());
      left.appendChild(backBtn);
    }

    const letterBtn = document.createElement('button');
    letterBtn.type = 'button';
    letterBtn.className = 'mem-btn';
    letterBtn.textContent = '원본 사서 보기';
    letterBtn.addEventListener('click', () => {
      cb.audio.playSfx('paperInspect');
      modal = { kind: 'letter', backlit: false };
      render();
    });
    left.appendChild(letterBtn);

    const right = document.createElement('div');
    right.className = 'mem-top-right';

    if (state.lastStop) {
      const lastBtn = document.createElement('button');
      lastBtn.type = 'button';
      lastBtn.className = state.blameEdited ? 'mem-btn' : 'mem-btn is-alert';
      lastBtn.textContent = '지난 기억 보기';
      lastBtn.addEventListener('click', () => {
        cb.audio.playSfx('paperInspect');
        modal = { kind: 'lastStop' };
        render();
      });
      right.appendChild(lastBtn);
    }

    const hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = 'mem-btn';
    hintBtn.disabled = hintsLeft === 0;
    hintBtn.textContent = `힌트 (${hintsLeft}/3)`;
    hintBtn.addEventListener('click', () => triggerHint());
    right.appendChild(hintBtn);

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = replayReady ? 'mem-btn is-primary' : 'mem-btn';
    playBtn.disabled = !replayReady;
    playBtn.textContent = '기억 재생 ▶';
    playBtn.addEventListener('click', () => startReplay());
    right.appendChild(playBtn);

    topbar.append(left, right);
    container.appendChild(topbar);

    // 2) Guide / Hint Banner (Overview Mode)
    if (isOverview) {
      const banner = document.createElement('div');
      banner.className = activeHint ? 'mem-guide-banner is-hint' : 'mem-guide-banner';
      if (activeHint) {
        banner.textContent = sanitizeHintMessage(activeHint);
      } else if (state.lastStop && !state.blameEdited) {
        banner.textContent = '어긋난 기억이 주묵빛으로 표시되었습니다. 해당 한지를 눌러 다시 가려 보시오.';
      } else if (replayReady) {
        banner.textContent = '네 가지 판단이 모두 모였습니다. 우측 상단의 「기억 재생 ▶」을 눌러 머릿속에서 재현해 보시오.';
      } else {
        banner.textContent = BOARD_GUIDE_DEFAULT;
      }
      container.appendChild(banner);
    }

    // 3) Projected 3D Desk Floating Labels (Overview Mode ONLY so focused panel stays clean)
    anchorEls.clear();
    if (isOverview) {
      const anchorLayer = document.createElement('div');
      anchorLayer.className = 'mem-anchors';

      const makeAnchor = (
        id: Exclude<DeskFocusId, 'overview'>,
        title: string,
        sub: string,
        cls: string[],
      ): void => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = ['mem-anchor-pill', ...cls].join(' ');
        el.innerHTML = `
          <div class="mem-anchor-title">${title}</div>
          <div class="mem-anchor-sub">${sub}</div>
        `;
        el.addEventListener('click', () => focusSlip(id));
        anchorLayer.appendChild(el);
        anchorEls.set(id, el);
      };

      const topUnlocked = allMidFilled(state);
      const blameSlot = state.lastStop && !state.blameEdited ? state.lastStop.blameSlot : null;
      const hintSlot = activeHint?.slot ?? null;

      makeAnchor(
        'top',
        '사건의 윤곽',
        state.top
          ? state.top.shortLabel
          : topUnlocked
            ? '눌러서 결론 고르기'
            : '아래 세 사실을 먼저 채우시오',
        [
          state.top ? 'is-filled' : topUnlocked ? '' : 'is-locked',
          blameSlot === 'top' ? 'is-blamed' : '',
          hintSlot === 'top' ? 'is-hinted' : '',
        ].filter(Boolean),
      );

      for (const slotId of MID_SLOT_ORDER) {
        const spec = MID_SLOTS[slotId];
        const placed = state.mid[slotId];
        makeAnchor(
          slotId,
          spec.shortTitle,
          placed
            ? placed.shortLabel
            : blameSlot === slotId
              ? '어긋난 곳 · 다시 살피기'
              : '눌러서 단서 묶기',
          [
            placed ? 'is-filled' : '',
            blameSlot === slotId ? 'is-blamed' : '',
            hintSlot === slotId ? 'is-hinted' : '',
          ].filter(Boolean),
        );
      }

      makeAnchor('letter', '원본 사서', '앞면 · 햇빛 역광 보기', []);

      container.appendChild(anchorLayer);
    }

    // 4) Focused Slip Panel (Zoomed-In Question UI)
    if (focus === 'whoStruck' || focus === 'relation' || focus === 'route') {
      const spec = MID_SLOTS[focus];
      const placed = state.mid[focus];
      const panel = document.createElement('div');
      panel.className = 'mem-focus-panel';

      const head = document.createElement('div');
      head.className = 'mem-focus-head';
      head.innerHTML = `<div class="mem-focus-title">${spec.shortTitle}</div>`;
      const nav = document.createElement('div');
      nav.className = 'mem-focus-nav';
      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'mem-btn';
      prevBtn.textContent = '←';
      prevBtn.title = '이전 질문';
      prevBtn.addEventListener('click', () => glideAdjacentMid(-1));
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'mem-btn';
      nextBtn.textContent = '→';
      nextBtn.title = '다음 질문';
      nextBtn.addEventListener('click', () => glideAdjacentMid(1));
      nav.append(prevBtn, nextBtn);
      head.appendChild(nav);
      panel.appendChild(head);

      const q = document.createElement('p');
      q.className = 'mem-focus-q';
      q.textContent = spec.question;
      panel.appendChild(q);

      if (placed) {
        const cur = document.createElement('div');
        cur.className = 'mem-current-placed';
        cur.innerHTML = `<span>현재 판단 · ${placed.shortLabel}</span>`;
        const clr = document.createElement('button');
        clr.type = 'button';
        clr.className = 'mem-btn';
        clr.textContent = '비우기';
        clr.addEventListener('click', () => {
          state = clearMid(state, focus);
          pickedCards = [];
          slotFeedback = null;
          cb.audio.playSfx('cardUnpick');
          syncDeskVisuals();
          render();
        });
        cur.appendChild(clr);
        panel.appendChild(cur);
      }

      // 2-card bundle slots
      const bundleRow = document.createElement('div');
      bundleRow.className = 'mem-bundle-row';
      for (let i = 0; i < 2; i += 1) {
        const cid = pickedCards[i];
        const bSlot = document.createElement('div');
        bSlot.className = cid ? 'mem-bundle-slot is-filled' : 'mem-bundle-slot';
        if (cid) {
          const card = CARD_MAP[cid];
          bSlot.innerHTML = `<span>${card.title}</span>`;
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'mem-bundle-remove';
          rm.textContent = '×';
          rm.addEventListener('click', () => toggleCardForBundle(cid));
          bSlot.appendChild(rm);
        } else {
          bSlot.textContent = i === 0 ? '아래에서 첫째 단서 선택' : '둘째 단서 선택';
        }
        bundleRow.appendChild(bSlot);
      }
      panel.appendChild(bundleRow);

      if (slotFeedback) {
        const fb = document.createElement('div');
        fb.className = 'mem-feedback';
        fb.textContent = slotFeedback;
        panel.appendChild(fb);
      }

      if (pickedCards.length === 2) {
        const ev = evaluateBundle(focus, pickedCards[0], pickedCards[1]);
        if (ev.kind === 'options') {
          const optsEl = document.createElement('div');
          optsEl.className = 'mem-options';
          for (const opt of ev.options) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className =
              placed && placed.answerId === opt.answerId ? 'mem-opt-btn is-selected' : 'mem-opt-btn';
            btn.textContent = opt.label;
            btn.addEventListener('click', () => chooseMidOption(focus, opt));
            optsEl.appendChild(btn);
          }
          panel.appendChild(optsEl);
        }
      }

      container.appendChild(panel);
    } else if (focus === 'top') {
      const topSpec = topSpecOf(state);
      const panel = document.createElement('div');
      panel.className = 'mem-focus-panel';

      const head = document.createElement('div');
      head.className = 'mem-focus-head';
      head.innerHTML = `<div class="mem-focus-title">사건의 윤곽</div>`;
      panel.appendChild(head);

      if (topSpec) {
        const q = document.createElement('p');
        q.className = 'mem-focus-q';
        q.textContent = topSpec.question;
        panel.appendChild(q);

        if (state.top) {
          const cur = document.createElement('div');
          cur.className = 'mem-current-placed';
          cur.innerHTML = `<span>현재 결론 · ${state.top.shortLabel}</span>`;
          const clr = document.createElement('button');
          clr.type = 'button';
          clr.className = 'mem-btn';
          clr.textContent = '비우기';
          clr.addEventListener('click', () => {
            state = clearTop(state);
            cb.audio.playSfx('cardUnpick');
            syncDeskVisuals();
            render();
          });
          cur.appendChild(clr);
          panel.appendChild(cur);
        }

        const optsEl = document.createElement('div');
        optsEl.className = 'mem-options';
        for (const opt of topSpec.options) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className =
            state.top && state.top.answerId === opt.id ? 'mem-opt-btn is-selected' : 'mem-opt-btn';
          btn.textContent = opt.label;
          btn.addEventListener('click', () => {
            state = placeTop(state, opt.id);
            activeHint = null;
            cb.audio.playSfx('stampSeal');
            syncDeskVisuals();
            cb.desk.setFocus('overview');
            render();
          });
          optsEl.appendChild(btn);
        }
        panel.appendChild(optsEl);
      }

      container.appendChild(panel);
    }

    // 5) Persistent Bottom 5-Card Clue Tray (NO internal IDs like C1~C5!)
    const tray = document.createElement('div');
    tray.className = 'mem-tray';
    const hintedCards = new Set(activeHint?.cards ?? []);

    for (const card of CLUE_CARDS) {
      const cardEl = document.createElement('div');
      const isPicked = pickedCards.includes(card.id);
      const isHinted = hintedCards.has(card.id);
      cardEl.className = [
        'mem-card',
        isPicked ? 'is-picked' : '',
        isHinted ? 'is-hinted' : '',
      ]
        .filter(Boolean)
        .join(' ');
      cardEl.setAttribute('role', 'button');
      cardEl.tabIndex = 0;

      const topRow = document.createElement('div');
      topRow.className = 'mem-card-top';
      const titleEl = document.createElement('div');
      titleEl.className = 'mem-card-title';
      titleEl.textContent = card.title;
      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'mem-card-zoom';
      zoomBtn.textContent = '상세';
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        cb.audio.playSfx('paperInspect');
        modal = { kind: 'card', cardId: card.id };
        render();
      });
      topRow.append(titleEl, zoomBtn);

      const sumEl = document.createElement('div');
      sumEl.className = 'mem-card-summary';
      sumEl.textContent = card.shortSummary;

      cardEl.append(topRow, sumEl);
      cardEl.addEventListener('click', () => toggleCardForBundle(card.id));
      tray.appendChild(cardEl);
    }
    container.appendChild(tray);

    // 6) Modals (Card Detail / Original Letter / Last Stop Comparison)
    if (modal.kind !== 'none') {
      const backdrop = document.createElement('div');
      backdrop.className = 'mem-modal-backdrop';
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          cb.audio.playSfx('paperClose');
          modal = { kind: 'none' };
          if (cb.desk.getFocus() === 'letter') cb.desk.setFocus('overview');
          render();
        }
      });

      const box = document.createElement('div');
      box.className = 'mem-modal';

      const closeModal = (): void => {
        cb.audio.playSfx('paperClose');
        modal = { kind: 'none' };
        if (cb.desk.getFocus() === 'letter') cb.desk.setFocus('overview');
        render();
      };

      if (modal.kind === 'card') {
        const card = CARD_MAP[modal.cardId];
        const head = document.createElement('div');
        head.className = 'mem-modal-head';
        head.innerHTML = `<h3 class="mem-modal-title">${card.title}</h3>`;
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mem-btn';
        closeBtn.textContent = '닫기 ×';
        closeBtn.addEventListener('click', closeModal);
        head.appendChild(closeBtn);

        const ul = document.createElement('ul');
        ul.className = 'mem-bullet-list';
        for (const b of card.detailBullets) {
          const li = document.createElement('li');
          li.textContent = b;
          ul.appendChild(li);
        }

        const foot = document.createElement('div');
        foot.style.display = 'flex';
        foot.style.justifyContent = 'space-between';
        foot.style.alignItems = 'center';
        const src = document.createElement('span');
        src.style.fontSize = '12.5px';
        src.style.color = '#a69882';
        src.textContent = `출처 · ${card.sourceLabel}`;
        foot.appendChild(src);

        if (card.id !== 'C1') {
          const openLetter = document.createElement('button');
          openLetter.type = 'button';
          openLetter.className = 'mem-btn';
          openLetter.textContent = '원본 사서 펼쳐 보기';
          openLetter.addEventListener('click', () => {
            cb.audio.playSfx('paperUnfold');
            modal = { kind: 'letter', backlit: card.id === 'C5' };
            render();
          });
          foot.appendChild(openLetter);
        }

        box.append(head, ul, foot);
      } else if (modal.kind === 'letter') {
        const isBacklit = modal.backlit;
        const head = document.createElement('div');
        head.className = 'mem-modal-head';
        head.innerHTML = `<h3 class="mem-modal-title">원본 사서 · ${isBacklit ? '햇빛에 비춘 모습' : '앞면'}</h3>`;
        const btns = document.createElement('div');
        btns.style.display = 'flex';
        btns.style.gap = '8px';
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'mem-btn is-primary';
        toggleBtn.textContent = isBacklit ? '앞면 보기' : '햇빛에 비추기 (역광)';
        toggleBtn.addEventListener('click', () => {
          cb.audio.playSfx('paperRustle');
          modal = { kind: 'letter', backlit: !isBacklit };
          render();
        });
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mem-btn';
        closeBtn.textContent = '닫기 ×';
        closeBtn.addEventListener('click', closeModal);
        btns.append(toggleBtn, closeBtn);
        head.appendChild(btns);

        const img = document.createElement('img');
        img.className = 'mem-letter-viewer-img';
        img.alt = isBacklit ? '햇빛에 비춘 원본 사서' : '원본 사서 앞면';
        img.src = `${import.meta.env.BASE_URL}shots/${isBacklit ? 'letter_full_backlit.jpg' : 'letter_full_front.jpg'}`;

        const note = document.createElement('div');
        note.style.fontSize = '13px';
        note.style.color = '#c7baa2';
        note.style.lineHeight = '1.6';
        note.textContent = isBacklit
          ? '가로로 길게 오래 닳은 접힌 자국(위·아래 3등분)과, 네모나게 작게 갓 꺾어 접은 자국이 겹쳐 보입니다.'
          : '오른쪽 본문(짙고 날카로운 필체), 본문 위 먹줄(옅고 둥근 붓끝), 왼쪽 여백의 꾸중(작고 둥근 옅은 필체)을 살필 수 있습니다.';

        box.append(head, img, note);
      } else if (modal.kind === 'lastStop' && state.lastStop) {
        const stop = state.lastStop;
        const head = document.createElement('div');
        head.className = 'mem-modal-head';
        head.innerHTML = `<h3 class="mem-modal-title">지난 기억 · ${stop.actLabel}에서 멈춤</h3>`;
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mem-btn';
        closeBtn.textContent = '닫기 ×';
        closeBtn.addEventListener('click', closeModal);
        head.appendChild(closeBtn);

        const grid = document.createElement('div');
        grid.className = 'mem-compare-grid';

        const leftCol = document.createElement('div');
        leftCol.style.display = 'flex';
        leftCol.style.flexDirection = 'column';
        leftCol.style.gap = '10px';
        const img = document.createElement('img');
        img.className = 'mem-compare-img';
        img.alt = stop.actLabel;
        img.src = `${import.meta.env.BASE_URL}shots/${REPLAY_ART_FILE[stop.artKey]}`;
        const react = document.createElement('div');
        react.className = 'mem-clash-box';
        react.textContent = `윤서하 · “${stop.reaction}”`;
        leftCol.append(img, react);

        const rightCol = document.createElement('div');
        rightCol.style.display = 'flex';
        rightCol.style.flexDirection = 'column';
        rightCol.style.gap = '10px';
        const subHead = document.createElement('div');
        subHead.style.fontSize = '13px';
        subHead.style.color = '#dfb872';
        subHead.style.fontWeight = '700';
        subHead.textContent = '어긋난 관찰 단서';
        rightCol.appendChild(subHead);

        for (const cid of stop.clashCards) {
          const c = CARD_MAP[cid];
          const item = document.createElement('div');
          item.style.background = 'rgba(255,248,232,0.04)';
          item.style.border = '1px solid rgba(210,189,152,0.25)';
          item.style.borderRadius = '5px';
          item.style.padding = '10px 12px';
          item.innerHTML = `
            <div style="font-family:AppleMyungjo,serif;font-weight:700;color:#f4ebd8;margin-bottom:4px;">${c.title}</div>
            <div style="font-size:13px;line-height:1.55;color:#d6cbb6;word-break:keep-all;">${c.shortSummary}</div>
          `;
          rightCol.appendChild(item);
        }

        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'mem-btn is-primary';
        jumpBtn.textContent =
          stop.blameSlot === 'top'
            ? '「사건의 윤곽」 고치러 가기 →'
            : `「${MID_SLOTS[stop.blameSlot].shortTitle}」 고치러 가기 →`;
        jumpBtn.addEventListener('click', () => {
          modal = { kind: 'none' };
          focusSlip(stop.blameSlot);
        });
        rightCol.appendChild(jumpBtn);

        grid.append(leftCol, rightCol);
        box.append(head, grid);
      }

      backdrop.appendChild(box);
      container.appendChild(backdrop);
    }
  }

  function renderReplayView(container: HTMLElement): void {
    if (!replayPlan) return;
    const shot = replayPlan.shots[replayIdx];
    if (!shot) return;

    // Top-left act progress bar
    const hud = document.createElement('div');
    hud.className = 'mem-replay-hud';
    for (let i = 0; i < replayPlan.shots.length; i += 1) {
      const s = replayPlan.shots[i];
      const pip = document.createElement('div');
      const isCur = i === replayIdx;
      pip.className = [
        'mem-act-pip',
        isCur ? (s.isStop && replayPhase === 'frozen' ? 'is-stop' : 'is-active') : '',
      ]
        .filter(Boolean)
        .join(' ');
      pip.textContent = s.label;
      hud.appendChild(pip);
    }

    if (!shot.isStop && replayIdx < replayFastCount && replayPhase === 'playing') {
      const fast = document.createElement('div');
      fast.className = 'mem-fast-badge';
      fast.textContent = '유지된 장면 빠르게 넘김 ▶▶';
      hud.appendChild(fast);
    }
    container.appendChild(hud);

    // Bottom crisp caption / contradiction reaction / completion monologue box
    const box = document.createElement('div');
    box.className =
      replayPhase === 'frozen' ? 'mem-replay-box is-clash' : 'mem-replay-box';

    const label = document.createElement('div');
    label.className = 'mem-replay-label';
    const text = document.createElement('div');
    text.className = 'mem-replay-text';
    const foot = document.createElement('div');
    foot.className = 'mem-replay-foot';

    if (replayPhase === 'completeMonologue') {
      const stars = computeStars(state);
      label.textContent = '윤서하 · 기억 재구성 완료';
      text.textContent = COMPLETION_MONOLOGUE;
      const starStr = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '추리 완료';
      foot.innerHTML = `<span class="mem-stars">${starStr}</span><span>사랑채로 돌아가기 (클릭 또는 Space ▶)</span>`;
    } else if (replayPhase === 'frozen' && replayPlan.stop) {
      label.textContent = `모순 발견 · ${shot.label}`;
      text.textContent = `“${replayPlan.stop.reaction}”`;
      foot.innerHTML = `<span>어긋난 부분을 다시 가려야 한다</span><span>서안으로 돌아가기 (클릭 또는 Space ▶)</span>`;
    } else {
      label.textContent = shot.label;
      text.textContent = shot.caption;
      foot.innerHTML = `<span>기억 재현 중</span><span>클릭 또는 Space ▶</span>`;
    }

    box.append(label, text, foot);
    box.addEventListener('click', () => advanceReplay());
    container.appendChild(box);
  }

  function render(): void {
    if (!rootEl) return;
    rootEl.replaceChildren();
    if (subMode === 'desk') {
      renderDeskView(rootEl);
    } else {
      renderReplayView(rootEl);
    }
  }

  return {
    mount(host: HTMLElement) {
      hostEl = host;
      rootEl = document.createElement('div');
      rootEl.className = 'mem-root';
      hostEl.appendChild(rootEl);
      subMode = 'desk';
      cb.onSubModeChange('desk');
      cb.desk.setFocus('overview');
      syncDeskVisuals();
      render();
    },
    updateAnchors(width: number, height: number) {
      if (subMode !== 'desk' || anchorEls.size === 0) return;
      const projected = cb.desk.projectAnchors(width, height);
      for (const p of projected) {
        const el = anchorEls.get(p.id);
        if (!el) continue;
        if (!p.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = '';
          const clampedX = Math.max(106, Math.min(width - 106, p.x));
          const clampedY = Math.max(110, Math.min(height - 155, p.y));
          el.style.left = `${clampedX}px`;
          el.style.top = `${clampedY}px`;
        }
      }
    },
    handleCanvasClick(ndcX: number, ndcY: number) {
      if (subMode !== 'desk' || modal.kind !== 'none') return;
      const hit = cb.desk.pick(ndcX, ndcY);
      if (hit) {
        focusSlip(hit);
      } else if (cb.desk.getFocus() !== 'overview') {
        returnToOverview();
      }
    },
    handleKeyDown(ev: KeyboardEvent): boolean {
      if (subMode === 'replay') {
        if (ev.key === ' ' || ev.key === 'Enter') {
          ev.preventDefault();
          advanceReplay();
          return true;
        }
        return false;
      }

      if (ev.key === 'Escape') {
        if (modal.kind !== 'none') {
          ev.preventDefault();
          modal = { kind: 'none' };
          if (cb.desk.getFocus() === 'letter') cb.desk.setFocus('overview');
          render();
          return true;
        }
        if (cb.desk.getFocus() !== 'overview') {
          ev.preventDefault();
          returnToOverview();
          return true;
        }
      } else if (ev.key === 'ArrowLeft' && modal.kind === 'none') {
        const f = cb.desk.getFocus();
        if (f === 'whoStruck' || f === 'relation' || f === 'route') {
          ev.preventDefault();
          glideAdjacentMid(-1);
          return true;
        }
      } else if (ev.key === 'ArrowRight' && modal.kind === 'none') {
        const f = cb.desk.getFocus();
        if (f === 'whoStruck' || f === 'relation' || f === 'route') {
          ev.preventDefault();
          glideAdjacentMid(1);
          return true;
        }
      }
      return false;
    },
    dispose() {
      clearReplayTimer();
      rootEl?.remove();
      rootEl = null;
      hostEl = null;
    },
  };
}
