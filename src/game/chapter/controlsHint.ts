import type { Ch1Phase } from './ch1';

/** The one line of controls at the bottom of the present layer. */
export const CONTROLS_HINT_TEXT = 'WASD 걷기 · 마우스/화살표 보기 · 클릭 조사 · N 수첩(원본을 덮은 뒤)';

/** shown: full; faded: dimmer (the player has sat once and knows it); hidden: gone. */
export type ControlsHintState = 'shown' | 'faded' | 'hidden';

export interface ControlsHintInput {
  phase: Ch1Phase;
  /** Walking (not seated). */
  walking: boolean;
  /** The player has sat down at least once. */
  seatedOnce: boolean;
  momentOpen: boolean;
  notebookOpen: boolean;
  /** The chapter stopped (a fatal or story error). */
  halted: boolean;
}

/**
 * Where the controls line shows: only while walking in the present layer (the yard, the walk to
 * the gate), never with the dialogue box (seated phases share the bottom of the screen), the
 * letter, the notebook, a moment, the end or a failure. Full until the player first sits; after
 * that only faded.
 */
export function controlsHintState(s: ControlsHintInput): ControlsHintState {
  if (s.halted || !s.walking || s.momentOpen || s.notebookOpen) return 'hidden';
  if (s.phase !== 'arrive' && s.phase !== 'leaving') return 'hidden';
  return s.seatedOnce ? 'faded' : 'shown';
}

/** What the chapter drives (the DOM line, or a stand-in). */
export interface ControlsHintSink {
  set(state: ControlsHintState): void;
}

/** The DOM line: tiny, one-bit (paper on ink), bottom centre, never takes the pointer. */
export class ControlsHint implements ControlsHintSink {
  private readonly el: HTMLDivElement;

  constructor(host: HTMLElement) {
    this.el = host.ownerDocument.createElement('div');
    this.el.className = 'controls-hint';
    this.el.textContent = CONTROLS_HINT_TEXT;
    host.append(this.el);
    this.set('hidden');
  }

  set(state: ControlsHintState): void {
    this.el.dataset.state = state;
    this.el.setAttribute('aria-hidden', String(state === 'hidden'));
  }

  dispose(): void {
    this.el.remove();
  }
}
