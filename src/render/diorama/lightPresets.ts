/**
 * Time-of-day light presets. Pure data + maths (no three.js) so it runs in tests.
 * Colours are sRGB hex strings; `sunDir` points from the scene towards the sun.
 * Fog is never zero: the fog is the game's theme.
 */
export interface LightPreset {
  sunDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  ambient: string;
  fogColor: string;
  fogDensity: number;
}

export type LightPresetId = 'noon' | 'afternoon' | 'dusk' | 'night_lantern';

export const LIGHT_PRESETS: Record<LightPresetId, LightPreset> = {
  noon: {
    sunDir: [0.25, 1, 0.35],
    sunColor: '#fff2d8',
    sunIntensity: 2.4,
    ambient: '#8c8270',
    fogColor: '#cdc4ae',
    fogDensity: 0.035,
  },
  afternoon: {
    sunDir: [0.9, 0.55, 0.35],
    sunColor: '#ffcf94',
    sunIntensity: 2.0,
    ambient: '#7a6650',
    fogColor: '#c6ad84',
    fogDensity: 0.04,
  },
  dusk: {
    sunDir: [1, 0.12, 0.2],
    sunColor: '#e0784a',
    sunIntensity: 1.1,
    ambient: '#4a3946',
    fogColor: '#6b525a',
    fogDensity: 0.05,
  },
  night_lantern: {
    sunDir: [-0.35, 0.8, -0.25],
    sunColor: '#7a88a4',
    sunIntensity: 0.5,
    ambient: '#3a2e24',
    fogColor: '#2c241d',
    fogDensity: 0.07,
  },
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  let out = 0;
  for (const shift of [16, 8, 0]) {
    const c = Math.round(lerp((pa >> shift) & 0xff, (pb >> shift) & 0xff, t));
    out |= c << shift;
  }
  return `#${out.toString(16).padStart(6, '0')}`;
}

/** Linear blend of two presets; t is clamped to [0, 1]. Colours blend per sRGB channel. */
export function lerpPreset(a: LightPreset, b: LightPreset, t: number): LightPreset {
  const k = Math.min(1, Math.max(0, t));
  if (k === 0) return { ...a, sunDir: [...a.sunDir] };
  if (k === 1) return { ...b, sunDir: [...b.sunDir] };
  return {
    sunDir: [lerp(a.sunDir[0], b.sunDir[0], k), lerp(a.sunDir[1], b.sunDir[1], k), lerp(a.sunDir[2], b.sunDir[2], k)],
    sunColor: lerpHex(a.sunColor, b.sunColor, k),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, k),
    ambient: lerpHex(a.ambient, b.ambient, k),
    fogColor: lerpHex(a.fogColor, b.fogColor, k),
    fogDensity: lerp(a.fogDensity, b.fogDensity, k),
  };
}

export function isLightPresetId(id: string): id is LightPresetId {
  return Object.prototype.hasOwnProperty.call(LIGHT_PRESETS, id);
}

/**
 * The empty set (no bg yet, or an unknown bg): a dark void that matches the flat renderer's
 * background, with fog fading to the same near-black.
 */
export const VOID_COLOR = '#0b0907';

/** `p` as seen in the empty set: same lights, fog and clear colour forced to the void colour. */
export function voidOf(p: LightPreset): LightPreset {
  return { ...p, sunDir: [...p.sunDir], fogColor: VOID_COLOR };
}
