import { markDev } from './sentinel';
markDev();
import * as THREE from 'three';
import { paletteFor, type Layer } from '../game/engine/OneBitPass';
import { World, type Box2, type Interactable, type Location } from '../game/engine/World';
import { createFigure, type Figure, type FigureSpec } from '../game/figures/Figure';
import { POSES, type PoseName } from '../game/figures/poses';

const DEG = Math.PI / 180;
const SPACING = 1.6;
const ROW_Z = -2;

function isLayer(v: string | null): v is Layer {
  return v === 'present' || v === 'evidence' || v === 'testimony';
}

type Entry = { pose: PoseName; spec: Omit<FigureSpec, 'id' | 'face'> & { face?: FigureSpec['face'] }; prop?: 'table' | 'desk' | 'pole' };

/** The row, left to right as seen from the spawn. */
const ROW: Entry[] = [
  { pose: 'standing', spec: { height: 1.65, build: 'slim', hat: 'gat', robe: 'dopo' } },
  { pose: 'seatedTea', spec: { height: 1.68, build: 'broad', hat: 'gwanmo', robe: 'gwanbok', beard: true }, prop: 'table' },
  { pose: 'pouringTea', spec: { height: 1.62, build: 'slim', hat: 'gat', robe: 'dopo' }, prop: 'table' },
  { pose: 'seatedWriting', spec: { height: 1.66, build: 'slim', hat: 'gat', robe: 'dopo', beard: true }, prop: 'desk' },
  { pose: 'drawingLine', spec: { height: 1.7, build: 'broad', hat: 'gwanmo', robe: 'gwanbok', beard: true }, prop: 'desk' },
  { pose: 'foldingPaper', spec: { height: 1.64, build: 'slim', hat: 'gat', robe: 'dopo' } },
  { pose: 'watchingRoad', spec: { height: 1.6, build: 'slim', hat: 'gat', robe: 'dopo' } },
  { pose: 'bearingPalanquin', spec: { height: 1.66, build: 'broad', hat: 'none', robe: 'dopo' }, prop: 'pole' },
];

const around = (x: number, z: number, h: number): Box2 => ({ minX: x - h, maxX: x + h, minZ: z - h, maxZ: z + h });

function lowTable(w: number, d: number, h: number, grey: number): THREE.Group {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(grey, grey, grey) });
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), m);
  top.position.y = h - 0.015;
  g.add(top);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, h - 0.03, 0.035), m);
      leg.position.set(sx * (w / 2 - 0.04), (h - 0.03) / 2, sz * (d / 2 - 0.04));
      g.add(leg);
    }
  }
  return g;
}

/**
 * Dev-only `?lab=figures`: the eight poses in a row on a floor, labelled, plus a `handsOnly`
 * figure and a fog-face figure. Walk with the Task 3 controls; every figure can be hovered.
 * URL params as `?lab=walk` (`x`, `z`, `yaw`, `pitch`, `layer`, `palette=bw`), plus `fog=1`
 * (all faces fogged), `labels=0`, `props=0`, `hover=0`, and `solo=<pose | handsOnly | fogFace>` with
 * `turn=<degrees>` (one figure alone at (0, −2), turned; props only when unturned).
 */
export async function runFiguresLab(app: HTMLElement): Promise<void> {
  const params = new URLSearchParams(location.search);
  document.body.style.margin = '0';
  app.style.cssText = 'position:fixed;inset:0;overflow:hidden;';

  const world = new World({ palette: paletteFor(params.get('palette')) });
  const figures: { figure: Figure; name: string; anchor: THREE.Vector3 }[] = [];
  const x0 = -((ROW.length - 1) * SPACING) / 2;

  const lab: Location = {
    id: 'lab-figures',
    layer: isLayer(params.get('layer')) ? (params.get('layer') as Layer) : 'present',
    colliders: [
      { minX: -9, maxX: -8, minZ: -8, maxZ: 8 },
      { minX: 8, maxX: 9, minZ: -8, maxZ: 8 },
      { minX: -9, maxX: 9, minZ: -8, maxZ: -7 },
      { minX: -9, maxX: 9, minZ: 7, maxZ: 8 },
      ...ROW.map((_, i) => around(x0 + i * SPACING, ROW_Z, 0.3)),
      around(-1.4, -4.3, 0.3),
      around(1.4, -4.3, 0.3),
    ],
    spawn: { pos: { x: 0, y: 0, z: 5 }, yaw: 0 },
    interactables: [],
    build(scene) {
      const grey = (g: number) => new THREE.MeshLambertMaterial({ color: new THREE.Color(g, g, g) });
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 14), grey(0.62));
      floor.rotation.x = -Math.PI / 2;
      const back = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.5), grey(0.9));
      back.position.set(0, 1.75, -7);
      scene.add(floor, back);
      const sun = new THREE.DirectionalLight(0xffffff, 5.5);
      sun.position.set(-3, 5, 4);
      scene.add(sun, sun.target, new THREE.AmbientLight(0xffffff, 1.1));
      scene.fog = new THREE.FogExp2(0xffffff, 0.04);

      const interactables: Interactable[] = [];
      const add = (figure: Figure, name: string, x: number, z: number, yaw = 0) => {
        figure.root.position.set(x, 0, z);
        figure.root.rotation.y = yaw;
        scene.add(figure.root);
        figures.push({ figure, name, anchor: new THREE.Vector3(x, 2.05, z) });
        if (params.get('hover') !== '0') interactables.push({ id: name, object: figure.root, label: name, enabled: () => true, onUse: () => {} });
      };

      // `solo=<name>`: only that figure, at the centre of the row, turned by `turn` degrees.
      const solo = params.get('solo');
      const turn = (Number(params.get('turn')) || 0) * DEG;
      const props = params.get('props') !== '0';
      ROW.forEach((e, i) => {
        if (solo && solo !== e.pose) return;
        const x = solo ? 0 : x0 + i * SPACING;
        const fig = createFigure({ id: `lab-${e.pose}`, face: params.get('fog') === '1' ? 'fog' : 'plain', ...e.spec });
        fig.setPose(POSES[e.pose]);
        add(fig, e.pose, x, ROW_Z, solo ? turn : 0);
        if (!props || turn !== 0) return; // props are placed for an unturned figure only
        if (e.prop === 'table' || e.prop === 'desk') {
          const t = e.prop === 'table' ? lowTable(0.5, 0.4, 0.3, 0.5) : lowTable(0.75, 0.4, 0.32, 0.42);
          t.position.set(x, 0, ROW_Z + 0.62);
          scene.add(t);
          if (e.prop === 'desk') {
            const paper = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.004, 0.22), grey(0.97));
            paper.position.set(x, 0.322, ROW_Z + 0.6);
            scene.add(paper);
          }
        } else if (e.prop === 'pole') {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8), grey(0.45));
          pole.rotation.x = Math.PI / 2;
          const shoulder = new THREE.Vector3();
          fig.joints.shoulderR.getWorldPosition(shoulder);
          pole.position.set(shoulder.x + 0.02, shoulder.y + 0.1, ROW_Z);
          scene.add(pole);
        }
      });

      // Second rank, behind the row: hands only (T3) and a fogged face.
      if (solo && solo !== 'handsOnly' && solo !== 'fogFace') {
        lab.interactables = interactables;
        return;
      }
      const hands = createFigure({ id: 'lab-hands', height: 1.65, build: 'slim', hat: 'none', robe: 'dopo', face: 'plain', handsOnly: true });
      hands.setPose(POSES.foldingPaper);
      if (!solo || solo === 'handsOnly') add(hands, 'handsOnly', solo ? 0 : -1.4, solo ? ROW_Z : -4.3, solo ? turn : 0);
      else hands.dispose();
      const fogged = createFigure({ id: 'jeong', height: 1.68, build: 'broad', hat: 'gwanmo', robe: 'gwanbok', face: 'fog', beard: true });
      fogged.setPose(POSES.standing);
      if (!solo || solo === 'fogFace') add(fogged, 'fogFace', solo ? 0 : 1.4, solo ? ROW_Z : -4.3, solo ? turn : 0);
      else fogged.dispose();
      lab.interactables = interactables;
    },
    dispose() {
      for (const f of figures) f.figure.dispose();
      figures.length = 0;
    },
  };

  await world.mount(app);
  world.setLocation(lab);

  const num = (k: string, d: number) => {
    const v = params.get(k);
    return v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d;
  };
  world.fp.restore({
    mode: 'walk',
    pos: { x: num('x', 0), y: 0, z: num('z', 5) },
    yaw: num('yaw', 0) * DEG,
    pitch: num('pitch', -6) * DEG,
    seatYaw: 0,
  });

  // Labels: DOM text pinned above each figure (projected each frame).
  const labelLayer = document.createElement('div');
  labelLayer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;';
  app.append(labelLayer);
  const labels = figures.map((f) => {
    const el = document.createElement('div');
    el.textContent = f.name;
    el.style.cssText =
      'position:absolute;transform:translate(-50%,-100%);font:11px/1 monospace;padding:2px 4px;' +
      'color:#e9e1cf;background:rgba(22,19,15,0.8);white-space:nowrap;';
    labelLayer.append(el);
    return el;
  });
  if (params.get('labels') === '0') labelLayer.style.display = 'none';

  const hud = document.createElement('div');
  hud.style.cssText =
    'position:fixed;left:8px;top:8px;z-index:3;padding:4px 8px;font:12px/1.4 monospace;' +
    'color:#e9e1cf;background:rgba(22,19,15,0.75);pointer-events:none;white-space:pre;';
  app.append(hud);
  let fogAll = params.get('fog') === '1';
  addEventListener('keydown', (ev) => {
    if (ev.code === 'KeyF') {
      fogAll = !fogAll;
      for (const f of figures) if (f.name !== 'fogFace') f.figure.setFace(fogAll ? 'fog' : 'plain');
    } else if (ev.code === 'KeyL') {
      labelLayer.style.display = labelLayer.style.display === 'none' ? '' : 'none';
    }
  });

  const v = new THREE.Vector3();
  const tick = () => {
    requestAnimationFrame(tick);
    const canvas = app.querySelector('canvas');
    if (canvas && labelLayer.style.display !== 'none') {
      const r = canvas.getBoundingClientRect();
      figures.forEach((f, i) => {
        v.copy(f.anchor).project(world.camera);
        const el = labels[i];
        const show = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
        el.style.display = show ? '' : 'none';
        el.style.left = `${r.left + ((v.x + 1) / 2) * r.width}px`;
        el.style.top = `${r.top + ((1 - v.y) / 2) * r.height}px`;
      });
    }
    const s = world.fp.snapshot();
    hud.textContent =
      `lab=figures  layer=${world.layer}  pos=(${s.pos.x.toFixed(2)}, ${s.pos.z.toFixed(2)})  ` +
      `yaw=${(s.yaw / DEG).toFixed(0)}  pitch=${(s.pitch / DEG).toFixed(0)}  hover=${world.interact.hovered?.id ?? '-'}\n` +
      'click = lock   mouse or arrows = look   WASD = walk   F = fog all faces   L = labels';
  };
  tick();
}
