import { LEDGER_BLANKS } from '../notebook/ledgerContent';
import { isOpen, lockProgress, type NotebookState, type TableauId } from '../notebook/notebook';
import { CH1_TEXT } from './ch1Text';

/** The moments' names on the chapter-end screen (기술설계_v2 · 개발계획_v2 headings). */
export const TABLEAU_NAMES: Record<TableauId, string> = {
  T1: '양재 역로',
  T2: '과천 서재',
  T3: '편지를 접는 두 순간',
};

/** What the chapter-end screen shows: the notebook (its blanks) and the moments opened. */
export interface Ch1Summary {
  notebook: NotebookState;
  opened: TableauId[];
}

/**
 * The 1장 끝 screen (one-bit: ink ground, paper text): "1장 끝" large, the blanks of the
 * notebook open in chapter 1 with the answers picked (locked ones bold; unlocked answers are not
 * marked right or wrong), `굳은 칸 n / 6`, the moments that were opened, and a small "처음부터"
 * that calls `onRestart` (the caller clears the save and reloads). Replaces any earlier one.
 */
export function mountEnding(host: HTMLElement, summary: Ch1Summary, onRestart: () => void): HTMLElement {
  host.querySelector('.ending')?.remove();
  const doc = host.ownerDocument;
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = doc.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const root = el('section', 'ending');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', '1장 끝');

  const title = el('h1', 'ending-title', '1장 끝');

  const slots = el('ol', 'ending-slots');
  slots.setAttribute('aria-label', '수첩');
  const nb = summary.notebook;
  for (const b of LEDGER_BLANKS.filter((d) => isOpen(d))) {
    const answer = nb.answers[b.id];
    const text = `${b.num} ${b.sentence} ${answer ?? '—'}`;
    const li = el('li', 'ending-slot', text);
    li.title = text;
    li.dataset.blank = b.id;
    if (nb.locked.includes(b.id)) li.classList.add('locked');
    slots.append(li);
  }
  const prog = lockProgress(nb);
  const count = el('p', 'ending-count', CH1_TEXT.lockedCount(prog.locked, prog.total));

  const moments = el('p', 'ending-moments');
  const names = summary.opened.map((t) => TABLEAU_NAMES[t]);
  moments.append(el('span', 'ending-label', '열어 본 장면'), el('span', 'ending-names', names.length ? names.join(' · ') : '없음'));

  const restart = el('button', 'ending-restart', '처음부터');
  restart.type = 'button';
  restart.addEventListener('click', () => onRestart());

  root.append(title, slots, count, moments, restart);
  host.append(root);
  return root;
}
