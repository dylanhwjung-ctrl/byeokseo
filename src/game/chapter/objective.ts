import type { Ch1Phase } from './ch1';
import { CH1_TEXT } from './ch1Text';

export interface ObjectiveInput {
  phase: Ch1Phase;
  momentOpen: boolean;
  halted: boolean;
  /** Nothing found and nothing answered yet (the first hint shows while inspecting). */
  fresh: boolean;
}

export interface Objective {
  text: string;
  /** A second, smaller line: the first hint (how to look, never what to look at). */
  hint: string | null;
}

/**
 * The 지금 할 일 line: in the yard (sit), while inspecting (fill the blanks, with the first hint
 * until something is found or answered), walking out (the gate). Nothing during the dialogue,
 * inside a moment, at the end or after a failure.
 */
export function objectiveFor(s: ObjectiveInput): Objective | null {
  if (s.halted || s.momentOpen) return null;
  switch (s.phase) {
    case 'arrive':
      return { text: CH1_TEXT.objective.sit, hint: null };
    case 'inspecting':
      return { text: CH1_TEXT.objective.inspect, hint: s.fresh ? CH1_TEXT.firstHint : null };
    case 'leaving':
      return { text: CH1_TEXT.objective.leave, hint: null };
    default:
      return null;
  }
}

export interface ObjectiveSink {
  set(o: Objective | null): void;
}

/** The DOM line: top left, small paper text on ink, never takes the pointer. */
export class ObjectiveLine implements ObjectiveSink {
  private readonly el: HTMLDivElement;
  private readonly text: HTMLParagraphElement;
  private readonly hint: HTMLParagraphElement;

  constructor(host: HTMLElement) {
    const doc = host.ownerDocument;
    this.el = doc.createElement('div');
    this.el.className = 'objective';
    this.text = doc.createElement('p');
    this.text.className = 'objective-text';
    this.hint = doc.createElement('p');
    this.hint.className = 'objective-hint';
    this.el.append(this.text, this.hint);
    host.append(this.el);
    this.set(null);
  }

  set(o: Objective | null): void {
    this.el.dataset.state = o ? 'shown' : 'hidden';
    this.el.setAttribute('aria-hidden', String(!o));
    if (!o) return;
    this.text.textContent = o.text;
    this.hint.textContent = o.hint ?? '';
    this.hint.hidden = !o.hint;
  }

  dispose(): void {
    this.el.remove();
  }
}
