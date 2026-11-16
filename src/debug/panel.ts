import type { StoryRuntime } from '../story/runtime';
import { DEBUG_PRESETS, DEBUG_SCENES, isDebugPresetId } from './presets';

export interface DebugPanel {
  readonly el: HTMLElement;
  toggle(): void;
  dispose(): void;
}

/** True for keys typed into a text field / editable element (they must not toggle the panel). */
function isTextEntry(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return true;
  const ce = el.closest?.('[contenteditable]');
  return !!ce && ce.getAttribute('contenteditable') !== 'false';
}

/**
 * Scene jump + state preset panel. Mounted only with `?debug=1` (see main.ts); starts hidden and is
 * toggled by the backquote key (by key code, so it also works on a Korean layout that types ₩ there).
 */
export function mountDebugPanel(
  root: HTMLElement,
  runtime: Pick<StoryRuntime, 'jumpTo' | 'advance'>,
): DebugPanel {
  const el = document.createElement('form');
  el.className = 'debug-panel';
  el.setAttribute('aria-label', '디버그: 장면 점프');
  el.style.cssText = [
    'position:fixed', 'top:8px', 'left:8px', 'z-index:1000', 'gap:6px',
    'grid-template-columns:auto 1fr', 'align-items:center', 'padding:10px 12px', 'max-width:calc(100vw - 16px)',
    'background:rgba(16,13,10,0.92)', 'color:#efe0bd', 'border:1px solid #6b5a40', 'border-radius:4px',
    'font:13px/1.4 system-ui,sans-serif',
  ].join(';');

  const label = (text: string, control: HTMLElement) => {
    const l = document.createElement('label');
    l.textContent = text;
    el.append(l, control);
  };

  const sceneSel = document.createElement('select');
  sceneSel.name = 'scene';
  for (const id of DEBUG_SCENES) sceneSel.append(new Option(id, id));
  label('장면', sceneSel);

  const sceneText = document.createElement('input');
  sceneText.type = 'text';
  sceneText.name = 'sceneText';
  sceneText.placeholder = '직접 입력 (예: 2-3)';
  sceneText.size = 12;
  label('ID', sceneText);

  const presetSel = document.createElement('select');
  presetSel.name = 'preset';
  for (const id of Object.keys(DEBUG_PRESETS)) presetSel.append(new Option(id, id));
  label('상태', presetSel);

  const jump = document.createElement('button');
  jump.type = 'submit';
  jump.textContent = '점프';
  jump.style.gridColumn = '1 / -1';
  el.append(jump);

  const status = document.createElement('output');
  status.style.cssText = 'grid-column:1 / -1;min-height:1.2em;color:#d9a37a;';
  el.append(status);

  function doJump(): void {
    const scene = sceneText.value.trim() || sceneSel.value;
    const presetId = presetSel.value;
    const preset = isDebugPresetId(presetId) ? { ...DEBUG_PRESETS[presetId] } : undefined;
    try {
      runtime.jumpTo(scene, preset);
    } catch (err) {
      status.textContent = err instanceof Error ? err.message : String(err);
      return;
    }
    status.textContent = `→ ${scene} (${presetId})`;
    // Hand the keyboard back to the story: Space/Enter on a focused button would re-jump.
    (document.activeElement as HTMLElement | null)?.blur?.();
    runtime.advance();
  }

  const onSubmit = (ev: Event) => {
    ev.preventDefault();
    doJump();
  };
  el.addEventListener('submit', onSubmit);
  // jsdom and some browsers do not submit a form that is not connected; click covers both
  const onClick = (ev: MouseEvent) => {
    ev.preventDefault();
    doJump();
  };
  jump.addEventListener('click', onClick);

  // An inline `display` would override the `hidden` attribute, so set both together.
  const setHidden = (hidden: boolean) => {
    el.hidden = hidden;
    el.style.display = hidden ? 'none' : 'grid';
  };
  setHidden(true);
  const toggle = () => setHidden(!el.hidden);
  const onKey = (ev: KeyboardEvent) => {
    if (ev.code !== 'Backquote' && ev.key !== '`') return;
    if (ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || isTextEntry(ev.target)) return;
    ev.preventDefault();
    toggle();
  };
  document.addEventListener('keydown', onKey);
  root.append(el);

  return {
    el,
    toggle,
    dispose() {
      document.removeEventListener('keydown', onKey);
      el.removeEventListener('submit', onSubmit);
      jump.removeEventListener('click', onClick);
      el.remove();
    },
  };
}
