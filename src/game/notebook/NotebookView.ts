import { isTypingTarget } from '../engine/FirstPerson';
import { markDef } from '../inspect/letterContent';
import type { MarkId } from '../inspect/marks';
import { NOTEBOOK_SLOTS, canConfirm, type NotebookState, type TableauId } from './notebook';

/** 정언각's two questions, at the head of the first page. Placeholder wording ([임시]) until the final text. */
export const NOTEBOOK_QUESTIONS = ['[임시] 하나. 누가 이 글을 지었는가.', '[임시] 둘. 몇 사람이 이 글을 보았는가.'] as const;

const DIGITS: Record<string, number> = {
  Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3,
  Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3,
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
 * 수첩 as one sheet of hanji on the right of the screen.
 * - Editing (state not confirmed): the two questions, four slots (ruled lines), the list of found
 *   traces with "옮겨 적기", "지우기" on filled slots and the confirm button (enabled with four
 *   slots filled). Keys: 1–4 select a slot, Backspace / Delete clear it, Enter confirms.
 * - Read-only (confirmed): the four slots, with "장면 열기" beside those that hold a scene. `N`,
 *   Esc and the 수첩 tab ask to open or close it (`onToggle`; the owner shows / hides it).
 * While open it swallows Enter, Space, digits and N / Esc so a dialogue behind it does not advance.
 */
export class NotebookView {
  private root: HTMLElement | null = null;
  private panel!: HTMLElement;
  private tab!: HTMLButtonElement;
  private state: NotebookState = { found: [], slots: Array.from({ length: NOTEBOOK_SLOTS }, () => null), confirmed: false };
  private open = false;
  private tabOn = false;
  private selected: number | null = null;
  private copyCb: (id: MarkId) => void = () => {};
  private removeCb: (index: number) => void = () => {};
  private confirmCb: () => void = () => {};
  private tableauCb: (id: TableauId) => void = () => {};
  private toggleCb: () => void = () => {};
  private offKeys: (() => void) | null = null;

  get isOpen(): boolean {
    return this.open;
  }

  onCopy(cb: (id: MarkId) => void): void {
    this.copyCb = cb;
  }
  onRemove(cb: (index: number) => void): void {
    this.removeCb = cb;
  }
  onConfirm(cb: () => void): void {
    this.confirmCb = cb;
  }
  onOpenTableau(cb: (id: TableauId) => void): void {
    this.tableauCb = cb;
  }
  /** The player asked to open or close the (confirmed) notebook: the tab, N or Esc. */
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
    this.panel.hidden = true;
    this.tab.setAttribute('aria-expanded', 'false');
    this.tab.dataset.storyKeys = '';
    const active = this.panel.ownerDocument.activeElement as HTMLElement | null;
    if (active && (active === this.tab || this.panel.contains(active))) active.blur();
  }

  /** Whether the 수첩 tab (bottom right) shows. */
  setTabEnabled(on: boolean): void {
    this.tabOn = on;
    this.tab.hidden = !on;
    this.tab.setAttribute('aria-expanded', String(this.open));
  }

  render(s: NotebookState): void {
    this.state = s;
    this.draw();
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
      if (s.confirmed) {
        swallow();
        this.toggleCb();
      }
      return;
    }
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (onButton) return; // the button's own click
      swallow();
      if (e.code !== 'Space' && !s.confirmed && canConfirm(s) && !e.repeat) this.confirmCb();
      return;
    }
    if (e.code in DIGITS || /^(Digit|Numpad)\d$/.test(e.code)) {
      swallow();
      const i = DIGITS[e.code];
      if (i !== undefined && !s.confirmed) {
        this.selected = i;
        this.draw();
      }
      return;
    }
    if (e.code === 'Backspace' || e.code === 'Delete') {
      if (s.confirmed) return;
      swallow();
      if (this.selected !== null && s.slots[this.selected]) this.removeCb(this.selected);
    }
  }

  private draw(): void {
    if (!this.root) return;
    const s = this.state;
    const editing = !s.confirmed;
    const p = this.panel;
    const focused = p.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined;
    p.classList.toggle('read-only', !editing);
    p.replaceChildren();

    const head = el('header', 'nb-head');
    head.append(el('h2', 'nb-title', '수첩'));
    const qs = el('ol', 'nb-questions');
    for (const q of NOTEBOOK_QUESTIONS) qs.append(el('li', 'nb-question', q));
    head.append(qs);
    p.append(head);

    const slots = el('ol', 'nb-slots');
    s.slots.forEach((id, i) => {
      const li = el('li', 'nb-slot');
      if (editing && this.selected === i) li.classList.add('selected');
      if (!id) li.classList.add('empty');
      li.append(el('span', 'nb-num', String(i + 1)));
      const m = id ? markDef(id) : null;
      const text = el('span', 'nb-text', m ? m.gugyeok : '');
      if (m) text.title = m.gugyeok;
      li.append(text);
      if (m && editing) li.append(button('nb-clear', '지우기', () => this.removeCb(i), `clear-${i}`));
      if (m?.tableau && !editing) {
        const t = m.tableau;
        li.append(button('nb-open', '장면 열기', () => this.tableauCb(t), `open-${i}`));
      }
      if (editing) li.addEventListener('click', (ev) => {
        if ((ev.target as HTMLElement).tagName !== 'BUTTON') {
          this.selected = i;
          this.draw();
        }
      });
      slots.append(li);
    });
    p.append(slots);

    if (editing) {
      p.append(el('h3', 'nb-sub', '찾은 흔적'));
      const list = el('ul', 'nb-found');
      if (s.found.length === 0) list.append(el('li', 'nb-found-empty', '아직 찾은 것이 없다.'));
      const full = s.slots.every((x) => x !== null);
      for (const id of s.found) {
        const m = markDef(id);
        const li = el('li', 'nb-found-item');
        const text = el('span', 'nb-text', m.gugyeok);
        text.title = m.gugyeok;
        const written = s.slots.includes(id);
        const b = button('nb-copy', written ? '적음' : '옮겨 적기', () => this.copyCb(id), `copy-${id}`);
        b.disabled = written || full;
        li.append(text, b);
        list.append(li);
      }
      p.append(list);
      const ok = button('nb-confirm', '이것으로 옮겨 적는다', () => this.confirmCb());
      ok.disabled = !canConfirm(s);
      p.append(ok, el('p', 'nb-keys', '1–4 칸 고르기 · Backspace 지우기 · Enter 확정'));
    } else {
      p.append(el('p', 'nb-keys', 'N 또는 Esc로 덮는다'));
    }
    this.tab.setAttribute('aria-expanded', String(this.open));
    if (focused) {
      const again = [...p.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.dataset.key === focused);
      if (again && !again.disabled) again.focus();
    }
  }
}
