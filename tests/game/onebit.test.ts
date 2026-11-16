import { describe, it, expect } from 'vitest';
import { bayerMatrix, canvasLayout, integerScale, ONEBIT, paletteFor } from '../../src/game/engine/OneBitPass';

describe('bayerMatrix', () => {
  it('bayer 8x8 has 64 distinct thresholds in (0,1)', () => {
    const m = bayerMatrix(8);
    expect(m).toHaveLength(64);
    expect(new Set(m).size).toBe(64);
    for (const v of m) {
      expect(v).toBeGreaterThan(0);
      expect(v).toBeLessThan(1);
    }
  });
  it('smaller sizes follow the same rule, and neighbours are far apart (ordered, not clumped)', () => {
    expect(bayerMatrix(2)).toHaveLength(4);
    expect(new Set(bayerMatrix(4)).size).toBe(16);
    const m = bayerMatrix(8);
    // Horizontal neighbours in a Bayer matrix differ by at least half the range.
    for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) {
      expect(Math.abs(m[y * 8 + x] - m[y * 8 + x + 1])).toBeGreaterThanOrEqual(0.25);
    }
  });
});

describe('paletteFor', () => {
  it("'bw' gives pure black / white", () => {
    expect(paletteFor('bw')).toEqual({ ink: '#000000', paper: '#ffffff' });
  });
  it('null (or anything else) gives 먹 / 한지', () => {
    expect(paletteFor(null)).toEqual({ ink: '#16130f', paper: '#e9e1cf' });
    expect(paletteFor('nope')).toEqual({ ink: ONEBIT.ink, paper: ONEBIT.paper });
  });
});

describe('integerScale', () => {
  it('integer scale', () => {
    expect(integerScale(1920, 1080, 360)).toBe(3);
    expect(integerScale(3840, 2160, 360)).toBe(6);
    expect(integerScale(1366, 768, 360)).toBe(2);
    expect(integerScale(640, 300, 360)).toBe(1);
  });
  it('never overflows the width of a narrow view, and survives a zero-size host', () => {
    expect(integerScale(1000, 1080, 360)).toBe(3); // internal width follows the aspect
    expect(integerScale(0, 0, 360)).toBe(1);
  });
});

describe('ONEBIT layers', () => {
  it('testimony layer has no outline and stipple', () => {
    expect(ONEBIT.layers.testimony.outline).toBe(false);
    expect(ONEBIT.layers.testimony.stipple).toBe(true);
    expect(ONEBIT.layers.testimony.ditherDensity).toBeLessThan(ONEBIT.layers.evidence.ditherDensity);
  });
  it('present and evidence have outlines and ordered dithering', () => {
    for (const l of ['present', 'evidence'] as const) {
      expect(ONEBIT.layers[l].outline).toBe(true);
      expect(ONEBIT.layers[l].stipple).toBe(false);
    }
    expect(ONEBIT.bayerSize).toBe(8);
  });
});

describe('canvasLayout', () => {
  it('centres the integer-scaled internal image in the view', () => {
    expect(canvasLayout(1920, 1080)).toEqual({ w: 640, h: 360, scale: 3, cssW: 1920, cssH: 1080, left: 0, top: 0 });
    expect(canvasLayout(1366, 768)).toEqual({ w: 640, h: 360, scale: 2, cssW: 1280, cssH: 720, left: 43, top: 24 });
  });
});
