import { markDev } from './sentinel';
markDev();
import { FACTS, MID_SLOTS, type FactId, type MidSlotId, type Option, type MidNode, type TopNode } from './memorySpike/content';
import {
  HINTS_PER_TURN,
  buildReplay,
  clearMid,
  emptyState,
  isComplete,
  heldShots,
  nextHint,
  placeMid,
  placeTop,
  scoreTurn,
  stopHint,
  topQuestion,
  tryBundle,
  type PyramidState,
  type Replay,
  type Step,
  type Stop,
} from './memorySpike/rules';
import { INK, PAPER, SCENE_H, SCENE_W, drawFact, drawScene, sfx } from './memorySpike/art';

/**
 * SPIKE (throwaway) `?lab=memory`: 기억 공간에서 단서를 묶어 피라미드를 쌓고 → 기억을 재생하고 →
 * 단서와 어긋나는 장면에서 멈추면 → 표시된 칸을 고쳐 다시 쌓는다 → 별점.
 * Spec: docs/superpowers/specs/2026-11-28-memory-pyramid-design.md
 */

const W = SCENE_W;
const H = SCENE_H;
const RED = '#c0503e';
const GOLD = '#d9b25a';

const CSS = `
.mem{position:fixed;inset:0;background:#0d0b09;color:${PAPER};font-family:'Noto Serif KR','AppleMyungjo',serif;overflow-y:auto;user-select:none;display:flex;flex-direction:column}
.mem button{font:inherit;color:inherit;background:none;border:1px solid #5a5246;padding:.35em .8em;cursor:pointer}
.mem button:hover:not(:disabled){border-color:${PAPER};background:#ffffff10}
.mem button:disabled{opacity:.35;cursor:default}
.mem-top{display:flex;gap:1.4rem;align-items:center;padding:.8rem 1.2rem;font-size:.85rem;color:#b9b09f}
.mem-top .sp{flex:1}
.mem-top .go{font-size:1rem;padding:.45em 1.2em;border-color:${PAPER}}
.mem-top .go:not(:disabled){animation:pulse 1.6s ease-in-out infinite}
@keyframes pulse{50%{box-shadow:0 0 18px #e9e1cf55}}
.mem-main{flex:1 0 auto;display:flex}
.mem-pyr{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.1rem;padding:.6rem 1rem}
.mem-row{display:flex;gap:1.2rem;justify-content:center;flex-wrap:wrap}
.slot{width:14rem;min-height:6rem;border:1px dashed #5a5246;padding:.6rem .7rem;box-sizing:border-box;background:#14110d;position:relative;transition:border-color .2s, box-shadow .2s}
.slot.top{width:22rem}
.slot .q{font-size:.85rem;color:#e6dcc8;margin-bottom:.5rem}
.slot .drops{display:flex;gap:.4rem}
.slot .drop{flex:1;height:2.6rem;border:1px solid #3d362d;display:flex;align-items:center;justify-content:center;font-size:.75rem;color:#6b6253;cursor:pointer}
.slot .drop.over,.slot.armed .drop:empty{border-color:${PAPER}}
.slot .drop.full{color:${PAPER};border-color:#8d8474;background:#211d17}
.slot .opts{display:flex;flex-direction:column;gap:.3rem;margin-top:.5rem}
.slot .opts button{font-size:.82rem;text-align:left}
.slot .done{font-size:.9rem;padding:.5rem .6rem;background:${PAPER};color:${INK};display:flex;justify-content:space-between;align-items:center;gap:.5rem}
.slot .done button{border-color:${INK};color:${INK};font-size:.7rem;padding:.1em .45em}
.slot .wait{font-size:.78rem;color:#6b6253}
.slot.marked{border:2px solid ${RED};box-shadow:0 0 22px #c0503e55}
.slot.hint{box-shadow:0 0 0 2px ${GOLD},0 0 22px #d9b25a55}
.slot.flash{animation:flash .5s}
@keyframes flash{0%{background:#3a2a20}100%{background:#14110d}}
.mem-say{min-height:1.5em;font-size:.95rem;color:#e6dcc8;text-align:center}
.mem-say b{color:#b9b09f;font-weight:400;margin-right:.5em}
.mem-side{width:11rem;padding:.4rem 1rem;border-left:1px solid #2c2720;overflow:auto}
.mem-side h4{font-size:.8rem;font-weight:400;color:#8d8474;margin:.4rem 0}
.mem-side .run{display:flex;flex-wrap:wrap;gap:.25rem;margin-bottom:.8rem}
.mem-side .run canvas{width:4.2rem;aspect-ratio:16/9;border:1px solid #3d362d;cursor:pointer}
.mem-side .run canvas.broken{border:2px solid ${RED}}
.mem-cards{flex-shrink:0;display:flex;gap:.6rem;justify-content:center;padding:.8rem 1rem 1.1rem;border-top:1px solid #2c2720;flex-wrap:wrap}
.card{width:8.2rem;border:1px solid #5a5246;background:#17140f;cursor:grab;transition:transform .15s, border-color .15s, box-shadow .2s}
.card:hover{transform:translateY(-3px);border-color:${PAPER}}
.card canvas{width:100%;aspect-ratio:200/120;display:block}
.card .t{font-size:.78rem;padding:.3rem .45rem 0;font-weight:700}
.card .l{font-size:.72rem;padding:.1rem .45rem .4rem;color:#cfc6b4;line-height:1.35}
.card.sel{border-color:${PAPER};box-shadow:0 0 0 2px #e9e1cf88}
.card.hint{box-shadow:0 0 0 2px ${GOLD},0 0 22px #d9b25a66}
.shake{animation:shake .35s}
@keyframes shake{0%,100%{transform:translateX(0)}25%{transform:translateX(-7px)}50%{transform:translateX(6px)}75%{transform:translateX(-3px)}}
.mem-film{position:fixed;inset:0;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;z-index:5}
.mem-film canvas{width:min(92vw,calc(80vh*16/9));aspect-ratio:16/9;display:block}
.mem-cap{position:absolute;left:0;right:0;bottom:12vh;text-align:center;font-size:1.15rem;min-height:1.6em;text-shadow:0 0 8px #000}
.mem-cap.react{color:#f0d9a0}
.mem-skip{position:absolute;right:1.2rem;top:1rem;font-size:.75rem;color:#6b6253}
.mem-view{position:fixed;inset:0;background:#0d0b09f4;z-index:6;display:flex;gap:1.2rem;align-items:center;justify-content:center;padding:1rem}
.mem-view canvas.big{width:min(60vw,calc(70vh*16/9));aspect-ratio:16/9}
.mem-view .col{display:flex;flex-direction:column;gap:.5rem;max-height:90vh;overflow:auto}
.mem-view .col .card{width:8rem;cursor:default}
.mem-view .cap{text-align:center;margin-top:.5rem;color:#f0d9a0;min-height:1.4em}
.mem-res{position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1.1rem;background:#0d0b09;z-index:8}
.mem-res .stars{font-size:3rem;letter-spacing:.3em}
.mem-res .path{display:grid;grid-template-columns:auto 1fr;gap:.6rem 1rem;align-items:center;font-size:.85rem;color:#b9b09f}
.mem-res .dots{display:flex;align-items:center}
.mem-res .dot{width:1.6rem;height:1.6rem;border-radius:50%;border:1px solid ${PAPER};display:flex;align-items:center;justify-content:center;font-size:.7rem}
.mem-res .dot.bad{border-color:${RED};color:#e07a68}
.mem-res .dot.hint{border-color:${GOLD};color:${GOLD}}
.mem-res .seg{width:1.2rem;height:1px;background:#6b6253}
`;

type Phase = 'build' | 'replay' | 'done';

const factById = (id: FactId) => FACTS.find((f) => f.id === id)!;

function factCanvas(id: FactId): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 200;
  cv.height = 120;
  drawFact(cv.getContext('2d')!, id, 200, 120);
  return cv;
}

function sceneCanvas(art: Replay['shots'][number]['art']): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  drawScene(cv.getContext('2d')!, art);
  return cv;
}

function cardEl(id: FactId): HTMLElement {
  const f = factById(id);
  const el = document.createElement('div');
  el.className = 'card';
  el.dataset.fact = id;
  el.append(factCanvas(id));
  el.insertAdjacentHTML('beforeend', `<div class="t">${f.title}</div><div class="l">${f.line}</div>`);
  return el;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runMemoryLab(app: HTMLElement): Promise<void> {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
  document.body.style.margin = '0';
  const root = document.createElement('div');
  root.className = 'mem';
  app.append(root);

  let state: PyramidState = emptyState();
  const steps: Step[] = [];
  let hintsLeft = HINTS_PER_TURN;
  let phase: Phase = 'build';
  /** Cards dropped into a slot that has not been answered yet. */
  const pending: Partial<Record<MidSlotId, FactId[]>> = {};
  const pendingOpts: Partial<Record<MidSlotId, readonly Option<MidNode>[]>> = {};
  let selCard: FactId | null = null;
  let say = '';
  /** The last stop: its slot stays marked until that slot changes. */
  let mark: Stop | null = null;
  let stopHintLevel = 0;
  let hintCard: FactId | null = null;
  let hintSlot: MidSlotId | 'top' | null = null;
  const runs: Replay[] = [];

  const speak = (line: string) => {
    say = line;
  };

  const touch = (slot: MidSlotId | 'top') => {
    if (mark && mark.slot === slot) mark = null;
    if (mark && mark.slot === 'top' && slot !== 'top') mark = null; // a lower change clears the top too
    hintCard = null;
    hintSlot = null;
  };

  function drop(slot: MidSlotId, id: FactId): void {
    if (state.mid[slot]) return;
    const cards = (pending[slot] ??= []);
    if (cards.length >= 2) return;
    sfx.pick();
    cards.push(id);
    selCard = null;
    if (cards.length < 2) return render();
    const r = tryBundle(slot, cards);
    if (r.kind === 'options') {
      pendingOpts[slot] = r.options;
      say = '';
      return render();
    }
    speak(r.line);
    delete pending[slot];
    render();
    shake(`[data-slot="${slot}"]`);
  }

  function choose(slot: MidSlotId, o: Option<MidNode>): void {
    const cards = pending[slot]!;
    delete pending[slot];
    delete pendingOpts[slot];
    if (o.node === null) {
      speak(o.line);
      render();
      shake(`[data-slot="${slot}"]`);
      return;
    }
    sfx.pick();
    const hadTop = state.top !== null;
    state = placeMid(state, slot, cards, o.node);
    touch(slot);
    say = '';
    render();
    if (hadTop) flash('top');
  }

  function clear(slot: MidSlotId): void {
    const hadTop = state.top !== null;
    state = clearMid(state, slot);
    touch(slot);
    render();
    flash(slot);
    if (hadTop) flash('top');
  }

  function chooseTop(node: TopNode): void {
    sfx.pick();
    state = placeTop(state, node);
    touch('top');
    render();
  }

  function useHint(): void {
    if (hintsLeft <= 0) return;
    if (mark) {
      if (stopHintLevel >= 2) return;
      stopHintLevel++;
      const h = stopHint(mark, stopHintLevel as 1 | 2);
      hintCard = 'clue' in h ? h.clue : null;
      hintSlot = 'slot' in h ? h.slot : null;
    } else {
      const h = nextHint(state, pending);
      if (!h) return;
      hintCard = 'card' in h ? h.card : null;
      hintSlot = 'slot' in h ? h.slot : null;
    }
    hintsLeft--;
    steps.push({ t: 'hint' });
    render();
  }

  function shake(sel: string): void {
    const el = root.querySelector<HTMLElement>(sel);
    if (!el) return;
    sfx.wrong();
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }
  function flash(slot: string): void {
    const el = root.querySelector<HTMLElement>(`[data-slot="${slot}"]`);
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  /* ---------- the memory space ---------- */
  function slotHtml(slot: (typeof MID_SLOTS)[number]): string {
    const placed = state.mid[slot.id];
    const cls = ['slot', mark?.slot === slot.id ? 'marked' : '', hintSlot === slot.id ? 'hint' : '', selCard && !placed ? 'armed' : ''].join(' ');
    if (placed) {
      const r = tryBundle(slot.id, placed.cards);
      const text = r.kind === 'options' ? (r.options.find((o) => o.node === placed.node)?.text ?? '') : '';
      return `<div class="${cls}" data-slot="${slot.id}"><div class="q">${slot.question}</div>
        <div class="done"><span>${text}</span><button data-clear="${slot.id}" title="비우기">X</button></div></div>`;
    }
    const cards = pending[slot.id] ?? [];
    const opts = pendingOpts[slot.id];
    return `<div class="${cls}" data-slot="${slot.id}"><div class="q">${slot.question}</div>
      <div class="drops">${[0, 1]
        .map((i) => (cards[i] ? `<div class="drop full" data-drop="${slot.id}">${factById(cards[i]).title}</div>` : `<div class="drop" data-drop="${slot.id}"></div>`))
        .join('')}</div>
      ${opts ? `<div class="opts">${opts.map((o, i) => `<button data-opt="${slot.id}:${i}">${o.text}</button>`).join('')}<button data-cancel="${slot.id}" style="opacity:.6">다시 고르기</button></div>` : ''}
    </div>`;
  }

  function topHtml(): string {
    const q = topQuestion(state);
    const cls = ['slot top', mark?.slot === 'top' ? 'marked' : '', hintSlot === 'top' ? 'hint' : ''].join(' ');
    if (!q) return `<div class="${cls}" data-slot="top"><div class="wait">아래 세 칸을 채우면 열린다.</div></div>`;
    if (state.top) {
      const text = q.options.find((o) => o.node === state.top!.node)!.text;
      return `<div class="${cls}" data-slot="top"><div class="q">${q.question}</div>
        <div class="done"><span>${text}</span><button data-cleartop title="다시 고르기">X</button></div></div>`;
    }
    return `<div class="${cls}" data-slot="top"><div class="q">${q.question}</div>
      <div class="opts">${q.options.map((o, i) => `<button data-topopt="${i}">${o.text}</button>`).join('')}</div></div>`;
  }

  function render(): void {
    phase = 'build';
    const dots = steps.map((s) => (s.t === 'hint' ? '?' : s.ok ? '▶' : 'X')).join(' ');
    root.innerHTML = `
      <div class="mem-top"><span>기억 공간 · 편지 한 장</span>
        <span>힌트 <button class="hb" ${hintsLeft <= 0 ? 'disabled' : ''}>${'●'.repeat(hintsLeft)}${'○'.repeat(HINTS_PER_TURN - hintsLeft)}</button></span>
        <span>걸어온 길 ${dots || '—'}</span><span class="sp"></span>
        <button class="go" ${isComplete(state) ? '' : 'disabled'}>▶ 기억을 재생한다</button></div>
      <div class="mem-main">
        <div class="mem-pyr">
          <div class="mem-row">${topHtml()}</div>
          <div class="mem-row">${MID_SLOTS.map(slotHtml).join('')}</div>
          <div class="mem-say">${say ? `<b>윤서하</b>${say}` : ''}</div>
        </div>
        <div class="mem-side"><h4>지난 기억</h4><div class="runs"></div></div>
      </div>
      <div class="mem-cards"></div>`;

    const cardsBox = root.querySelector<HTMLElement>('.mem-cards')!;
    for (const f of FACTS) {
      const el = cardEl(f.id);
      el.draggable = true;
      if (selCard === f.id) el.classList.add('sel');
      if (hintCard === f.id) el.classList.add('hint');
      el.addEventListener('dragstart', (e) => e.dataTransfer?.setData('text/plain', f.id));
      el.addEventListener('click', () => {
        sfx.pick();
        selCard = selCard === f.id ? null : f.id;
        render();
      });
      cardsBox.append(el);
    }

    const runsBox = root.querySelector<HTMLElement>('.runs')!;
    runs.forEach((run, ri) => {
      const row = document.createElement('div');
      row.className = 'run';
      run.shots.slice(0, run.stop ? run.stop.at + 1 : run.shots.length).forEach((shot, i) => {
        const cv = sceneCanvas(shot.art);
        if (run.stop && i === run.stop.at) cv.classList.add('broken');
        cv.title = `${ri + 1}번째 재생 · ${i + 1}`;
        cv.addEventListener('click', () => view(run, i));
        row.append(cv);
      });
      runsBox.prepend(row);
    });
    if (!runs.length) runsBox.innerHTML = '<div style="font-size:.75rem;color:#6b6253">아직 없다.</div>';

    root.querySelectorAll<HTMLElement>('[data-drop]').forEach((d) => {
      const slot = d.dataset.drop as MidSlotId;
      d.addEventListener('click', () => selCard && drop(slot, selCard));
      d.addEventListener('dragover', (e) => {
        e.preventDefault();
        d.classList.add('over');
      });
      d.addEventListener('dragleave', () => d.classList.remove('over'));
      d.addEventListener('drop', (e) => {
        e.preventDefault();
        const id = e.dataTransfer?.getData('text/plain') as FactId | undefined;
        if (id && FACTS.some((f) => f.id === id)) drop(slot, id);
      });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((b) =>
      b.addEventListener('click', () => {
        const [slot, i] = b.dataset.opt!.split(':') as [MidSlotId, string];
        choose(slot, pendingOpts[slot]![Number(i)]);
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-cancel]').forEach((b) =>
      b.addEventListener('click', () => {
        const slot = b.dataset.cancel as MidSlotId;
        delete pending[slot];
        delete pendingOpts[slot];
        render();
      }),
    );
    root.querySelectorAll<HTMLButtonElement>('[data-clear]').forEach((b) => b.addEventListener('click', () => clear(b.dataset.clear as MidSlotId)));
    root.querySelector<HTMLButtonElement>('[data-cleartop]')?.addEventListener('click', () => {
      state = { ...state, top: null };
      touch('top');
      render();
    });
    root.querySelectorAll<HTMLButtonElement>('[data-topopt]').forEach((b) =>
      b.addEventListener('click', () => chooseTop(topQuestion(state)!.options[Number(b.dataset.topopt)].node as TopNode)),
    );
    root.querySelector<HTMLButtonElement>('.hb')?.addEventListener('click', useHint);
    root.querySelector<HTMLButtonElement>('.go')?.addEventListener('click', () => void play());
  }

  /** A past memory, large, next to the marked slot's question and every clue card. */
  function view(run: Replay, i: number): void {
    const shot = run.shots[i];
    const box = document.createElement('div');
    box.className = 'mem-view';
    const left = document.createElement('div');
    const big = sceneCanvas(shot.art);
    big.className = 'big';
    left.append(big);
    const cap = run.stop && i === run.stop.at ? run.stop.reaction : (shot.caption ?? '');
    left.insertAdjacentHTML('beforeend', `<div class="cap">${cap}</div>`);
    const col = document.createElement('div');
    col.className = 'col';
    for (const f of FACTS) {
      const el = cardEl(f.id);
      if (hintCard === f.id) el.classList.add('hint');
      col.append(el);
    }
    const close = document.createElement('button');
    close.textContent = '닫기';
    close.addEventListener('click', () => box.remove());
    col.prepend(close);
    box.append(left, col);
    box.addEventListener('click', (e) => e.target === box && box.remove());
    root.append(box);
  }

  /* ---------- replay ---------- */
  async function play(): Promise<void> {
    if (!isComplete(state)) return;
    phase = 'replay';
    const rep = buildReplay(state);
    const film = document.createElement('div');
    film.className = 'mem-film';
    film.innerHTML = `<canvas width="${W}" height="${H}"></canvas><div class="mem-cap"></div><div class="mem-skip">클릭하면 빨리 넘긴다</div>`;
    root.append(film);
    const cv = film.querySelector('canvas')!;
    const c = cv.getContext('2d')!;
    const capEl = film.querySelector<HTMLElement>('.mem-cap')!;
    // Unchanged shots before the last stop play fast; a click skips the rest of the current wait.
    const held = heldShots(runs[runs.length - 1] ?? null, rep);
    let userFast = false;
    let fast = false;
    let wake: (() => void) | null = null;
    film.addEventListener('click', () => {
      userFast = true;
      wake?.();
    });
    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const t = setTimeout(done, fast || userFast ? Math.min(ms, 80) : ms);
        function done() {
          clearTimeout(t);
          wake = null;
          resolve();
        }
        wake = done;
      });

    const last = rep.stop ? rep.stop.at : rep.shots.length - 1;
    for (let i = 0; i <= last; i++) {
      const shot = rep.shots[i];
      fast = i < held;
      drawScene(c, shot.art);
      capEl.className = 'mem-cap';
      capEl.textContent = shot.caption ?? '';
      if (rep.stop && i === rep.stop.at) {
        userFast = false; // the broken picture always gets its full beat
        fast = false;
        await wait(1400);
        capEl.className = 'mem-cap react';
        capEl.textContent = '';
        for (const ch of `윤서하: ${rep.stop.reaction}`) {
          capEl.textContent += ch;
          if (ch !== ' ') sfx.tick();
          await sleep(45);
        }
        await sleep(700);
        await glitch(c, cv, capEl);
        steps.push({ t: 'replay', ok: false });
        runs.push(rep);
        mark = rep.stop;
        stopHintLevel = 0;
        hintCard = null;
        hintSlot = null;
        say = '';
        film.remove();
        render();
        return;
      }
      await wait(shot.caption ? 2200 : 1500);
    }
    steps.push({ t: 'replay', ok: true });
    runs.push(rep);
    sfx.ok();
    await sleep(1200);
    film.remove();
    done();
  }

  async function glitch(c: CanvasRenderingContext2D, cv: HTMLCanvasElement, capEl: HTMLElement): Promise<void> {
    sfx.glitch();
    const snap = c.getImageData(0, 0, W, H);
    const text = capEl.textContent ?? '';
    const junk = '#%&@*=+/<>';
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      const frame = (t: number) => {
        const k = (t - t0) / 1000;
        c.putImageData(snap, 0, 0);
        for (let n = 0; n < 14; n++) {
          const y = (Math.random() * H) | 0;
          const h = 4 + ((Math.random() * 40) | 0);
          const dx = ((Math.random() - 0.5) * 120 * Math.min(1, k * 2)) | 0;
          c.putImageData(snap, dx, 0, 0, y, W, h);
        }
        c.fillStyle = Math.random() < 0.5 ? PAPER : '#000';
        for (let n = 0; n < 10 + k * 40; n++) c.fillRect(Math.random() * W, Math.random() * H, Math.random() * 90, 3 + Math.random() * 8);
        if (Math.random() < 0.25) {
          c.globalCompositeOperation = 'difference';
          c.fillStyle = PAPER;
          c.fillRect(0, Math.random() * H, W, 30 + Math.random() * 80);
          c.globalCompositeOperation = 'source-over';
        }
        capEl.textContent = [...text].map((ch) => (Math.random() < k * 0.7 ? junk[(Math.random() * junk.length) | 0] : ch)).join('');
        cv.style.transform = `translate(${(Math.random() - 0.5) * 10}px, ${(Math.random() - 0.5) * 6}px)`;
        if (k < 1.1) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    cv.style.transform = '';
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    capEl.className = 'mem-cap';
    capEl.textContent = '— 기억이 끊겼다 —';
    await sleep(1000);
  }

  /* ---------- result ---------- */
  function done(): void {
    phase = 'done';
    const { stars, detours, hinted } = scoreTurn(steps);
    const dot = (s: Step) =>
      s.t === 'hint' ? '<div class="dot hint">?</div>' : `<div class="dot ${s.ok ? '' : 'bad'}">${s.ok ? '▶' : 'X'}</div>`;
    const line = (ss: readonly Step[]) => ss.map(dot).join('<div class="seg"></div>');
    const res = document.createElement('div');
    res.className = 'mem-res';
    res.innerHTML = `<div style="color:#b9b09f">그날의 기억이 맞춰졌다.</div>
      <div class="stars">${hinted ? '<span style="font-size:1.1rem;letter-spacing:0">힌트를 써서 별은 없다</span>' : '★'.repeat(stars) + `<span style="color:#3d362d">${'★'.repeat(3 - stars)}</span>`}</div>
      <div class="path"><span>가장 짧은 길</span><div class="dots">${line([{ t: 'replay', ok: true }])}</div>
        <span>내가 걸은 길</span><div class="dots">${line(steps)}</div></div>
      <div style="font-size:.85rem;color:#cfc6b4">틀린 재생 ${detours}번 · ▶ 재생 · X 멈춤 · ? 힌트</div>
      <button data-again>다시 하기</button>`;
    res.querySelector('[data-again]')!.addEventListener('click', () => location.reload());
    root.append(res);
  }

  render();
  (window as unknown as { __mem: unknown }).__mem = {
    get state() {
      return state;
    },
    steps,
    phase: () => phase,
    lastReplay: () => runs[runs.length - 1] ?? null,
  };
}
