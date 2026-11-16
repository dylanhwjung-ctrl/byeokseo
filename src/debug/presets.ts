import type { PresetValue } from '../story/runtime';

/**
 * Story-state presets for jumping into the middle of the game (debug panel, `?preset=` URL).
 * ch1_start: a fresh start (no variables set).
 */
export const DEBUG_PRESETS = {
  ch1_start: {},
} as const satisfies Record<string, Record<string, PresetValue>>;

export type DebugPresetId = keyof typeof DEBUG_PRESETS;

export function isDebugPresetId(id: string): id is DebugPresetId {
  return Object.prototype.hasOwnProperty.call(DEBUG_PRESETS, id);
}

/** Scenes offered in the debug panel's scene select. */
export const DEBUG_SCENES = ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6', '1-7', '1-8'] as const;

/**
 * Start position from the URL: `?scene=1-5&preset=ch1_start` (works without the debug panel, for the demo).
 * No scene → 1-1. An unknown preset is dropped with a warning (the scene still opens); the warning is
 * also returned so the page can show it on screen.
 */
export function presetFromParams(params: URLSearchParams): {
  scene: string;
  preset: Record<string, PresetValue> | undefined;
  warning?: string;
} {
  const scene = params.get('scene')?.trim() || '1-1';
  const id = params.get('preset');
  if (id === null || id === '') return { scene, preset: undefined };
  if (!isDebugPresetId(id)) {
    const known = Object.keys(DEBUG_PRESETS).join(', ');
    console.warn(`[debug] unknown preset "${id}"; known: ${known}`);
    return { scene, preset: undefined, warning: `Unknown preset "${id}" ignored (known: ${known})` };
  }
  return { scene, preset: { ...DEBUG_PRESETS[id] } };
}
