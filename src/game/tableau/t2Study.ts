import * as THREE from 'three';
import { LETTER_CANVAS, LETTER_REGIONS } from '../inspect/letterContent';
import { LETTER_INK, createInkTexture, drawLetter } from '../inspect/letterInk';
import { LETTER_PAPER } from '../inspect/letterPaper';
import { POSES } from '../figures/poses';
import { fogPuff, fogRing, momentFigure, tableauShell, type TableauContext, type TableauModule, toneColor } from './tableau';

/**
 * T2 · 9/12 과천 서재 (evidence): the moment the margin note and the strike lines were made
 * (K04 · K05). A 3 × 3 m room that is only a floor: the walls are fog. A 서안 with an inkstone,
 * the open letter, and one seated figure drawing the brush across it (`drawingLine`), face in fog
 * (not identified in chapter 1). With K07 in the notebook the end of the letter shows its date
 * plainly (and the moment's caption is the date); without it that spot is fog.
 *
 * Layout (m): the figure sits at z = −1.05 facing +z; the desk in front of him; the player enters
 * from the +z side.
 */
export const T2 = {
  bounds: { minX: -1.35, maxX: 1.35, minZ: -1.4, maxZ: 1.35 },
  fogTone: 0.72,
  /** What the evidence in hand does not show (the date without K07): dark fog. */
  unknownTone: 0.3,
  fogDensity: 0.2,
  figure: { x: 0, z: -1.05 },
  desk: { x: 0, z: -0.6, w: 0.85, d: 0.46, h: 0.32 },
  /**
   * The letter's centre on the desk (x, z) and its turn (radians, about y): turned a quarter so
   * its columns run across the desk, the body under his brush hand and its end (the date, the
   * margin note) toward the room, clear of his arms.
   */
  letter: { x: 0.2, z: -0.56, turn: Math.PI / 2 },
  spawn: { x: 0.3, z: 0.95, pitch: -0.42 },
  /**
   * The paper's end with the date (K07), propped at the desk's front lip and leaning back so it
   * faces the room: 九月十二日 in one column, large enough to read at 360 px from where one stands
   * by the desk (tests: ≥ 8 px a glyph). `lean` is from upright, radians. Without K07 the same spot
   * is fog.
   */
  slip: { x: -0.15, w: 0.11, h: 0.4, lean: 1.08, text: '九月十二日' },
} as const;

const G = {
  floor: 0.62,
  seam: 0.4,
  desk: 0.42,
  stone: 0.08,
  cushion: 0.22,
  brush: 0.3,
  brushTip: 0.05,
} as const;

function lambert(grey: number, double = false): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(grey, grey, grey), side: double ? THREE.DoubleSide : THREE.FrontSide });
}

/** The paper end's face: the date in one column, the body's hand at a size meant to be read. */
function slipTexture(withDate: boolean, draw: boolean): THREE.Texture {
  if (!draw || typeof document === 'undefined') return createInkTexture({ draw: false });
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = Math.round((160 * T2.slip.h) / T2.slip.w);
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // No mipmaps: averaged-down strokes turn grey and dither apart; sampled sharp they stay ink.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  if (!ctx) return texture;
  const paint = () => {
    ctx.fillStyle = LETTER_INK.paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (withDate) {
      const chars = [...T2.slip.text];
      const pitch = canvas.height / (chars.length + 0.5);
      const em = Math.round(pitch * 0.82);
      ctx.fillStyle = ctx.strokeStyle = LETTER_INK.bodyInk;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${em}px 'Noto Serif KR', serif`;
      // A heavy brush: at ~12 px a glyph, hairline strokes would dither away.
      ctx.lineWidth = em * 0.1;
      ctx.lineJoin = 'round';
      chars.forEach((ch, i) => {
        ctx.fillText(ch, canvas.width / 2, pitch * (i + 0.75));
        ctx.strokeText(ch, canvas.width / 2, pitch * (i + 0.75));
      });
    }
    texture.needsUpdate = true;
  };
  paint();
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  fonts?.load(`700 64px 'Noto Serif KR'`, T2.slip.text).then(paint).catch(() => {});
  return texture;
}

/** The letter's front for this moment: the original's ink; the date column blank unless K07 was copied. */
function letterTexture(withDate: boolean, draw: boolean): THREE.Texture {
  if (!draw || typeof document === 'undefined') return createInkTexture({ draw: false });
  const canvas = document.createElement('canvas');
  canvas.width = LETTER_CANVAS.w;
  canvas.height = LETTER_CANVAS.h;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (!ctx) return texture;
  const paint = () => {
    drawLetter(ctx);
    if (!withDate) {
      // What the evidence in hand does not say is not drawn: the date's place is left to the fog.
      const r = LETTER_REGIONS.K07;
      ctx.fillStyle = LETTER_INK.paper;
      ctx.fillRect(r.u0 * LETTER_CANVAS.w, (1 - r.v1) * LETTER_CANVAS.h, (r.u1 - r.u0) * LETTER_CANVAS.w, (r.v1 - r.v0) * LETTER_CANVAS.h);
    }
    texture.needsUpdate = true;
  };
  paint();
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  fonts?.ready.then(paint).catch(() => {});
  return texture;
}

export function createT2(ctx: TableauContext): TableauModule {
  const withDate = ctx.slots.includes('K07');
  const layer = 'evidence' as const;
  const writer = momentFigure(
    { id: 'oh_gyeongsu', height: 1.64, build: 'slim', hat: 'none', robe: 'dopo', beard: true },
    layer,
    ctx,
    POSES.drawingLine,
    { x: T2.figure.x, z: T2.figure.z, yaw: 0 },
  );

  const { desk, letter } = T2;
  const top = desk.h;

  // The letter: the inspection's sheet (flat here), lying on the desk.
  const letterGroup = new THREE.Group();
  letterGroup.name = 'letter';
  letterGroup.position.set(letter.x, top + 0.002, letter.z);
  letterGroup.rotation.y = letter.turn;
  const paperMat = new THREE.MeshLambertMaterial({ map: letterTexture(withDate, ctx.drawInk !== false), side: THREE.DoubleSide });
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(LETTER_PAPER.width, LETTER_PAPER.height), paperMat);
  paper.name = 'letterPaper';
  paper.rotation.x = -Math.PI / 2;
  letterGroup.add(paper);
  // The date's place on the sheet (K07 region centre), in the paper's own plane.
  const r = LETTER_REGIONS.K07;
  const dateSpot = new THREE.Object3D();
  dateSpot.name = 'dateSpot';
  dateSpot.position.set(((r.u0 + r.u1) / 2 - 0.5) * LETTER_PAPER.width, ((r.v0 + r.v1) / 2 - 0.5) * LETTER_PAPER.height, 0);
  paper.add(dateSpot);
  letterGroup.updateMatrixWorld(true);
  // Unknown, like a fogged face: a dark smudge where the date would be.
  const dateFog = withDate ? null : fogPuff([0.075, 0.035, 0.11], T2.unknownTone, 0.95, 21);
  if (dateFog) {
    dateFog.name = 'dateFog';
    dateSpot.getWorldPosition(dateFog.position);
    dateFog.rotation.y = letter.turn;
  }

  // The paper's end at the desk's lip, leaning back to face the room.
  const slip = new THREE.Group();
  slip.name = 'dateSlipGroup';
  slip.position.set(T2.slip.x, top + 0.004, desk.z + desk.d / 2 - 0.02);
  slip.rotation.x = -T2.slip.lean;
  const slipGeo = new THREE.PlaneGeometry(T2.slip.w, T2.slip.h);
  slipGeo.translate(0, T2.slip.h / 2, 0);
  // Unlit: the paper end stays clean paper and its ink solid, whatever the light (it is what the
  // trace says plainly).
  const slipMesh = new THREE.Mesh(slipGeo, new THREE.MeshBasicMaterial({ map: slipTexture(withDate, ctx.drawInk !== false), side: THREE.DoubleSide }));
  slipMesh.name = 'dateSlip';
  slipMesh.userData.date = withDate ? T2.slip.text : null;
  slip.add(slipMesh);
  slip.updateMatrixWorld(true);
  const slipFog = withDate ? null : fogPuff([0.09, 0.07, 0.22], T2.unknownTone, 0.96, 23);
  if (slipFog) {
    slipFog.name = 'dateSlipFog';
    slipMesh.localToWorld(slipFog.position.set(0, T2.slip.h / 2, 0));
    slipFog.rotation.x = -T2.slip.lean;
  }

  // The brush in his right hand, its tip down on the strike line.
  writer.figure.root.updateMatrixWorld(true);
  const hand = writer.figure.joints.wristR.localToWorld(new THREE.Vector3(0, -0.07, 0.02));
  const tip = new THREE.Vector3(hand.x - 0.03, top + 0.004, hand.z + 0.05);
  const brushDir = tip.clone().sub(hand);
  const brushLen = Math.max(0.05, brushDir.length());
  const brush = new THREE.Group();
  brush.name = 'brush';
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, brushLen, 6), lambert(G.brush));
  shaft.position.y = brushLen / 2 + 0.02;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.035, 6), lambert(G.brushTip));
  head.rotation.x = Math.PI;
  head.position.y = 0.0175;
  // Extend the shaft above the hand a little, as a brush held near its middle.
  shaft.scale.y = 1.35;
  brush.add(shaft, head);
  brush.position.copy(tip);
  brush.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), brushDir.clone().negate().normalize());

  const colliders = [
    { minX: desk.x - desk.w / 2, maxX: desk.x + desk.w / 2, minZ: desk.z - desk.d / 2, maxZ: desk.z + desk.d / 2 },
    { minX: T2.figure.x - 0.4, maxX: T2.figure.x + 0.4, minZ: T2.figure.z - 0.35, maxZ: T2.figure.z + 0.3 },
  ];

  return tableauShell({
    id: 'T2',
    layer,
    ctx,
    bounds: T2.bounds,
    colliders,
    spawn: { pos: { x: T2.spawn.x, y: 0, z: T2.spawn.z }, yaw: Math.atan2(T2.spawn.x - desk.x, T2.spawn.z - desk.z), pitch: T2.spawn.pitch },
    fogTarget: T2.fogTone,
    figures: [writer],
    build(scene) {
      const root = new THREE.Group();
      root.name = 'T2';
      // Floor: oiled-paper 장판 in the room, the same floor running off into the fog.
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), lambert(G.floor));
      floor.name = 'floor';
      root.add(floor);
      const seams = new THREE.Group();
      seams.name = 'seams';
      const seamMat = lambert(G.seam);
      for (let i = -3; i <= 3; i++) {
        const a = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.002, 3.2), seamMat);
        a.position.set(i * 0.45, 0.001, 0);
        const b = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.002, 0.012), seamMat);
        b.position.set(0, 0.001, i * 0.45);
        seams.add(a, b);
      }
      root.add(seams);

      // 서안: a low desk, its top board with a raised lip at both ends.
      const deskG = new THREE.Group();
      deskG.name = 'desk';
      const wood = lambert(G.desk);
      const board = new THREE.Mesh(new THREE.BoxGeometry(desk.w, 0.03, desk.d), wood);
      board.position.y = top - 0.015;
      deskG.add(board);
      for (const s of [-1, 1]) {
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, desk.d), wood);
        lip.position.set(s * (desk.w / 2 - 0.015), top + 0.0175, 0);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, top - 0.03, desk.d - 0.08), wood);
        leg.position.set(s * (desk.w / 2 - 0.08), (top - 0.03) / 2, 0);
        deskG.add(lip, leg);
      }
      deskG.position.set(desk.x, 0, desk.z);
      root.add(deskG);

      // 벼루 at his right hand: a dark slab with a well.
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.19), lambert(G.stone));
      stone.name = 'inkstone';
      stone.position.set(desk.x - 0.3, top + 0.0125, desk.z - 0.04);
      root.add(stone);

      // His cushion.
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.6), lambert(G.cushion));
      cushion.position.set(T2.figure.x, 0.025, T2.figure.z - 0.05);
      root.add(cushion);

      root.add(letterGroup, brush, writer.figure.root);
      root.add(slip);
      if (dateFog) root.add(dateFog);
      if (slipFog) root.add(slipFog);
      // The rest of the room is not in the evidence: fog close around, thick.
      root.add(fogRing(T2.bounds, T2.fogTone, { height: 3.2, seed: 31 }));

      scene.add(root);
      const sky = new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 1.5);
      const key = new THREE.DirectionalLight(0xffffff, 2.4);
      key.position.set(-2.5, 4, 3);
      scene.add(sky, key);
      // The void is the fog itself (see OneBitPass: a colour background keeps its tone).
      scene.background = toneColor(T2.fogTone);
      scene.fog = new THREE.FogExp2(0xffffff, T2.fogDensity);
    },
  });
}
