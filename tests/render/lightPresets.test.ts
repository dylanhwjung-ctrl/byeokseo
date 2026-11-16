import { describe, it, expect } from 'vitest';
import { LIGHT_PRESETS, lerpPreset } from '../../src/render/diorama/lightPresets';

describe('light presets', () => {
  it('has exactly the four time-of-day presets', () => {
    expect(Object.keys(LIGHT_PRESETS).sort()).toEqual(['afternoon', 'dusk', 'night_lantern', 'noon']);
  });

  it('lerpPreset midpoint', () => {
    const a = LIGHT_PRESETS.noon;
    const b = LIGHT_PRESETS.dusk;
    const m = lerpPreset(a, b, 0.5);
    for (let i = 0; i < 3; i++) expect(m.sunDir[i]).toBeCloseTo((a.sunDir[i] + b.sunDir[i]) / 2);
    expect(m.sunIntensity).toBeCloseTo((a.sunIntensity + b.sunIntensity) / 2);
    expect(m.fogDensity).toBeCloseTo((a.fogDensity + b.fogDensity) / 2);
    // colours: each sRGB channel is the midpoint (±1 for rounding)
    const ch = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    for (const key of ['sunColor', 'ambient', 'fogColor'] as const) {
      for (let i = 0; i < 3; i++) {
        expect(Math.abs(ch(m[key], i) - (ch(a[key], i) + ch(b[key], i)) / 2)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('lerpPreset endpoints return the presets and clamp t', () => {
    expect(lerpPreset(LIGHT_PRESETS.noon, LIGHT_PRESETS.dusk, 0)).toEqual(LIGHT_PRESETS.noon);
    expect(lerpPreset(LIGHT_PRESETS.noon, LIGHT_PRESETS.dusk, 1)).toEqual(LIGHT_PRESETS.dusk);
    expect(lerpPreset(LIGHT_PRESETS.noon, LIGHT_PRESETS.dusk, 2)).toEqual(LIGHT_PRESETS.dusk);
  });

  it('night preset has fog', () => {
    expect(LIGHT_PRESETS.night_lantern.fogDensity).toBeGreaterThan(0);
  });
});
