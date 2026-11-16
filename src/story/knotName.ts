/**
 * Ink knot name for a scenario scene ID (shared by the converter and the runtime).
 * `4-6` → `s4_6`, `4-2+` → `s4_2p`, `3-2X` → `s3_2X`, `A-1` → `sA_1`, prologue `4-0` → `s4_0`.
 */
export function knotName(sceneId: string): string {
  return `s${sceneId.replace(/-/g, '_').replace(/\+/g, 'p')}`;
}
