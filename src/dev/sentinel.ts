/**
 * Marker for DEV-only code. Every module under src/dev and every `import.meta.env.DEV` branch in
 * main.ts calls markDev(), so the literal survives minification in a dev bundle and is absent from
 * the production single file (tests/build/single.test.ts checks both, so the check cannot be vacuous).
 */
export const DEV_ONLY = '__BYEOKSEO_DEV_ONLY__';
export function markDev(): void {
  document.documentElement.dataset.devOnly = DEV_ONLY;
}
