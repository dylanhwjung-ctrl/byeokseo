import { LETTER_MARKS } from './letterContent';

/** The eight traces on the original letter (1-7). */
export type MarkId = 'K01' | 'K02' | 'K03' | 'K04' | 'K05' | 'K06' | 'K07' | 'K08';

/** A box on the paper in three's plane UVs: u 0 → 1 left to right, v 0 → 1 bottom to top. */
export interface Region {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface MarkDef {
  id: MarkId;
  /** Where on the letter (the source table's 위치 column). */
  place: string;
  region: Region | 'whole';
  /** The text as written on the paper; null for observations. */
  hanmun: string | null;
  /** The line the found list / notebook shows. */
  gugyeok: string;
  /** The reconstructed scene this trace opens. */
  tableau?: 'T1' | 'T2' | 'T3';
}

/**
 * What the player is looking at, one frame.
 * - `zoom` 1.0–3.5; `centerUV` the paper point at the centre of the view (NaN when off the paper);
 * - `lightElevationDeg` the lamp's height over the paper, 5°–80°;
 * - `flipped` the back is toward the view;
 * - `seen` the regions already looked at up close (accumulates, see `seenNow`).
 */
export interface ViewState {
  zoom: number;
  centerUV: [number, number];
  lightElevationDeg: number;
  flipped: boolean;
  seen: ReadonlySet<MarkId>;
}

/** The exact finding conditions (task 7 brief). */
export const MARK_RULES = {
  /** K01 · K02 · K03 · K07: this zoom with the centre on the region. */
  regionZoom: 1.8,
  /** K04: the left margin with this zoom. */
  marginZoom: 1.5,
  /** A region counts as seen (for K05) when centred at this zoom. */
  seenZoom: 2.2,
  /** K06: the body anywhere at this zoom. */
  brushZoom: 3.0,
  /** K08: the lamp at or below this elevation, whatever the zoom. */
  lowLightDeg: 20,
} as const;

export function inRegion(uv: readonly [number, number], r: Region | 'whole'): boolean {
  if (r === 'whole') return true;
  const [u, v] = uv;
  return u >= r.u0 && u <= r.u1 && v >= r.v0 && v <= r.v1;
}

export function regionCenter(m: MarkDef): [number, number] {
  const r = m.region;
  if (r === 'whole') return [0.5, 0.5];
  return [(r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2];
}

const REGION_OF = new Map(LETTER_MARKS.map((m) => [m.id, m.region]));
const centred = (view: ViewState, id: MarkId) => !view.flipped && inRegion(view.centerUV, REGION_OF.get(id)!);

/** Regions (by mark id) centred right now at `seenZoom` or more, on the front. Merge them into `seen`. */
export function seenNow(view: ViewState): MarkId[] {
  if (view.zoom < MARK_RULES.seenZoom) return [];
  return LETTER_MARKS.filter((m) => m.region !== 'whole' && centred(view, m.id)).map((m) => m.id);
}

/** Whether a trace shows in this view (ignores whether it was already found). */
export function holds(id: MarkId, view: ViewState): boolean {
  switch (id) {
    case 'K01':
    case 'K02':
    case 'K03':
    case 'K07':
      return view.zoom >= MARK_RULES.regionZoom && centred(view, id);
    case 'K04':
      return view.zoom >= MARK_RULES.marginZoom && centred(view, id);
    case 'K05':
      return view.seen.has('K04') && view.seen.has('K05');
    case 'K06':
      return view.zoom >= MARK_RULES.brushZoom && centred(view, id);
    case 'K08':
      return view.lightElevationDeg <= MARK_RULES.lowLightDeg;
  }
}

/** Traces that show in this view and are not yet in `found`, in id order. */
export function newlyFound(view: ViewState, found: ReadonlySet<MarkId>): MarkId[] {
  return LETTER_MARKS.map((m) => m.id).filter((id) => !found.has(id) && holds(id, view));
}
