/**
 * SPIKE (throwaway, `?lab=memory`): one-bit pictures and little sounds for the pyramid lab.
 * Scenes are 960×540; a card picture is drawn into any w×h. The same features (ink colour, line
 * ends, fold count) are drawn the same way in scenes and cards, so the two can be compared.
 */
import type { FactId, SceneArt } from './content';

export const PAPER = '#e9e1cf';
export const INK = '#16130f';
export const LIGHT_INK = '#8d8474';
export const SCENE_W = 960;
export const SCENE_H = 540;
const W = SCENE_W;
const H = SCENE_H;

/* ---------- sound (WebAudio, after the first click) ---------- */
let ac: AudioContext | null = null;
function audio(): AudioContext | null {
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') void ac.resume();
    return ac;
  } catch {
    return null;
  }
}
function tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', at = 0): void {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}
function noise(dur: number, gain: number, band = 1200): void {
  const a = audio();
  if (!a) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.85 ? 1 : 0.1);
  const s = a.createBufferSource();
  s.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = band;
  f.Q.value = 0.7;
  const g = a.createGain();
  g.gain.value = gain;
  s.connect(f).connect(g).connect(a.destination);
  s.start();
}
export const sfx = {
  tick: () => tone(1700 + Math.random() * 300, 0.015, 0.015, 'square'),
  glitch: () => {
    noise(0.9, 0.35, 900);
    tone(55, 0.9, 0.12, 'sawtooth');
    tone(3100, 0.25, 0.04, 'square', 0.15);
    tone(2300, 0.2, 0.04, 'square', 0.5);
  },
  stamp: () => {
    tone(70, 0.35, 0.5, 'sine');
    noise(0.12, 0.5, 400);
  },
  wrong: () => {
    tone(160, 0.18, 0.15, 'square');
    tone(120, 0.25, 0.15, 'square', 0.12);
  },
  ok: () => {
    tone(523, 0.5, 0.08);
    tone(784, 0.8, 0.08, 'sine', 0.18);
  },
  pick: () => tone(900, 0.04, 0.03, 'triangle'),
};

/* ---------- little one-bit scenes ---------- */
type Who = 'young' | 'old' | 'official' | 'bearer' | 'father';
function fogFace(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = Math.sqrt(Math.random()) * r;
    c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 2, 2);
  }
}
function figure(c: CanvasRenderingContext2D, x: number, y: number, s: number, who: Who, facing = 1): void {
  c.save();
  c.fillStyle = PAPER;
  c.strokeStyle = PAPER;
  // robe
  c.beginPath();
  c.moveTo(x - 22 * s, y);
  c.lineTo(x + 22 * s, y);
  c.lineTo(x + 12 * s, y - 70 * s);
  c.lineTo(x - 12 * s, y - 70 * s);
  c.closePath();
  c.fill();
  // fog face
  fogFace(c, x, y - 84 * s, 13 * s);
  if (who === 'young' || who === 'official') {
    // gat
    c.fillRect(x - 24 * s, y - 97 * s, 48 * s, 3 * s);
    c.fillRect(x - 9 * s, y - 112 * s, 18 * s, 15 * s);
  } else if (who === 'father') {
    // a tall, wide gat and a long beard: not the teacher's bare topknot
    c.fillRect(x - 32 * s, y - 97 * s, 64 * s, 4 * s);
    c.fillRect(x - 11 * s, y - 120 * s, 22 * s, 23 * s);
    c.beginPath();
    c.moveTo(x - 8 * s, y - 74 * s);
    c.lineTo(x + 8 * s, y - 74 * s);
    c.lineTo(x, y - 40 * s);
    c.fill();
  } else if (who === 'old') {
    c.beginPath();
    c.arc(x, y - 100 * s, 6 * s, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.moveTo(x - 6 * s, y - 73 * s);
    c.lineTo(x + 6 * s, y - 73 * s);
    c.lineTo(x + facing * 2 * s, y - 52 * s);
    c.fill();
  }
  if (who === 'official') {
    c.fillStyle = INK;
    c.fillRect(x - 9 * s, y - 52 * s, 18 * s, 14 * s);
  }
  c.restore();
}

/* ---------- shared marks: scenes and cards draw ink the same way ---------- */

/** Vertical columns of the letter body: dark ink, sharp tips. */
function bodyColumns(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, n: number): void {
  const step = w / n;
  c.fillStyle = INK;
  for (let i = 0; i < n; i++) {
    const cx = x + w - step / 2 - i * step;
    const len = h * (0.7 + ((i * 37) % 25) / 100);
    const t = Math.max(2, step * 0.12);
    c.beginPath();
    c.moveTo(cx - t, y);
    c.lineTo(cx + t, y);
    c.lineTo(cx + t * 0.6, y + len - 10);
    c.lineTo(cx, y + len);
    c.lineTo(cx - t * 0.6, y + len - 10);
    c.fill();
  }
}

/** A strike over a column: light = pale, thick, round ends; dark = black, thin, ragged. */
function strikeMark(c: CanvasRenderingContext2D, x: number, y0: number, y1: number, ink: 'light' | 'dark', size = 1): void {
  c.save();
  if (ink === 'light') {
    c.strokeStyle = LIGHT_INK;
    c.lineWidth = 9 * size;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y0);
    c.lineTo(x, y1);
    c.stroke();
  } else {
    c.strokeStyle = INK;
    c.lineWidth = 4 * size;
    c.lineCap = 'butt';
    c.beginPath();
    c.moveTo(x, y0);
    for (let yy = y0; yy < y1; yy += 14 * size) c.lineTo(x + (Math.random() * 2 - 1) * 5 * size, yy);
    c.lineTo(x + 6 * size, y1 + 8 * size);
    c.stroke();
  }
  c.restore();
}

/** Margin writing: pale, round. */
function marginMarks(c: CanvasRenderingContext2D, x: number, y: number, h: number, n: number, size = 1): void {
  c.save();
  c.strokeStyle = LIGHT_INK;
  c.lineWidth = 4 * size;
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo(x + i * 11 * size, y);
    c.quadraticCurveTo(x + i * 11 * size + 5 * size, y + h * 0.45, x + i * 11 * size, y + h * (0.75 + (i % 2) * 0.15));
    c.stroke();
  }
  c.restore();
}

/** Fold creases: 1 = one vertical crease; 2 adds a second, different fold (horizontal + side). */
function foldMarks(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, folds: 1 | 2): void {
  c.save();
  c.lineWidth = 2;
  c.strokeStyle = '#5a5246';
  c.setLineDash([8, 6]);
  c.beginPath();
  c.moveTo(x + w / 2, y);
  c.lineTo(x + w / 2, y + h);
  c.stroke();
  if (folds === 2) {
    c.setLineDash([2, 5]);
    c.strokeStyle = '#8a3b2e';
    c.beginPath();
    c.moveTo(x, y + h * 0.36);
    c.lineTo(x + w, y + h * 0.36);
    c.moveTo(x + w * 0.27, y);
    c.lineTo(x + w * 0.27, y + h);
    c.stroke();
  }
  c.restore();
}

function paper(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  c.fillStyle = PAPER;
  c.fillRect(x, y, w, h);
}

/** The cover: one column of the address. Writer = dark and sharp, teacher = pale and round. */
function coverMarks(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, who: 'writer' | 'teacher'): void {
  paper(c, x, y, w, h);
  c.fillStyle = INK;
  c.fillRect(x + 6, y + 6, w - 12, 3);
  if (who === 'writer') bodyColumns(c, x + w * 0.35, y + h * 0.12, w * 0.3, h * 0.75, 1);
  else strikeMark(c, x + w / 2, y + h * 0.14, y + h * 0.82, 'light', 0.9);
}

function backdrop(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#0d0b09';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#2a251e';
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const d = Math.hypot((x - W / 2) / W, (y - H / 2) / H);
    if (Math.random() < d * 1.6 - 0.35) c.fillRect(x | 0, y | 0, 2, 2);
  }
}

function desk(c: CanvasRenderingContext2D): void {
  c.fillStyle = PAPER;
  c.fillRect(200, 410, 560, 12);
  c.fillRect(220, 422, 10, 40);
  c.fillRect(730, 422, 10, 40);
}

const WHO: Record<string, Who> = { teacher: 'old', writer: 'young', friend: 'official', official: 'official', father: 'father' };

/* ---------- scenes ---------- */

export function drawScene(c: CanvasRenderingContext2D, art: SceneArt): void {
  backdrop(c);
  switch (art.kind) {
    case 'write': {
      desk(c);
      paper(c, 380, 250, 260, 160);
      bodyColumns(c, 400, 265, 220, 120, 8);
      figure(c, 270, 420, 1.3, 'young', 1);
      c.fillStyle = PAPER;
      c.fillRect(330, 300, 4, 60);
      break;
    }
    case 'strike': {
      desk(c);
      paper(c, 360, 200, 320, 210);
      bodyColumns(c, 385, 220, 270, 160, 8);
      for (const col of [2, 3, 5]) {
        const cx = 385 + 270 - 270 / 16 - col * (270 / 8) + 10;
        strikeMark(c, cx, 222, 372, art.who === 'teacher' ? 'light' : 'dark', 1.2);
      }
      figure(c, 250, 420, 1.3, WHO[art.who], 1);
      c.fillStyle = art.who === 'teacher' ? LIGHT_INK : PAPER;
      c.fillRect(310, 280, 5, 70);
      break;
    }
    case 'scold': {
      if (art.who === 'teacher') {
        // 서당: shelves of books behind the desk
        c.fillStyle = '#3a342b';
        c.fillRect(560, 90, 300, 230);
        c.fillStyle = PAPER;
        for (let r = 0; r < 4; r++) {
          c.fillRect(560, 140 + r * 50, 300, 3);
          for (let b = 0; b < 12; b++) c.fillRect(570 + b * 24, 100 + r * 50, 14, 38);
        }
      } else {
        // 집: a lattice door and floor boards
        c.strokeStyle = PAPER;
        c.lineWidth = 3;
        c.strokeRect(580, 70, 240, 300);
        for (let i = 1; i < 6; i++) {
          c.beginPath();
          c.moveTo(580 + i * 40, 70);
          c.lineTo(580 + i * 40, 370);
          c.stroke();
        }
        for (let i = 1; i < 8; i++) {
          c.beginPath();
          c.moveTo(580, 70 + i * 37);
          c.lineTo(820, 70 + i * 37);
          c.stroke();
        }
        c.fillStyle = '#5a5246';
        for (let i = 0; i < 6; i++) c.fillRect(100, 440 + i * 16, 760, 3);
      }
      desk(c);
      paper(c, 340, 280, 230, 130);
      bodyColumns(c, 380, 292, 180, 100, 6);
      marginMarks(c, 350, 292, 100, 3);
      figure(c, 230, 420, 1.3, WHO[art.who], 1);
      break;
    }
    case 'cover': {
      desk(c);
      coverMarks(c, 430, 170, 130, 240, art.who);
      figure(c, 300, 420, 1.3, WHO[art.who], 1);
      break;
    }
    case 'hand': {
      if (art.to === 'official') {
        // 홍문관: a tiled roof behind the receiver
        c.fillStyle = '#3a342b';
        c.beginPath();
        c.moveTo(560, 200);
        c.quadraticCurveTo(720, 150, 900, 200);
        c.lineTo(870, 230);
        c.lineTo(590, 230);
        c.fill();
        c.fillRect(610, 230, 240, 200);
      }
      figure(c, 320, 440, 1.25, WHO[art.from], 1);
      figure(c, 660, 440, 1.25, WHO[art.to], -1);
      paper(c, 460, 330, 44, 30);
      break;
    }
    case 'unfold':
      paper(c, 200, 70, 560, 400);
      bodyColumns(c, 300, 100, 420, 320, 9);
      marginMarks(c, 220, 110, 280, 4, 1.2);
      foldMarks(c, 200, 70, 560, 400, art.folds);
      break;
    case 'up': {
      c.fillStyle = '#2a251e';
      for (let i = 0; i < 7; i++) c.fillRect(380 - i * 10, 460 - i * 50, 200 + i * 20, 6);
      paper(c, 455, 140, 50, 34);
      c.globalAlpha = 0.25;
      figure(c, 480, 110, 1.1, 'official', 1);
      c.globalAlpha = 1;
      break;
    }
    case 'end': {
      c.fillStyle = PAPER;
      c.beginPath();
      c.ellipse(480, 400, 60, 18, 0, 0, Math.PI);
      c.fill();
      c.strokeStyle = PAPER;
      c.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(460 + i * 20, 385);
        c.bezierCurveTo(450 + i * 20, 350, 475 + i * 20, 330, 462 + i * 20, 295);
        c.stroke();
      }
      c.globalAlpha = 0.25;
      figure(c, 700, 470, 1.6, 'official', -1);
      c.globalAlpha = 1;
      break;
    }
  }
}

/* ---------- card pictures (close-ups of the letter) ---------- */

export function drawFact(c: CanvasRenderingContext2D, id: FactId, w: number, h: number): void {
  c.fillStyle = '#17140f';
  c.fillRect(0, 0, w, h);
  const px = w * 0.08;
  const py = h * 0.08;
  const pw = w - px * 2;
  const ph = h - py * 2;
  paper(c, px, py, pw, ph);
  const s = w / 200;
  switch (id) {
    case 'strikeLine':
      bodyColumns(c, px + pw * 0.15, py + ph * 0.1, pw * 0.7, ph * 0.8, 4);
      strikeMark(c, px + pw * 0.5, py + ph * 0.12, py + ph * 0.85, 'light', s * 1.4);
      break;
    case 'scoldHand':
      marginMarks(c, px + pw * 0.3, py + ph * 0.12, ph * 0.75, 5, s * 1.6);
      break;
    case 'bodyHand':
      bodyColumns(c, px + pw * 0.15, py + ph * 0.1, pw * 0.7, ph * 0.8, 4);
      break;
    case 'scoldWords':
      marginMarks(c, px + pw * 0.62, py + ph * 0.12, ph * 0.75, 3, s * 1.3);
      c.fillStyle = LIGHT_INK;
      c.font = `${Math.round(14 * s)}px 'Noto Serif KR', serif`;
      c.fillText('내 서당에서…', px + pw * 0.06, py + ph * 0.55);
      break;
    case 'folds':
      bodyColumns(c, px + pw * 0.15, py + ph * 0.1, pw * 0.7, ph * 0.8, 5);
      foldMarks(c, px, py, pw, ph, 2);
      break;
    case 'cover':
      c.fillStyle = '#17140f';
      c.fillRect(0, 0, w, h);
      coverMarks(c, w * 0.32, py, w * 0.36, ph, 'writer');
      break;
  }
}
