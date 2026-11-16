import type { PresetValue } from '../story/runtime';

/**
 * Story-state presets for jumping into the middle of the game (debug panel, `?preset=` URL).
 * corridor_full: every corridor branch that needs evidence opens (K07 counterattack, K20 coda, all four axes).
 * corridor_bare: nothing collected, report refused (key X), no axis solved.
 */
export const DEBUG_PRESETS = {
  corridor_full: {
    K07: true,
    K20: true,
    key: 'S1',
    axis1_solved: true,
    axis2_solved: true,
    axis3_solved: true,
    axis4_solved: true,
    axes_solved: 4,
  },
  corridor_bare: {
    K07: false,
    K20: false,
    key: 'X',
    axis1_solved: false,
    axis2_solved: false,
    axis3_solved: false,
    axis4_solved: false,
    axes_solved: 0,
  },
} as const satisfies Record<string, Record<string, PresetValue>>;

export type DebugPresetId = keyof typeof DEBUG_PRESETS;

export function isDebugPresetId(id: string): id is DebugPresetId {
  return Object.prototype.hasOwnProperty.call(DEBUG_PRESETS, id);
}

/** Scenes offered in the debug panel's scene select. */
export const DEBUG_SCENES = ['4-6', '4-7', '4-8', '4-9', '4-10'] as const;

/**
 * Start position from the URL: `?scene=4-6&preset=corridor_full` (works without the debug panel, for the demo).
 * No scene → 1-0. An unknown preset is dropped with a warning (the scene still opens); the warning is
 * also returned so the page can show it on screen.
 */
export function presetFromParams(params: URLSearchParams): {
  scene: string;
  preset: Record<string, PresetValue> | undefined;
  warning?: string;
} {
  const scene = params.get('scene')?.trim() || '1-0';
  const id = params.get('preset');
  if (id === null || id === '') return { scene, preset: undefined };
  if (!isDebugPresetId(id)) {
    const known = Object.keys(DEBUG_PRESETS).join(', ');
    console.warn(`[debug] unknown preset "${id}"; known: ${known}`);
    return { scene, preset: undefined, warning: `Unknown preset "${id}" ignored (known: ${known})` };
  }
  return { scene, preset: { ...DEBUG_PRESETS[id] } };
}
