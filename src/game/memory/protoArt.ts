/**
 * 제1장 기억 공간 프로토타입 플레이스홀더 아트 렌더러 & SFX
 *
 * - 아트 교체 가능한 인터페이스(MemoryArtRenderer)로 분리.
 * - 채도를 절제한 한지·먹·소나무·주홍 톤(3D 컬러 본편 방향 예고, 1-bit 아님).
 */
import type { CardId, ObservationStep, ReplayArtKey } from './ch1Data';

export interface MemoryArtRenderer {
  drawObservation(canvas: HTMLCanvasElement, focusKey: ObservationStep['focusKey']): void;
  drawCard(canvas: HTMLCanvasElement, cardId: CardId, large: boolean): void;
  drawReplay(canvas: HTMLCanvasElement, artKey: ReplayArtKey, isStop: boolean): void;
}

const PALETTE = {
  deskDark: '#1b1815',
  deskWood: '#2a241e',
  hanji: '#dcd2be',
  hanjiLit: '#e8dfcd',
  hanjiEdge: '#b7ab94',
  inkDeep: '#1e1c1a',
  inkPale: '#6c665d',
  vermilion: '#9b3d30',
  vermilionSoft: 'rgba(155, 61, 48, 0.28)',
  gold: '#b59254',
  goldGlow: 'rgba(181, 146, 84, 0.32)',
  slateBlue: '#43515c',
  shadow: 'rgba(12, 10, 8, 0.45)',
};

function setupCanvas(canvas: HTMLCanvasElement, logicalW: number, logicalH: number): CanvasRenderingContext2D | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(logicalW * dpr);
  const targetH = Math.round(logicalH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, logicalW, logicalH);
  return ctx;
}

function drawHanjiTexture(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lit = false): void {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  if (lit) {
    grad.addColorStop(0, '#eee6d4');
    grad.addColorStop(0.5, '#e6dcc6');
    grad.addColorStop(1, '#d9cdb5');
  } else {
    grad.addColorStop(0, '#dfd6c3');
    grad.addColorStop(0.55, '#d6cab4');
    grad.addColorStop(1, '#c8baa2');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  // Subtle paper fibers
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 106, 84, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 28; i += 1) {
    const px = x + ((i * 53) % Math.max(1, w - 12));
    const py = y + ((i * 37) % Math.max(1, h - 6));
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 10 + (i % 8), py + ((i % 3) - 1) * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = PALETTE.hanjiEdge;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function drawVerticalColumn(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  glyphs: string,
  opts: { color: string; fontSize: number; sharp: boolean; stepY?: number },
): void {
  ctx.save();
  ctx.fillStyle = opts.color;
  ctx.font = `${opts.sharp ? 700 : 400} ${opts.fontSize}px "AppleMyungjo", "Nanum Myeongjo", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const stepY = opts.stepY ?? opts.fontSize * 1.25;
  for (let i = 0; i < glyphs.length; i += 1) {
    const ch = glyphs[i];
    ctx.fillText(ch, x, y + i * stepY);
    if (opts.sharp) {
      // Tiny sharp diagonal hook hinting at angular brushwork
      ctx.strokeStyle = opts.color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + opts.fontSize * 0.25, y + i * stepY + opts.fontSize * 0.72);
      ctx.lineTo(x + opts.fontSize * 0.42, y + i * stepY + opts.fontSize * 0.55);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPaleInkBars(
  ctx: CanvasRenderingContext2D,
  columnsX: readonly number[],
  yStart: number,
  yEnd: number,
  thickness: number,
): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(98, 92, 83, 0.72)';
  ctx.lineCap = 'round';
  ctx.lineWidth = thickness;
  for (const cx of columnsX) {
    ctx.beginPath();
    ctx.moveTo(cx - 1.5, yStart);
    ctx.lineTo(cx + 1.2, yEnd);
    ctx.stroke();
    // Second softer pass to look multi-layered
    ctx.strokeStyle = 'rgba(118, 111, 100, 0.52)';
    ctx.lineWidth = thickness * 0.72;
    ctx.beginPath();
    ctx.moveTo(cx + 2, yStart + 3);
    ctx.lineTo(cx - 2, yEnd - 3);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(98, 92, 83, 0.72)';
    ctx.lineWidth = thickness;
  }
  ctx.restore();
}

function drawFoldLines(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  emphasized: boolean,
): void {
  ctx.save();
  // Long vertical fold (길게 한 번 접힌 자국)
  ctx.strokeStyle = emphasized ? 'rgba(90, 68, 42, 0.85)' : 'rgba(110, 96, 74, 0.35)';
  ctx.lineWidth = emphasized ? 2.4 : 1.2;
  ctx.setLineDash(emphasized ? [8, 4] : [5, 5]);
  const midX = x + w * 0.5;
  ctx.beginPath();
  ctx.moveTo(midX, y + 4);
  ctx.lineTo(midX, y + h - 4);
  ctx.stroke();

  // Small square refold lines (네모나게 작게 접은 자국)
  ctx.strokeStyle = emphasized ? 'rgba(155, 61, 48, 0.82)' : 'rgba(110, 96, 74, 0.25)';
  ctx.lineWidth = emphasized ? 2.2 : 1;
  ctx.setLineDash(emphasized ? [4, 4] : [3, 6]);
  for (const fy of [y + h * 0.34, y + h * 0.67]) {
    ctx.beginPath();
    ctx.moveTo(x + 4, fy);
    ctx.lineTo(x + w - 4, fy);
    ctx.stroke();
  }
  for (const fx of [x + w * 0.25, x + w * 0.75]) {
    ctx.beginPath();
    ctx.moveTo(fx, y + 4);
    ctx.lineTo(fx, y + h - 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSilhouettePerson(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  variant: 'youth' | 'teacher' | 'official' | 'father' | 'anon',
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const robeColor =
    variant === 'official'
      ? '#34414b'
      : variant === 'teacher'
        ? '#3f3932'
        : variant === 'father'
          ? '#46382d'
          : variant === 'anon'
            ? '#24211e'
            : '#4a453e';

  // Shoulders & durumagi silhouette (back / three-quarter view, face hidden)
  ctx.fillStyle = robeColor;
  ctx.beginPath();
  ctx.moveTo(-42, 78);
  ctx.quadraticCurveTo(-38, 12, -14, 0);
  ctx.lineTo(14, 0);
  ctx.quadraticCurveTo(38, 12, 42, 78);
  ctx.closePath();
  ctx.fill();

  // Head
  ctx.fillStyle = '#25211d';
  ctx.beginPath();
  ctx.arc(0, -18, 15, 0, Math.PI * 2);
  ctx.fill();

  if (variant === 'official') {
    // Samo (official hat)
    ctx.fillStyle = '#181614';
    ctx.fillRect(-13, -36, 26, 15);
    ctx.fillRect(-26, -26, 52, 5);
  } else if (variant === 'teacher') {
    // Yugeon / scholar cap + subtle grey hair bun
    ctx.fillStyle = '#2c2824';
    ctx.beginPath();
    ctx.moveTo(-14, -22);
    ctx.lineTo(-9, -40);
    ctx.lineTo(9, -40);
    ctx.lineTo(14, -22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9a9387';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -10, 12, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (variant === 'father') {
    // Wide gat brim
    ctx.fillStyle = '#1b1815';
    ctx.fillRect(-30, -29, 60, 4);
    ctx.fillRect(-10, -44, 20, 16);
  } else if (variant === 'youth') {
    // Sangtu topknot
    ctx.fillStyle = '#191715';
    ctx.beginPath();
    ctx.arc(0, -35, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBrushStroke(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  sharpDark: boolean,
): void {
  ctx.save();
  ctx.strokeStyle = sharpDark ? '#1a1816' : '#736c61';
  ctx.lineWidth = sharpDark ? 6 : 9;
  ctx.lineCap = sharpDark ? 'butt' : 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  if (sharpDark) {
    // Sharp triangular tip
    ctx.fillStyle = '#1a1816';
    ctx.beginPath();
    ctx.moveTo(x2, y2 - 3);
    ctx.lineTo(x2 + 12, y2);
    ctx.lineTo(x2, y2 + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createProtoArtRenderer(): MemoryArtRenderer {
  return {
    drawObservation(canvas, focusKey) {
      const W = 680;
      const H = 380;
      const ctx = setupCanvas(canvas, W, H);
      if (!ctx) return;

      // Desk wood background
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.5, W * 0.7);
      if (focusKey === 'folds') {
        bg.addColorStop(0, '#4d4233');
        bg.addColorStop(0.55, '#2b241d');
        bg.addColorStop(1, '#15120f');
      } else {
        bg.addColorStop(0, '#322b23');
        bg.addColorStop(1, '#171411');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Paper sheet
      const px = 110;
      const py = 32;
      const pw = 460;
      const ph = 316;

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      drawHanjiTexture(ctx, px, py, pw, ph, focusKey === 'folds');
      ctx.restore();

      // Fold lines (subtle unless focusKey === 'folds')
      drawFoldLines(ctx, px, py, pw, ph, focusKey === 'folds');

      // Right-to-left main letter calligraphy (dark, sharp)
      drawVerticalColumn(ctx, px + 418, py + 28, '九月十二日', {
        color: PALETTE.inkDeep,
        fontSize: 15,
        sharp: true,
        stepY: 22,
      });
      drawVerticalColumn(ctx, px + 368, py + 28, '先生昔稱楊震', {
        color: PALETTE.inkDeep,
        fontSize: 17,
        sharp: true,
        stepY: 26,
      });
      drawVerticalColumn(ctx, px + 324, py + 28, '今朝誰爲楊震', {
        color: PALETTE.inkDeep,
        fontSize: 17,
        sharp: true,
        stepY: 26,
      });
      drawVerticalColumn(ctx, px + 276, py + 28, '牝雞司晨權臣', {
        color: PALETTE.inkDeep,
        fontSize: 17,
        sharp: true,
        stepY: 26,
      });
      drawVerticalColumn(ctx, px + 232, py + 28, '弄柄國勢危矣', {
        color: PALETTE.inkDeep,
        fontSize: 17,
        sharp: true,
        stepY: 26,
      });

      // Pale rounded ink redaction bars over the dangerous lines
      drawPaleInkBars(ctx, [px + 324, px + 276, px + 232], py + 24, py + 190, 12);

      // Left-margin scolding calligraphy (pale ink, rounded strokes)
      drawVerticalColumn(ctx, px + 114, py + 42, '汝自乙巳秋落榜', {
        color: PALETTE.inkPale,
        fontSize: 15,
        sharp: false,
        stepY: 23,
      });
      drawVerticalColumn(ctx, px + 76, py + 42, '留此妄言身家俱滅', {
        color: PALETTE.inkPale,
        fontSize: 15,
        sharp: false,
        stepY: 23,
      });

      // Highlight ring/frame for current observation focus
      ctx.save();
      let fx = px + 210;
      let fy = py + 16;
      let fw = 232;
      let fh = 222;
      let tag = '';

      if (focusKey === 'body') {
        fx = px + 216;
        fy = py + 16;
        fw = 224;
        fh = 198;
        tag = '9월 12일 · 「선생」 · 짙고 날카로운 필체';
      } else if (focusKey === 'inkbar') {
        fx = px + 214;
        fy = py + 16;
        fw = 132;
        fh = 188;
        tag = '옅은 먹 색 · 둥근 줄 끝';
      } else if (focusKey === 'margin') {
        fx = px + 48;
        fy = py + 28;
        fw = 96;
        fh = 216;
        tag = '「너」 · 옅은 먹 색 · 둥근 획 끝';
      } else {
        fx = px + 8;
        fy = py + 8;
        fw = pw - 16;
        fh = ph - 16;
        tag = '길게 한 번 접힌 자국 + 네모나게 작게 접은 자국';
      }

      // Dim non-focused region softly (except folds which illuminates whole sheet)
      if (focusKey !== 'folds') {
        ctx.fillStyle = 'rgba(20, 17, 14, 0.34)';
        ctx.beginPath();
        ctx.rect(px, py, pw, ph);
        ctx.rect(fx, fy, fw, fh);
        ctx.fill('evenodd');
      }

      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.strokeRect(fx, fy, fw, fh);

      // Subtle caption tag inside canvas bottom
      ctx.fillStyle = 'rgba(24, 20, 17, 0.86)';
      const tagW = Math.min(360, tag.length * 10 + 36);
      const tagX = W / 2 - tagW / 2;
      const tagY = H - 30;
      ctx.fillRect(tagX, tagY, tagW, 24);
      ctx.strokeStyle = 'rgba(181, 146, 84, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(tagX, tagY, tagW, 24);

      ctx.fillStyle = '#e7ddc9';
      ctx.font = '500 12px "Apple SD Gothic Neo", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, W / 2, tagY + 12);
      ctx.restore();
    },

    drawCard(canvas, cardId, large) {
      const W = large ? 380 : 180;
      const H = large ? 220 : 86;
      const ctx = setupCanvas(canvas, W, H);
      if (!ctx) return;

      // Soft warm ground
      ctx.fillStyle = '#24201b';
      ctx.fillRect(0, 0, W, H);

      if (cardId === 'C1') {
        // 정언각의 말: 관복 실루엣 + 홍문관 문서
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, '#2a2e33');
        grad.addColorStop(1, '#1d1b18');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);

        drawSilhouettePerson(ctx, W * 0.34, H * 0.64, large ? 1.15 : 0.52, 'official');

        // Rolled paper scroll on right
        const sx = W * 0.58;
        const sy = H * 0.24;
        const sw = W * 0.28;
        const sh = H * 0.54;
        drawHanjiTexture(ctx, sx, sy, sw, sh, false);
        ctx.fillStyle = PALETTE.vermilion;
        ctx.fillRect(sx + sw * 0.16, sy + sh * 0.24, sw * 0.68, large ? 3 : 2);
        ctx.fillStyle = PALETTE.inkDeep;
        ctx.font = `600 ${large ? 15 : 9}px "AppleMyungjo", serif`;
        ctx.textAlign = 'center';
        ctx.fillText('弘文館', sx + sw * 0.5, sy + sh * 0.62);
      } else if (cardId === 'C2') {
        // 편지 본문: 한지 + 「선생」 + 짙고 날카로운 필체
        drawHanjiTexture(ctx, 8, 6, W - 16, H - 12, false);
        drawVerticalColumn(ctx, W * 0.72, H * 0.14, large ? '九月十二日' : '九月', {
          color: PALETTE.inkDeep,
          fontSize: large ? 18 : 11,
          sharp: true,
        });
        drawVerticalColumn(ctx, W * 0.52, H * 0.14, large ? '先生楊震' : '先生', {
          color: PALETTE.inkDeep,
          fontSize: large ? 22 : 13,
          sharp: true,
        });
        // Sharp stroke callout
        drawBrushStroke(ctx, W * 0.16, H * 0.72, W * 0.38, H * 0.72, true);
      } else if (cardId === 'C3') {
        // 본문 위의 먹줄: 짙은 본문 위를 덮은 옅고 둥근 먹줄
        drawHanjiTexture(ctx, 8, 6, W - 16, H - 12, false);
        const cols = [W * 0.34, W * 0.52, W * 0.7];
        for (const cx of cols) {
          drawVerticalColumn(ctx, cx, H * 0.15, large ? '牝雞司晨' : '牝雞', {
            color: PALETTE.inkDeep,
            fontSize: large ? 18 : 11,
            sharp: true,
          });
        }
        drawPaleInkBars(ctx, cols, H * 0.12, H * 0.86, large ? 15 : 8);
      } else if (cardId === 'C4') {
        // 왼쪽 여백의 꾸중: 왼쪽에 옅고 둥근 글씨 「너」
        drawHanjiTexture(ctx, 8, 6, W - 16, H - 12, false);
        // Subtle faded main body on right
        ctx.fillStyle = 'rgba(30, 28, 26, 0.18)';
        ctx.fillRect(W * 0.58, H * 0.16, W * 0.28, H * 0.68);
        // Left margin scolding
        drawVerticalColumn(ctx, W * 0.28, H * 0.14, large ? '汝乙巳秋' : '汝', {
          color: PALETTE.inkPale,
          fontSize: large ? 21 : 14,
          sharp: false,
        });
        drawBrushStroke(ctx, W * 0.14, H * 0.78, W * 0.42, H * 0.78, false);
      } else {
        // C5: 두 가지 접힌 자국 (빛에 비춘 종이)
        const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, W * 0.65);
        bg.addColorStop(0, '#5a4d3a');
        bg.addColorStop(1, '#1d1914');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
        drawHanjiTexture(ctx, W * 0.12, H * 0.1, W * 0.76, H * 0.8, true);
        drawFoldLines(ctx, W * 0.12, H * 0.1, W * 0.76, H * 0.8, true);
      }
    },

    drawReplay(canvas, artKey, isStop) {
      const W = 760;
      const H = 340;
      const ctx = setupCanvas(canvas, W, H);
      if (!ctx) return;

      // Atmospheric memory backdrop
      const bg = ctx.createRadialGradient(W * 0.5, H * 0.42, 30, W * 0.5, H * 0.5, W * 0.65);
      if (isStop) {
        bg.addColorStop(0, '#3a2420');
        bg.addColorStop(0.65, '#221815');
        bg.addColorStop(1, '#120e0d');
      } else {
        bg.addColorStop(0, '#332d25');
        bg.addColorStop(0.7, '#1d1a16');
        bg.addColorStop(1, '#110f0d');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Subtle wooden table line at lower third
      ctx.fillStyle = '#25201a';
      ctx.fillRect(0, H * 0.72, W, H * 0.28);
      ctx.strokeStyle = 'rgba(181, 146, 84, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.72);
      ctx.lineTo(W, H * 0.72);
      ctx.stroke();

      if (artKey === 'act1_write') {
        drawSilhouettePerson(ctx, W * 0.3, H * 0.55, 1.45, 'youth');
        drawHanjiTexture(ctx, W * 0.48, H * 0.34, 200, 146, false);
        drawVerticalColumn(ctx, W * 0.48 + 150, H * 0.38, '先生楊震', {
          color: PALETTE.inkDeep,
          fontSize: 18,
          sharp: true,
        });
        drawBrushStroke(ctx, W * 0.53, H * 0.66, W * 0.65, H * 0.52, true);
        // Long fold hint
        ctx.strokeStyle = 'rgba(90, 68, 42, 0.7)';
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(W * 0.48 + 100, H * 0.34);
        ctx.lineTo(W * 0.48 + 100, H * 0.34 + 146);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (artKey === 'act2_inkbar_ok') {
        drawSilhouettePerson(ctx, W * 0.28, H * 0.54, 1.45, 'teacher');
        drawHanjiTexture(ctx, W * 0.46, H * 0.3, 210, 156, false);
        drawVerticalColumn(ctx, W * 0.46 + 130, H * 0.35, '牝雞司晨', {
          color: PALETTE.inkDeep,
          fontSize: 18,
          sharp: true,
        });
        drawPaleInkBars(ctx, [W * 0.46 + 130, W * 0.46 + 96], H * 0.33, H * 0.72, 14);
        drawBrushStroke(ctx, W * 0.42, H * 0.64, W * 0.56, H * 0.54, false);
      } else if (artKey === 'act2_inkbar_self') {
        // Contradiction: youth using dark sharp brush to slash inkbars
        drawSilhouettePerson(ctx, W * 0.28, H * 0.54, 1.45, 'youth');
        drawHanjiTexture(ctx, W * 0.46, H * 0.3, 210, 156, false);
        drawVerticalColumn(ctx, W * 0.46 + 130, H * 0.35, '牝雞司晨', {
          color: PALETTE.inkDeep,
          fontSize: 18,
          sharp: true,
        });
        // Harsh dark jagged slashes instead of pale rounded bars
        ctx.strokeStyle = '#12100e';
        ctx.lineWidth = 7;
        ctx.lineCap = 'butt';
        for (const ox of [130, 96]) {
          ctx.beginPath();
          ctx.moveTo(W * 0.46 + ox - 8, H * 0.33);
          ctx.lineTo(W * 0.46 + ox + 10, H * 0.72);
          ctx.stroke();
        }
        drawBrushStroke(ctx, W * 0.42, H * 0.64, W * 0.58, H * 0.54, true);
      } else if (artKey === 'act3_scold_ok') {
        drawSilhouettePerson(ctx, W * 0.28, H * 0.54, 1.45, 'teacher');
        drawHanjiTexture(ctx, W * 0.46, H * 0.3, 210, 156, false);
        drawPaleInkBars(ctx, [W * 0.46 + 148, W * 0.46 + 116], H * 0.34, H * 0.7, 11);
        drawVerticalColumn(ctx, W * 0.46 + 52, H * 0.35, '汝乙巳秋', {
          color: PALETTE.inkPale,
          fontSize: 18,
          sharp: false,
        });
      } else if (artKey === 'act3_scold_friend') {
        // Contradiction: young peer scolding
        drawSilhouettePerson(ctx, W * 0.28, H * 0.55, 1.4, 'youth');
        drawHanjiTexture(ctx, W * 0.46, H * 0.3, 210, 156, false);
        drawVerticalColumn(ctx, W * 0.46 + 150, H * 0.35, '先生', {
          color: PALETTE.vermilion,
          fontSize: 22,
          sharp: true,
        });
        drawVerticalColumn(ctx, W * 0.46 + 54, H * 0.35, '汝妄言', {
          color: PALETTE.inkPale,
          fontSize: 18,
          sharp: false,
        });
      } else if (artKey === 'act3_scold_father') {
        // Contradiction: father figure scolding
        drawSilhouettePerson(ctx, W * 0.28, H * 0.55, 1.45, 'father');
        drawHanjiTexture(ctx, W * 0.46, H * 0.3, 210, 156, false);
        drawVerticalColumn(ctx, W * 0.46 + 150, H * 0.35, '先生', {
          color: PALETTE.vermilion,
          fontSize: 22,
          sharp: true,
        });
        drawVerticalColumn(ctx, W * 0.46 + 54, H * 0.35, '身家俱滅', {
          color: PALETTE.inkPale,
          fontSize: 18,
          sharp: false,
        });
      } else if (artKey === 'act4_refold_ok') {
        // Anonymous dark silhouette/hand folding paper into small square
        drawSilhouettePerson(ctx, W * 0.26, H * 0.56, 1.35, 'anon');
        // Small folded square packet
        const sx = W * 0.5;
        const sy = H * 0.36;
        drawHanjiTexture(ctx, sx, sy, 128, 128, true);
        drawFoldLines(ctx, sx, sy, 128, 128, true);
        // Arrow pointing right (outward)
        ctx.strokeStyle = PALETTE.gold;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx + 148, sy + 64);
        ctx.lineTo(sx + 206, sy + 64);
        ctx.lineTo(sx + 194, sy + 54);
        ctx.moveTo(sx + 206, sy + 64);
        ctx.lineTo(sx + 194, sy + 74);
        ctx.stroke();
      } else if (artKey === 'act4_single_fold') {
        // Contradiction: long narrow once-folded sheet handed straight to official
        drawHanjiTexture(ctx, W * 0.28, H * 0.34, 86, 168, true);
        ctx.strokeStyle = 'rgba(90, 68, 42, 0.85)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 4]);
        ctx.beginPath();
        ctx.moveTo(W * 0.28 + 43, H * 0.34);
        ctx.lineTo(W * 0.28 + 43, H * 0.34 + 168);
        ctx.stroke();
        ctx.setLineDash([]);
        drawSilhouettePerson(ctx, W * 0.68, H * 0.55, 1.4, 'official');
      } else if (artKey === 'act4_conspire') {
        // Contradiction: teacher & pupil standing side-by-side sending letter out
        drawSilhouettePerson(ctx, W * 0.3, H * 0.55, 1.35, 'teacher');
        drawSilhouettePerson(ctx, W * 0.45, H * 0.57, 1.3, 'youth');
        drawHanjiTexture(ctx, W * 0.62, H * 0.38, 118, 118, false);
        drawPaleInkBars(ctx, [W * 0.62 + 60], H * 0.42, H * 0.66, 12);
      } else if (artKey === 'act4_report') {
        // Contradiction: teacher directly handing letter to official
        drawSilhouettePerson(ctx, W * 0.28, H * 0.54, 1.4, 'teacher');
        drawHanjiTexture(ctx, W * 0.45, H * 0.44, 78, 96, false);
        drawSilhouettePerson(ctx, W * 0.72, H * 0.54, 1.4, 'official');
      } else {
        // act5_hongmungwan
        drawSilhouettePerson(ctx, W * 0.32, H * 0.54, 1.45, 'official');
        drawHanjiTexture(ctx, W * 0.5, H * 0.3, 180, 152, true);
        drawFoldLines(ctx, W * 0.5, H * 0.3, 180, 152, false);
        drawPaleInkBars(ctx, [W * 0.5 + 114, W * 0.5 + 88], H * 0.35, H * 0.66, 9);
        ctx.fillStyle = PALETTE.slateBlue;
        ctx.fillRect(W * 0.5 + 18, H * 0.78, 144, 4);
      }

      // Subtle vignette & frame
      ctx.strokeStyle = isStop ? 'rgba(155, 61, 48, 0.75)' : 'rgba(181, 146, 84, 0.32)';
      ctx.lineWidth = isStop ? 3 : 1.5;
      ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
    },
  };
}

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export type SfxKind = 'paper' | 'select' | 'place' | 'nudge' | 'clash' | 'hint' | 'complete';

export function playSfx(kind: SfxKind): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const tone = (freq: number, dur: number, type: OscillatorType, gainPeak: number, delay = 0): void => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + delay);
    gain.gain.setValueAtTime(0.0001, now + delay);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + dur + 0.02);
  };

  if (kind === 'paper') {
    tone(220, 0.09, 'triangle', 0.03);
    tone(310, 0.07, 'sine', 0.02, 0.03);
  } else if (kind === 'select') {
    tone(392, 0.07, 'sine', 0.028);
  } else if (kind === 'place') {
    tone(330, 0.09, 'triangle', 0.04);
    tone(440, 0.12, 'sine', 0.035, 0.04);
  } else if (kind === 'nudge') {
    tone(240, 0.14, 'triangle', 0.035);
    tone(215, 0.16, 'triangle', 0.03, 0.08);
  } else if (kind === 'clash') {
    tone(165, 0.24, 'sawtooth', 0.045);
    tone(155, 0.28, 'triangle', 0.05, 0.03);
  } else if (kind === 'hint') {
    tone(523, 0.16, 'sine', 0.03);
    tone(659, 0.22, 'sine', 0.028, 0.09);
  } else if (kind === 'complete') {
    tone(392, 0.24, 'sine', 0.04, 0);
    tone(494, 0.28, 'sine', 0.04, 0.12);
    tone(587, 0.45, 'sine', 0.045, 0.24);
  }
}
