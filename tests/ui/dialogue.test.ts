// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { mountUI } from '../../src/ui/dialogue';
import { parseInline } from '../../src/ui/inline';

function fake() {
  const bus = new EventBus<StoryEvent>();
  const runtime = { advance: vi.fn(), choose: vi.fn() };
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  return { bus, runtime, root };
}
let mounted: { dispose(): void }[] = [];
function mount(opts: Parameters<typeof mountUI>[3] = { typeSpeed: 0 }) {
  const f = fake();
  mounted.push(mountUI(f.root, f.runtime as unknown as StoryRuntime, f.bus, opts));
  return f;
}
const line = (text: string, speaker: string | null = null, system = false): StoryEvent => ({
  type: 'line', speaker, text, system,
});
const key = (k: string) => document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const q = (root: HTMLElement, sel: string) => root.querySelector<HTMLElement>(sel)!;

beforeEach(() => {
  for (const m of mounted) m.dispose();
  mounted = [];
  document.body.replaceChildren();
});

describe('dialogue', () => {
  it('creates #stage and #ui containers', () => {
    const { root } = mount();
    expect(root.querySelector('#stage')).not.toBeNull();
    expect(root.querySelector('#ui')).not.toBeNull();
  });

  it('shows speaker and text', () => {
    const { bus, root } = mount();
    bus.emit(line('"영감, 아룁니다."', '정언각'));
    expect(q(root, '.name-plate').textContent).toBe('정언각');
    expect(q(root, '.name-plate').hidden).toBe(false);
    expect(q(root, '.dialogue-text').textContent).toBe('"영감, 아룁니다."');
  });

  it('hides the name plate for narration', () => {
    const { bus, root } = mount();
    bus.emit(line('밤이 깊었다.'));
    expect(q(root, '.name-plate').hidden).toBe(true);
  });

  it('renders **bold** as strong and escapes everything else', () => {
    const { bus, root } = mount();
    bus.emit(line('**1547년 밤** <b>x</b> 짝없는 ** 별'));
    const t = q(root, '.dialogue-text');
    expect(t.querySelectorAll('strong').length).toBe(1);
    expect(t.querySelector('strong')!.textContent).toBe('1547년 밤');
    expect(t.querySelector('b')).toBeNull();
    expect(t.textContent).toBe('1547년 밤 <b>x</b> 짝없는 ** 별');
  });

  it('parseInline keeps unpaired ** literal', () => {
    expect(parseInline('a ** b')).toEqual([{ text: 'a ** b', bold: false }]);
  });

  it('system lines hidden by default and auto-skipped', () => {
    const { bus, runtime, root } = mount();
    bus.emit(line('[조건: x]', null, true));
    expect(runtime.advance).toHaveBeenCalledTimes(1);
    expect(q(root, '.dialogue-box').hidden).toBe(true);
  });

  it('system lines visible in debug mode, with prefix', () => {
    const { bus, runtime, root } = mount({ typeSpeed: 0, debug: true });
    bus.emit(line('시스템 문구', null, true));
    expect(runtime.advance).not.toHaveBeenCalled();
    expect(q(root, '.dialogue-text').textContent).toBe('[시스템] 시스템 문구');
    expect(q(root, '.dialogue-box').classList.contains('system')).toBe(true);
  });

  it('advances on click, Space and Enter', () => {
    const { bus, runtime, root } = mount();
    bus.emit(line('하나'));
    q(root, '.dialogue-box').click();
    key(' ');
    key('Enter');
    expect(runtime.advance).toHaveBeenCalledTimes(3);
  });

  it('typewriter: input while typing completes the line, next input advances', () => {
    vi.useFakeTimers();
    try {
      const { bus, runtime, root } = mount({ typeSpeed: 40 });
      bus.emit(line('가나다라마바사아자차'));
      const t = q(root, '.dialogue-text');
      expect(t.textContent).toBe('');
      vi.advanceTimersByTime(100); // 4 chars at 40 cps
      expect(t.textContent).toBe('가나다라');
      key(' ');
      expect(t.textContent).toBe('가나다라마바사아자차');
      expect(runtime.advance).not.toHaveBeenCalled();
      key(' ');
      expect(runtime.advance).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('choices render and choose; box and keys do not advance meanwhile', () => {
    const { bus, runtime, root } = mount();
    bus.emit(line('질문'));
    bus.emit({ type: 'choices', options: [{ index: 0, text: '가' }, { index: 1, text: '나' }] });
    const btns = root.querySelectorAll<HTMLButtonElement>('.choice');
    expect(btns.length).toBe(2);
    q(root, '.dialogue-box').click();
    key(' ');
    key('Enter');
    expect(runtime.advance).not.toHaveBeenCalled();
    btns[1].click();
    expect(runtime.choose).toHaveBeenCalledWith(1);
    expect(runtime.advance).toHaveBeenCalledTimes(1);
    expect(q(root, '.choices').hidden).toBe(true);
  });

  it('number keys select choices', () => {
    const { bus, runtime } = mount();
    bus.emit({ type: 'choices', options: [{ index: 3, text: '가' }, { index: 5, text: '나' }] });
    key('2');
    expect(runtime.choose).toHaveBeenCalledWith(5);
  });

  it('end shows notice and ignores input', () => {
    const { bus, runtime, root } = mount();
    bus.emit(line('마지막'));
    bus.emit({ type: 'end' });
    expect(q(root, '.end-notice').hidden).toBe(false);
    expect(q(root, '.end-notice').textContent).toBe('— 끝 —');
    q(root, '.dialogue-box').click();
    key(' ');
    key('1');
    expect(runtime.advance).not.toHaveBeenCalled();
  });

  describe('key handler guards', () => {
    const press = (target: EventTarget, init: KeyboardEventInit) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

    it('ignores Space/Enter typed into form controls and contenteditable', () => {
      const { bus, runtime, root } = mount();
      bus.emit(line('하나'));
      const input = document.createElement('input');
      const textarea = document.createElement('textarea');
      const select = document.createElement('select');
      const button = document.createElement('button');
      const editable = document.createElement('div');
      editable.setAttribute('contenteditable', 'true');
      root.append(input, textarea, select, button, editable);
      for (const el of [input, textarea, select, button, editable]) {
        press(el, { key: ' ' });
        press(el, { key: 'Enter' });
      }
      expect(runtime.advance).not.toHaveBeenCalled();
      press(document.body, { key: ' ' });
      expect(runtime.advance).toHaveBeenCalledTimes(1);
    });

    it('does not preventDefault on keys it ignores', () => {
      const { bus, root } = mount();
      bus.emit(line('하나'));
      const input = document.createElement('input');
      root.append(input);
      const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
      input.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    });

    it('ignores auto-repeat and modified keys', () => {
      const { bus, runtime } = mount();
      bus.emit(line('하나'));
      press(document, { key: ' ', repeat: true });
      press(document, { key: 'Enter', repeat: true });
      press(document, { key: 'Enter', ctrlKey: true });
      press(document, { key: ' ', metaKey: true });
      press(document, { key: 'Enter', altKey: true });
      expect(runtime.advance).not.toHaveBeenCalled();
      press(document, { key: 'Enter', shiftKey: true }); // shift is not a command modifier
      expect(runtime.advance).toHaveBeenCalledTimes(1);
    });

    it('number keys in a text field do not pick a choice', () => {
      const { bus, runtime, root } = mount();
      bus.emit({ type: 'choices', options: [{ index: 0, text: '가' }] });
      const input = document.createElement('input');
      root.append(input);
      press(input, { key: '1' });
      press(document, { key: '1', repeat: true });
      expect(runtime.choose).not.toHaveBeenCalled();
      press(document, { key: '1' });
      expect(runtime.choose).toHaveBeenCalledWith(0);
    });

    it('number keys work while a choice button has focus (after a Tab or a click)', () => {
      const { bus, runtime, root } = mount();
      bus.emit({ type: 'choices', options: [{ index: 4, text: '가' }, { index: 7, text: '나' }] });
      const first = root.querySelector<HTMLButtonElement>('.choice')!;
      first.focus();
      press(first, { key: '2' });
      expect(runtime.choose).toHaveBeenCalledWith(7);
    });

    it('Space / Enter on a button marked data-story-keys (the closed 수첩 tab) are the story\'s "next"', () => {
      const { bus, runtime, root } = mount();
      bus.emit(line('하나'));
      const tab = document.createElement('button');
      tab.dataset.storyKeys = '';
      root.append(tab);
      const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      tab.dispatchEvent(ev);
      expect(runtime.advance).toHaveBeenCalledTimes(1);
      expect(ev.defaultPrevented).toBe(true); // so the browser does not also click the tab
      delete tab.dataset.storyKeys;
      press(tab, { key: ' ' });
      expect(runtime.advance).toHaveBeenCalledTimes(1);
    });

    it('number keys on other buttons (e.g. the debug panel) still do not pick a choice', () => {
      const { bus, runtime, root } = mount();
      bus.emit({ type: 'choices', options: [{ index: 0, text: '가' }] });
      const other = document.createElement('button');
      root.append(other);
      press(other, { key: '1' });
      expect(runtime.choose).not.toHaveBeenCalled();
    });
  });

  it('dispose removes the key, click and bus listeners', () => {
    const f = fake();
    const ui = mountUI(f.root, f.runtime as unknown as StoryRuntime, f.bus, { typeSpeed: 0 });
    f.bus.emit(line('하나'));
    ui.dispose();
    key(' ');
    q(f.root, '.dialogue-box').click();
    f.bus.emit(line('둘'));
    expect(f.runtime.advance).not.toHaveBeenCalled();
    expect(q(f.root, '.dialogue-text').textContent).toBe('하나');
  });

  it('a new line after the end (debug jump) hides the end notice', () => {
    const { bus, root } = mount();
    bus.emit({ type: 'end' });
    bus.emit(line('다시'));
    expect(q(root, '.end-notice').hidden).toBe(true);
    expect(q(root, '.dialogue-text').textContent).toBe('다시');
  });

  it('font scales with viewport (clamp on :root)', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const rootBlock = /:root\s*\{[^}]*\}/.exec(css)![0];
    expect(rootBlock).toMatch(/font-size:\s*clamp\([^)]*vh[^)]*\)/);
    expect(rootBlock).toContain('--hanji');
  });

  it('dialogue width is in rem (scales with the clamp() font on 4K), capped by the viewport', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const wrap = /\.dialogue-wrap\s*\{[^}]*\}/.exec(css)![0];
    expect(wrap).toMatch(/width:\s*min\(\s*40rem\s*,\s*calc\(100vw - 2rem\)\s*\)/);
    expect(wrap).not.toMatch(/\d+px/);
  });
});

describe('dialogue controls for the game', () => {
  it('advance() does what a click on the box does (finish typing, then next line)', () => {
    vi.useFakeTimers();
    try {
      const f = fake();
      const ui = mountUI(f.root, f.runtime as unknown as StoryRuntime, f.bus, { typeSpeed: 10 });
      mounted.push(ui);
      f.bus.emit(line('가나다라마'));
      ui.advance();
      expect(q(f.root, '.dialogue-text').textContent).toBe('가나다라마');
      expect(f.runtime.advance).not.toHaveBeenCalled();
      ui.advance();
      expect(f.runtime.advance).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('advance() does nothing while choices are shown or after the end', () => {
    const f = fake();
    const ui = mountUI(f.root, f.runtime as unknown as StoryRuntime, f.bus, { typeSpeed: 0 });
    mounted.push(ui);
    f.bus.emit({ type: 'choices', options: [{ index: 0, text: '가' }] });
    ui.advance();
    f.bus.emit({ type: 'end' });
    ui.advance();
    expect(f.runtime.advance).not.toHaveBeenCalled();
  });

  it('waiting is true only while a shown line waits for the player; choosing while choices are up', () => {
    const f = fake();
    const ui = mountUI(f.root, f.runtime as unknown as StoryRuntime, f.bus, { typeSpeed: 0 });
    mounted.push(ui);
    expect(ui.waiting).toBe(false);
    f.bus.emit(line('하나'));
    expect(ui.waiting).toBe(true);
    expect(ui.choosing).toBe(false);
    f.bus.emit({ type: 'choices', options: [{ index: 0, text: '가' }] });
    expect(ui.waiting).toBe(false);
    expect(ui.choosing).toBe(true);
    f.bus.emit(line('둘'));
    expect(ui.choosing).toBe(false);
    ui.setHidden(true);
    expect(ui.waiting).toBe(false);
  });

  it('setHidden hides the box and choices; a new line shows the box again', () => {
    const f = fake();
    const ui = mountUI(f.root, f.runtime as unknown as StoryRuntime, f.bus, { typeSpeed: 0 });
    mounted.push(ui);
    f.bus.emit(line('하나'));
    ui.setHidden(true);
    expect(q(f.root, '.dialogue-box').hidden).toBe(true);
    key(' ');
    q(f.root, '.dialogue-box').click();
    expect(f.runtime.advance).not.toHaveBeenCalled();
    ui.setHidden(false);
    expect(q(f.root, '.dialogue-box').hidden).toBe(false);
    ui.setHidden(true);
    f.bus.emit(line('둘'));
    expect(q(f.root, '.dialogue-box').hidden).toBe(false);
    expect(q(f.root, '.dialogue-text').textContent).toBe('둘');
  });

  it('one-bit box: paper panel, ink text, 2px ink border, no rounded corners or shadows; ink name tab', () => {
    const css = readFileSync('src/ui/styles.css', 'utf8');
    const rootBlock = /:root\s*\{[^}]*\}/.exec(css)![0];
    expect(rootBlock).toMatch(/--hanji:\s*#e9e1cf/i);
    expect(rootBlock).toMatch(/--ink:\s*#16130f/i);
    const box = /\.dialogue-box\s*\{[^}]*\}/.exec(css)![0];
    expect(box).toMatch(/background:\s*var\(--hanji\)/);
    expect(box).toMatch(/border:\s*2px solid var\(--ink\)/);
    expect(box).not.toMatch(/border-radius:\s*[1-9]/);
    expect(box).not.toMatch(/box-shadow:(?!\s*none)/);
    const plate = /\.name-plate\s*\{[^}]*\}/.exec(css)![0];
    expect(plate).toMatch(/background:\s*var\(--ink\)/);
    expect(plate).toMatch(/color:\s*var\(--hanji\)/);
    expect(plate).not.toMatch(/border-radius:\s*[1-9]/);
    expect(css).not.toMatch(/border-radius:\s*[1-9]/);
    expect(css).not.toMatch(/(box|text)-shadow:(?!\s*none)/);
  });
});

describe('with real story', () => {
  it('scene 1-1 shows 정언각 name plate on his first line', () => {
    const bus = new EventBus<StoryEvent>();
    const runtime = new StoryRuntime(storyJson, bus);
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    mountUI(root, runtime, bus, { typeSpeed: 0, debug: false });
    runtime.jumpTo('1-1');
    runtime.advance();
    let guard = 0;
    while (q(root, '.name-plate').hidden || q(root, '.name-plate').textContent !== '정언각') {
      expect(++guard).toBeLessThan(60);
      q(root, '.dialogue-box').click();
      if (root.querySelector('.choice')) break;
    }
    expect(q(root, '.name-plate').textContent).toBe('정언각');
  });
});
