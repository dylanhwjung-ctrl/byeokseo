import { markDev } from './sentinel';
markDev();
import * as THREE from 'three';
import { paletteFor, type Layer } from '../game/engine/OneBitPass';
import { World } from '../game/engine/World';
import { createSarangchae, SARANGCHAE } from '../game/locations/sarangchae';

const DEG = Math.PI / 180;

function isLayer(v: string | null): v is Layer {
  return v === 'present' || v === 'evidence' || v === 'testimony';
}

/** Named start views for screenshots: x, z (floor point), yaw, pitch in degrees; `seat` sits down. */
const VIEWS: Record<string, { x: number; z: number; yaw: number; pitch: number; seat?: boolean }> = {
  yard: { x: 0, z: SARANGCHAE.spawn.z, yaw: 0, pitch: 2 },
  step: { x: 0, z: 0.35, yaw: 0, pitch: 4 },
  seat: { x: 0, z: 0, yaw: 0, pitch: -4, seat: true },
  gate: { x: 0.5, z: 3, yaw: 180, pitch: 2 },
  side: { x: -2.6, z: -0.8, yaw: -50, pitch: 2 },
};

/**
 * Dev-only `?lab=sarangchae`: the chapter 1 사랑채 in a World. Click = pointer lock (and use what
 * the crosshair is on), mouse / arrow keys = look, WASD = walk. Using the cushion sits you down
 * facing 정언각; X stands up. P toggles 정언각 seatedTea / pouringTea, G enables the gate, M opens
 * the 문갑 door.
 * URL params: `view=yard|step|seat|gate|side`, or `x`, `z`, `yaw`, `pitch` (degrees) and `sit=1`;
 * `pose=pouring`; `exit=1`; `mungap=1`; `layer`; `palette=bw`.
 */
export async function runSarangchaeLab(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  document.body.style.margin = '0';
  app.style.cssText = 'position:fixed;inset:0;overflow:hidden;';

  const world = new World({ palette: paletteFor(params.get('palette')) });
  let message = '';
  const headOf = () => loc.jeong.joints.head.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.08, 0));
  const sit = () => {
    world.fp.sit(loc.seat.pos, loc.seat.yaw);
    world.fp.lookToward(headOf(), 0.8);
    message = 'sat down (X = stand)';
  };
  const loc = createSarangchae({ onSit: sit, onExit: () => (message = 'exit used') });
  if (isLayer(params.get('layer'))) loc.layer = params.get('layer') as Layer;
  loc.cushion.enabled = () => world.fp.mode === 'walk';

  let pouring = params.get('pose') === 'pouring';
  loc.setJeongPose(pouring ? 'pouringTea' : 'seatedTea');
  let exit = params.get('exit') === '1';
  loc.setExitEnabled(exit);
  let open = params.get('mungap') === '1';
  loc.setMungapOpen(open ? 1 : 0);

  await world.mount(app);
  world.setLocation(loc);

  const num = (k: string, d: number) => {
    const v = params.get(k);
    return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d;
  };
  const view = VIEWS[params.get('view') ?? ''];
  if (view?.seat || params.get('sit') === '1') {
    world.fp.sit(loc.seat.pos, loc.seat.yaw);
    world.fp.restore({ ...world.fp.snapshot(), yaw: loc.seat.yaw + num('yaw', view?.yaw ?? 0) * DEG, pitch: num('pitch', view?.pitch ?? 0) * DEG });
  } else {
    const x = num('x', view?.x ?? loc.spawn.pos.x);
    const z = num('z', view?.z ?? loc.spawn.pos.z);
    world.fp.restore({
      mode: 'walk',
      pos: { x, y: loc.floorAt(x, z), z },
      yaw: num('yaw', view?.yaw ?? 0) * DEG,
      pitch: num('pitch', view?.pitch ?? 0) * DEG,
      seatYaw: 0,
    });
  }

  addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyX' && world.fp.mode === 'seated') {
      world.fp.stand();
      message = 'stood up';
    } else if (ev.code === 'KeyP') {
      pouring = !pouring;
      loc.setJeongPose(pouring ? 'pouringTea' : 'seatedTea');
    } else if (ev.code === 'KeyG') {
      exit = !exit;
      loc.setExitEnabled(exit);
    } else if (ev.code === 'KeyM') {
      open = !open;
      loc.setMungapOpen(open ? 1 : 0);
    }
  });

  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;left:8px;top:8px;z-index:2;padding:4px 8px;font:12px/1.4 monospace;' +
    'color:#e9e1cf;background:rgba(22,19,15,0.75);pointer-events:none;white-space:pre;';
  if (params.get('hud') === '0') hud.style.display = 'none';
  app.append(hud);
  const tick = () => {
    requestAnimationFrame(tick);
    const s = world.fp.snapshot();
    hud.textContent =
      `lab=sarangchae  layer=${world.layer}  mode=${s.mode}  lock=${world.fp.locked ? 'on' : 'off'}  ` +
      `pos=(${s.pos.x.toFixed(2)}, ${s.pos.y.toFixed(2)}, ${s.pos.z.toFixed(2)})  yaw=${(s.yaw / DEG).toFixed(0)}  pitch=${(s.pitch / DEG).toFixed(0)}\n` +
      `hover=${world.interact.hovered?.id ?? '-'}  jeong=${pouring ? 'pouringTea' : 'seatedTea'}  exit=${exit ? 'on' : 'off'}  ${message}\n` +
      'click = lock / use   mouse or arrows = look   WASD = walk   X = stand   P = pour   G = gate   M = 문갑';
  };
  tick();
}
