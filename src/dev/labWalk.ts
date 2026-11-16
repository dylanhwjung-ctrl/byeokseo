import { markDev } from './sentinel';
markDev();
import * as THREE from 'three';
import { paletteFor, type Layer } from '../game/engine/OneBitPass';
import { World, type Box2, type Location } from '../game/engine/World';
import { buildRoom } from './labOneBit';

const DEG = Math.PI / 180;
const CUSHION = { x: -1.5, z: 2.5 };
/** Seated on the cushion, facing the sphere and box. */
const SEAT_YAW = -45 * DEG;

function isLayer(v: string | null): v is Layer {
  return v === 'present' || v === 'evidence' || v === 'testimony';
}

/** Footprint of a box of half-size `hx × hz` centred at (x, z). */
const around = (x: number, z: number, hx: number, hz = hx): Box2 => ({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });

/**
 * Dev-only `?lab=walk`: the `?lab=onebit` room as a Location in a World. Click = pointer lock
 * (and use what the crosshair is on), mouse / arrow keys = look, WASD = walk, X = stand up.
 * The dark cushion is "앉기"; the box and sphere can be hovered and used.
 * URL params: `x`, `z`, `yaw`, `pitch` (degrees) start pose; `sit=1` start seated (pitch
 * applies); `layer`; `palette=bw` (for screenshots).
 */
export async function runWalkLab(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  document.body.style.margin = '0';
  app.style.cssText = 'position:fixed;inset:0;overflow:hidden;';

  const world = new World({ palette: paletteFor(params.get('palette')) });
  let message = '';
  const seatPos = { x: CUSHION.x, y: 0, z: CUSHION.z };

  const room: Location = {
    id: 'lab-walk',
    layer: isLayer(params.get('layer')) ? (params.get('layer') as Layer) : 'present',
    colliders: [
      // Walls (1 m thick, outside the 6 × 14 m room).
      { minX: -4, maxX: -3, minZ: -8, maxZ: 8 },
      { minX: 3, maxX: 4, minZ: -8, maxZ: 8 },
      { minX: -4, maxX: 4, minZ: -8, maxZ: -7 },
      { minX: -4, maxX: 4, minZ: 7, maxZ: 8 },
      around(-1.2, -1.5, 0.15), // pillar
      around(1.0, -0.5, 0.55), // box (rotated 0.5 rad: its AABB)
      around(0.2, 0.8, 0.4), // sphere
      around(-0.6, -3.5, 0.25), // figures
      around(1.4, -5.8, 0.25),
    ],
    spawn: { pos: { x: 0, y: 0, z: 5.5 }, yaw: 0 },
    interactables: [],
    build(scene) {
      const { box, sphere } = buildRoom(scene);
      scene.fog = new THREE.FogExp2(0xffffff, 0.09);
      const cushion = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.08, 0.7),
        new THREE.MeshLambertMaterial({ color: new THREE.Color(0.12, 0.12, 0.12) }),
      );
      cushion.position.set(CUSHION.x, 0.04, CUSHION.z);
      cushion.rotation.y = SEAT_YAW;
      scene.add(cushion);
      room.interactables = [
        { id: 'box', object: box, label: '상자', enabled: () => true, onUse: () => (message = 'used: box') },
        { id: 'sphere', object: sphere, label: '구슬', enabled: () => true, onUse: () => (message = 'used: sphere') },
        {
          id: 'cushion',
          object: cushion,
          label: '앉기',
          enabled: () => world.fp.mode === 'walk',
          onUse: () => {
            world.fp.sit(seatPos, SEAT_YAW);
            world.fp.lookToward(sphere.position, 0.8);
            message = 'sat down (X = stand)';
          },
        },
      ];
    },
  };

  await world.mount(app);
  world.setLocation(room);

  const num = (k: string, d: number) => {
    const v = params.get(k);
    return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d;
  };
  if (params.get('sit') === '1') {
    world.fp.sit(seatPos, SEAT_YAW);
    world.fp.restore({ ...world.fp.snapshot(), yaw: SEAT_YAW + num('yaw', 0) * DEG, pitch: num('pitch', 0) * DEG });
  } else {
    world.fp.restore({
      mode: 'walk',
      pos: { x: num('x', 0), y: 0, z: num('z', 5.5) },
      yaw: num('yaw', 0) * DEG,
      pitch: num('pitch', -6) * DEG,
      seatYaw: 0,
    });
  }

  addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyX' && world.fp.mode === 'seated') {
      world.fp.stand();
      message = 'stood up';
    }
  });

  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;left:8px;top:8px;z-index:2;padding:4px 8px;font:12px/1.4 monospace;' +
    'color:#e9e1cf;background:rgba(22,19,15,0.75);pointer-events:none;white-space:pre;';
  app.append(hud);
  const tick = () => {
    requestAnimationFrame(tick);
    const s = world.fp.snapshot();
    hud.textContent =
      `lab=walk  layer=${world.layer}  mode=${s.mode}  lock=${world.fp.locked ? 'on' : 'off'}  ` +
      `pos=(${s.pos.x.toFixed(2)}, ${s.pos.z.toFixed(2)})  yaw=${(s.yaw / DEG).toFixed(0)}  pitch=${(s.pitch / DEG).toFixed(0)}\n` +
      `hover=${world.interact.hovered?.id ?? '-'}  ${message}\n` +
      'click = lock / use   mouse or arrows = look   WASD = walk   X = stand   Esc = release';
  };
  tick();
}
