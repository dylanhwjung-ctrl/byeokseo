import type { CharacterSlot, Renderer, StageState } from '../types';

import corridorNightUrl from '../../assets/flat/corridor_night.svg?url';

const BG_MANIFEST: Record<string, string> = {
  corridor_night: corridorNightUrl,
};

/** Colour overlay (CSS background) + filter per light preset. */
const LIGHTS: Record<string, { tint: string; filter: string }> = {
  noon: { tint: 'rgba(255, 244, 214, 0.08)', filter: 'brightness(1.1) saturate(1)' },
  afternoon: { tint: 'rgba(255, 190, 110, 0.18)', filter: 'brightness(1) saturate(1.05)' },
  dusk: { tint: 'rgba(120, 60, 90, 0.35)', filter: 'brightness(0.8) saturate(0.9)' },
  night_lantern: { tint: 'rgba(40, 14, 8, 0.45)', filter: 'brightness(0.65) saturate(0.95) sepia(0.2)' },
};

/**
 * Horizontal centre of each character slot, as a fraction of the stage width. Portraits are
 * bottom-aligned, PORTRAIT_VH tall and (placeholder art) half as wide.
 */
export const FLAT_SLOT_X = { left: 0.25, center: 0.5, right: 0.75 } as const;
const PORTRAIT_VH = 74;

/**
 * Camera = `scale(s) translate(x%, y%)` of the whole set (background + characters) about its centre.
 * Close-ups centre on their character's slot (정언각 stands right, 윤서하 left; see src/scenes/cast.ts)
 * and shift down a little so the head sits in the upper half, above the dialogue box.
 */
export const FLAT_CAMS: Readonly<Record<string, { scale: number; x: number; y: number }>> = {
  corridor_entry: { scale: 1, x: 0, y: 0 },
  corridor_center_two_shot: { scale: 1.25, x: 0, y: -2 },
  jeong_closeup: { scale: 1.8, x: -22, y: 6 },
  yun_closeup: { scale: 1.8, x: 22, y: 6 },
  courtyard_dark: { scale: 1.1, x: 0, y: 4 },
};

/** Where a point at stage fraction `x` ends up on screen (0 = left edge, 1 = right edge) under a cam. */
export function flatScreenX(cam: string, x: number): number {
  const c = Object.prototype.hasOwnProperty.call(FLAT_CAMS, cam) ? FLAT_CAMS[cam] : { scale: 1, x: 0 };
  return 0.5 + c.scale * (x - 0.5 + c.x / 100);
}

const TRANSITION_MS = 1200;
const IDENTITY = 'scale(1) translate(0%, 0%)';

function reducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export class FlatRenderer implements Renderer {
  private transitionMs: number;

  constructor(opts: { transitionMs?: number } = {}) {
    this.transitionMs = opts.transitionMs ?? TRANSITION_MS;
  }

  private root: HTMLDivElement | null = null;
  /** The camera-moved set: background image + characters (light filter applies to both). */
  private world: HTMLDivElement | null = null;
  private img: HTMLImageElement | null = null;
  private tint: HTMLDivElement | null = null;
  private chars: HTMLDivElement | null = null;
  private warned = new Set<string>();

  async mount(host: HTMLElement): Promise<void> {
    const root = document.createElement('div');
    root.className = 'flat-root';
    root.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#0b0907;';

    const world = document.createElement('div');
    world.className = 'flat-world';
    world.style.cssText = `position:absolute;inset:0;transform-origin:center;transform:${IDENTITY};`;

    const img = document.createElement('img');
    img.className = 'flat-bg';
    img.alt = '';
    img.draggable = false;
    img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
    img.hidden = true;

    const tint = document.createElement('div');
    tint.className = 'flat-tint';
    tint.style.cssText = 'position:absolute;inset:0;pointer-events:none;transition:background 1.2s ease;';

    const chars = document.createElement('div');
    chars.className = 'flat-chars';
    chars.style.cssText = 'position:absolute;inset:0;pointer-events:none;';

    world.append(img, chars);
    root.append(world, tint);
    host.append(root);
    this.root = root;
    this.world = world;
    this.img = img;
    this.tint = tint;
    this.chars = chars;
  }

  private warnOnce(kind: string, id: string): void {
    const key = `${kind}:${id}`;
    if (this.warned.has(key)) return;
    this.warned.add(key);
    console.warn(`[flat] unknown ${kind} id "${id}"`);
  }

  async applyStage(e: StageState): Promise<void> {
    const { world, img, tint } = this;
    if (!world || !img || !tint) return;
    const dur = reducedMotion() ? 0 : this.transitionMs;

    if (e.bg !== undefined) {
      const src = BG_MANIFEST[e.bg];
      if (src) {
        if (img.getAttribute('src') !== src) img.setAttribute('src', src);
        img.hidden = false;
      } else {
        this.warnOnce('bg', e.bg);
        img.removeAttribute('src');
        img.hidden = true;
      }
    }

    if (e.light !== undefined) {
      const l = LIGHTS[e.light];
      if (l) {
        tint.style.background = l.tint;
        world.style.filter = l.filter;
      } else {
        this.warnOnce('light', e.light);
        tint.style.background = 'transparent';
        world.style.filter = '';
      }
    }

    if (e.cam !== undefined) {
      const c = Object.prototype.hasOwnProperty.call(FLAT_CAMS, e.cam) ? FLAT_CAMS[e.cam] : undefined;
      if (!c) this.warnOnce('cam', e.cam);
      const transform = c ? `scale(${c.scale}) translate(${c.x}%, ${c.y}%)` : IDENTITY;
      const changed = world.style.transform !== transform;
      world.style.transition = dur ? `transform ${dur}ms ease-in-out` : 'none';
      world.style.transform = transform;
      if (dur && changed) await this.waitTransition(world, dur);
    }
  }

  /** Resolves on transitionend, or after a timeout fallback (jsdom never fires it). */
  private waitTransition(el: HTMLElement, ms: number): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(t);
        el.removeEventListener('transitionend', onEnd);
        resolve();
      };
      const onEnd = (ev: Event) => {
        if ((ev as TransitionEvent).propertyName === 'transform') done();
      };
      const t = setTimeout(done, ms + 100);
      el.addEventListener('transitionend', onEnd);
    });
  }

  setCharacters(chars: CharacterSlot[]): void {
    if (!this.chars) return;
    this.chars.replaceChildren();
    for (const c of chars) {
      const wrap = document.createElement('div');
      wrap.className = `flat-char ${c.slot}`;
      wrap.dataset.id = c.id;
      wrap.style.cssText =
        `position:absolute;bottom:0;left:${FLAT_SLOT_X[c.slot] * 100}%;height:${PORTRAIT_VH}vh;` +
        'transform:translateX(-50%);';
      const im = document.createElement('img');
      im.src = c.portrait;
      im.alt = '';
      im.draggable = false;
      im.style.cssText = 'height:100%;width:auto;display:block;';
      // Portraits are drawn facing screen-right; the right-slot character turns to face the others.
      if (c.slot === 'right') im.style.transform = 'scaleX(-1)';
      wrap.append(im);
      this.chars.append(wrap);
    }
  }

  onFatal(_cb: (err: Error) => void): void {
    // flat has no fatal conditions of its own
  }

  dispose(): void {
    this.root?.remove();
    this.root = this.world = this.img = this.tint = this.chars = null;
  }
}
