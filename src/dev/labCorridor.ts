import { markDev } from './sentinel';
markDev();
import '../ui/styles.css';
import { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import { createRendererHost } from '../render/host';
import { FlatRenderer } from '../render/flat/FlatRenderer';
import { detectWebGL2 } from '../render/select';
import { DioramaRenderer } from '../render/diorama/DioramaRenderer';
import { corridorScene } from '../scenes/corridor';

const CAM_KEYS: Record<string, string> = {
  '1': 'corridor_entry',
  '2': 'corridor_center_two_shot',
  '3': 'jeong_closeup',
  '4': 'yun_closeup',
  '5': 'courtyard_dark',
};
const LIGHT_KEYS: Record<string, string> = { '6': 'noon', '7': 'afternoon', '8': 'dusk', '9': 'night_lantern' };

/** Dev-only `?lab=corridor`: the corridor set, keys 1–5 for viewpoints, 6–9 for light presets. */
export async function runCorridorLab(app: HTMLElement): Promise<void> {
  const stage = document.createElement('div');
  stage.id = 'stage';
  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;left:8px;top:8px;z-index:2;padding:4px 8px;font:12px/1.4 monospace;' +
    'color:#efe4c8;background:rgba(26,20,16,0.7);pointer-events:none;white-space:pre;';
  app.append(stage, hud);

  const bus = new EventBus<StoryEvent>();
  const host = await createRendererHost(
    stage,
    bus,
    { diorama: () => new DioramaRenderer({ scenes: [corridorScene] }), flat: () => new FlatRenderer() },
    { webgl2Available: detectWebGL2() },
  );

  const state = { light: 'night_lantern', cam: 'corridor_entry' };
  let fps = 0;
  const show = () => {
    hud.textContent =
      `lab=corridor  renderer=${host.active}  fps=${fps}\nlight=${state.light}  cam=${state.cam}\n` +
      '1 entry  2 two-shot  3 jeong  4 yun  5 courtyard\n6 noon  7 afternoon  8 dusk  9 night_lantern';
  };
  bus.emit({ type: 'stage', bg: 'corridor_night', cam: state.cam, light: state.light });
  show();

  // Rough frame counter for the HUD (counts this page's rAF ticks once a second).
  let frames = 0;
  let since = performance.now();
  const tick = (now: number) => {
    frames++;
    if (now - since >= 1000) {
      fps = Math.round((frames * 1000) / (now - since));
      frames = 0;
      since = now;
      show();
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  addEventListener('keydown', (ev) => {
    const light = LIGHT_KEYS[ev.key];
    const cam = CAM_KEYS[ev.key];
    if (light) {
      state.light = light;
      bus.emit({ type: 'stage', light });
    } else if (cam) {
      state.cam = cam;
      bus.emit({ type: 'stage', cam });
    } else return;
    show();
  });
}
