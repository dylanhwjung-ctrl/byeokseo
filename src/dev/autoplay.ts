import type { World } from '../game/engine/World';
import type { Sarangchae } from '../game/locations/sarangchae';
import type { Ch1 } from '../game/chapter/ch1';
import type { LetterInspection } from '../game/inspect/LetterInspect';
import { markDef } from '../game/inspect/letterContent';
import { regionCenter, type MarkId } from '../game/inspect/marks';

/** Stages in play order; each one plays through the ones before it. */
export const AUTOPLAY_STAGES = ['yard', 'seated', 'pour', 'choice', 'inspect', 'notebook', 'notebook4', 'returning', 'present', 'leaving', 'gate', 'ended'] as const;
export type AutoplayStage = (typeof AUTOPLAY_STAGES)[number];

/**
 * Dev-only `?autoplay=<stage>`: plays chapter 1 up to a stage through the same inputs a player
 * uses (the cushion's onUse, the dialogue's "next", a click on a choice button, a click on 확정),
 * then waits so a headless screenshot catches it. Only `gate` moves the player directly (it puts
 * them in front of the gate instead of walking there). When done, `document.title` becomes
 * `autoplay:<stage>` (or `autoplay:error`) and `body[data-autoplay]` holds the phase and view.
 *
 * - yard: the start, no dialogue
 * - seated: sat down, first line (view between 정언각 and the letter)
 * - pour: 정언각's line with the name tab, pouring
 * - choice: the 1-5 choices
 * - inspect: the letter inspection screen (first choice taken), whole letter at the default lamp
 * - notebook: six traces found (via `focus` and the lamp), two copied into the notebook's slots
 * - notebook4: a slot cleared and all four filled (K01, K04, K05, K08): 확정 enabled
 * - returning: the notebook confirmed (a click on its button): the 문갑 open, the letter put away
 * - present: the confirmed notebook open over the present layer (a click on the 수첩 tab)
 * - leaving: after the last line: standing, facing the gate, gate enabled
 * - gate: in front of the gate with "나가기" under the crosshair
 * - ended: the gate used (as a click on it would): the chapter-end notice
 */
export async function runAutoplay(
  stage: string,
  ctx: { app: HTMLElement; world: World; loc: Sarangchae; ch1: Ch1; letter: LetterInspection },
): Promise<void> {
  const { app, world, loc, ch1, letter } = ctx;
  const target = AUTOPLAY_STAGES.indexOf(stage as AutoplayStage);
  if (target < 0) {
    console.warn(`[autoplay] unknown stage "${stage}"; known: ${AUTOPLAY_STAGES.join(', ')}`);
    return;
  }
  const reached = (s: AutoplayStage) => target >= AUTOPLAY_STAGES.indexOf(s);
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  const ui = ch1.dialogue!;
  /** "Next" (finishes typing first) until `done()`. */
  const nextUntil = async (done: () => boolean) => {
    for (let i = 0; !done(); i++) {
      if (i > 80) throw new Error('autoplay: never got there');
      ui.advance();
      await wait(40);
    }
  };
  /** Lets a typing line finish (40 chars/s) and the view ease settle. */
  const settle = () => wait(1600);

  let frames = 0;
  const count = () => {
    frames++;
    requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  try {
    await wait(600);
    if (reached('seated')) {
      loc.cushion.onUse();
      await settle();
    }
    if (reached('pour')) {
      await nextUntil(() => (app.querySelector('.name-plate') as HTMLElement | null)?.hidden === false);
      await wait(1000);
    }
    if (reached('choice')) {
      await nextUntil(() => app.querySelector('.choice') !== null);
      await wait(300);
    }
    if (reached('inspect')) {
      app.querySelector<HTMLElement>('.choice')!.click();
      await nextUntil(() => ch1.phase === 'inspecting');
      await wait(300);
    }
    const click = (sel: string) => {
      const b = app.querySelector<HTMLElement>(sel);
      if (!b) throw new Error(`autoplay: no ${sel}`);
      b.click();
    };
    if (reached('notebook')) {
      const look = async (id: MarkId, zoom: number) => {
        const [u, v] = regionCenter(markDef(id));
        letter.inspect.focus(u, v, zoom);
        await wait(250);
      };
      await look('K01', 2);
      await look('K02', 2);
      await look('K04', 2.3);
      await look('K05', 2.3);
      await look('K07', 2);
      letter.inspect.setLight(15);
      await wait(250);
      letter.inspect.setLight(55);
      letter.inspect.focus(0.5, 0.5, 1);
      click('[data-key="copy-K01"]');
      click('[data-key="copy-K02"]');
      await wait(500);
    }
    if (reached('notebook4')) {
      click('[data-key="clear-1"]');
      for (const id of ['K04', 'K05', 'K08']) click(`[data-key="copy-${id}"]`);
      await wait(500);
    }
    if (reached('returning')) {
      click('.nb-confirm');
      await wait(1300);
    }
    if (reached('present')) {
      click('.nb-tab');
      await wait(500);
      if (target > AUTOPLAY_STAGES.indexOf('present')) {
        click('.nb-tab');
        await wait(300);
      }
    }
    if (reached('leaving')) {
      await wait(2000);
      await nextUntil(() => ch1.phase === 'leaving');
      await wait(1800);
    }
    if (reached('gate')) {
      world.fp.restore({ mode: 'walk', pos: { x: 0, y: 0, z: 7.3 }, yaw: Math.PI, pitch: 0, seatYaw: Math.PI });
      await wait(600);
    }
    if (reached('ended')) {
      world.useHovered();
      await wait(400);
    }
    const v = world.fp.snapshot();
    const deg = (r: number) => Math.round((r * 180) / Math.PI);
    document.body.dataset.autoplay = `${stage} phase=${ch1.phase} mode=${v.mode} yaw=${deg(v.yaw)} pitch=${deg(v.pitch)} frames=${frames}`;
    document.title = `autoplay:${stage}`;
  } catch (err) {
    console.error('[autoplay]', err);
    document.title = 'autoplay:error';
  }
}
