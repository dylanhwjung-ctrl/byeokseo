// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import storyJson from '../../src/story/story.json';
import { EventBus } from '../../src/core/eventBus';
import type { StoryEvent } from '../../src/story/events';
import { StoryRuntime } from '../../src/story/runtime';
import { mountUI, type MountedUI } from '../../src/ui/dialogue';
import { World } from '../../src/game/engine/World';
import { resolveMove } from '../../src/game/engine/colliders';
import { FP } from '../../src/game/engine/FirstPerson';
import { LAYER_NO_OUTLINE_NO_RAY } from '../../src/game/engine/layers';
import { createSarangchae } from '../../src/game/locations/sarangchae';
import { Ch1 } from '../../src/game/chapter/ch1';
import { NotebookView } from '../../src/game/notebook/NotebookView';
import { availableTableaux, type TableauId } from '../../src/game/notebook/notebook';
import { markDef } from '../../src/game/inspect/letterContent';
import type { MarkId } from '../../src/game/inspect/marks';
import { createTableau } from '../../src/game/tableau/moments';
import { T2 } from '../../src/game/tableau/t2Study';
import { abandonTableau } from '../../src/game/tableau/tableau';
import {
  TABLEAU,
  activeTableau,
  atBoundary,
  boundsColliders,
  cardFor,
  enterTableau,
  exitTableau,
  mirrorPose,
  testimonyGrey,
  type TableauContext,
} from '../../src/game/tableau/tableau';
import { CARD, CardScreen, instantScreen, type TransitionScreen } from '../../src/game/tableau/cardScreen';

const IDS: TableauId[] = ['T1', 'T2', 'T3'];
const ctx = (slots: (MarkId | null)[] = ['K01', 'K04', 'K05', 'K08']): TableauContext => ({ slots, identified: new Set(), drawInk: false });
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

let cleanups: (() => void)[] = [];
afterEach(() => {
  for (const c of cleanups.splice(0)) c();
  vi.useRealTimers();
});

/** Builds a moment into a fresh scene (as `World.pushLocation` does). */
function built(id: TableauId, c = ctx()) {
  const t = createTableau(id, c);
  const scene = new THREE.Scene();
  t.build(scene);
  return { t, scene };
}

describe('moments: what they are', () => {
  it('layers: T1 = testimony, T2 · T3 = evidence', () => {
    expect(createTableau('T1', ctx()).layer).toBe('testimony');
    expect(createTableau('T2', ctx()).layer).toBe('evidence');
    expect(createTableau('T3', ctx()).layer).toBe('evidence');
  });

  it('faces are fog in all tableaux in chapter 1', () => {
    for (const id of IDS) {
      const { t, scene } = built(id);
      expect(t.figures.length, id).toBeGreaterThan(0);
      let faces = 0;
      scene.traverse((o) => {
        if (o.name === 'faceFog') {
          faces++;
          expect(o.visible, `${id} fog`).toBe(true);
        }
        if (o.name === 'faceFeatures') expect(o.visible, `${id} features`).toBe(false);
      });
      // Every figure with a head has a fog face (T3 shows hands only).
      const heads = t.figures.filter((f) => f.figure.root.getObjectByName('headMesh')).length;
      expect(faces, id).toBe(heads);
      if (id === 'T3') expect(heads).toBe(0);
      else expect(heads).toBeGreaterThan(0);
    }
  });

  it('T1: a palanquin, 4–6 bearers and attendants, and a young watcher; whoever rides in it is fog', () => {
    const { t, scene } = built('T1');
    const ids = t.figures.map((f) => f.id);
    const crew = ids.filter((i) => i.startsWith('bearer') || i.startsWith('attendant'));
    expect(crew.length).toBeGreaterThanOrEqual(4);
    expect(crew.length).toBeLessThanOrEqual(6);
    expect(ids).toContain('sin_dogyeom');
    expect(scene.getObjectByName('palanquin')).toBeDefined();
    expect(scene.getObjectByName('riderFog')!.layers.mask).toBe(1 << LAYER_NO_OUTLINE_NO_RAY);
  });

  it('T3: two places 3 m apart, hands only, each holding the sheet folded its own way', () => {
    const { t, scene } = built('T3');
    expect(t.figures).toHaveLength(2);
    const [a, b] = t.figures.map((f) => f.figure.root.position);
    expect(a!.distanceTo(b!)).toBeCloseTo(3, 1);
    for (const f of t.figures) expect(f.figure.root.getObjectByName('headMesh')).toBeUndefined();
    expect(scene.getObjectByName('sheetStrips')).toBeDefined();
    expect(scene.getObjectByName('sheetThirds')).toBeDefined();
  });

  it('T2 date shown only when K07 in slots', () => {
    const withDate = built('T2', ctx(['K04', 'K07', 'K01', 'K08']));
    expect(withDate.t.date).toBe('구월 십이일');
    expect(withDate.scene.getObjectByName('dateFog')).toBeUndefined();
    const without = built('T2', ctx());
    expect(without.t.date).toBeNull();
    const fog = without.scene.getObjectByName('dateFog')!;
    expect(fog).toBeDefined();
    expect(fog.layers.mask).toBe(1 << LAYER_NO_OUTLINE_NO_RAY);
    // The fog sits on the date's place on the letter.
    const spot = without.scene.getObjectByName('dateSpot')!.getWorldPosition(new THREE.Vector3());
    expect(fog.position.distanceTo(spot)).toBeLessThan(0.01);
    // Only T2 has a date.
    for (const id of ['T1', 'T3'] as const) expect(createTableau(id, ctx(['K01', 'K07', 'K08', 'K04'])).date).toBeNull();
  });

  it('T2 with K07: 九月十二日 on the paper end at the desk lip, ≥ 8 px a glyph at 360 px from where one stands', () => {
    const { t, scene } = built('T2', ctx(['K04', 'K07', 'K01', 'K08']));
    const slip = scene.getObjectByName('dateSlip') as THREE.Mesh;
    expect(slip.userData.date).toBe('九月十二日');
    expect(scene.getObjectByName('dateSlipFog')).toBeUndefined();
    scene.updateMatrixWorld(true);
    const n = [...T2.slip.text].length;
    const glyph = (T2.slip.h / (n + 0.5)) * 0.82;
    // The middle glyph's top and bottom on the slip (its local y runs up the slip).
    const mid = T2.slip.h / 2;
    const a = slip.localToWorld(new THREE.Vector3(0, mid - glyph / 2, 0));
    const b = slip.localToWorld(new THREE.Vector3(0, mid + glyph / 2, 0));
    const centre = slip.localToWorld(new THREE.Vector3(0, mid, 0));
    const px = (eye: THREE.Vector3) => {
      const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.05, 60);
      cam.position.copy(eye);
      cam.lookAt(centre);
      cam.updateMatrixWorld(true);
      const pa = a.clone().project(cam);
      const pb = b.clone().project(cam);
      return (Math.hypot(pa.x - pb.x, (pa.y - pb.y) * (9 / 16)) / 2) * 360 * (16 / 9);
    };
    // Standing by the desk (0.8 m in front of the lip), and at the moment's entry.
    const lipZ = T2.desk.z + T2.desk.d / 2;
    expect(px(new THREE.Vector3(T2.slip.x, 1.55, lipZ + 0.8))).toBeGreaterThanOrEqual(8);
    expect(px(new THREE.Vector3(t.spawn.pos.x, 1.55, t.spawn.pos.z))).toBeGreaterThanOrEqual(8);
  });

  it('T2 without K07: the paper end is blank under fog', () => {
    const { scene } = built('T2', ctx());
    const slip = scene.getObjectByName('dateSlip')!;
    expect(slip.userData.date).toBeNull();
    const fog = scene.getObjectByName('dateSlipFog')!;
    expect(fog.layers.mask).toBe(1 << LAYER_NO_OUTLINE_NO_RAY);
    scene.updateMatrixWorld(true);
    const centre = slip.localToWorld(new THREE.Vector3(0, T2.slip.h / 2, 0));
    expect(fog.position.distanceTo(centre)).toBeLessThan(0.01);
    expect(fog.scale.y * 2).toBeGreaterThan(0.1); // covers the slip's face, not a corner
  });

  it('card lines (1–2) are verbatim pieces of the 국역 of the trace that opens the moment', () => {
    const cases: [TableauId, (MarkId | null)[], MarkId][] = [
      ['T1', ['K01', null, null, null], 'K01'],
      ['T2', ['K04', null, null, null], 'K04'],
      ['T2', ['K05', null, null, null], 'K05'],
      ['T2', ['K05', 'K04', null, null], 'K04'],
      ['T3', ['K08', null, null, null], 'K08'],
    ];
    for (const [id, slots, mark] of cases) {
      const c = cardFor(id, slots);
      expect(c.mark).toBe(mark);
      expect(c.lines.length).toBeGreaterThanOrEqual(1);
      expect(c.lines.length).toBeLessThanOrEqual(2);
      for (const line of c.lines) expect(markDef(mark).gugyeok).toContain(line);
      expect(createTableau(id, ctx(slots)).card).toEqual(c.lines);
    }
  });

  it('fog volumes are colour-only: no outline, not hit by the centre ray', () => {
    for (const id of IDS) {
      const { scene } = built(id);
      let fogs = 0;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (!(o as THREE.Mesh).isMesh || !m?.isMeshBasicMaterial || !m.alphaMap) return;
        fogs++;
        expect(o.layers.mask, `${id} ${o.name}`).toBe(1 << LAYER_NO_OUTLINE_NO_RAY);
        expect(m.depthWrite).toBe(false);
      });
      expect(fogs, id).toBeGreaterThan(4);
    }
  });

  it('the edge is a wall: walking out stops on the bounds; there the moment lets go', () => {
    for (const id of IDS) {
      const t = createTableau(id, ctx());
      const b = t.bounds;
      const s = t.spawn.pos;
      expect(atBoundary(s, b), `${id} spawn`).toBe(false);
      for (const to of [{ x: s.x + 50, z: s.z }, { x: s.x - 50, z: s.z }, { x: s.x, z: s.z + 50 }, { x: s.x, z: s.z - 50 }]) {
        const p = resolveMove(s, to, FP.bodyRadius, boundsColliders(b));
        expect(p.x).toBeGreaterThanOrEqual(b.minX - 1e-6);
        expect(p.x).toBeLessThanOrEqual(b.maxX + 1e-6);
        expect(p.z).toBeGreaterThanOrEqual(b.minZ - 1e-6);
        expect(p.z).toBeLessThanOrEqual(b.maxZ + 1e-6);
        expect(atBoundary(p, b)).toBe(true);
      }
    }
  });

  it('testimony greys keep their order and stay well away from paper; mirrored poses swap sides', () => {
    expect(testimonyGrey(0)).toBeLessThan(testimonyGrey(0.5));
    expect(testimonyGrey(0.5)).toBeLessThan(testimonyGrey(1));
    expect(testimonyGrey(1)).toBeLessThan(0.5);
    expect(mirrorPose({ shoulderR: [10, 20, 30], spine: [5, 6, 7] })).toEqual({ shoulderL: [10, -20, -30], spine: [5, -6, -7] });
  });
});

describe('enterTableau / exitTableau', () => {
  function presentWorld() {
    const world = new World();
    const loc = createSarangchae();
    world.setLocation(loc);
    world.fp.sit(loc.seat.pos, loc.seat.yaw);
    world.fp.pitch = -0.3;
    cleanups.push(() => world.dispose());
    return { world, loc };
  }

  it('black → card lines → black → the moment; the moment is built behind the card', async () => {
    const { world, loc } = presentWorld();
    const seen: string[] = [];
    const base = instantScreen();
    const screen: TransitionScreen = {
      ...base,
      get covered() {
        return base.covered;
      },
      async black(s) {
        seen.push(`black ${s} ${world.location?.id} ${world.inputMode}`);
      },
      async card(lines) {
        seen.push(`card ${lines.length} ${world.location?.id} ${world.inputMode}`);
      },
      reveal() {
        seen.push(`reveal ${world.location?.id} ${world.inputMode}`);
      },
      caption(text) {
        seen.push(`caption ${text}`);
      },
    };
    const t = createTableau('T2', ctx(['K04', 'K07', 'K01', 'K08']));
    await enterTableau(world, t, { location: loc, fp: world.fp.snapshot() }, { screen });
    expect(seen).toEqual([
      `black ${TABLEAU.blackIn} sarangchae inspect`,
      'card 2 T2 inspect',
      `black ${TABLEAU.blackMid} T2 inspect`,
      'caption 구월 십이일',
      'reveal T2 fp',
    ]);
    expect(world.fp.mode).toBe('walk');
    expect(world.fp.snapshot().pos).toMatchObject({ x: t.spawn.pos.x, z: t.spawn.pos.z });
    expect(world.layer).toBe('evidence');
    expect(activeTableau(world)).toBe(t);
    await expect(enterTableau(world, createTableau('T1', ctx()), { location: loc, fp: world.fp.snapshot() })).rejects.toThrow();
    // Disposed while open: its Esc no longer reaches for the world.
    world.dispose();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    await flush();
    expect(activeTableau(world)).toBeNull();
  });

  it('walking into the edge (held a moment) or Esc leaves; the present comes back as it was', async () => {
    const { world, loc } = presentWorld();
    const before = world.fp.snapshot();
    const t = createTableau('T3', ctx());
    await enterTableau(world, t, { location: loc, fp: before });
    // At the edge only briefly: still inside.
    world.fp.pos.set(t.bounds.maxX, 0, 0);
    t.update!(TABLEAU.exitDwell / 3);
    world.fp.pos.set(0, 0, 0);
    t.update!(TABLEAU.exitDwell);
    expect(world.location).toBe(t);
    // Held against it: out.
    world.fp.pos.set(t.bounds.maxX, 0, 0);
    t.update!(TABLEAU.exitDwell / 2);
    t.update!(TABLEAU.exitDwell / 2 + 0.01);
    await flush();
    expect(world.location).toBe(loc);
    expect(world.fp.snapshot()).toEqual(before);
    expect(activeTableau(world)).toBeNull();

    await enterTableau(world, createTableau('T1', ctx()), { location: loc, fp: before });
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    await flush();
    expect(world.location).toBe(loc);
    expect(world.fp.snapshot()).toEqual(before);
    // A second Esc in the present does nothing more.
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    await exitTableau(world);
    expect(world.location).toBe(loc);
  });
});

describe('enterTableau: pointer lock and abandoned activations', () => {
  it('inside, a pointer-lock release (the browser\'s own Esc) leaves; one press is enough', async () => {
    const world = new World();
    const loc = createSarangchae();
    world.setLocation(loc);
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    world.fp.attach(canvas);
    let lockEl: Element | null = null;
    const desc = Object.getOwnPropertyDescriptor(Document.prototype, 'pointerLockElement');
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => lockEl });
    const focus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    cleanups.push(() => {
      if (desc) Object.defineProperty(document, 'pointerLockElement', desc);
      else delete (document as unknown as Record<string, unknown>).pointerLockElement;
      focus.mockRestore();
      canvas.remove();
      world.dispose();
    });
    const before = world.fp.snapshot();
    await enterTableau(world, createTableau('T3', ctx()), { location: loc, fp: before });
    // Not locked yet: a change that is not a release does nothing.
    document.dispatchEvent(new Event('pointerlockchange'));
    await flush();
    expect(world.location!.id).toBe('T3');
    lockEl = canvas;
    document.dispatchEvent(new Event('pointerlockchange'));
    await flush();
    expect(world.location!.id).toBe('T3');
    // Released while the page has focus: out.
    lockEl = null;
    document.dispatchEvent(new Event('pointerlockchange'));
    await flush();
    expect(world.location).toBe(loc);
    expect(world.fp.snapshot()).toEqual(before);

    // A release from losing focus (alt-tab) does not leave.
    await enterTableau(world, createTableau('T1', ctx()), { location: loc, fp: before });
    lockEl = canvas;
    document.dispatchEvent(new Event('pointerlockchange'));
    focus.mockReturnValue(false);
    lockEl = null;
    document.dispatchEvent(new Event('pointerlockchange'));
    await flush();
    expect(world.location!.id).toBe('T1');
  });

  it('abandoned while the card runs: it stops there and leaves no listener behind', async () => {
    const world = new World();
    const loc = createSarangchae();
    world.setLocation(loc);
    let release: () => void = () => {};
    const base = instantScreen();
    const screen: TransitionScreen = {
      ...base,
      get covered() {
        return base.covered;
      },
      card: () => new Promise<void>((r) => (release = r)),
    };
    const winAdd = vi.spyOn(window, 'addEventListener');
    const docAdd = vi.spyOn(document, 'addEventListener');
    const t = createTableau('T2', ctx());
    const entering = enterTableau(world, t, { location: loc, fp: world.fp.snapshot() }, { screen });
    await flush();
    expect(activeTableau(world)).toBe(t);
    abandonTableau(world);
    world.dispose();
    release();
    await entering;
    const added = [...winAdd.mock.calls, ...docAdd.mock.calls].map((c) => c[0]);
    winAdd.mockRestore();
    docAdd.mockRestore();
    expect(added).not.toContain('pointerlockchange');
    expect(added.filter((x) => x === 'keydown')).toEqual([]);
    expect(activeTableau(world)).toBeNull();
    expect(t.onFrame).toBeNull();
    // It stopped right after the card: no second black, no date caption; the cover is lifted.
    expect(base.log).toEqual([`black ${TABLEAU.blackIn}`, 'caption -', 'reveal']);
  });
});

describe('chapter 1: opening moments from the notebook', () => {
  function setup(screen?: TransitionScreen, onStoryError?: (err: unknown) => void) {
    const world = new World();
    const loc = createSarangchae();
    const bus = new EventBus<StoryEvent>();
    const runtime = new StoryRuntime(storyJson, bus);
    const root = document.createElement('div');
    document.body.replaceChildren(root);
    let found: ((id: MarkId) => void) | null = null;
    const inspection = {
      open: vi.fn((_c: () => void, onFound?: (id: MarkId) => void) => {
        found = onFound ?? null;
      }),
      close: vi.fn(),
    };
    const view = new NotebookView();
    view.mount(root);
    let ui: MountedUI | null = null;
    const ch1 = new Ch1({
      world,
      loc,
      runtime,
      bus,
      inspection,
      notebookView: view,
      drawInk: false,
      tableauScreen: screen,
      onStoryError,
      mountDialogue: (story) => (ui = mountUI(root, story, bus, { typeSpeed: 0, debug: false })),
    });
    ch1.start();
    cleanups.push(() => {
      ch1.dispose();
      view.dispose();
      ui?.dispose();
      world.dispose();
    });
    const q = (sel: string) => root.querySelector<HTMLElement>(sel);
    const qa = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
    const key = (code: string, k = code) => window.dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true, cancelable: true }));
    const spaceUntil = (done: () => boolean) => {
      for (let i = 0; !done(); i++) {
        if (i > 40) throw new Error('never got there');
        document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      }
    };
    /** Through the inspection with these four traces copied, confirmed. */
    const confirmWith = (slots: MarkId[]) => {
      loc.cushion.onUse();
      spaceUntil(() => q('.choice') !== null);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
      spaceUntil(() => ch1.phase === 'inspecting');
      for (const id of slots) found!(id);
      for (const id of slots) q(`[data-key="copy-${id}"]`)!.click();
      q('.nb-confirm')!.click();
    };
    return { world, loc, ch1, view, runtime, root, q, qa, key, confirmWith, getUi: () => ui! };
  }

  it('tableau availability follows notebook slots (and only after the lock)', async () => {
    const t = setup();
    // Before the lock nothing opens.
    await t.ch1.openTableau('T1');
    expect(t.ch1.tableauOpen).toBeNull();
    t.confirmWith(['K02', 'K03', 'K06', 'K01']);
    expect(availableTableaux(t.ch1.notebook)).toEqual(['T1']);
    t.key('KeyN');
    expect(t.qa('.nb-open')).toHaveLength(1);
    await t.ch1.openTableau('T2'); // not in the slots
    expect(t.ch1.tableauOpen).toBeNull();
    expect(t.world.location).toBe(t.loc);
    t.qa('.nb-open')[0]!.click();
    await flush();
    expect(t.ch1.tableauOpen).toBe('T1');
    expect(t.world.location!.id).toBe('T1');
  });

  it('the notebook (N, the tab) cannot be reached during the card or inside the moment', async () => {
    let release: () => void = () => {};
    const base = instantScreen();
    const screen: TransitionScreen = {
      ...base,
      get covered() {
        return base.covered;
      },
      card: () => new Promise<void>((r) => (release = r)),
    };
    const t = setup(screen);
    t.confirmWith(['K01', 'K04', 'K05', 'K08']);
    const toggled = vi.spyOn(t.ch1, 'toggleNotebook');
    const tryOpen = () => {
      t.key('KeyN');
      expect(t.view.isOpen).toBe(false);
      t.q('.nb-tab')!.click();
      expect(t.view.isOpen).toBe(false);
      t.ch1.toggleNotebook();
      expect(t.view.isOpen).toBe(false);
    };
    t.key('KeyN');
    t.qa('.nb-open')[0]!.click(); // T1
    await flush();
    // The card is up.
    expect(t.ch1.tableauOpen).toBe('T1');
    expect(t.q('.nb-tab')!.hidden).toBe(true);
    tryOpen();
    expect(t.view.isOpen).toBe(false);
    release();
    await flush();
    // Inside the moment.
    expect(t.world.location!.id).toBe('T1');
    tryOpen();
    expect(t.view.isOpen).toBe(false);
    expect(t.world.inputMode).toBe('fp'); // nothing released the pointer (that would read as leaving)
    expect(t.world.location!.id).toBe('T1');
    expect(toggled).toHaveBeenCalled();
    // Out again: N works.
    t.key('Escape');
    await flush();
    expect(t.ch1.tableauOpen).toBeNull();
    t.key('KeyN');
    expect(t.view.isOpen).toBe(true);
  });

  it('leaving a moment that fails is logged, not an unhandled rejection; the present back = play on', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const base = instantScreen();
    let failBlack = false;
    const screen: TransitionScreen = {
      ...base,
      get covered() {
        return base.covered;
      },
      black: (s) => (failBlack ? Promise.reject(new Error('black failed')) : base.black(s)),
    };
    const onStoryError = vi.fn();
    const t = setup(screen, onStoryError);
    t.confirmWith(['K01', 'K04', 'K05', 'K08']);
    t.key('KeyN');
    t.qa('.nb-open')[0]!.click();
    await flush();
    expect(t.world.location!.id).toBe('T1');
    failBlack = true;
    t.key('Escape'); // onLeave
    await flush();
    expect(err).toHaveBeenCalledWith('[ch1] cannot leave the moment', expect.any(Error));
    // exitTableau still put the present back: nothing fatal, the conversation goes on.
    expect(onStoryError).not.toHaveBeenCalled();
    expect(t.ch1.tableauOpen).toBeNull();
    expect(t.world.location).toBe(t.loc);
    expect(t.getUi().hidden).toBe(false);
  });

  it('leaving a moment that leaves the world broken goes to the failure notice (onStoryError)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onStoryError = vi.fn();
    const t = setup(undefined, onStoryError);
    t.confirmWith(['K01', 'K04', 'K05', 'K08']);
    t.key('KeyN');
    t.qa('.nb-open')[0]!.click();
    await flush();
    expect(t.world.location!.id).toBe('T1');
    vi.spyOn(t.world, 'popLocation').mockImplementation(() => {
      throw new Error('pop failed');
    });
    t.key('Escape');
    await flush();
    expect(err).toHaveBeenCalledWith('[ch1] cannot leave the moment', expect.any(Error));
    expect(onStoryError).toHaveBeenCalledTimes(1);
    // The chapter stopped: no more story input.
    const save = t.runtime.save();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    expect(t.runtime.save()).toBe(save);
  });

  it('exit restores present', async () => {
    const t = setup();
    t.confirmWith(['K01', 'K04', 'K05', 'K08']);
    t.ch1.update(5); // let the 문갑 finish
    const before = t.world.fp.snapshot();
    const save = t.runtime.save();
    const sarangchae = t.world.scene.getObjectByName('sarangchae')!;
    const lights = t.world.scene.children.filter((o) => (o as THREE.Light).isLight);
    const disposed: string[] = [];
    sarangchae.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.addEventListener('dispose', () => disposed.push(o.name));
    });
    const line = t.q('.dialogue-box')?.textContent;
    const dialogueShown = !t.getUi().hidden;
    expect(dialogueShown).toBe(true);

    t.key('KeyN');
    expect(t.view.isOpen).toBe(true);
    t.qa('.nb-open')[1]!.click(); // K04 → T2
    await flush();
    expect(t.ch1.tableauOpen).toBe('T2');
    expect(t.world.location!.id).toBe('T2');
    expect(t.view.isOpen).toBe(false);
    expect(t.getUi().hidden).toBe(true);
    expect(t.q('.nb-tab')!.hidden).toBe(true);
    expect(t.world.scene.getObjectByName('sarangchae')).toBeUndefined();
    // The story does not move while inside: Space and clicks are not "next".
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    (t.world as unknown as { onClick(): void }).onClick();
    expect(t.runtime.save()).toBe(save);
    // Nor does the notebook open.
    t.key('KeyN');
    expect(t.view.isOpen).toBe(false);

    t.key('Escape');
    await flush();
    expect(t.ch1.tableauOpen).toBeNull();
    expect(t.world.location).toBe(t.loc);
    expect(t.world.fp.snapshot()).toEqual(before);
    expect(t.runtime.save()).toBe(save);
    expect(t.world.scene.getObjectByName('sarangchae')).toBe(sarangchae);
    for (const l of lights) expect(t.world.scene.children).toContain(l);
    expect(disposed).toEqual([]);
    expect(t.world.inputMode).toBe('fp');
    expect(t.world.layer).toBe('present');
    expect(t.view.isOpen).toBe(false);
    expect(t.getUi().hidden).toBe(false);
    expect(t.q('.dialogue-box')?.textContent).toBe(line);
    expect(t.q('.nb-tab')!.hidden).toBe(false);
    // And the conversation goes on from there.
    expect(t.ch1.phase).toBe('after_confirm');
  });
});

describe('CardScreen', () => {
  it('black, then the lines one at a time (Space or 2.5 s each), then uncovered; keys do not leak', async () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const screen = new CardScreen(host);
    cleanups.push(() => screen.dispose());
    const behind = vi.fn();
    document.addEventListener('keydown', behind);
    cleanups.push(() => document.removeEventListener('keydown', behind));
    const cover = host.querySelector<HTMLElement>('.tableau-cover')!;
    expect(cover.hidden).toBe(true);

    let done = false;
    const black = screen.black(0.6).then(() => (done = true));
    expect(cover.hidden).toBe(false);
    expect(host.querySelectorAll('.tableau-line')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(599);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    await black;

    let cardDone = false;
    const card = screen.card(['하나', '둘']).then(() => (cardDone = true));
    const lines = () => [...host.querySelectorAll('.tableau-line')].map((p) => p.textContent);
    expect(lines()).toEqual(['하나']);
    await vi.advanceTimersByTimeAsync(CARD.inputGuard * 1000 + 10);
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true, cancelable: true }));
    await vi.advanceTimersByTimeAsync(0);
    expect(lines()).toEqual(['하나', '둘']);
    expect(behind).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(CARD.linePause * 1000 - 100);
    expect(cardDone).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    await card;
    expect(cardDone).toBe(true);

    screen.caption('구월 십이일');
    screen.reveal();
    expect(cover.hidden).toBe(true);
    expect(host.querySelector<HTMLElement>('.tableau-caption')!.hidden).toBe(false);
    expect(host.querySelector('.tableau-caption')!.textContent).toBe('구월 십이일');
    screen.caption(null);
    expect(host.querySelector<HTMLElement>('.tableau-caption')!.hidden).toBe(true);
  });

  it('keys on a button outside the cover (the fatal notice\'s "다시 불러오기") are not swallowed', () => {
    vi.useFakeTimers();
    const host = document.createElement('div');
    document.body.replaceChildren(host);
    const screen = new CardScreen(host);
    cleanups.push(() => screen.dispose());
    void screen.black(60);
    const reload = vi.fn();
    const btn = document.createElement('button');
    btn.className = 'fatal-reload';
    btn.addEventListener('click', reload);
    btn.addEventListener('keydown', (e) => {
      // As the browser would: Enter on a button not preventDefault-ed clicks it.
      if (!e.defaultPrevented && e.code === 'Enter') btn.click();
    });
    host.append(btn);
    btn.focus();
    const ev = new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', bubbles: true, cancelable: true });
    btn.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    // Elsewhere the card still owns every key while covered.
    const other = new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true, cancelable: true });
    document.body.dispatchEvent(other);
    expect(other.defaultPrevented).toBe(true);
    screen.reveal();
  });
});
