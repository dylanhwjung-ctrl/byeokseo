// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { DioramaRenderer } from '../../src/render/diorama/DioramaRenderer';
import { labScene } from '../../src/render/diorama/scenes/labScene';
import { defaultViewpoint, findViewpoint } from '../../src/render/diorama/viewpoints';
import { VOID_COLOR } from '../../src/render/diorama/lightPresets';

// No WebGL here: only the paths that never create a WebGLRenderer are exercised.
describe('DioramaRenderer without WebGL', () => {
  it('mount after dispose attaches nothing and resolves', async () => {
    const host = document.createElement('div');
    const r = new DioramaRenderer({ scenes: [labScene] });
    r.dispose();
    await expect(r.mount(host)).resolves.toBeUndefined();
    expect(host.childElementCount).toBe(0);
  });

  it('applyStage before mount is a harmless no-op', async () => {
    const r = new DioramaRenderer({ scenes: [labScene] });
    await expect(r.applyStage({ bg: 'lab', cam: 'lab_wide', light: 'dusk' })).resolves.toBeUndefined();
    r.dispose();
  });
});

describe('viewpoints', () => {
  it('resolves lab viewpoints and falls back for unknown ids', () => {
    expect(findViewpoint(labScene, 'lab_close')).toEqual(labScene.viewpoints.lab_close);
    expect(findViewpoint(labScene, 'nope')).toBeNull();
    expect(findViewpoint(labScene, 'toString')).toBeNull();
    expect(findViewpoint(null, 'lab_wide')).toBeNull();
    expect(defaultViewpoint(labScene)).toEqual(labScene.viewpoints.lab_wide);
    expect(defaultViewpoint(null).pos).toHaveLength(3);
  });
});

describe('empty set (no bg yet / unknown bg)', () => {
  // Internals reached directly: no WebGLRenderer is needed to build or clear a set.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const internals = (r: DioramaRenderer) => r as any;

  it('is a dark void matching the flat background, not a lit floor', () => {
    const r = new DioramaRenderer({ scenes: [labScene] });
    const i = internals(r);
    i.applyLight(i.lightNow);
    i.enterScene(undefined);
    expect(i.stageObjects).toEqual([]);
    expect(i.scene.children.filter((o: { type: string }) => o.type === 'Mesh')).toEqual([]);
    expect(i.fog.color.getHexString()).toBe(VOID_COLOR.slice(1));
    r.dispose();
  });

  it('unknown bg also gives the void; a known bg restores the preset fog', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const r = new DioramaRenderer({ scenes: [labScene] });
    const i = internals(r);
    i.enterScene('nope');
    expect(i.fog.color.getHexString()).toBe(VOID_COLOR.slice(1));
    i.enterScene('lab');
    expect(i.stageObjects.length).toBeGreaterThan(0);
    expect(`#${i.fog.color.getHexString()}`).toBe(i.lightNow.fogColor);
    r.dispose();
    warn.mockRestore();
  });
});
