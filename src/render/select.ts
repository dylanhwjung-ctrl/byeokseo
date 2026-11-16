export type RendererKind = 'diorama' | 'flat';

export function selectRenderer(opts: {
  forceFlat?: boolean;
  webgl2Available: boolean;
  hasDiorama: boolean;
}): RendererKind {
  if (opts.forceFlat || !opts.webgl2Available || !opts.hasDiorama) return 'flat';
  return 'diorama';
}

export function detectWebGL2(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
