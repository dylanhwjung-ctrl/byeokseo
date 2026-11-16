import { markDev } from './sentinel';
markDev();
import '../ui/styles.css';
import { EventBus } from '../core/eventBus';
import type { StoryEvent } from '../story/events';
import { createRendererHost } from '../render/host';
import { FlatRenderer } from '../render/flat/FlatRenderer';
import { detectWebGL2 } from '../render/select';
import { DioramaRenderer } from '../render/diorama/DioramaRenderer';
import { labScene } from '../render/diorama/scenes/labScene';

const LIGHT_KEYS: Record<string, string> = { '1': 'noon', '2': 'afternoon', '3': 'dusk', '4': 'night_lantern' };
const CAM_KEYS: Record<string, string> = { '5': 'lab_wide', '6': 'lab_close' };

/** Dev-only `?lab=lights`: the lab set with keys 1–4 for light presets, 5/6 for viewpoints. */
export async function runLightsLab(app: HTMLElement): Promise<void> {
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
    { diorama: () => new DioramaRenderer({ scenes: [labScene] }), flat: () => new FlatRenderer() },
    { webgl2Available: detectWebGL2() },
  );

  const state = { light: 'noon', cam: 'lab_wide' };
  const show = () => {
    hud.textContent = `lab=lights  renderer=${host.active}\nlight=${state.light}  cam=${state.cam}\n1 noon  2 afternoon  3 dusk  4 night_lantern  5 wide  6 close`;
  };
  bus.emit({ type: 'stage', bg: 'lab', cam: state.cam, light: state.light });
  show();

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
