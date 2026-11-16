// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { DioramaRenderer } from '../../src/render/diorama/DioramaRenderer';
import { labScene } from '../../src/render/diorama/scenes/labScene';
import { defaultViewpoint, findViewpoint } from '../../src/render/diorama/viewpoints';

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
