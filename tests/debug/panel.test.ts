// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mountDebugPanel } from '../../src/debug/panel';
import { DEBUG_PRESETS, presetFromParams } from '../../src/debug/presets';
import { showBanner } from '../../src/ui/banner';

function setup() {
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  const runtime = { jumpTo: vi.fn(), advance: vi.fn() };
  const panel = mountDebugPanel(root, runtime);
  const $ = <T extends HTMLElement>(sel: string) => panel.el.querySelector<T>(sel)!;
  return { root, runtime, panel, $ };
}
const backquote = (target: EventTarget = document) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: '`', code: 'Backquote', bubbles: true, cancelable: true }));

let disposers: (() => void)[] = [];
beforeEach(() => {
  for (const d of disposers) d();
  disposers = [];
});
function mount() {
  const s = setup();
  disposers.push(() => s.panel.dispose());
  return s;
}

describe('debug panel', () => {
  it('is hidden until the backquote key toggles it', () => {
    const { panel } = mount();
    expect(panel.el.hidden).toBe(true);
    expect(panel.el.style.display).toBe('none'); // inline display must not defeat [hidden]
    backquote();
    expect(panel.el.hidden).toBe(false);
    expect(panel.el.style.display).toBe('grid');
    backquote();
    expect(panel.el.hidden).toBe(true);
    expect(panel.el.style.display).toBe('none');
  });

  it('toggles by key code too (Korean layout types ₩ on that key)', () => {
    const { panel } = mount();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: '₩', code: 'Backquote', bubbles: true }));
    expect(panel.el.hidden).toBe(false);
  });

  it('backquote typed in the scene field does not toggle', () => {
    const { panel, $ } = mount();
    backquote();
    backquote($('input'));
    expect(panel.el.hidden).toBe(false);
  });

  it('offers scenes 1-1..1-8 and exactly the ch1_start preset', () => {
    const { $ } = mount();
    const scenes = [...$<HTMLSelectElement>('select[name=scene]').options].map((o) => o.value);
    expect(scenes).toEqual(['1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '1-7', '1-8']);
    const presets = [...$<HTMLSelectElement>('select[name=preset]').options].map((o) => o.value);
    expect(presets).toEqual(['ch1_start']);
  });

  it('jump calls jumpTo(scene, preset) then advance', () => {
    const { runtime, $ } = mount();
    $<HTMLSelectElement>('select[name=scene]').value = '1-5';
    $<HTMLSelectElement>('select[name=preset]').value = 'ch1_start';
    $<HTMLButtonElement>('button').click();
    expect(runtime.jumpTo).toHaveBeenCalledWith('1-5', { ...DEBUG_PRESETS.ch1_start });
    expect(runtime.advance).toHaveBeenCalledTimes(1);
    expect(runtime.jumpTo.mock.invocationCallOrder[0]).toBeLessThan(runtime.advance.mock.invocationCallOrder[0]);
  });

  it('free text scene id wins over the select', () => {
    const { runtime, $ } = mount();
    $<HTMLInputElement>('input').value = ' 2-3 ';
    $<HTMLButtonElement>('button').click();
    expect(runtime.jumpTo).toHaveBeenCalledWith('2-3', { ...DEBUG_PRESETS.ch1_start });
  });

  it('shows the error and does not advance when the jump fails', () => {
    const { runtime, $ } = mount();
    runtime.jumpTo.mockImplementation(() => {
      throw new Error('Unknown scene: 9-9');
    });
    $<HTMLInputElement>('input').value = '9-9';
    $<HTMLButtonElement>('button').click();
    expect(runtime.advance).not.toHaveBeenCalled();
    expect($('output').textContent).toContain('Unknown scene: 9-9');
  });

  it('dispose removes the panel and its key listener', () => {
    const { panel, root } = setup();
    panel.dispose();
    expect(root.contains(panel.el)).toBe(false);
    backquote();
    expect(panel.el.hidden).toBe(true);
  });
});

describe('presetFromParams (?scene=…&preset=…)', () => {
  it('reads scene and a known preset', () => {
    expect(presetFromParams(new URLSearchParams('scene=1-5&preset=ch1_start'))).toEqual({
      scene: '1-5',
      preset: { ...DEBUG_PRESETS.ch1_start },
    });
  });
  it('defaults to 1-1 with no preset; unknown preset is dropped with a warning', () => {
    expect(presetFromParams(new URLSearchParams(''))).toEqual({ scene: '1-1', preset: undefined });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = presetFromParams(new URLSearchParams('scene=1-5&preset=nope'));
    expect(r).toMatchObject({ scene: '1-5', preset: undefined });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    // The warning is also returned so the page can show it on screen (not only in the console).
    expect(r.warning).toContain('"nope"');
    expect(r.warning).toContain('ch1_start');
    expect(presetFromParams(new URLSearchParams('scene=1-5&preset=ch1_start')).warning).toBeUndefined();
  });
});

describe('showBanner', () => {
  it('shows a visible alert that is dismissed by a click or after its timeout', () => {
    vi.useFakeTimers();
    try {
      const root = document.createElement('div');
      const el = showBanner(root, 'preset "nope"', 1000);
      expect(root.contains(el)).toBe(true);
      expect(el.getAttribute('role')).toBe('alert');
      expect(el.textContent).toBe('preset "nope"');
      el.click();
      expect(root.contains(el)).toBe(false);
      const el2 = showBanner(root, 'x', 1000);
      vi.advanceTimersByTime(1001);
      expect(root.contains(el2)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
