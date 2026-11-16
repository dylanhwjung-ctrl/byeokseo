import { markDef } from '../inspect/letterContent';
import type { MarkId } from '../inspect/marks';
import type { TableauId } from '../notebook/notebook';

/** The moments' names on the chapter-end screen (기술설계_v2 · 개발계획_v2 headings). */
export const TABLEAU_NAMES: Record<TableauId, string> = {
  T1: '양재 역로',
  T2: '과천 서재',
  T3: '편지를 접는 두 순간',
};

/** What the chapter-end screen shows: the notebook's four slots and the moments opened. */
export interface Ch1Summary {
  slots: (MarkId | null)[];
  opened: TableauId[];
}

/**
 * The 1장 끝 screen (one-bit: ink ground, paper text): "1장 끝" large, the four slots of the
 * notebook (each trace's 국역 on one line), the moments that were opened, and a small "처음부터"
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
  for (const id of summary.slots) {
    const text = id ? markDef(id).gugyeok : '—';
    const li = el('li', 'ending-slot', text);
    li.title = text;
    if (id) li.dataset.mark = id;
    slots.append(li);
  }

  const moments = el('p', 'ending-moments');
  const names = summary.opened.map((t) => TABLEAU_NAMES[t]);
  moments.append(el('span', 'ending-label', '열어 본 장면'), el('span', 'ending-names', names.length ? names.join(' · ') : '없음'));

  const restart = el('button', 'ending-restart', '처음부터');
  restart.type = 'button';
  restart.addEventListener('click', () => onRestart());

  root.append(title, slots, moments, restart);
  host.append(root);
  return root;
}
