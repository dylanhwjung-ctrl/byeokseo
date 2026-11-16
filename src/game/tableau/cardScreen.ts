import { isTypingTarget } from '../engine/FirstPerson';

/**
 * The black screen a reconstructed moment is entered and left through (각색설계 1.1: Obra Dinn's
 * black card with a line or two of text, then the frozen moment).
 */
export interface TransitionScreen {
  /** Covers the view in black (no text) for `seconds`. */
  black(seconds: number): Promise<void>;
  /**
   * On black, the lines one at a time (each stays; the next appears under it). Each waits for
   * the player's "next" (Space, Enter, a click) or `CARD.linePause` seconds.
   */
  card(lines: readonly string[]): Promise<void>;
  /** Uncovers the view. */
  reveal(): void;
  /** A small caption in the corner while the moment is open (its date), or none. */
  caption(text: string | null): void;
  readonly covered: boolean;
  dispose(): void;
}

export const CARD = {
  /** Seconds a card line waits for "next" before the next one comes by itself. */
  linePause: 2.5,
  /** "Next" presses this soon after a line appeared are ignored (no double skips). */
  inputGuard: 0.15,
} as const;

const NEXT_KEYS = new Set(['Space', 'Enter', 'NumpadEnter']);

/** The DOM card: an ink sheet over the whole host with paper-coloured lines, and a corner caption. */
export class CardScreen implements TransitionScreen {
  private readonly cover: HTMLDivElement;
  private readonly lines: HTMLDivElement;
  private readonly cap: HTMLDivElement;
  private next: (() => void) | null = null;
  private lineShownAt = 0;
  private readonly off: () => void;

  constructor(host: HTMLElement) {
    const doc = host.ownerDocument;
    this.cover = doc.createElement('div');
    this.cover.className = 'tableau-cover';
    this.cover.hidden = true;
    this.lines = doc.createElement('div');
    this.lines.className = 'tableau-card';
    this.cover.append(this.lines);
    this.cap = doc.createElement('div');
    this.cap.className = 'tableau-caption';
    this.cap.hidden = true;
    host.append(this.cover, this.cap);

    const win = doc.defaultView ?? window;
    // While covered, every key is the card's: nothing behind it (dialogue, notebook, walking) moves.
    // Except keys on a button outside the cover: the fatal notice's "다시 불러오기" sits above it.
    const onKey = (ev: Event) => {
      const e = ev as KeyboardEvent;
      if (this.cover.hidden || isTypingTarget(e.target)) return;
      const t = e.target as Element | null;
      if (t && t.tagName === 'BUTTON' && !this.cover.contains(t)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat && NEXT_KEYS.has(e.code)) this.press();
    };
    const onClick = (ev: Event) => {
      ev.preventDefault();
      this.press();
    };
    win.addEventListener('keydown', onKey, true);
    this.cover.addEventListener('pointerdown', onClick);
    this.off = () => {
      win.removeEventListener('keydown', onKey, true);
      this.cover.removeEventListener('pointerdown', onClick);
    };
  }

  get covered(): boolean {
    return !this.cover.hidden;
  }

  black(seconds: number): Promise<void> {
    this.lines.replaceChildren();
    this.cover.hidden = false;
    return new Promise((r) => setTimeout(r, Math.max(0, seconds) * 1000));
  }

  async card(lines: readonly string[]): Promise<void> {
    this.cover.hidden = false;
    this.lines.replaceChildren();
    for (const text of lines) {
      const p = this.cover.ownerDocument.createElement('p');
      p.className = 'tableau-line';
      p.textContent = text;
      this.lines.append(p);
      this.lineShownAt = Date.now();
      await new Promise<void>((resolve) => {
        const timer = setTimeout(done, CARD.linePause * 1000);
        const self = this;
        function done() {
          clearTimeout(timer);
          self.next = null;
          resolve();
        }
        this.next = done;
      });
    }
  }

  reveal(): void {
    this.next = null;
    this.lines.replaceChildren();
    this.cover.hidden = true;
  }

  caption(text: string | null): void {
    this.cap.textContent = text ?? '';
    this.cap.hidden = !text;
  }

  dispose(): void {
    this.off();
    this.cover.remove();
    this.cap.remove();
  }

  private press(): void {
    if (!this.next) return;
    if (Date.now() - this.lineShownAt < CARD.inputGuard * 1000) return;
    this.next();
  }
}

/** A screen that takes no time (tests, and any caller without a DOM): records what it was asked. */
export function instantScreen(): TransitionScreen & { log: string[] } {
  let covered = false;
  const log: string[] = [];
  return {
    log,
    get covered() {
      return covered;
    },
    async black(seconds) {
      covered = true;
      log.push(`black ${seconds}`);
    },
    async card(lines) {
      covered = true;
      for (const l of lines) log.push(`line ${l}`);
    },
    reveal() {
      covered = false;
      log.push('reveal');
    },
    caption(text) {
      log.push(`caption ${text ?? '-'}`);
    },
    dispose() {},
  };
}
