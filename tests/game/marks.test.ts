// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LETTER_CANVAS, LETTER_MARKS, markDef } from '../../src/game/inspect/letterContent';
import { MARK_RULES, newlyFound, regionCenter, seenNow, type MarkId, type ViewState } from '../../src/game/inspect/marks';
import { letterLayout, strikeStrokes } from '../../src/game/inspect/letterInk';

/** 현대어본 1장 (read-only content source). Override with BYEOKSEO_CH1_SOURCE. */
const SOURCE =
  process.env.BYEOKSEO_CH1_SOURCE ??
  '/Users/jeonghyeon-ug/SynologyDrive/03_dgu/26-2/06_문학콘텐츠팩션/04_과제발표/벽서 게임 프로젝트/01_시나리오/본문/현대어본/01장_현대어.md';
const hasSource = existsSync(SOURCE);
if (!hasSource) console.info(`[marks.test] source not found, skipping the source-equality test: ${SOURCE}`);

/** Rows of the "### 원본 사서" table in section [1-7]: id → { place, hanmun, gugyeok }. */
function sourceRows(): Map<string, { place: string; hanmun: string | null; gugyeok: string }> {
  const text = readFileSync(SOURCE, 'utf8');
  const section = text.slice(text.indexOf('## [1-7]'), text.indexOf('## [1-8]'));
  const table = section.slice(section.indexOf('### 원본 사서'));
  const rows = new Map<string, { place: string; hanmun: string | null; gugyeok: string }>();
  for (const line of table.split('\n')) {
    if (!/^\| K0\d \|/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const [id, place, hanmun, gugyeok] = cells as [string, string, string, string];
    rows.set(id, { place, hanmun: hanmun === '—' ? null : hanmun, gugyeok });
  }
  return rows;
}

const view = (p: Partial<ViewState> = {}): ViewState => ({
  zoom: 1,
  centerUV: [0.5, 0.5],
  lightElevationDeg: 55,
  flipped: false,
  seen: new Set<MarkId>(),
  ...p,
});
const at = (id: MarkId, zoom: number, p: Partial<ViewState> = {}) => view({ zoom, centerUV: regionCenter(markDef(id)), ...p });

describe('letter content', () => {
  it.skipIf(!hasSource)('LETTER_MARKS has K01..K08 with gugyeok equal to the source table', () => {
    const rows = sourceRows();
    expect([...rows.keys()]).toEqual(['K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'K08']);
    for (const m of LETTER_MARKS) {
      const row = rows.get(m.id)!;
      // The observations (K05 · K06 · K08) say only what is seen in the game (1장_수첩재설계 3.4); the rest is the 국역.
      if (m.hanmun !== null) expect(m.gugyeok).toBe(row.gugyeok);
      expect(m.hanmun).toBe(row.hanmun);
      expect(m.place).toBe(row.place);
    }
  });

  it('has the eight marks in order; K05, K06, K08 are observations without 한문', () => {
    expect(LETTER_MARKS.map((m) => m.id)).toEqual(['K01', 'K02', 'K03', 'K04', 'K05', 'K06', 'K07', 'K08']);
    expect(LETTER_MARKS.filter((m) => m.hanmun === null).map((m) => m.id)).toEqual(['K05', 'K06', 'K08']);
    expect(markDef('K08').region).toBe('whole');
  });

  it('scenes: K01 → T1, K04 → T2, K08 → T3 (K05 cannot be found without K04)', () => {
    const t = Object.fromEntries(LETTER_MARKS.filter((m) => m.tableau).map((m) => [m.id, m.tableau]));
    expect(t).toEqual({ K01: 'T1', K04: 'T2', K08: 'T3' });
  });
});

describe('regions match the drawn text', () => {
  const toUV = (x: number, y: number): [number, number] => [x / LETTER_CANVAS.w, 1 - y / LETTER_CANVAS.h];
  const inside = (id: MarkId, uv: [number, number]) => {
    const r = markDef(id).region;
    if (r === 'whole') return true;
    return uv[0] >= r.u0 && uv[0] <= r.u1 && uv[1] >= r.v0 && uv[1] <= r.v1;
  };

  it('every glyph lies inside its mark region (and body glyphs inside the K06 body)', () => {
    const glyphs = letterLayout();
    expect(glyphs.filter((g) => g.mark === 'K04').every((g) => g.style === 'margin')).toBe(true);
    for (const g of glyphs) {
      const h = g.size / 2 + 4;
      for (const [dx, dy] of [[-h, -h], [h, -h], [-h, h], [h, h]] as const) {
        expect(inside(g.mark, toUV(g.x + dx, g.y + dy)), `${g.ch} (${g.mark})`).toBe(true);
        if (g.style === 'body') expect(inside('K06', toUV(g.x + dx, g.y + dy)), `${g.ch} in body`).toBe(true);
      }
    }
  });

  it('draws exactly the 한문 of K01–K04 and K07 (punctuation dropped)', () => {
    const glyphs = letterLayout();
    for (const id of ['K01', 'K02', 'K03', 'K04', 'K07'] as const) {
      const drawn = glyphs.filter((g) => g.mark === id).map((g) => g.ch).join('');
      expect(drawn).toBe(markDef(id).hanmun!.replace(/[,.\s]/g, ''));
    }
  });

  it('the 2–3 strike lines lie inside the K05 region, over the body', () => {
    const strokes = strikeStrokes();
    expect(strokes.length).toBeGreaterThanOrEqual(2);
    expect(strokes.length).toBeLessThanOrEqual(3);
    for (const s of strokes) for (const p of s.points) expect(inside('K05', toUV(p[0], p[1]))).toBe(true);
  });

  it('the regions of K01–K04 and K07 do not overlap', () => {
    const ids = ['K01', 'K02', 'K03', 'K04', 'K07'] as const;
    for (const a of ids) {
      for (const b of ids) {
        if (a >= b) continue;
        const ra = markDef(a).region;
        const rb = markDef(b).region;
        if (ra === 'whole' || rb === 'whole') throw new Error('unexpected whole');
        const overlap = ra.u0 < rb.u1 && rb.u0 < ra.u1 && ra.v0 < rb.v1 && rb.v0 < ra.v1;
        expect(overlap, `${a} × ${b}`).toBe(false);
      }
    }
  });
});

describe('mark conditions', () => {
  it('K01 · K02 · K03 · K07 need zoom ≥ 1.8 with the view centre on their region', () => {
    for (const id of ['K01', 'K02', 'K03', 'K07'] as const) {
      expect(newlyFound(at(id, 1.79), new Set())).not.toContain(id);
      expect(newlyFound(at(id, 1.8), new Set())).toContain(id);
    }
    expect(MARK_RULES.regionZoom).toBe(1.8);
  });

  it('K04 at the left margin with zoom ≥ 1.5', () => {
    expect(newlyFound(at('K04', 1.49), new Set())).toEqual([]);
    expect(newlyFound(at('K04', 1.5), new Set())).toEqual(['K04']);
    const r = markDef('K04').region;
    if (r === 'whole') throw new Error('K04 must be a region');
    expect(r.u1).toBeLessThan(0.3);
  });

  it('K08 only under low light', () => {
    expect(newlyFound(view({ lightElevationDeg: 20.5 }), new Set())).not.toContain('K08');
    expect(newlyFound(view({ lightElevationDeg: 20 }), new Set())).toContain('K08');
    expect(newlyFound(view({ lightElevationDeg: 5, zoom: 3.5, centerUV: [0.1, 0.9] }), new Set())).toContain('K08');
    // Folds show from either side.
    expect(newlyFound(view({ lightElevationDeg: 10, flipped: true }), new Set())).toEqual(['K08']);
    expect(newlyFound(at('K01', 3.5, { lightElevationDeg: 80 }), new Set())).not.toContain('K08');
  });

  it('K05 requires both regions seen', () => {
    const k05 = at('K05', 3.5);
    expect(newlyFound(k05, new Set())).not.toContain('K05');
    expect(newlyFound({ ...k05, seen: new Set<MarkId>(['K04']) }, new Set())).not.toContain('K05');
    expect(newlyFound({ ...k05, seen: new Set<MarkId>(['K05']) }, new Set())).not.toContain('K05');
    expect(newlyFound(view({ seen: new Set<MarkId>(['K04', 'K05']) }), new Set())).toContain('K05');
    // Seeing a region counts from zoom 2.2.
    expect(seenNow(at('K04', 2.19))).not.toContain('K04');
    expect(seenNow(at('K04', 2.2))).toContain('K04');
    expect(seenNow(at('K05', 2.2))).toContain('K05');
    expect(seenNow(at('K05', 2.2, { flipped: true }))).toEqual([]);
  });

  it('K06 requires max zoom', () => {
    expect(newlyFound(at('K02', 2.99), new Set())).not.toContain('K06');
    expect(newlyFound(at('K02', 3.0), new Set())).toContain('K06');
    expect(newlyFound(at('K07', 3.0), new Set())).toContain('K06');
    expect(newlyFound(at('K04', 3.5), new Set())).not.toContain('K06');
  });

  it('K07 at bottom end', () => {
    const r = markDef('K07').region;
    if (r === 'whole') throw new Error('K07 must be a region');
    // Lower half of the paper, and left of (after, in right-to-left columns) the other body text.
    expect(r.v1).toBeLessThan(0.5);
    for (const id of ['K01', 'K02', 'K03'] as const) {
      const o = markDef(id).region;
      if (o === 'whole') throw new Error('unexpected whole');
      expect(r.u1).toBeLessThanOrEqual(o.u0);
    }
    expect(newlyFound(at('K07', 1.8), new Set())).toEqual(['K07']);
  });

  it('a found mark is never found again; the back shows nothing but the folds', () => {
    expect(newlyFound(at('K01', 2), new Set<MarkId>(['K01']))).toEqual([]);
    expect(newlyFound(at('K01', 3.5, { flipped: true }), new Set())).toEqual([]);
    expect(newlyFound(view({ centerUV: [NaN, NaN], zoom: 3.5 }), new Set())).toEqual([]);
  });
});
