import { isTypingTarget } from '../engine/FirstPerson';
import { CH1_TEXT } from '../chapter/ch1Text';
import { LETTER_MARKS, markDef } from '../inspect/letterContent';
import { LEDGER_BLANKS, type BlankDef, type BlankId } from './ledgerContent';
import { availableTableaux, emptyNotebook, isOpen, lockProgress, type NotebookState, type TableauId } from './notebook';

/** 정언각's two questions as 윤서하 noted them, at the head of the first page (Argon, 1장_게임대사.md). */
export const NOTEBOOK_QUESTIONS = ['하나. 누가 지었는가.', '둘. 몇 사람이 보았는가.'] as const;

/** How long the ink takes to set on a locked batch (s). */
export const LOCK_ANIM_SECONDS = 0.6;

const DIGITS: Record<string, number> = {
  Digit1: 0, Digit2: 1, Digit3: 2,
  Numpad1: 0, Numpad2: 1, Numpad3: 2,
};

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const button = (cls: string, text: string, onClick: () => void, key = cls): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.dataset.key = key;
  b.addEventListener('click', () => {
    if (!b.disabled) onClick();
  });
  return b;
};

/**
 * 수첩 as one sheet of hanji on the right of the screen: the ledger.
 * - Under 정언각's two questions, the blanks (①…⑨): a sentence and the answer picked. A click on
 *   an open, unlocked blank shows its options (1–3 pick one, "비우기" clears); locked blanks are
 *   set in dark ink and take nothing; blanks of a later chapter only say so.
 * - The rule line, `굳은 칸 n / 6`, then the traces found (one list, in the order found; which
 *   blank a trace bears on is never shown).
 * - Before the original is closed: "원본을 덮는다", asked once. After: "장면 열기" for the moments
 *   the found traces open; `N`, Esc and the 수첩 tab open and close it (`onToggle`).
 * While open it swallows Enter, Space, digits and N / Esc so a dialogue behind it does not advance.
 */
export class NotebookView {
  private root: HTMLElement | null = null;
  private panel!: HTMLElement;
  private tab!: HTMLButtonElement;
  private state: NotebookState = emptyNotebook();
  private open = false;
  private tabOn = false;
  private expanded: BlankId | null = null;
  private asking = false;
  private locking = new Set<BlankId>();
  private lockTimer: ReturnType<typeof setTimeout> | null = null;
  private answerCb: (id: BlankId, option: string | null) => void = () => {};
  private confirmCb: () => void = () => {};
  private tableauCb: (id: TableauId) => void = () => {};
  private toggleCb: () => void = () => {};
  private offKeys: (() => void) | null = null;

  get isOpen(): boolean {
    return this.open;
  }

  /** The player picked an option for a blank (null: cleared). */
  onAnswer(cb: (id: BlankId, option: string | null) => void): void {
    this.answerCb = cb;
  }
  /** The player closed the original (after the one confirmation). */
  onConfirm(cb: () => void): void {
    this.confirmCb = cb;
  }
  onOpenTableau(cb: (id: TableauId) => void): void {
    this.tableauCb = cb;
  }
  /** The player asked to open or close the (closed-original) notebook: the tab, N or Esc. */
  onToggle(cb: () => void): void {
    this.toggleCb = cb;
  }

  mount(root: HTMLElement): void {
    this.dispose();
    this.root = root;
    this.panel = el('aside', 'notebook');
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-label', '수첩');
    this.tab = button('nb-tab', '수첩', () => {
      this.toggleCb();
      // A click must not leave the keyboard focus on the tab: Space / Enter belong to the dialogue.
      this.tab.blur();
    });
    this.tab.hidden = true;
    this.tab.setAttribute('aria-keyshortcuts', 'N');
    // A mouse press does not take the focus (Chrome focuses a pressed button otherwise).
    this.tab.addEventListener('mousedown', (ev) => ev.preventDefault());
    // Closed, Space / Enter on the (keyboard-focused) tab are the dialogue's "next" (see mountUI).
    this.tab.dataset.storyKeys = '';
    root.append(this.panel, this.tab);

    const win = root.ownerDocument.defaultView ?? window;
    const onKey = (ev: Event) => this.onKey(ev as KeyboardEvent);
    win.addEventListener('keydown', onKey, true);
    this.offKeys = () => win.removeEventListener('keydown', onKey, true);
    this.draw();
  }

  dispose(): void {
    this.offKeys?.();
    this.offKeys = null;
    if (this.lockTimer) clearTimeout(this.lockTimer);
    this.lockTimer = null;
    this.panel?.remove();
    this.tab?.remove();
    this.root = null;
  }

  show(): void {
    this.open = true;
    this.panel.hidden = false;
    this.tab.setAttribute('aria-expanded', 'true');
    delete this.tab.dataset.storyKeys;
  }

  /**
   * Closes the sheet and drops the keyboard focus if it was on the sheet or the tab: a focused
   * button would otherwise take the next Space / Enter (and reopen the notebook, or a moment)
   * instead of the dialogue.
   */
  hide(): void {
    this.open = false;
    this.expanded = null;
    this.asking = false;
    this.panel.hidden = true;
    this.tab.setAttribute('aria-expanded', 'false');
    this.tab.dataset.storyKeys = '';
    const active = this.panel.ownerDocument.activeElement as HTMLElement | null;
    if (active && (active === this.tab || this.panel.contains(active))) active.blur();
    this.draw();
  }

  /** Whether the 수첩 tab (bottom right) shows. */
  setTabEnabled(on: boolean): void {
    this.tabOn = on;
    this.tab.hidden = !on;
    this.tab.setAttribute('aria-expanded', String(this.open));
  }

  render(s: NotebookState): void {
    this.state = s;
    if (this.expanded && s.locked.includes(this.expanded)) this.expanded = null;
    if (s.confirmed) this.asking = false;
    this.draw();
  }

  /** The ink sets on a batch of blanks just locked (a short animation; nothing on a resumed save). */
  playLock(ids: readonly BlankId[]): void {
    if (ids.length === 0) return;
    for (const id of ids) this.locking.add(id);
    this.draw();
    if (this.lockTimer) clearTimeout(this.lockTimer);
    this.lockTimer = setTimeout(() => {
      this.lockTimer = null;
      this.locking.clear();
      this.draw();
    }, LOCK_ANIM_SECONDS * 1000);
  }

  private answerable(b: BlankDef): boolean {
    return isOpen(b) && !this.state.locked.includes(b.id);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
    const onButton = (e.target as HTMLElement | null)?.tagName === 'BUTTON';
    const s = this.state;
    const swallow = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (e.code === 'KeyN') {
      if (this.tabOn && (!this.open || s.confirmed)) {
        swallow();
        if (!e.repeat) this.toggleCb();
      } else if (this.open) swallow();
      return;
    }
    if (!this.open) return;
    if (e.code === 'Escape') {
      if (this.expanded || this.asking) {
        swallow();
        this.expanded = null;
        this.asking = false;
        this.draw();
      } else if (s.confirmed) {
        swallow();
        this.toggleCb();
      }
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (onButton) return; // the button's own click
      swallow();
      return;
    }
    if (e.code in DIGITS || /^(Digit|Numpad)\d$/.test(e.code)) {
      swallow();
      const i = DIGITS[e.code];
      const id = this.expanded;
      if (i === undefined || !id || e.repeat) return;
      const b = LEDGER_BLANKS.find((d) => d.id === id)!;
      const option = b.options[i];
      if (option !== undefined && this.answerable(b)) this.pick(id, option);
      return;
    }
    if ((e.code === 'Backspace' || e.code === 'Delete') && this.expanded) {
      swallow();
      const b = LEDGER_BLANKS.find((d) => d.id === this.expanded)!;
      if (this.answerable(b)) this.pick(b.id, null);
    }
  }

  private pick(id: BlankId, option: string | null): void {
    this.expanded = null;
    this.answerCb(id, option);
    this.draw();
  }

  private blankRow(b: BlankDef): HTMLLIElement {
    const s = this.state;
    const li = el('li', 'nb-blank');
    li.dataset.blank = b.id;
    li.append(el('span', 'nb-num', b.num));
    const line = el('span', 'nb-sentence');
    line.append(el('span', 'nb-text', b.sentence + ' '));
    if (!isOpen(b)) {
      li.classList.add('later');
      line.append(el('span', 'nb-later', CH1_TEXT.lockedLater(b.opensIn)));
      li.append(line);
      return li;
    }
    const answer = s.answers[b.id];
    const locked = s.locked.includes(b.id);
    if (locked) li.classList.add('nb-locked');
    if (this.locking.has(b.id)) li.classList.add('nb-locking');
    const pickBtn = button('nb-answer', answer ?? CH1_TEXT.emptyAnswer, () => {
      this.expanded = this.expanded === b.id ? null : b.id;
      this.draw();
    }, `answer-${b.id}`);
    pickBtn.classList.toggle('empty', !answer);
    pickBtn.disabled = locked;
    pickBtn.setAttribute('aria-expanded', String(this.expanded === b.id));
    line.append(pickBtn);
    li.append(line);
    if (this.expanded === b.id && !locked) {
      const opts = el('div', 'nb-options');
      b.options.forEach((o, i) => {
        const ob = button('nb-option', `${i + 1}. ${o}`, () => this.pick(b.id, o), `option-${b.id}-${i}`);
        if (answer === o) ob.classList.add('chosen');
        opts.append(ob);
      });
      if (answer) opts.append(button('nb-option nb-option-clear', CH1_TEXT.clearAnswer, () => this.pick(b.id, null), `clear-${b.id}`));
      li.append(opts);
    }
    return li;
  }

  private draw(): void {
    if (!this.root) return;
    const s = this.state;
    const p = this.panel;
    const focused = p.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    p.classList.toggle('read-only', s.confirmed);
    p.replaceChildren();

    p.append(el('h2', 'nb-title', '수첩'));
    (['who', 'seen'] as const).forEach((group, gi) => {
      const sec = el('section', 'nb-group');
      sec.append(el('h3', 'nb-question', NOTEBOOK_QUESTIONS[gi]));
      const ol = el('ol', 'nb-blanks');
      for (const b of LEDGER_BLANKS.filter((d) => d.group === group)) ol.append(this.blankRow(b));
      sec.append(ol);
      p.append(sec);
    });
    const prog = lockProgress(s);
    p.append(el('p', 'nb-rule', CH1_TEXT.ledgerRule), el('p', 'nb-count nb-locked-count', CH1_TEXT.lockedCount(prog.locked, prog.total)));

    p.append(el('h3', 'nb-sub', CH1_TEXT.foundCount(s.found.length, LETTER_MARKS.length)));
    const list = el('ul', 'nb-found');
    if (s.found.length === 0) list.append(el('li', 'nb-found-empty', CH1_TEXT.noneFound));
    for (const id of s.found) {
      const m = markDef(id);
      const text = el('li', 'nb-found-item', m.gugyeok);
      text.title = m.gugyeok;
      list.append(text);
    }
    p.append(list);

    if (!s.confirmed) {
      if (this.asking) {
        const ask = el('div', 'nb-ask');
        ask.append(
          el('p', 'nb-ask-text', CH1_TEXT.closeConfirm(s.found.length, LETTER_MARKS.length)),
          button('nb-confirm', CH1_TEXT.closeYes, () => {
            this.asking = false;
            this.confirmCb();
          }, 'close-yes'),
          button('nb-cancel', CH1_TEXT.closeNo, () => {
            this.asking = false;
            this.draw();
          }, 'close-no'),
        );
        p.append(ask);
      } else {
        p.append(button('nb-confirm', CH1_TEXT.closeButton, () => {
          this.asking = true;
          this.expanded = null;
          this.draw();
          p.querySelector<HTMLButtonElement>('[data-key="close-no"]')?.focus();
        }, 'close'));
      }
      p.append(el('p', 'nb-keys', CH1_TEXT.keysEditing));
    } else {
      const scenes = availableTableaux(s.found);
      if (scenes.length > 0) {
        const row = el('div', 'nb-scenes');
        for (const t of scenes) row.append(button('nb-open', `${CH1_TEXT.openScene} · ${CH1_TEXT.sceneNames[t]}`, () => this.tableauCb(t), `open-${t}`));
        p.append(row);
      }
      p.append(el('p', 'nb-keys', CH1_TEXT.keysRead));
    }
    this.tab.setAttribute('aria-expanded', String(this.open));
    if (focused) {
      const again = [...p.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.dataset.key === focused);
      if (again && !again.disabled) again.focus();
    }
  }
}
