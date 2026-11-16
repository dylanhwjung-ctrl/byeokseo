// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  NOTEBOOK_SLOTS,
  availableTableaux,
  canConfirm,
  confirm,
  copyToSlot,
  emptyNotebook,
  removeFromSlot,
  withFound,
  type NotebookState,
} from '../../src/game/notebook/notebook';
import { NotebookView, NOTEBOOK_QUESTIONS } from '../../src/game/notebook/NotebookView';
import { LETTER_MARKS } from '../../src/game/inspect/letterContent';
import type { MarkId } from '../../src/game/inspect/marks';

const ALL: MarkId[] = ['K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'K08'];
const state = (slots: (MarkId | null)[], confirmed = false): NotebookState => ({ found: [...ALL], slots, confirmed });
const filled = (...ids: MarkId[]) => state(ids);

describe('notebook state', () => {
  it('starts empty with four slots', () => {
    const s = emptyNotebook();
    expect(NOTEBOOK_SLOTS).toBe(4);
    expect(s).toEqual({ found: [], slots: [null, null, null, null], confirmed: false });
  });

  it('copies to the first empty slot, and does nothing when full', () => {
    let s = state([null, null, null, null]);
    s = copyToSlot(s, 'K04');
    s = copyToSlot(s, 'K01');
    expect(s.slots).toEqual(['K04', 'K01', null, null]);
    s = removeFromSlot(s, 0);
    expect(s.slots).toEqual([null, 'K01', null, null]);
    expect(copyToSlot(s, 'K02').slots).toEqual(['K02', 'K01', null, null]);
    const full = filled('K01', 'K02', 'K03', 'K04');
    expect(copyToSlot(full, 'K05')).toEqual(full);
  });

  it('same mark cannot occupy two slots', () => {
    const s = copyToSlot(copyToSlot(state([null, null, null, null]), 'K01'), 'K01');
    expect(s.slots).toEqual(['K01', null, null, null]);
  });

  it('copy ignores a trace that was not found', () => {
    const s: NotebookState = { found: ['K01'], slots: [null, null, null, null], confirmed: false };
    expect(copyToSlot(s, 'K02')).toBe(s);
  });

  it('does not mutate its input', () => {
    const s = state([null, null, null, null]);
    const t = copyToSlot(s, 'K01');
    expect(s.slots).toEqual([null, null, null, null]);
    expect(t).not.toBe(s);
  });

  it('cannot confirm with fewer than 4', () => {
    expect(canConfirm(filled('K01', 'K02', 'K03'))).toBe(false);
    expect(canConfirm(state([null, null, null, null]))).toBe(false);
    const three = state(['K01', null, 'K02', 'K03']);
    expect(confirm(three)).toEqual(three);
    expect(canConfirm(filled('K01', 'K02', 'K03', 'K04'))).toBe(true);
  });

  it('confirm locks: copy, remove and a second confirm change nothing', () => {
    const s = confirm(filled('K01', 'K02', 'K03', 'K04'));
    expect(s.confirmed).toBe(true);
    expect(canConfirm(s)).toBe(false);
    expect(removeFromSlot(s, 0)).toEqual(s);
    expect(copyToSlot(s, 'K05')).toEqual(s);
    expect(confirm(s)).toEqual(s);
    expect(withFound(s, 'K06')).toEqual(s);
  });

  it('withFound appends once, in order', () => {
    let s = emptyNotebook();
    s = withFound(s, 'K03');
    s = withFound(s, 'K01');
    s = withFound(s, 'K03');
    expect(s.found).toEqual(['K03', 'K01']);
  });

  it('availableTableaux follows the slots', () => {
    expect(availableTableaux(filled('K01', 'K05', 'K02', 'K03'))).toEqual(['T1', 'T2']);
    expect(availableTableaux(filled('K04', 'K08', 'K07', 'K02'))).toEqual(['T2', 'T3']);
    expect(availableTableaux(filled('K02', 'K03', 'K06', 'K07'))).toEqual([]);
    expect(availableTableaux(state(['K08', null, 'K01', 'K04']))).toEqual(['T1', 'T2', 'T3']);
  });
});

afterEach(() => {
  document.body.replaceChildren();
});

function mountView() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const view = new NotebookView();
  view.mount(root);
  const cb = { copy: vi.fn(), remove: vi.fn(), confirm: vi.fn(), tableau: vi.fn(), toggle: vi.fn() };
  view.onCopy(cb.copy);
  view.onRemove(cb.remove);
  view.onConfirm(cb.confirm);
  view.onOpenTableau(cb.tableau);
  view.onToggle(cb.toggle);
  const q = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const qa = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
  const key = (code: string, target: EventTarget = window) => {
    const e = new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true });
    target.dispatchEvent(e);
    return e;
  };
  return { root, view, cb, q, qa, key };
}
const gugyeok = (id: MarkId) => LETTER_MARKS.find((m) => m.id === id)!.gugyeok;

describe('NotebookView (inspection)', () => {
  it('shows the two [임시] questions, four slots and the found list without K ids', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ['K01', 'K04', 'K07'], slots: ['K01', null, null, null], confirmed: false });
    expect(NOTEBOOK_QUESTIONS).toHaveLength(2);
    for (const q of NOTEBOOK_QUESTIONS) expect(q.startsWith('[임시]')).toBe(true);
    const text = t.q('.notebook').textContent!;
    for (const q of NOTEBOOK_QUESTIONS) expect(text).toContain(q);
    expect(t.qa('.nb-slot')).toHaveLength(4);
    expect(t.qa('.nb-found-item')).toHaveLength(3);
    expect(text).not.toMatch(/K0\d/);
    expect(t.qa('.nb-slot')[0]!.textContent).toContain(gugyeok('K01'));
  });

  it('a trace already in a slot shows 적음 and is disabled; the others copy', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ['K01', 'K04'], slots: ['K01', null, null, null], confirmed: false });
    const [a, b] = t.qa('.nb-found-item').map((li) => li.querySelector<HTMLButtonElement>('button')!);
    expect(a!.disabled).toBe(true);
    expect(a!.textContent).toBe('적음');
    expect(b!.disabled).toBe(false);
    expect(b!.textContent).toBe('옮겨 적기');
    b!.click();
    expect(t.cb.copy).toHaveBeenCalledWith('K04');
  });

  it('copy buttons are disabled when all four slots are full', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ['K01', 'K02', 'K03', 'K04', 'K05'], slots: ['K01', 'K02', 'K03', 'K04'], confirmed: false });
    const last = t.qa('.nb-found-item')[4]!.querySelector<HTMLButtonElement>('button')!;
    expect(last.disabled).toBe(true);
  });

  it('지우기 on a filled slot calls onRemove(index)', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ['K01', 'K02'], slots: [null, 'K02', null, null], confirmed: false });
    const clears = t.qa('.nb-slot button');
    expect(clears).toHaveLength(1);
    clears[0]!.click();
    expect(t.cb.remove).toHaveBeenCalledWith(1);
  });

  it('confirm is enabled only when canConfirm', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ALL, slots: ['K01', 'K02', 'K03', null], confirmed: false });
    expect(t.q<HTMLButtonElement>('.nb-confirm').disabled).toBe(true);
    t.q<HTMLButtonElement>('.nb-confirm').click();
    expect(t.cb.confirm).not.toHaveBeenCalled();
    t.view.render({ found: ALL, slots: ['K01', 'K02', 'K03', 'K04'], confirmed: false });
    const btn = t.q<HTMLButtonElement>('.nb-confirm');
    expect(btn.disabled).toBe(false);
    expect(btn.textContent).toBe('이것으로 옮겨 적는다');
    btn.click();
    expect(t.cb.confirm).toHaveBeenCalledTimes(1);
  });

  it('keys: 1–4 select a slot, Backspace clears it, Enter confirms when enabled', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ALL, slots: ['K01', 'K02', 'K03', null], confirmed: false });
    t.key('Digit2');
    expect(t.qa('.nb-slot')[1]!.classList.contains('selected')).toBe(true);
    t.key('Backspace');
    expect(t.cb.remove).toHaveBeenCalledWith(1);
    t.key('Digit4'); // empty slot: Delete does nothing
    t.key('Delete');
    expect(t.cb.remove).toHaveBeenCalledTimes(1);
    t.key('Enter');
    expect(t.cb.confirm).not.toHaveBeenCalled();
    t.view.render({ found: ALL, slots: ['K01', 'K02', 'K03', 'K04'], confirmed: false });
    t.key('Enter');
    expect(t.cb.confirm).toHaveBeenCalledTimes(1);
  });

  it('ignores keys typed in a field, and keys while hidden', () => {
    const t = mountView();
    t.view.render({ found: ALL, slots: ['K01', 'K02', 'K03', 'K04'], confirmed: false });
    t.key('Enter'); // hidden
    expect(t.cb.confirm).not.toHaveBeenCalled();
    t.view.show();
    const input = document.createElement('input');
    document.body.append(input);
    t.key('Enter', input);
    expect(t.cb.confirm).not.toHaveBeenCalled();
  });

  it('Enter on a focused button is the button’s own (no double confirm)', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ found: ALL, slots: ['K01', 'K02', 'K03', 'K04'], confirmed: false });
    t.key('Enter', t.q('.nb-confirm'));
    expect(t.cb.confirm).not.toHaveBeenCalled();
  });
});

describe('NotebookView (after confirm)', () => {
  const done = (slots: (MarkId | null)[]): NotebookState => ({ found: ALL, slots, confirmed: true });

  it('is read-only: no copy, clear or confirm controls', () => {
    const t = mountView();
    t.view.show();
    t.view.render(done(['K01', 'K04', 'K05', 'K08']));
    expect(t.qa('.nb-found-item')).toHaveLength(0);
    expect(t.q('.nb-confirm')).toBeNull();
    expect(t.qa('.nb-slot button.nb-clear')).toHaveLength(0);
  });

  it('장면 열기 only beside traces that hold a scene, calling onOpenTableau', () => {
    const t = mountView();
    t.view.show();
    t.view.render(done(['K01', 'K02', 'K05', 'K08']));
    const slots = t.qa('.nb-slot');
    const open = slots.map((s) => s.querySelector<HTMLButtonElement>('.nb-open'));
    expect(open[0]).not.toBeNull();
    expect(open[1]).toBeNull();
    expect(open[2]).not.toBeNull();
    expect(open[3]).not.toBeNull();
    expect(open[0]!.textContent).toBe('장면 열기');
    open[0]!.click();
    open[2]!.click();
    open[3]!.click();
    expect(t.cb.tableau.mock.calls.map((c) => c[0])).toEqual(['T1', 'T2', 'T3']);
  });

  it('keys do not edit a confirmed notebook; Esc and N ask to close it', () => {
    const t = mountView();
    t.view.show();
    t.view.render(done(['K01', 'K04', 'K05', 'K08']));
    t.key('Backspace');
    t.key('Enter');
    expect(t.cb.remove).not.toHaveBeenCalled();
    expect(t.cb.confirm).not.toHaveBeenCalled();
    t.key('Escape');
    expect(t.cb.toggle).toHaveBeenCalledTimes(1);
  });

  it('the 수첩 tab shows only when enabled, and toggles; N toggles when enabled', () => {
    const t = mountView();
    const tab = t.q<HTMLButtonElement>('.nb-tab');
    expect(tab.hidden).toBe(true);
    t.key('KeyN');
    expect(t.cb.toggle).not.toHaveBeenCalled();
    t.view.setTabEnabled(true);
    expect(tab.hidden).toBe(false);
    expect(tab.textContent).toBe('수첩');
    tab.click();
    t.key('KeyN');
    expect(t.cb.toggle).toHaveBeenCalledTimes(2);
  });

  it('while open it swallows Enter, Space and digits so the dialogue does not advance', () => {
    const t = mountView();
    t.view.show();
    t.view.render(done(['K01', 'K04', 'K05', 'K08']));
    const behind = vi.fn();
    document.addEventListener('keydown', behind);
    t.key('Enter', document.body);
    t.key('Space', document.body);
    t.key('Digit1', document.body);
    document.removeEventListener('keydown', behind);
    expect(behind).not.toHaveBeenCalled();
  });
});

describe('notebook styles', () => {
  it('slot and found texts wrap onto more lines instead of being cut with an ellipsis', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const rule = /\n\.nb-text\s*\{[^}]*\}/.exec(css)![0];
    expect(rule).not.toMatch(/text-overflow:\s*ellipsis/);
    expect(rule).not.toMatch(/white-space:\s*nowrap/);
    expect(rule).toMatch(/overflow-wrap:\s*anywhere|word-break:\s*keep-all/);
  });
});

describe('moment card styles', () => {
  it('the black card covers the whole view above the notebook; the caption sits in a corner', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const cover = /\.tableau-cover\s*\{[^}]*\}/.exec(css)![0];
    expect(cover).toMatch(/inset:\s*0/);
    expect(cover).toMatch(/background:\s*var\(--ink\)/);
    const z = Number(/z-index:\s*(\d+)/.exec(cover)![1]);
    const nbZ = Number(/\.notebook\s*\{[^}]*z-index:\s*(\d+)/.exec(css)![1]);
    expect(z).toBeGreaterThan(nbZ);
    expect(css).toMatch(/\.tableau-cover\[hidden\][^{]*\{[^}]*display:\s*none/);
    expect(/\.tableau-caption\s*\{[^}]*\}/.exec(css)![0]).toMatch(/position:\s*absolute/);
  });
});
