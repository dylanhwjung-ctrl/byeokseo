import type { World } from './engine/World';

/** The words on the failure notices (one-bit: paper on ink). */
export const FAILURE_TEXT = {
  fatal: '화면을 다시 불러와야 합니다',
  reload: '다시 불러오기',
  restart: '처음부터',
  noWebGL: '이 시험 장면은 3D가 필요합니다',
} as const;

/** No WebGL2: the game cannot start; this notice replaces everything in `host`. */
export function showNoWebGL(host: HTMLElement): HTMLElement {
  const el = host.ownerDocument.createElement('div');
  el.className = 'no-webgl';
  el.setAttribute('role', 'alert');
  el.textContent = FAILURE_TEXT.noWebGL;
  host.replaceChildren(el);
  return el;
}

/**
 * "화면을 다시 불러와야 합니다" with a "다시 불러오기" button (calls `reload`), over everything in
 * `host` (the dead canvas stays underneath), and a small "처음부터" (calls `restart`: clear the save
 * and reload) for when the save itself keeps failing. Only one at a time.
 */
export function showReloadNotice(host: HTMLElement, reload: () => void, restart?: () => void): HTMLElement {
  const existing = host.querySelector<HTMLElement>('.fatal-notice');
  if (existing) return existing;
  const doc = host.ownerDocument;
  const el = doc.createElement('div');
  el.className = 'fatal-notice';
  el.setAttribute('role', 'alert');
  const text = doc.createElement('p');
  text.className = 'fatal-text';
  text.textContent = FAILURE_TEXT.fatal;
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'fatal-reload';
  btn.textContent = FAILURE_TEXT.reload;
  btn.addEventListener('click', () => reload());
  el.append(text, btn);
  if (restart) {
    const again = doc.createElement('button');
    again.type = 'button';
    again.className = 'fatal-restart';
    again.textContent = FAILURE_TEXT.restart;
    again.addEventListener('click', () => restart());
    el.append(again);
  }
  host.append(el);
  btn.focus();
  return el;
}

/**
 * When the World fails (a WebGL context loss, an error in a frame): save at once, then the
 * reload notice. After the reload the game continues from that save. Reported once.
 */
export function wireFatal(
  world: Pick<World, 'onFatal'>,
  opts: { host: HTMLElement; saveNow(): void; reload(): void; restart?(): void },
): void {
  let reported = false;
  world.onFatal(() => {
    if (reported) return;
    reported = true;
    try {
      opts.saveNow();
    } catch (err) {
      console.error('[fatal] cannot save before the reload notice', err);
    }
    showReloadNotice(opts.host, opts.reload, opts.restart && (() => opts.restart!()));
  });
}
