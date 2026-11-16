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
    // Software rasterisers (SwiftShader, llvmpipe) refuse this flag: such machines get the flat renderer
    // instead of a diorama that would crawl in front of the class.
    const gl = canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
