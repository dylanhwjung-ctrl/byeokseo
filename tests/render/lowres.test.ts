import { describe, it, expect } from 'vitest';
import { internalSize, PALETTE } from '../../src/render/diorama/lowres';

describe('internalSize', () => {
  it('internalSize keeps 360 height', () => {
    expect(internalSize(3840, 2160)).toEqual({ w: 640, h: 360 });
    expect(internalSize(1366, 768)).toEqual({ w: 640, h: 360 });
  });
  it('keeps aspect for portrait views and survives a zero-size host', () => {
    expect(internalSize(768, 1024)).toEqual({ w: 270, h: 360 });
    expect(internalSize(0, 0)).toEqual({ w: 640, h: 360 });
  });
});

describe('PALETTE', () => {
  it('defines ink → paper tones, a red accent and a small step count', () => {
    for (const k of ['ink', 'mid', 'paper', 'accent'] as const) {
      expect(PALETTE[k]).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(PALETTE.steps).toBeGreaterThanOrEqual(3);
    expect(PALETTE.steps).toBeLessThanOrEqual(12);
  });
});
