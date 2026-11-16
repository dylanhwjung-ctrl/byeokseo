import type { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import type { StoryRuntime } from '../story/runtime';
import { ChoiceList } from './choices';
import { parseInline } from './inline';
import './styles.css';

export type UIOptions = {
  /** Characters per second. 0 = instant. Default 40 (instant under prefers-reduced-motion). */
  typeSpeed?: number;
  /** Show system lines. Default: `?debug=1` in the URL. */
  debug?: boolean;
};

const DEFAULT_CPS = 40;

/** What the dialogue drives: the story runtime, or a gate in front of it (the chapter flow). */
export type StoryPort = Pick<StoryRuntime, 'advance' | 'choose'>;

export interface MountedUI {
  /** The player's "next": finishes a typing line, else advances the story (as a click on the box). */
  advance(): void;
  /** True while a shown line waits for the player's "next" (not during choices, the end or when hidden). */
  readonly waiting: boolean;
  /** True while choices are shown (and not hidden). */
  readonly choosing: boolean;
  /**
   * Hides the box and choices and ignores input (e.g. while another screen is open, or the player
   * walks). The next line or choices from the story show them again.
   */
  setHidden(hidden: boolean): void;
  /** Whether `setHidden(true)` is in force (a new line shows the box again and clears it). */
  readonly hidden: boolean;
  /** Removes the document key listener, the box click listener and the bus subscription. */
  dispose(): void;
}

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON']);

/**
 * Keys pressed in a form control / button / editable text belong to that element, not to the story.
 * Except Space / Enter on an element inside `[data-story-keys]` (a persistent button such as the
 * closed 수첩 tab): those are the story's "next", so a button left focused cannot trap the player.
 */
function isOwnedByControl(target: EventTarget | null, key = ''): boolean {
  if (!target || typeof (target as Element).tagName !== 'string') return false;
  const el = target as HTMLElement;
  if ((key === ' ' || key === 'Enter') && el.closest?.('[data-story-keys]')) return false;
  if (TYPING_TAGS.has(el.tagName)) return true;
  if (el.isContentEditable) return true;
  // jsdom has no isContentEditable: fall back to the attribute on the element or an ancestor
  const ce = el.closest?.('[contenteditable]');
  return !!ce && ce.getAttribute('contenteditable') !== 'false';
}

function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function mountUI(
  root: HTMLElement,
  runtime: StoryPort,
  bus: EventBus<StoryEvent>,
  options: UIOptions = {},
): MountedUI {
  const debug = options.debug ?? new URLSearchParams(location.search).get('debug') === '1';
  const cps = options.typeSpeed ?? (prefersReducedMotion() ? 0 : DEFAULT_CPS);

  const stage = document.createElement('div');
  stage.id = 'stage';
  const ui = document.createElement('div');
  ui.id = 'ui';

  const choices = new ChoiceList((index) => {
    runtime.choose(index);
    runtime.advance();
  });

  const box = document.createElement('div');
  box.className = 'dialogue-box';
  box.hidden = true;
  const plate = document.createElement('div');
  plate.className = 'name-plate';
  plate.hidden = true;
  const textEl = document.createElement('p');
  textEl.className = 'dialogue-text';
  box.append(plate, textEl);

  const endEl = document.createElement('div');
  endEl.className = 'end-notice';
  endEl.textContent = '— 끝 —';
  endEl.hidden = true;

  const wrap = document.createElement('div');
  wrap.className = 'dialogue-wrap';
  wrap.append(choices.el, box);
  ui.append(wrap, endEl);
  root.append(stage, ui);

  type Mode = 'idle' | 'typing' | 'choices' | 'ended';
  let mode: Mode = 'idle';
  let segments = parseInline('');
  let total = 0;
  let shown = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let suppressed = false;
  let hasLine = false;

  function stopTimer(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }

  function paint(): void {
    const frag = document.createDocumentFragment();
    let left = shown;
    for (const seg of segments) {
      if (left <= 0) break;
      const part = seg.text.slice(0, left);
      left -= part.length;
      if (seg.bold) {
        const strong = document.createElement('strong');
        strong.textContent = part;
        frag.append(strong);
      } else {
        frag.append(document.createTextNode(part));
      }
    }
    textEl.replaceChildren(frag);
  }

  function finishTyping(): void {
    stopTimer();
    shown = total;
    paint();
    mode = 'idle';
  }

  function showLine(speaker: string | null, text: string, system: boolean): void {
    choices.hide();
    endEl.hidden = true; // a jump (debug) can restart the story after the end
    stopTimer();
    suppressed = false;
    hasLine = true;
    box.hidden = false;
    box.classList.toggle('system', system);
    if (system) {
      plate.hidden = true;
      segments = [{ text: `[시스템] ${text}`, bold: false }];
    } else {
      plate.hidden = speaker === null;
      plate.textContent = speaker ?? '';
      segments = parseInline(text);
    }
    total = segments.reduce((n, s) => n + s.text.length, 0);
    shown = 0;
    if (cps <= 0) {
      finishTyping();
      return;
    }
    mode = 'typing';
    paint();
    timer = setInterval(() => {
      shown += 1;
      paint();
      if (shown >= total) finishTyping();
    }, 1000 / cps);
  }

  const off = bus.on((e) => {
    if (e.type === 'line') {
      if (e.system && !debug) {
        runtime.advance(); // invisible line: skip so the player never clicks on nothing
        return;
      }
      showLine(e.speaker, e.text, e.system);
    } else if (e.type === 'choices') {
      stopTimer();
      shown = total;
      paint();
      mode = 'choices';
      suppressed = false;
      box.hidden = !hasLine;
      endEl.hidden = true;
      choices.show(e.options);
    } else if (e.type === 'end') {
      stopTimer();
      mode = 'ended';
      choices.hide();
      endEl.hidden = false;
    }
  });

  function onAdvanceInput(): void {
    if (suppressed) return;
    if (mode === 'typing') finishTyping();
    else if (mode === 'idle') runtime.advance();
  }

  box.addEventListener('click', onAdvanceInput);

  function onKeyDown(ev: KeyboardEvent): void {
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    // A focused choice button (after Tab or a click) must not swallow the number keys.
    const onChoice = ev.target instanceof Element && ev.target.closest('.choice') !== null;
    if (isOwnedByControl(ev.target, ev.key) && !(onChoice && mode === 'choices' && /^[1-9]$/.test(ev.key))) return;
    if (suppressed) return;
    if (mode === 'choices') {
      if (/^[1-9]$/.test(ev.key)) {
        ev.preventDefault();
        choices.pick(Number(ev.key) - 1);
      }
      return;
    }
    if (ev.key === ' ' || ev.key === 'Enter') {
      if (mode === 'ended') return;
      ev.preventDefault();
      onAdvanceInput();
    }
  }

  document.addEventListener('keydown', onKeyDown);

  return {
    advance: onAdvanceInput,
    get waiting() {
      return !suppressed && !box.hidden && (mode === 'idle' || mode === 'typing');
    },
    get choosing() {
      return !suppressed && mode === 'choices';
    },
    get hidden() {
      return suppressed;
    },
    setHidden(hidden: boolean) {
      suppressed = hidden;
      box.hidden = hidden || !hasLine;
      if (hidden) choices.el.hidden = true;
      else if (mode === 'choices') choices.el.hidden = false;
    },
    dispose() {
      document.removeEventListener('keydown', onKeyDown);
      box.removeEventListener('click', onAdvanceInput);
      off();
      stopTimer();
    },
  };
}
