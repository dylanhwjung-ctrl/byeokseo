/**
 * 제1장 편지 열람 · 기억 공간 프로토타입 뷰 (Phase 2)
 *
 * 흐름:
 *  1) 편지 가이드 관찰 4단계 (윤서하 관찰·의문 → C1~C5 수첩 자동 기록)
 *  2) Alan Wake 2 Mind Place형 전폭 기억 공간 보드 + 하단 카드패 + 확대 모달
 *  3) 5막 기억 재생 컷신 (변함없는 앞 샷 빠르게 넘김 + 모순 시 정지·흔들림)
 *  4) [지난 기억 ▣▣×] 멈춘 장면 ↔ 단서 카드 나란히 대조 모달
 *  5) 정답 완주 독백 + 별점 + 최단 경로 비교 화면
 */
import './memoryPrototype.css';
import {
  BOARD_GUIDE_DEFAULT,
  CARD_MAP,
  CLUE_CARDS,
  COMPLETION_MONOLOGUE,
  INITIAL_CARD_ID,
  MAX_HINTS,
  MID_SLOT_ORDER,
  MID_SLOTS,
  OBSERVATION_STEPS,
  type CardId,
  type MidOption,
  type MidSlotId,
} from './ch1Data';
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
} from './pyramidEngine';
import { createProtoArtRenderer, playSfx, type MemoryArtRenderer } from './protoArt';

type ViewStage = 'observation' | 'board' | 'replay' | 'complete';

export interface MemoryPrototypeOptions {
  /** Start directly in the memory board (skips observation). Useful for quick testing. */
  skipObservation?: boolean;
  renderer?: MemoryArtRenderer;
}

export function mountMemoryPrototype(
  host: HTMLElement,
  opts: MemoryPrototypeOptions = {},
): () => void {
  const art = opts.renderer ?? createProtoArtRenderer();

  let stage: ViewStage = opts.skipObservation ? 'board' : 'observation';
  let obsIndex = 0; // 0..OBSERVATION_STEPS.length-1
  let state: PyramidState = emptyState();

  // Board interaction transient state
  let selectedCard: CardId | null = null;
  let draftCards: Record<MidSlotId, CardId[]> = {
    whoStruck: [],
    relation: [],
    route: [],
  };
  let pendingOptions: Record<MidSlotId, readonly MidOption[] | null> = {
    whoStruck: null,
    relation: null,
    route: null,
  };
  let activeHint: HintHighlight | null = null;
  let toastText: string | null = null;
  let toastTimer: number | null = null;

  // Modals
  let zoomCardId: CardId | null = null;
  let compareOpen = false;
  let compareCardId: CardId = 'C1';

  // Replay playback state
  let activePlan: ReplayPlan | null = null;
  let replayShotIdx = 0;
  let replayFastSkipCount = 0;
  let replayTimer: number | null = null;
  let replayStopped = false;

  const root = document.createElement('div');
  root.className = 'mp-root';
  host.replaceChildren(root);

  let resizeObserver: ResizeObserver | null = null;

  function showToast(text: string, durationMs = 4600): void {
    toastText = text;
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastText = null;
      toastTimer = null;
      renderToastOnly();
    }, durationMs);
    renderToastOnly();
  }

  function clearToast(): void {
    toastText = null;
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function renderToastOnly(): void {
    const existing = root.querySelector<HTMLElement>('.mp-toast');
    if (!toastText) {
      existing?.remove();
      return;
    }
    if (existing) {
      existing.textContent = toastText;
    } else {
      const el = document.createElement('div');
      el.className = 'mp-toast';
      el.textContent = toastText;
      root.appendChild(el);
    }
  }

  function clearReplayTimer(): void {
    if (replayTimer !== null) {
      window.clearTimeout(replayTimer);
      replayTimer = null;
    }
  }

  function guideTextForBoard(): string {
    if (selectedCard) {
      const c = CARD_MAP[selectedCard];
      return `[${c.id} ${c.title}] 선택됨 — 넣을 2층 질문 칸을 클릭하거나, 다른 카드를 고르라.`;
    }
    if (canPlayReplay(state)) {
      return '모든 칸이 채워졌다. 오른쪽 위 [▶ 기억 재생]을 눌러 머릿속 기억을 확인하라.';
    }
    if (allMidFilled(state) && !state.top) {
      return '2층 세 칸이 모두 채워졌다. 꼭대기(3층) 결론을 고르라.';
    }
    if (state.lastStop && !state.blameEdited) {
      return '모순이 드러났다. 왼쪽 아래 [지난 기억]으로 멈춘 장면과 단서 카드를 대조해 보라.';
    }
    return BOARD_GUIDE_DEFAULT;
  }

  function addCardToMidSlot(slot: MidSlotId, cardId: CardId): void {
    activeHint = null;

    // If this slot already has a locked answer, start fresh editing with this card.
    if (state.mid[slot] !== null) {
      state = clearMid(state, slot);
      draftCards[slot] = [];
      pendingOptions[slot] = null;
    }

    // If pending options were open for a pair, reset to start a new pair.
    if (pendingOptions[slot] !== null) {
      draftCards[slot] = [];
      pendingOptions[slot] = null;
    }

    const current = draftCards[slot];
    if (current.includes(cardId)) {
      playSfx('nudge');
      showToast('같은 카드를 두 번 넣을 수는 없군.');
      selectedCard = null;
      render();
      return;
    }

    if (current.length === 0) {
      draftCards[slot] = [cardId];
      selectedCard = null;
      playSfx('select');
      render();
      return;
    }

    // 2nd card placed -> evaluate bundle immediately
    const pair: [CardId, CardId] = [current[0], cardId];
    const result = evaluateBundle(slot, pair[0], pair[1]);
    selectedCard = null;

    if (result.kind === 'options') {
      draftCards[slot] = [...pair];
      pendingOptions[slot] = result.options;
      playSfx('place');
      clearToast();
      render();
    } else {
      draftCards[slot] = [];
      pendingOptions[slot] = null;
      playSfx('nudge');
      showToast(`윤서하: "${result.line}"`);
      render();
    }
  }

  function chooseMidOption(slot: MidSlotId, opt: MidOption): void {
    const pair = draftCards[slot];
    if (pair.length !== 2) return;

    if (opt.nudgeLine && !opt.answerId) {
      draftCards[slot] = [];
      pendingOptions[slot] = null;
      playSfx('nudge');
      showToast(`윤서하: "${opt.nudgeLine}"`);
      render();
      return;
    }

    state = placeMid(state, slot, [pair[0], pair[1]], opt);
    draftCards[slot] = [];
    pendingOptions[slot] = null;
    activeHint = null;
    playSfx('place');
    clearToast();
    render();
  }

  function startReplay(): void {
    if (!canPlayReplay(state)) return;
    clearToast();
    selectedCard = null;
    activeHint = null;
    const plan = buildReplay(state);
    replayFastSkipCount = heldShots(state.lastReplayShots, plan.shots);
    activePlan = plan;
    replayShotIdx = 0;
    replayStopped = false;
    stage = 'replay';
    playSfx('paper');
    render();
    scheduleCurrentShot();
  }

  function scheduleCurrentShot(): void {
    clearReplayTimer();
    if (!activePlan) return;
    const shot = activePlan.shots[replayShotIdx];
    if (!shot) return;

    if (shot.isStop) {
      replayStopped = true;
      playSfx('clash');
      render();
      return;
    }

    const isFast = replayShotIdx < replayFastSkipCount;
    const delay = isFast ? 560 : 2500;
    replayTimer = window.setTimeout(() => {
      advanceReplayShot();
    }, delay);
  }

  function advanceReplayShot(): void {
    clearReplayTimer();
    if (!activePlan) return;
    const current = activePlan.shots[replayShotIdx];
    if (!current) return;

    if (current.isStop) {
      return;
    }

    if (replayShotIdx < activePlan.shots.length - 1) {
      replayShotIdx += 1;
      const nextShot = activePlan.shots[replayShotIdx];
      if (!nextShot.isStop) {
        playSfx('paper');
      }
      render();
      scheduleCurrentShot();
    } else {
      // Completed all 5 acts cleanly!
      state = applyReplayOutcome(state, activePlan);
      activePlan = null;
      stage = 'complete';
      playSfx('complete');
      render();
    }
  }

  function returnFromStoppedReplay(): void {
    clearReplayTimer();
    if (!activePlan) return;
    state = applyReplayOutcome(state, activePlan);
    activePlan = null;
    replayStopped = false;
    stage = 'board';
    render();
  }

  function resetAll(toObservation: boolean): void {
    clearReplayTimer();
    clearToast();
    state = emptyState();
    selectedCard = null;
    draftCards = { whoStruck: [], relation: [], route: [] };
    pendingOptions = { whoStruck: null, relation: null, route: null };
    activeHint = null;
    zoomCardId = null;
    compareOpen = false;
    activePlan = null;
    obsIndex = 0;
    stage = toObservation ? 'observation' : 'board';
    render();
  }

  function drawBoardLines(): void {
    const board = root.querySelector<HTMLElement>('.mp-board-canvas');
    const svg = root.querySelector<SVGSVGElement>('.mp-lines-svg');
    const topEl = root.querySelector<HTMLElement>('.mp-top-box');
    if (!board || !svg || !topEl) return;

    const bRect = board.getBoundingClientRect();
    if (bRect.width === 0 || bRect.height === 0) return;

    svg.setAttribute('viewBox', `0 0 ${bRect.width} ${bRect.height}`);
    svg.replaceChildren();

    const tRect = topEl.getBoundingClientRect();
    const topX = tRect.left - bRect.left + tRect.width / 2;
    const topY = tRect.bottom - bRect.top;

    for (const slotId of MID_SLOT_ORDER) {
      const mEl = board.querySelector<HTMLElement>(`[data-mid-slot="${slotId}"]`);
      if (!mEl) continue;
      const mRect = mEl.getBoundingClientRect();
      const midX = mRect.left - bRect.left + mRect.width / 2;
      const midY = mRect.top - bRect.top;
      const ctrlY = topY + (midY - topY) * 0.52;

      const isFilled = state.mid[slotId] !== null;
      const isBlamed =
        state.lastStop !== null &&
        !state.blameEdited &&
        state.lastStop.blameSlot === slotId;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute(
        'd',
        `M ${topX} ${topY} C ${topX} ${ctrlY}, ${midX} ${ctrlY}, ${midX} ${midY}`,
      );
      path.setAttribute('fill', 'none');
      path.setAttribute(
        'stroke',
        isBlamed
          ? '#b24839'
          : isFilled
            ? 'rgba(198, 159, 89, 0.72)'
            : 'rgba(198, 180, 148, 0.28)',
      );
      path.setAttribute('stroke-width', isBlamed ? '2.6' : isFilled ? '2' : '1.4');
      if (!isFilled && !isBlamed) {
        path.setAttribute('stroke-dasharray', '5 5');
      }
      svg.appendChild(path);

      // Pin dot at Layer 2 top anchor
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', String(midX));
      dot.setAttribute('cy', String(midY));
      dot.setAttribute('r', isBlamed ? '4.5' : '3.5');
      dot.setAttribute(
        'fill',
        isBlamed ? '#d95b49' : isFilled ? '#c69f59' : '#6c6254',
      );
      svg.appendChild(dot);
    }
  }

  function renderObservation(): void {
    const step = OBSERVATION_STEPS[obsIndex];
    const unlockedIds: CardId[] = [
      INITIAL_CARD_ID,
      ...OBSERVATION_STEPS.slice(0, obsIndex + 1).map((s) => s.unlocksCard),
    ];

    const topbar = document.createElement('div');
    topbar.className = 'mp-topbar';
    topbar.innerHTML = `
      <div class="mp-topbar-left">
        <span class="mp-stage-tag">제1장 · 편지 살피기 (${step.index} / ${OBSERVATION_STEPS.length})</span>
        <span class="mp-guide-line">윤서하의 시선을 따라 편지의 흔적을 확인한다.</span>
      </div>
      <div class="mp-topbar-right">
        <button type="button" class="mp-btn mp-btn-ghost" data-action="skip-obs">기억 공간으로 바로 가기</button>
      </div>
    `;
    topbar.querySelector('[data-action="skip-obs"]')?.addEventListener('click', () => {
      playSfx('paper');
      stage = 'board';
      render();
    });

    const main = document.createElement('div');
    main.className = 'mp-obs-main';

    const header = document.createElement('div');
    header.className = 'mp-obs-header';

    const areaTitle = document.createElement('div');
    areaTitle.className = 'mp-obs-area';
    areaTitle.textContent = `${step.index}. ${step.areaLabel}`;

    const notebook = document.createElement('div');
    notebook.className = 'mp-obs-notebook';
    for (const card of CLUE_CARDS) {
      const chip = document.createElement('span');
      const isUnlocked = unlockedIds.includes(card.id);
      const isJust = card.id === step.unlocksCard;
      chip.className = `mp-obs-chip${isUnlocked ? ' mp-unlocked' : ''}${isJust ? ' mp-just-unlocked' : ''}`;
      chip.textContent = isUnlocked ? `${card.id} ${card.title}` : `${card.id} ···`;
      notebook.appendChild(chip);
    }
    header.append(areaTitle, notebook);

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'mp-obs-canvas-wrap';
    const canvas = document.createElement('canvas');
    canvas.className = 'mp-obs-canvas';
    canvasWrap.appendChild(canvas);

    const unlockedCard = CARD_MAP[step.unlocksCard];
    const isLast = obsIndex === OBSERVATION_STEPS.length - 1;

    const dialogue = document.createElement('div');
    dialogue.className = 'mp-obs-dialogue';
    dialogue.innerHTML = `
      <div class="mp-obs-speaker">${step.speaker}</div>
      <div class="mp-obs-line">“${step.line}”</div>
      <div class="mp-obs-footer">
        <span class="mp-obs-card-note">수첩에 자동 기록됨 · ${unlockedCard.id} ${unlockedCard.title}</span>
        <div style="display:flex;gap:8px;">
          ${obsIndex > 0 ? '<button type="button" class="mp-btn mp-btn-ghost" data-action="prev-obs">← 이전</button>' : ''}
          <button type="button" class="mp-btn mp-btn-primary" data-action="next-obs">
            ${isLast ? '기억 공간으로 들어가기 →' : '다음 살피기 →'}
          </button>
        </div>
      </div>
    `;

    dialogue.querySelector('[data-action="prev-obs"]')?.addEventListener('click', () => {
      obsIndex = Math.max(0, obsIndex - 1);
      playSfx('paper');
      render();
    });
    dialogue.querySelector('[data-action="next-obs"]')?.addEventListener('click', () => {
      playSfx('paper');
      if (isLast) {
        stage = 'board';
      } else {
        obsIndex += 1;
      }
      render();
    });

    main.append(header, canvasWrap, dialogue);
    root.replaceChildren(topbar, main);

    art.drawObservation(canvas, step.focusKey);
  }

  function renderBoard(): void {
    const hintsLeft = remainingHints(state);
    const hintDots = '●'.repeat(hintsLeft) + '○'.repeat(MAX_HINTS - hintsLeft);
    const replayReady = canPlayReplay(state);

    // Top bar
    const topbar = document.createElement('div');
    topbar.className = 'mp-topbar';
    topbar.innerHTML = `
      <div class="mp-topbar-left">
        <button type="button" class="mp-btn mp-btn-ghost" data-action="back-obs">← 편지 다시 보기</button>
        <span class="mp-stage-tag">기억 공간</span>
        <span class="mp-guide-line">${guideTextForBoard()}</span>
      </div>
      <div class="mp-topbar-right">
        <button type="button" class="mp-btn mp-hint-btn" data-action="hint" ${hintsLeft === 0 ? 'disabled' : ''}>
          <span>힌트</span>
          <span class="mp-hint-dots">${hintDots}</span>
        </button>
        <button type="button" class="mp-btn mp-btn-primary${replayReady ? ' mp-ready' : ''}" data-action="play" ${replayReady ? '' : 'disabled'}>
          ▶ 기억 재생
        </button>
      </div>
    `;

    topbar.querySelector('[data-action="back-obs"]')?.addEventListener('click', () => {
      obsIndex = 0;
      stage = 'observation';
      playSfx('paper');
      render();
    });

    topbar.querySelector('[data-action="hint"]')?.addEventListener('click', () => {
      const res = useHint(state);
      if (!res) return;
      state = res.state;
      activeHint = res.hint;
      playSfx('hint');
      showToast(`힌트: ${res.hint.message}`, 6000);
      render();
    });

    topbar.querySelector('[data-action="play"]')?.addEventListener('click', () => {
      startReplay();
    });

    // Full-screen Mind Place Board (NO right sidebar)
    const shell = document.createElement('div');
    shell.className = 'mp-board-shell';

    const canvasArea = document.createElement('div');
    canvasArea.className = 'mp-board-canvas';

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'mp-lines-svg');
    canvasArea.appendChild(svg);

    // Layer 3 Apex Box
    const topSpec = topSpecOf(state);
    const topBlamed =
      state.lastStop !== null && !state.blameEdited && state.lastStop.blameSlot === 'top';
    const topHinted = activeHint?.slot === 'top';

    const topBox = document.createElement('section');
    topBox.className = `mp-top-box${!topSpec ? ' mp-locked' : ''}${topBlamed ? ' mp-blamed' : ''}${topHinted ? ' mp-hint-glow' : ''}`;

    const topHead = document.createElement('div');
    topHead.className = 'mp-box-head';
    topHead.innerHTML = `
      <span class="mp-box-badge">3층 · 꼭대기 결론</span>
      <div style="display:flex;align-items:center;gap:6px;">
        ${topBlamed ? '<span class="mp-blame-pill">모순 발생 · 다시 살피기</span>' : ''}
        ${state.top ? '<button type="button" class="mp-mini-btn" data-action="clear-top">다시 고르기</button>' : ''}
      </div>
    `;
    topHead.querySelector('[data-action="clear-top"]')?.addEventListener('click', () => {
      state = clearTop(state);
      playSfx('select');
      render();
    });

    topBox.appendChild(topHead);

    if (!topSpec) {
      const q = document.createElement('p');
      q.className = 'mp-box-question';
      q.textContent = '종이 한 장으로 밝혀진 이 사건의 1차 윤곽은 무엇인가?';
      const sub = document.createElement('div');
      sub.style.fontSize = '12.5px';
      sub.style.color = 'var(--mp-text-dim)';
      sub.textContent = '아래 2층 세 칸을 먼저 채우면 꼭대기 질문과 보기가 열립니다.';
      topBox.append(q, sub);
    } else {
      const q = document.createElement('p');
      q.className = 'mp-box-question';
      q.textContent = topSpec.question;
      topBox.appendChild(q);

      if (state.top) {
        const ans = document.createElement('div');
        ans.className = 'mp-answered-summary';
        ans.textContent = state.top.label;
        topBox.appendChild(ans);
      } else {
        const optList = document.createElement('div');
        optList.className = 'mp-top-options';
        topSpec.options.forEach((opt, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mp-choice-btn';
          btn.textContent = `${['①', '②', '③'][idx] ?? '·'} ${opt.label}`;
          btn.addEventListener('click', () => {
            state = placeTop(state, opt.id);
            activeHint = null;
            playSfx('place');
            clearToast();
            render();
          });
          optList.appendChild(btn);
        });
        topBox.appendChild(optList);
      }
    }

    canvasArea.appendChild(topBox);

    // Layer 2 Row (3 Question Boxes)
    const midRow = document.createElement('div');
    midRow.className = 'mp-mid-row';

    for (const slotId of MID_SLOT_ORDER) {
      const spec = MID_SLOTS[slotId];
      const placed = state.mid[slotId];
      const drafts = draftCards[slotId];
      const optsForSlot = pendingOptions[slotId];
      const isBlamed =
        state.lastStop !== null && !state.blameEdited && state.lastStop.blameSlot === slotId;
      const isHinted = activeHint?.slot === slotId;

      const box = document.createElement('section');
      box.dataset.midSlot = slotId;
      box.className = `mp-mid-box${selectedCard ? ' mp-drop-ready' : ''}${isBlamed ? ' mp-blamed' : ''}${isHinted ? ' mp-hint-glow' : ''}`;

      // Whole question box accepts drops AND clicks when a card is selected (fixes AW2 slot rejection)
      box.addEventListener('dragover', (e) => {
        e.preventDefault();
        box.classList.add('mp-drag-over');
      });
      box.addEventListener('dragleave', () => {
        box.classList.remove('mp-drag-over');
      });
      box.addEventListener('drop', (e) => {
        e.preventDefault();
        box.classList.remove('mp-drag-over');
        const dragged = e.dataTransfer?.getData('text/plain') as CardId | undefined;
        if (dragged && dragged in CARD_MAP) {
          addCardToMidSlot(slotId, dragged);
        }
      });
      box.addEventListener('click', (e) => {
        // Ignore clicks on buttons inside the box unless placing a selected card
        const target = e.target as HTMLElement;
        if (target.closest('button')) return;
        if (selectedCard) {
          addCardToMidSlot(slotId, selectedCard);
        }
      });

      const head = document.createElement('div');
      head.className = 'mp-box-head';
      head.innerHTML = `
        <span class="mp-box-badge">${spec.badge} · ${spec.shortTitle}</span>
        ${isBlamed ? '<span class="mp-blame-pill">모순 발생</span>' : ''}
      `;
      box.appendChild(head);

      const q = document.createElement('p');
      q.className = 'mp-box-question';
      q.textContent = spec.question;
      box.appendChild(q);

      // 2 Card Slots inside the box
      const pills = document.createElement('div');
      pills.className = 'mp-slot-pills';
      const activePair: readonly CardId[] = placed ? placed.cards : drafts;

      for (let i = 0; i < 2; i += 1) {
        const cid = activePair[i];
        const pill = document.createElement('div');
        pill.className = `mp-card-slot${cid ? ' mp-filled' : ''}`;
        if (cid) {
          const card = CARD_MAP[cid];
          const labelSpan = document.createElement('span');
          labelSpan.textContent = `${card.id} ${card.title}`;
          const rmBtn = document.createElement('button');
          rmBtn.type = 'button';
          rmBtn.className = 'mp-slot-remove';
          rmBtn.title = '카드 빼기';
          rmBtn.textContent = '×';
          rmBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (placed) {
              const remaining = placed.cards.filter((_, idx) => idx !== i);
              state = clearMid(state, slotId);
              draftCards[slotId] = [...remaining];
              pendingOptions[slotId] = null;
            } else {
              draftCards[slotId] = drafts.filter((_, idx) => idx !== i);
              pendingOptions[slotId] = null;
            }
            playSfx('select');
            render();
          });
          pill.append(labelSpan, rmBtn);
        } else {
          pill.textContent = `단서 카드 ${i + 1}`;
        }
        pills.appendChild(pill);
      }
      box.appendChild(pills);

      // Options or Answered state
      if (placed) {
        const ans = document.createElement('div');
        ans.className = 'mp-answered-summary';
        ans.textContent = placed.label;
        const actions = document.createElement('div');
        actions.className = 'mp-box-actions';
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'mp-mini-btn';
        clearBtn.textContent = '수정 / 비우기';
        clearBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state = clearMid(state, slotId);
          draftCards[slotId] = [];
          pendingOptions[slotId] = null;
          playSfx('select');
          render();
        });
        actions.appendChild(clearBtn);
        box.append(ans, actions);
      } else if (optsForSlot) {
        const optWrap = document.createElement('div');
        optWrap.className = 'mp-top-options';
        optsForSlot.forEach((opt, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mp-choice-btn';
          btn.textContent = `${['①', '②', '③'][idx] ?? '·'} ${opt.label}`;
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            chooseMidOption(slotId, opt);
          });
          optWrap.appendChild(btn);
        });
        box.appendChild(optWrap);
      }

      midRow.appendChild(box);
    }

    canvasArea.appendChild(midRow);

    // Bottom-left [지난 기억 ▣▣×] filmstrip after any stop
    if (state.lastStop && state.lastReplayShots.length > 0) {
      const strip = document.createElement('button');
      strip.type = 'button';
      strip.className = 'mp-filmstrip';
      strip.title = '멈춘 기억 장면과 단서 카드 대조하기';

      const label = document.createElement('span');
      label.className = 'mp-filmstrip-label';
      label.textContent = '지난 기억';

      const tiles = document.createElement('span');
      tiles.className = 'mp-filmstrip-tiles';
      for (const shot of state.lastReplayShots) {
        const tile = document.createElement('span');
        tile.className = `mp-film-tile${shot.isStop ? ' mp-stop-tile' : ''}`;
        tile.textContent = shot.isStop ? '×' : String(shot.actIndex);
        tiles.appendChild(tile);
      }

      strip.append(label, tiles);
      strip.addEventListener('click', () => {
        compareOpen = true;
        playSfx('paper');
        render();
      });
      canvasArea.appendChild(strip);
    }

    // Bottom Hearthstone-style 5-card hand
    const handDock = document.createElement('div');
    handDock.className = 'mp-hand-dock';

    const handHelp = document.createElement('div');
    handHelp.className = 'mp-hand-help';
    handHelp.textContent =
      '카드를 드래그하거나 클릭해 2층 질문 칸에 넣으세요 · 같은 카드를 여러 칸에 함께 쓸 수 있습니다 · [확대] 또는 더블클릭으로 상세 보기';

    const handRow = document.createElement('div');
    handRow.className = 'mp-hand-row';

    for (const card of CLUE_CARDS) {
      const isSelected = selectedCard === card.id;
      const isHintCard = activeHint?.cards.includes(card.id) ?? false;

      // Determine where this card is currently used
      const usedBadges: string[] = [];
      for (const slotId of MID_SLOT_ORDER) {
        const placed = state.mid[slotId];
        if (placed?.cards.includes(card.id) || draftCards[slotId].includes(card.id)) {
          usedBadges.push(MID_SLOTS[slotId].badge);
        }
      }

      const cardEl = document.createElement('div');
      cardEl.className = `mp-clue-card${isSelected ? ' mp-card-selected' : ''}${isHintCard ? ' mp-card-hint' : ''}`;
      cardEl.draggable = true;

      cardEl.addEventListener('dragstart', (e) => {
        e.dataTransfer?.setData('text/plain', card.id);
        selectedCard = card.id;
      });
      cardEl.addEventListener('dragend', () => {
        selectedCard = null;
        render();
      });
      cardEl.addEventListener('click', (e) => {
        const target = e.target as HTMLElement;
        if (target.closest('.mp-card-zoom-btn')) return;
        selectedCard = selectedCard === card.id ? null : card.id;
        playSfx('select');
        render();
      });
      cardEl.addEventListener('dblclick', () => {
        zoomCardId = card.id;
        playSfx('paper');
        render();
      });

      const topRow = document.createElement('div');
      topRow.className = 'mp-card-top';
      const idSpan = document.createElement('span');
      idSpan.className = 'mp-card-id';
      idSpan.textContent = card.id;

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'mp-card-zoom-btn';
      zoomBtn.textContent = '확대';
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        zoomCardId = card.id;
        playSfx('paper');
        render();
      });
      topRow.append(idSpan, zoomBtn);

      const thumb = document.createElement('canvas');
      thumb.className = 'mp-card-thumb';
      art.drawCard(thumb, card.id, false);

      const title = document.createElement('div');
      title.className = 'mp-card-title';
      title.textContent = card.title;

      const summary = document.createElement('div');
      summary.className = 'mp-card-summary';
      summary.textContent = card.shortSummary;

      cardEl.append(topRow, thumb, title, summary);

      if (usedBadges.length > 0) {
        const usedWrap = document.createElement('div');
        usedWrap.className = 'mp-card-used-tags';
        for (const b of usedBadges) {
          const span = document.createElement('span');
          span.className = 'mp-used-badge';
          span.textContent = b;
          usedWrap.appendChild(span);
        }
        cardEl.appendChild(usedWrap);
      }

      handRow.appendChild(cardEl);
    }

    handDock.append(handHelp, handRow);
    shell.append(canvasArea, handDock);
    root.replaceChildren(topbar, shell);

    if (toastText) {
      renderToastOnly();
    }

    // Card Zoom Modal
    if (zoomCardId) {
      renderZoomModal(zoomCardId);
    }

    // Side-by-side comparison modal ([지난 기억])
    if (compareOpen && state.lastStop) {
      renderCompareModal();
    }

    // Draw SVG connecting lines once layout is painted
    requestAnimationFrame(() => drawBoardLines());
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(() => drawBoardLines());
    resizeObserver.observe(canvasArea);
  }

  function renderZoomModal(cardId: CardId): void {
    const card = CARD_MAP[cardId];
    const overlay = document.createElement('div');
    overlay.className = 'mp-overlay';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        zoomCardId = null;
        render();
      }
    });

    const modal = document.createElement('div');
    modal.className = 'mp-zoom-card';

    const head = document.createElement('div');
    head.className = 'mp-zoom-head';
    head.innerHTML = `
      <div>
        <div class="mp-zoom-source">${card.id} · ${card.sourceLabel}</div>
        <h3 class="mp-zoom-title">${card.title}</h3>
      </div>
      <button type="button" class="mp-btn" data-action="close-zoom" style="color:#1e1b18;background:rgba(255,255,255,0.5);border-color:rgba(30,27,24,0.35);">닫기</button>
    `;
    head.querySelector('[data-action="close-zoom"]')?.addEventListener('click', () => {
      zoomCardId = null;
      render();
    });

    const largeCanvas = document.createElement('canvas');
    largeCanvas.className = 'mp-zoom-canvas';
    art.drawCard(largeCanvas, cardId, true);

    const ul = document.createElement('ul');
    ul.className = 'mp-zoom-bullets';
    for (const line of card.detailBullets) {
      const li = document.createElement('li');
      li.textContent = line;
      ul.appendChild(li);
    }

    modal.append(head, largeCanvas, ul);
    overlay.appendChild(modal);
    root.appendChild(overlay);
  }

  function renderCompareModal(): void {
    const stop = state.lastStop;
    if (!stop) return;

    const overlay = document.createElement('div');
    overlay.className = 'mp-overlay';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        compareOpen = false;
        render();
      }
    });

    const modal = document.createElement('div');
    modal.className = 'mp-compare-modal';

    const head = document.createElement('div');
    head.className = 'mp-box-head';
    head.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;">
        <span class="mp-stage-tag">지난 기억 대조</span>
        <span style="font-size:13px;color:var(--mp-text-dim);">멈춘 장면과 수첩의 단서 카드를 나란히 비교해 보라.</span>
      </div>
      <button type="button" class="mp-btn" data-action="close-compare">닫기</button>
    `;
    head.querySelector('[data-action="close-compare"]')?.addEventListener('click', () => {
      compareOpen = false;
      render();
    });

    const grid = document.createElement('div');
    grid.className = 'mp-compare-grid';

    // Left pane: Stopped replay shot + 윤서하 reaction
    const leftPane = document.createElement('div');
    leftPane.className = 'mp-compare-pane';
    leftPane.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span class="mp-blame-pill">멈춘 장면 · ${stop.actLabel}</span>
      </div>
    `;
    const stopCanvas = document.createElement('canvas');
    stopCanvas.className = 'mp-replay-canvas';
    art.drawReplay(stopCanvas, stop.artKey, true);

    const cap = document.createElement('div');
    cap.className = 'mp-replay-caption';
    cap.style.fontSize = '14px';
    cap.textContent = stop.caption;

    const react = document.createElement('div');
    react.className = 'mp-replay-reaction';
    react.style.fontSize = '14.5px';
    react.textContent = `윤서하: “${stop.reaction}”`;

    leftPane.append(stopCanvas, cap, react);

    // Right pane: Switchable Clue Card details
    const rightPane = document.createElement('div');
    rightPane.className = 'mp-compare-pane';

    const tabs = document.createElement('div');
    tabs.className = 'mp-compare-tabs';
    for (const c of CLUE_CARDS) {
      const t = document.createElement('button');
      t.type = 'button';
      t.className = `mp-compare-tab${compareCardId === c.id ? ' mp-active' : ''}`;
      t.textContent = `${c.id} ${c.title}`;
      t.addEventListener('click', () => {
        compareCardId = c.id;
        playSfx('select');
        render();
      });
      tabs.appendChild(t);
    }

    const activeCard = CARD_MAP[compareCardId];
    const cardCanvas = document.createElement('canvas');
    cardCanvas.className = 'mp-zoom-canvas';
    art.drawCard(cardCanvas, compareCardId, true);

    const cardTitle = document.createElement('div');
    cardTitle.style.fontFamily = 'var(--mp-serif)';
    cardTitle.style.fontSize = '16px';
    cardTitle.style.fontWeight = '700';
    cardTitle.style.color = 'var(--mp-hanji)';
    cardTitle.textContent = `${activeCard.id} · ${activeCard.title}`;

    const bullets = document.createElement('ul');
    bullets.className = 'mp-zoom-bullets';
    bullets.style.color = 'var(--mp-text)';
    bullets.style.fontSize = '13.5px';
    for (const line of activeCard.detailBullets) {
      const li = document.createElement('li');
      li.textContent = line;
      bullets.appendChild(li);
    }

    rightPane.append(tabs, cardCanvas, cardTitle, bullets);
    grid.append(leftPane, rightPane);
    modal.append(head, grid);
    overlay.appendChild(modal);
    root.appendChild(overlay);
  }

  function renderReplay(): void {
    if (!activePlan) return;
    const shot = activePlan.shots[replayShotIdx];
    const isFast = !shot.isStop && replayShotIdx < replayFastSkipCount;

    const overlay = document.createElement('div');
    overlay.className = 'mp-overlay';

    const shell = document.createElement('div');
    shell.className = `mp-replay-shell${shot.isStop ? ' mp-shake' : ''}`;

    // 5-act strip
    const actNames = ['1막 작성', '2막 먹줄', '3막 꾸중', '4막 전달', '5막 홍문관'];
    const strip = document.createElement('div');
    strip.className = 'mp-act-strip';
    actNames.forEach((name, idx) => {
      const actNum = idx + 1;
      const pip = document.createElement('div');
      let cls = 'mp-act-pip';
      if (actNum < shot.actIndex) cls += ' mp-done';
      else if (actNum === shot.actIndex) cls += shot.isStop ? ' mp-stopped' : ' mp-current';
      pip.className = cls;
      pip.textContent = shot.isStop && actNum === shot.actIndex ? `${name} ×` : name;
      strip.appendChild(pip);
    });

    const stageWrap = document.createElement('div');
    stageWrap.className = 'mp-replay-stage';
    const canvas = document.createElement('canvas');
    canvas.className = 'mp-replay-canvas';
    art.drawReplay(canvas, shot.artKey, shot.isStop);
    stageWrap.appendChild(canvas);

    if (isFast) {
      const badge = document.createElement('div');
      badge.className = 'mp-fast-badge';
      badge.textContent = '이전과 같음 · 빠르게 넘김';
      stageWrap.appendChild(badge);
    }

    if (shot.isStop) {
      const stamp = document.createElement('div');
      stamp.className = 'mp-stop-stamp';
      stamp.textContent = '기억 정지 · 모순';
      stageWrap.appendChild(stamp);
    } else {
      stageWrap.addEventListener('click', () => advanceReplayShot());
    }

    const caption = document.createElement('div');
    caption.className = 'mp-replay-caption';
    caption.textContent = `[${shot.label}] ${shot.caption}`;

    shell.append(strip, stageWrap, caption);

    if (shot.isStop && activePlan.stop) {
      const reaction = document.createElement('div');
      reaction.className = 'mp-replay-reaction';
      reaction.textContent = `윤서하: “${activePlan.stop.reaction}”`;
      shell.appendChild(reaction);
    }

    const footer = document.createElement('div');
    footer.className = 'mp-replay-footer';

    if (shot.isStop) {
      footer.innerHTML = `
        <span style="font-size:12.5px;color:var(--mp-text-dim);">기억 공간으로 돌아가 어긋난 칸을 고쳐 보라.</span>
        <button type="button" class="mp-btn mp-btn-primary" data-action="return-board">기억 공간으로 돌아가기</button>
      `;
      footer.querySelector('[data-action="return-board"]')?.addEventListener('click', () => {
        returnFromStoppedReplay();
      });
    } else {
      footer.innerHTML = `
        <span style="font-size:12.5px;color:var(--mp-text-dim);">화면을 클릭하거나 Space/Enter로 바로 넘길 수 있습니다.</span>
        <button type="button" class="mp-btn" data-action="next-shot">
          ${replayShotIdx === activePlan.shots.length - 1 ? '결론 정리 →' : '다음 장면 →'}
        </button>
      `;
      footer.querySelector('[data-action="next-shot"]')?.addEventListener('click', () => {
        advanceReplayShot();
      });
    }

    shell.appendChild(footer);
    overlay.appendChild(shell);
    root.replaceChildren(overlay);
  }

  function renderComplete(): void {
    const stars = computeStars(state);
    const starText =
      stars === 0 ? '' : '★'.repeat(stars) + '☆'.repeat(3 - stars);

    const pathDots = state.history
      .map((entry) => (entry.kind === 'stop' ? `×(${entry.actIndex}막)` : '●(완주)'))
      .join('  →  ');

    const overlay = document.createElement('div');
    overlay.className = 'mp-overlay';

    const card = document.createElement('div');
    card.className = 'mp-complete-card';
    card.innerHTML = `
      <div class="mp-box-head">
        <span class="mp-stage-tag">제1장 · 1차 감식 완료</span>
        ${
          stars > 0
            ? `<div class="mp-stars" aria-label="별 ${stars}개">${starText}</div>`
            : '<div class="mp-stars-none">힌트 사용 · 별 없이 이야기 진행</div>'
        }
      </div>
      <div class="mp-monologue">
        <div style="font-size:13px;color:var(--mp-gold);margin-bottom:6px;">윤서하</div>
        “${COMPLETION_MONOLOGUE}”
      </div>
      <div class="mp-path-box">
        <div>최단 경로: <span class="mp-path-dots">●●●●● (1회 완주)</span></div>
        <div>이번 경로: <span class="mp-path-dots">${pathDots}</span> (모순 정지 ${state.failedReplays}회 · 힌트 ${state.hintsUsed}회)</div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:10px;padding-top:4px;">
        <button type="button" class="mp-btn mp-btn-ghost" data-action="view-board">기억 공간 다시 보기</button>
        <button type="button" class="mp-btn mp-btn-primary" data-action="restart-all">편지 살피기부터 다시 해 보기</button>
      </div>
    `;

    card.querySelector('[data-action="view-board"]')?.addEventListener('click', () => {
      stage = 'board';
      render();
    });
    card.querySelector('[data-action="restart-all"]')?.addEventListener('click', () => {
      resetAll(true);
    });

    overlay.appendChild(card);
    root.replaceChildren(overlay);
  }

  function render(): void {
    if (stage === 'observation') {
      renderObservation();
    } else if (stage === 'board') {
      renderBoard();
    } else if (stage === 'replay') {
      renderReplay();
    } else {
      renderComplete();
    }
  }

  function onKeyDown(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      if (zoomCardId) {
        zoomCardId = null;
        render();
      } else if (compareOpen) {
        compareOpen = false;
        render();
      } else if (selectedCard) {
        selectedCard = null;
        render();
      }
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      if (stage === 'observation') {
        e.preventDefault();
        playSfx('paper');
        if (obsIndex === OBSERVATION_STEPS.length - 1) {
          stage = 'board';
        } else {
          obsIndex += 1;
        }
        render();
      } else if (stage === 'replay') {
        e.preventDefault();
        if (replayStopped) {
          returnFromStoppedReplay();
        } else {
          advanceReplayShot();
        }
      }
    }
  }

  window.addEventListener('keydown', onKeyDown);
  render();

  return () => {
    clearReplayTimer();
    clearToast();
    resizeObserver?.disconnect();
    window.removeEventListener('keydown', onKeyDown);
    root.remove();
  };
}
