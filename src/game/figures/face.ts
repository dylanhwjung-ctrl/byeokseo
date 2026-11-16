import type { Layer } from '../engine/OneBitPass';
import type { FaceMode } from './Figure';

/** Whose face stays unknowable in every rebuilt moment, whatever the notebook holds. */
const ALWAYS_FOGGED = new Set(['jeong']);

/**
 * Face for a figure in a moment. The present is seen plainly. In a rebuilt moment (evidence,
 * testimony) a face shows only once the person is identified; 정언각 ('jeong') never does.
 */
export function faceFor(figureId: string, layer: Layer, identified: boolean): FaceMode {
  if (layer === 'present') return 'plain';
  if (ALWAYS_FOGGED.has(figureId)) return 'fog';
  return identified ? 'plain' : 'fog';
}
