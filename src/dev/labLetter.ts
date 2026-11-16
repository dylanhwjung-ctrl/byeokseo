import { markDev } from './sentinel';
markDev();
import * as THREE from 'three';
import { paletteFor } from '../game/engine/OneBitPass';
import { World } from '../game/engine/World';
import { createSarangchae } from '../game/locations/sarangchae';
import { createLetterInspection } from '../game/inspect/LetterInspect';
import { MARK_RULES, regionCenter, type MarkId } from '../game/inspect/marks';
import { LETTER_MARKS, markDef } from '../game/inspect/letterContent';

const isMark = (s: string): s is MarkId => LETTER_MARKS.some((m) => m.id === s);

/**
 * Dev-only `?lab=letter`: the letter inspection over the seated 사랑채, for tuning and screenshots.
 * All controls work as in the game (drag, wheel, Shift+drag, ↑↓, F, the lamp handle).
 * URL params (applied in this order once the fonts had a moment):
 * - `find=K01,K04,…`: look at each trace in turn the way a player would (K05 via K04 and the
 *   strike lines up close, K06 at full zoom, K08 with the lamp low), to fill the found list;
 * - `mark=K04` (focus that trace's region) or `u`, `v` (0..1); `zoom` (1–3.5);
 * - `light` (degrees, 5–80); `yaw`, `pitch` (degrees, the sheet's turn); `flip=1`; `palette=bw`.
 * When settled: `document.title = 'autoplay:letter'`, `body[data-autoplay]` = the view.
 * `window.__letter` is the inspection (for poking from DevTools).
 */
export async function runLetterLab(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  document.body.style.margin = '0';
  app.style.cssText = 'position:fixed;inset:0;overflow:hidden;';
  const stage = document.createElement('div');
  stage.style.cssText = 'position:absolute;inset:0;';
  app.append(stage);

  const world = new World({ palette: paletteFor(params.get('palette')) });
  const loc = createSarangchae();
  await world.mount(stage);
  world.setLocation(loc);
  world.fp.sit(loc.seat.pos, loc.seat.yaw);
  world.fp.lookToward(loc.letterAnchor.getWorldPosition(new THREE.Vector3()), 0);

  const letter = createLetterInspection(world, app);
  (window as unknown as { __letter: unknown }).__letter = letter;
  const found: MarkId[] = [];
  letter.open(
    () => (document.title = 'lab:confirmed'),
    (id) => found.push(id),
  );
  const inspect = letter.inspect;
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const num = (k: string) => {
    const v = params.get(k);
    return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
  };
  const look = async (id: MarkId, zoom: number) => {
    const [u, v] = regionCenter(markDef(id));
    inspect.focus(u, v, zoom);
    await wait(120);
  };

  await (document as Document & { fonts?: FontFaceSet }).fonts?.ready;
  await wait(800);

  for (const id of (params.get('find') ?? '').split(',').filter(isMark)) {
    if (id === 'K05') {
      await look('K04', MARK_RULES.seenZoom);
      await look('K05', MARK_RULES.seenZoom);
    } else if (id === 'K06') {
      await look('K02', MARK_RULES.brushZoom);
    } else if (id === 'K08') {
      inspect.setLight(MARK_RULES.lowLightDeg - 5);
      await wait(120);
    } else {
      await look(id, id === 'K04' ? MARK_RULES.marginZoom + 0.2 : MARK_RULES.regionZoom + 0.2);
    }
  }

  const mark = params.get('mark');
  const zoom = num('zoom') ?? 1;
  if (mark && isMark(mark)) {
    const [u, v] = regionCenter(markDef(mark));
    inspect.focus(u, v, zoom);
  } else {
    inspect.focus(num('u') ?? 0.5, num('v') ?? 0.5, zoom);
  }
  inspect.setLight(num('light') ?? 55);
  const yaw = num('yaw');
  const pitch = num('pitch');
  if (yaw !== null || pitch !== null) {
    const k = (Math.PI / 180) / 0.006; // degrees → drag pixels (INSPECT.rotatePerPx)
    inspect.rotate((yaw ?? 0) * k, (pitch ?? 0) * k);
  }
  if (params.get('flip') === '1') inspect.flip();
  await wait(900);

  const v = inspect.view;
  document.body.dataset.autoplay =
    `letter zoom=${v.zoom.toFixed(2)} uv=${v.centerUV.map((n) => n.toFixed(3)).join(',')} ` +
    `light=${v.lightElevationDeg.toFixed(0)} flipped=${v.flipped} found=${found.join(',')}`;
  document.title = 'autoplay:letter';
}
