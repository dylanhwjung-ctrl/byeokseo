// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  availableTableaux,
  confirm,
  emptyNotebook,
  evidenceFor,
  isLedgerShape,
  lockProgress,
  newlyLocked,
  withAnswer,
  withFound,
  type NotebookState,
} from '../../src/game/notebook/notebook';
import { LEDGER_BLANKS, blankDef, type BlankId } from '../../src/game/notebook/ledgerContent';
import { NotebookView, NOTEBOOK_QUESTIONS } from '../../src/game/notebook/NotebookView';
import { LETTER_MARKS } from '../../src/game/inspect/letterContent';
import type { MarkId } from '../../src/game/inspect/marks';

const ALL: MarkId[] = ['K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'K08'];
const right = (id: BlankId) => blankDef(id).answer!;
const wrong = (id: BlankId) => blankDef(id).options.find((o) => o !== blankDef(id).answer)!;
const answerAll = (s: NotebookState, ids: BlankId[], pick = right) => ids.reduce((acc, id) => withAnswer(acc, id, pick(id)), s);

afterEach(() => {
  document.body.replaceChildren();
});

describe('ledger (notebook state)', () => {
  it('starts empty', () => {
    expect(emptyNotebook()).toEqual({ found: [], answers: {}, locked: [], confirmed: false });
  });

  it('three correct lock together; two do not', () => {
    const two = answerAll(emptyNotebook(), ['B1', 'B2']);
    expect(two.locked).toEqual([]);
    const three = withAnswer(withAnswer(two, 'B3', wrong('B3')), 'B3', right('B3'));
    expect(three.locked).toEqual(['B1', 'B2', 'B3']);
    expect(newlyLocked(two, three)).toEqual(['B1', 'B2', 'B3']);
  });

  it('a batch locks in number order', () => {
    let s = answerAll(emptyNotebook(), ['B8', 'B7']);
    expect(s.locked).toEqual([]);
    s = withAnswer(s, 'B4', right('B4'));
    expect(s.locked).toEqual(['B4', 'B7', 'B8']);
    s = answerAll(s, ['B1', 'B2']);
    expect(s.locked).toEqual(['B4', 'B7', 'B8']);
    s = withAnswer(s, 'B3', right('B3'));
    expect(s.locked).toEqual(['B4', 'B7', 'B8', 'B1', 'B2', 'B3']);
  });

  it('more than three correct at once lock the first three by number', () => {
    const s: NotebookState = { found: [], answers: { B1: right('B1'), B2: right('B2'), B3: right('B3'), B4: right('B4') }, locked: [], confirmed: false };
    expect(withAnswer(s, 'B8', wrong('B8')).locked).toEqual(['B1', 'B2', 'B3']);
  });

  it('wrong answers never lock and give nothing away', () => {
    const s = answerAll(emptyNotebook(), ['B1', 'B2', 'B3', 'B4', 'B7', 'B8'], wrong);
    expect(s.locked).toEqual([]);
  });

  it('a locked blank cannot change; bad options and later-chapter blanks are ignored', () => {
    const s = answerAll(emptyNotebook(), ['B1', 'B2', 'B3']);
    expect(withAnswer(s, 'B1', wrong('B1'))).toBe(s);
    expect(withAnswer(s, 'B1', null)).toBe(s);
    expect(withAnswer(s, 'B4', '없는 보기')).toBe(s);
    for (const id of ['B5', 'B6', 'B9'] as BlankId[]) expect(withAnswer(s, id, '아무 말')).toBe(s);
  });

  it('clearing an answer removes it', () => {
    const s = withAnswer(emptyNotebook(), 'B7', '한 번');
    expect(withAnswer(s, 'B7', null).answers).toEqual({});
  });

  it('after the original is closed: no more traces, answers still change', () => {
    const s = confirm(withFound(emptyNotebook(), 'K01'));
    expect(withFound(s, 'K02')).toBe(s);
    expect(withAnswer(s, 'B7', '두 번').answers.B7).toBe('두 번');
  });

  it('progress counts the six blanks open in chapter 1', () => {
    expect(lockProgress(emptyNotebook())).toEqual({ locked: 0, total: 6 });
    expect(lockProgress(answerAll(emptyNotebook(), ['B1', 'B2', 'B3']))).toEqual({ locked: 3, total: 6 });
  });

  it('evidence keeps found order; moments follow found traces (T2 by K04 only)', () => {
    expect(evidenceFor(blankDef('B1'), ['K06', 'K01', 'K04'])).toEqual(['K06', 'K04']);
    expect(availableTableaux(['K08', 'K01'])).toEqual(['T1', 'T3']);
    expect(availableTableaux(['K04'])).toEqual(['T2']);
    expect(availableTableaux(['K05', 'K02', 'K03', 'K06', 'K07'])).toEqual([]);
  });

  it('save shape: locks only on right answers, options only from the blank', () => {
    expect(isLedgerShape({ B1: right('B1') }, [])).toBe(true);
    expect(isLedgerShape({ B1: wrong('B1') }, ['B1'])).toBe(false);
    expect(isLedgerShape({ B1: '없는 보기' }, [])).toBe(false);
    expect(isLedgerShape({ B5: '아무 말' }, [])).toBe(false);
    expect(isLedgerShape({}, ['B1', 'B1'])).toBe(false);
  });

  it('the blanks keep the spec: six open with an answer among three options, ④ and ⑧ share their options', () => {
    const open = LEDGER_BLANKS.filter((b) => b.opensIn === 1);
    expect(open.map((b) => b.id)).toEqual(['B1', 'B2', 'B3', 'B4', 'B7', 'B8']);
    for (const b of open) {
      expect(b.options).toHaveLength(3);
      expect(b.options).toContain(b.answer);
    }
    expect(blankDef('B4').options).toEqual(blankDef('B8').options);
  });

  it('trace notes say what is seen, not what it proves', () => {
    const note = (id: MarkId) => LETTER_MARKS.find((m) => m.id === id)!.gugyeok;
    expect(note('K05')).not.toMatch(/같/);
    expect(note('K06')).not.toMatch(/젊/);
    expect(note('K08')).not.toMatch(/건네/);
  });
});

function mountView() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const view = new NotebookView();
  view.mount(root);
  const cb = { answer: vi.fn(), confirm: vi.fn(), tableau: vi.fn(), toggle: vi.fn() };
  view.onAnswer(cb.answer);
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

describe('NotebookView (the original open)', () => {
  it('shows the two questions, nine blanks, later blanks without buttons, no K ids', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ ...emptyNotebook(), found: ['K01', 'K04', 'K07'] });
    const text = t.q('.notebook').textContent!;
    for (const q of NOTEBOOK_QUESTIONS) expect(text).toContain(q);
    expect(t.qa('.nb-blank')).toHaveLength(9);
    expect(t.qa('.nb-blank.later')).toHaveLength(3);
    expect(t.qa('.nb-blank.later button')).toHaveLength(0);
    expect(t.qa('.nb-found-item').map((li) => li.textContent)).toEqual(['K01', 'K04', 'K07'].map((id) => gugyeok(id as MarkId)));
    expect(text).toContain('찾은 흔적 3 / 8');
    expect(text).toContain('굳은 칸 0 / 6');
    expect(text).not.toMatch(/K0\d/);
  });

  it('no blank row shows a trace (the player connects them)', () => {
    const t = mountView();
    t.view.show();
    t.view.render({ ...emptyNotebook(), found: ALL });
    for (const row of t.qa('.nb-blank')) for (const id of ALL) expect(row.textContent).not.toContain(gugyeok(id));
  });

  it('picking: open a blank, click an option or press its digit, or clear it', () => {
    const t = mountView();
    t.view.show();
    t.view.render(emptyNotebook());
    t.q<HTMLButtonElement>('[data-key="answer-B7"]').click();
    t.q<HTMLButtonElement>('[data-key="option-B7-1"]').click();
    expect(t.cb.answer).toHaveBeenLastCalledWith('B7', '두 번');
    t.view.render(withAnswer(emptyNotebook(), 'B7', '두 번'));
    t.q<HTMLButtonElement>('[data-key="answer-B7"]').click();
    t.key('Digit3');
    expect(t.cb.answer).toHaveBeenLastCalledWith('B7', '세 번');
    t.q<HTMLButtonElement>('[data-key="answer-B7"]').click();
    t.q<HTMLButtonElement>('[data-key="clear-B7"]').click();
    expect(t.cb.answer).toHaveBeenLastCalledWith('B7', null);
  });

  it('locked blank ignores clicks and keys', () => {
    const t = mountView();
    t.view.show();
    t.view.render(answerAll(emptyNotebook(), ['B1', 'B2', 'B3']));
    const b = t.q<HTMLButtonElement>('[data-key="answer-B1"]');
    expect(b.disabled).toBe(true);
    expect(b.closest('.nb-blank')!.classList.contains('nb-locked')).toBe(true);
    b.click();
    t.key('Digit2');
    t.key('Backspace');
    expect(t.qa('.nb-options')).toHaveLength(0);
    expect(t.cb.answer).not.toHaveBeenCalled();
  });

  it('playLock marks the batch for a moment', () => {
    vi.useFakeTimers();
    try {
      const t = mountView();
      t.view.show();
      t.view.render(answerAll(emptyNotebook(), ['B1', 'B2', 'B3']));
      t.view.playLock(['B1', 'B2', 'B3']);
      expect(t.qa('.nb-blank.nb-locking')).toHaveLength(3);
      vi.advanceTimersByTime(700);
      expect(t.qa('.nb-blank.nb-locking')).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('closing the original asks once; 더 본다 cancels; nothing found is allowed', () => {
    const t = mountView();
    t.view.show();
    t.view.render(emptyNotebook());
    t.q<HTMLButtonElement>('[data-key="close"]').click();
    expect(t.q('.nb-ask-text').textContent).toContain('찾은 흔적 0 / 8');
    t.q<HTMLButtonElement>('[data-key="close-no"]').click();
    expect(t.cb.confirm).not.toHaveBeenCalled();
    t.q<HTMLButtonElement>('[data-key="close"]').click();
    t.q<HTMLButtonElement>('[data-key="close-yes"]').click();
    expect(t.cb.confirm).toHaveBeenCalledTimes(1);
  });

  it('Enter on the sheet (not a button) does not close the original', () => {
    const t = mountView();
    t.view.show();
    t.view.render(emptyNotebook());
    t.key('Enter', document.body);
    expect(t.cb.confirm).not.toHaveBeenCalled();
  });
});

describe('NotebookView (after the original is closed)', () => {
  const done = (found: MarkId[]): NotebookState => ({ ...emptyNotebook(), found, confirmed: true });

  it('no close button; blanks still answerable; 장면 열기 for the moments the found traces open', () => {
    const t = mountView();
    t.view.show();
    t.view.render(done(['K01', 'K02', 'K05', 'K08']));
    expect(t.q('[data-key="close"]')).toBeNull();
    expect(t.q<HTMLButtonElement>('[data-key="answer-B7"]').disabled).toBe(false);
    const open = t.qa('.nb-open');
    expect(open.map((b) => b.dataset.key)).toEqual(['open-T1', 'open-T3']);
    open[0]!.click();
    open[1]!.click();
    expect(t.cb.tableau.mock.calls.map((c) => c[0])).toEqual(['T1', 'T3']);
  });

  it('Esc and N ask to close it', () => {
    const t = mountView();
    t.view.show();
    t.view.render(done(ALL));
    t.view.setTabEnabled(true);
    t.key('Escape');
    t.key('KeyN');
    expect(t.cb.toggle).toHaveBeenCalledTimes(2);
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
    t.view.render(done(ALL));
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
