import * as THREE from 'three';
import { LETTER_CANVAS, markDef } from './letterContent';
import type { MarkId } from './marks';

/**
 * The writing on the original letter, drawn into a 1024 × 1434 canvas (the paper's front).
 * 한문 in vertical columns, right to left:
 * - the body (신도겸's young hand): Noto Serif KR bold, sharp stroke ends; K01, K02, K03 each
 *   start a new column; the date (K07) low in the last column;
 * - the margin note (오경수's scolding, K04): Noto Sans KR stroked with round joins, smaller,
 *   in slanting columns in the left margin;
 * - 2–3 dry-brush strike lines (same ink, same round hand) across the middle of the body (K05).
 * The 국역 is never drawn. Punctuation in the source 한문 is dropped (not written in a letter).
 */

export interface Glyph {
  ch: string;
  /** Centre, canvas px (y down). */
  x: number;
  y: number;
  /** Em size, px. */
  size: number;
  /** Radians. */
  rot: number;
  style: 'body' | 'margin';
  mark: MarkId;
}

export interface Stroke {
  /** Canvas px (y down), in brush order. */
  points: [number, number][];
  /** Brush width, px. */
  width: number;
}

export const LETTER_INK = {
  paper: '#efe7d4',
  bodyInk: '#17120d',
  /** The teacher's ink (margin and strike lines): the same ink for both. */
  scoldInk: '#1e1812',
  body: { size: 64, pitch: 74, rows: 15, top: 150, columns: [892, 800, 708, 616, 524, 432, 340] },
  /** Date: the last body column, from this row. */
  dateRow: 9,
  margin: { size: 46, pitch: 54, rows: 11, top: 240, columns: [236, 176, 116], dropPerColumn: 18, lean: 1.2 },
  /** Hand jitter (px, radians, scale). */
  jitter: { x: 3, y: 2, rot: 0.05, scale: 0.05 },
  seed: 1547,
} as const;

/** Small seeded PRNG (mulberry32): the same hand on every load. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const chars = (id: MarkId) => [...markDef(id).hanmun!.replace(/[,.\s]/g, '')];

/** Every written character, with its place on the canvas. */
export function letterLayout(): Glyph[] {
  const { body, margin, jitter } = LETTER_INK;
  const rand = rng(LETTER_INK.seed);
  const j = (n: number) => (rand() * 2 - 1) * n;
  const out: Glyph[] = [];
  const put = (ch: string, x: number, y: number, size: number, style: Glyph['style'], mark: MarkId) =>
    out.push({ ch, x: x + j(jitter.x), y: y + j(jitter.y), size: size * (1 + j(jitter.scale)), rot: j(jitter.rot), style, mark });

  const bodyAt = (col: number, row: number) => ({
    // Columns drift a little, as a hand does.
    x: body.columns[col]! + Math.sin(row * 0.45 + col * 1.7) * 2,
    y: body.top + body.pitch / 2 + body.pitch * row,
  });
  const writeBody = (id: MarkId, firstCol: number, firstRow = 0) => {
    let col = firstCol;
    let row = firstRow;
    for (const ch of chars(id)) {
      if (row >= body.rows) {
        col++;
        row = 0;
      }
      const p = bodyAt(col, row);
      put(ch, p.x, p.y, body.size, 'body', id);
      row++;
    }
  };
  writeBody('K01', 0);
  writeBody('K02', 2);
  writeBody('K03', 4);
  writeBody('K07', 6, LETTER_INK.dateRow);

  // Margin: column by column, each starting a little lower and leaning left as it goes down.
  let col = 0;
  let row = 0;
  for (const ch of chars('K04')) {
    if (row >= margin.rows) {
      col++;
      row = 0;
    }
    const x = margin.columns[col]! - row * margin.lean;
    const y = margin.top + margin.pitch / 2 + col * margin.dropPerColumn + row * margin.pitch;
    put(ch, x, y, margin.size, 'margin', 'K04');
    row++;
  }
  return out;
}

/** The strike lines over the body, drawn right to left, falling slightly. */
export function strikeStrokes(): Stroke[] {
  return [
    { width: 24, points: [[748, 372], [650, 395], [560, 418], [470, 448], [398, 470]] },
    { width: 26, points: [[756, 610], [660, 650], [575, 690], [480, 725], [402, 762]] },
    { width: 22, points: [[742, 880], [650, 905], [560, 935], [470, 968], [412, 996]] },
  ];
}

/** Draws the letter's front into a 2D context of `LETTER_CANVAS` size. */
export function drawLetter(ctx: CanvasRenderingContext2D): void {
  const { w, h } = LETTER_CANVAS;
  ctx.save();
  ctx.fillStyle = LETTER_INK.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (const g of letterLayout()) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.rot);
    if (g.style === 'body') {
      // Sharp: a bold serif with its pointed ends, a slight bleed into the paper.
      ctx.font = `700 ${g.size.toFixed(1)}px 'Noto Serif KR', serif`;
      ctx.fillStyle = LETTER_INK.bodyInk;
      ctx.shadowColor = 'rgba(23, 18, 13, 0.45)';
      ctx.shadowBlur = 2;
      ctx.fillText(g.ch, 0, 0);
    } else {
      // Round: a sans traced with round joins, so every corner is soft.
      ctx.font = `400 ${g.size.toFixed(1)}px 'Noto Sans KR', sans-serif`;
      ctx.fillStyle = ctx.strokeStyle = LETTER_INK.scoldInk;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.5;
      ctx.fillText(g.ch, 0, 0);
      ctx.strokeText(g.ch, 0, 0);
    }
    ctx.restore();
  }

  // Strike lines: a hasty dry brush. Thin bristles with gaps between them (about half the
  // stroke is ink), so the body under them still reads; a round press where the brush lands.
  const rand = rng(LETTER_INK.seed + 1);
  ctx.strokeStyle = ctx.fillStyle = LETTER_INK.scoldInk;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 1;
  for (const s of strikeStrokes()) {
    const [x0, y0] = s.points[0]!;
    ctx.beginPath();
    ctx.arc(x0, y0, s.width * 0.4, 0, Math.PI * 2);
    ctx.fill();
    const bristles = 7;
    for (let b = 0; b < bristles; b++) {
      const off = ((b + 0.5) / bristles - 0.5) * s.width;
      ctx.lineWidth = 1.6 + rand() * 0.9;
      // Outer bristles run dry sooner: longer gaps.
      const dry = Math.abs(off) / (s.width / 2);
      ctx.setLineDash([60 + rand() * 120, (dry > 0.5 ? 14 : 5) + rand() * 18]);
      ctx.lineDashOffset = rand() * 100;
      ctx.beginPath();
      s.points.forEach(([x, y], i) => {
        const wob = Math.sin(i * 1.3 + b * 2.1) * 1.2;
        if (i === 0) ctx.moveTo(x, y + off + wob);
        else ctx.lineTo(x, y + off * (1 - 0.25 * (i / (s.points.length - 1))) + wob);
      });
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  ctx.restore();
}

/** Canvas fonts used by the letter (CSS font shorthand + the text to load glyphs for). */
function fontLoads(): [string, string][] {
  const glyphs = letterLayout();
  const text = (style: Glyph['style']) => glyphs.filter((g) => g.style === style).map((g) => g.ch).join('');
  return [
    [`700 64px 'Noto Serif KR'`, text('body')],
    [`400 46px 'Noto Sans KR'`, text('margin')],
  ];
}

/**
 * The front's texture: drawn now, and again once the web fonts (subset shards) are loaded.
 * `draw: false` (tests without a 2D canvas) gives a plain paper-coloured texture.
 */
export function createInkTexture(opts: { draw?: boolean } = {}): THREE.Texture {
  if (opts.draw === false) {
    const c = new THREE.Color(LETTER_INK.paper);
    const data = new Uint8Array([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255]);
    const t = new THREE.DataTexture(data, 1, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  }
  const canvas = document.createElement('canvas');
  canvas.width = LETTER_CANVAS.w;
  canvas.height = LETTER_CANVAS.h;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  if (!ctx) return texture;
  drawLetter(ctx);
  const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
  if (fonts) {
    Promise.all(fontLoads().map(([font, text]) => fonts.load(font, text)))
      .then(() => {
        drawLetter(ctx);
        texture.needsUpdate = true;
      })
      .catch((err) => console.warn('[letter] fonts did not load; drawn with fallback fonts', err));
  }
  return texture;
}
