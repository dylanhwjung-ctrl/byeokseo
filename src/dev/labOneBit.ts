import { markDev } from './sentinel';
markDev();
import * as THREE from 'three';
import { OneBitPass, fitCanvas, paletteFor, type Layer } from '../game/engine/OneBitPass';

const LAYER_KEYS: Record<string, Layer> = { '1': 'present', '2': 'evidence', '3': 'testimony' };
const FOG_DENSITY = 0.09;
const EYE = 1.55;

function isLayer(v: string | null): v is Layer {
  return v === 'present' || v === 'evidence' || v === 'testimony';
}

export interface LabRoom {
  box: THREE.Mesh;
  sphere: THREE.Mesh;
}

/** A long room (6 × 14 m, 3 m high) with a pillar, a box, a sphere and two human-height cylinders. */
export function buildRoom(scene: THREE.Scene): LabRoom {
  const mat = (grey: number) => new THREE.MeshLambertMaterial({ color: new THREE.Color(grey, grey, grey) });
  const W = 6;
  const L = 14;
  const H = 3;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat(0.55));
  floor.rotation.x = -Math.PI / 2;
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, L), mat(0.7));
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = H;
  scene.add(floor, ceiling);

  // Walls face inward (front side toward the room centre).
  const walls: [number, number, number, number, number][] = [
    // width, x, z, rotY, grey
    [W, 0, -L / 2, 0, 0.85],
    [W, 0, L / 2, Math.PI, 0.85],
    [L, -W / 2, 0, Math.PI / 2, 0.8],
    [L, W / 2, 0, -Math.PI / 2, 0.8],
  ];
  for (const [w, x, z, ry, g] of walls) {
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, H), mat(g));
    wall.position.set(x, H / 2, z);
    wall.rotation.y = ry;
    scene.add(wall);
  }

  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.3, H, 0.3), mat(0.75));
  pillar.position.set(-1.2, H / 2, -1.5);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), mat(0.8));
  box.position.set(1.0, 0.4, -0.5);
  box.rotation.y = 0.5;
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.4, 32, 20), mat(0.85));
  sphere.position.set(0.2, 0.4, 0.8);
  const figA = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.7, 24), mat(0.7));
  figA.position.set(-0.6, 0.85, -3.5);
  const figB = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 1.7, 24), mat(0.7));
  figB.position.set(1.4, 0.85, -5.8);
  scene.add(pillar, box, sphere, figA, figB);

  const sun = new THREE.DirectionalLight(0xffffff, 5.5);
  sun.position.set(-3, 5, 1.5);
  const ambient = new THREE.AmbientLight(0xffffff, 1.1);
  scene.add(sun, sun.target, ambient);
  return { box, sphere };
}

/**
 * Dev-only `?lab=onebit`: judge the one-bit pass. Keys 1/2/3 = present/evidence/testimony,
 * B = 먹·한지 ↔ black/white, F = fog on/off, N = fog toward paper/ink, drag = look around.
 * URL params `layer`, `palette=bw`, `fog=0`, `fogTarget=ink`, `yaw`, `pitch` (degrees) set
 * the starting state (for screenshots).
 */
export async function runOneBitLab(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  document.body.style.margin = '0';
  app.style.cssText = 'position:fixed;inset:0;overflow:hidden;';

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = false;
  const canvas = renderer.domElement;
  canvas.style.cursor = 'grab';
  canvas.style.touchAction = 'none';
  app.append(canvas);

  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;left:8px;top:8px;z-index:2;padding:4px 8px;font:12px/1.4 monospace;' +
    'color:#e9e1cf;background:rgba(22,19,15,0.75);pointer-events:none;white-space:pre;';
  app.append(hud);

  const state = {
    layer: (isLayer(params.get('layer')) ? params.get('layer') : 'present') as Layer,
    bw: params.get('palette') === 'bw',
    fog: params.get('fog') !== '0',
    fogTarget: (params.get('fogTarget') === 'ink' ? 'ink' : 'paper') as 'paper' | 'ink',
    yaw: (Number(params.get('yaw')) || 0) * (Math.PI / 180),
    pitch: (Number(params.get('pitch')) || -6) * (Math.PI / 180),
  };

  const pass = new OneBitPass({ palette: paletteFor(state.bw ? 'bw' : null) });
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0xffffff, FOG_DENSITY);
  buildRoom(scene);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 60);
  camera.position.set(0, EYE, 5.5);
  camera.rotation.order = 'YXZ';

  const apply = () => {
    pass.setLayer(state.layer);
    pass.setPalette(paletteFor(state.bw ? 'bw' : null));
    pass.setFogTarget(state.fogTarget);
    scene.fog = state.fog ? fog : null;
    // Clear colour = what the void would be (only seen if geometry has gaps).
    renderer.setClearColor(state.fogTarget === 'paper' ? 0xffffff : 0x000000);
    app.style.background = pass.palette.ink;
    hud.textContent =
      `lab=onebit  layer=${state.layer}  palette=${state.bw ? 'bw' : '먹·한지'}  ` +
      `fog=${state.fog ? `on→${state.fogTarget}` : 'off'}  ×${pass.layout.scale}\n` +
      '1 present  2 evidence  3 testimony  B palette  F fog  N fog target  drag = look';
  };

  const resize = () => {
    const w = app.clientWidth || innerWidth;
    const h = app.clientHeight || innerHeight;
    const layout = pass.setSize(w, h, devicePixelRatio || 1);
    renderer.setSize(layout.w, layout.h, false);
    fitCanvas(canvas, layout);
    camera.aspect = layout.w / layout.h;
    camera.updateProjectionMatrix();
    apply();
  };
  resize();
  new ResizeObserver(resize).observe(app);

  addEventListener('keydown', (ev) => {
    const layer = LAYER_KEYS[ev.key];
    if (layer) state.layer = layer;
    else if (ev.key === 'b' || ev.key === 'B') state.bw = !state.bw;
    else if (ev.key === 'f' || ev.key === 'F') state.fog = !state.fog;
    else if (ev.key === 'n' || ev.key === 'N') state.fogTarget = state.fogTarget === 'paper' ? 'ink' : 'paper';
    else return;
    apply();
  });

  let drag: { x: number; y: number } | null = null;
  canvas.addEventListener('pointerdown', (ev) => {
    drag = { x: ev.clientX, y: ev.clientY };
    canvas.setPointerCapture(ev.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    state.yaw -= (ev.clientX - drag.x) * 0.004;
    state.pitch = Math.max(-1.4, Math.min(1.4, state.pitch - (ev.clientY - drag.y) * 0.004));
    drag = { x: ev.clientX, y: ev.clientY };
  });
  const endDrag = () => {
    drag = null;
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  const frame = () => {
    requestAnimationFrame(frame);
    camera.rotation.set(state.pitch, state.yaw, 0);
    pass.render(renderer, scene, camera);
  };
  frame();
}
