import * as THREE from 'three';
import { internalSize } from '../../render/diorama/lowres';
import { LAYER_NO_OUTLINE_NO_RAY } from './layers';

/** Which kind of moment is on screen: now, a moment rebuilt from things, or one rebuilt from words. */
export type Layer = 'present' | 'evidence' | 'testimony';

export interface Palette {
  ink: string;
  paper: string;
}

export interface LayerStyle {
  /** Draw ink outlines from depth and normal discontinuities. */
  outline: boolean;
  /**
   * How much of a pixel's darkness turns into ink, 0..1. 1 = the full tone ramp;
   * lower values wash everything toward paper (sparser marks).
   */
  ditherDensity: number;
  /** Scattered dots (see `stippleInk`, tone → coverage by `stippleCoverage`) instead of the Bayer grid. */
  stipple: boolean;
}

/**
 * Every tuning value of the one-bit look. Colours are sRGB hex. Edge thresholds are
 * dimensionless (see the shader): `edgeDepth` on the relative second difference of 1/depth,
 * `edgeNormal` on 1 − cos(angle between neighbouring normals).
 */
export const ONEBIT = {
  ink: '#16130f',
  paper: '#e9e1cf',
  bayerSize: 8,
  edgeDepth: 0.02,
  edgeNormal: 0.25,
  layers: {
    present: { outline: true, ditherDensity: 1, stipple: false },
    evidence: { outline: true, ditherDensity: 1, stipple: false },
    testimony: { outline: false, ditherDensity: 1, stipple: true },
  } satisfies Record<Layer, LayerStyle>,
  /**
   * Tone curve on sRGB luminance before dithering: remap [black, white] → [0, 1], clamp, then
   * ^gamma. A wide remap keeps lit faces clean paper and deep shade solid ink, so the dither
   * lives only in the turning shades (deliberate, not noisy).
   */
  black: 0.12,
  white: 0.88,
  gamma: 1.0,
  /** Outlines dissolve through the dither as fog goes from the first value to the second. */
  outlineFog: [0.45, 0.9],
  /** Outlines over tones darker than this are drawn in paper so they stay visible. */
  outlineInvertBelow: 0.12,
  /**
   * Testimony stipple, tone → share of pixels inked (`stippleCoverage`): nothing up to darkness
   * `floor` (near-white stays clean paper: no stray dots), then rising as ^`gamma` to `max` at
   * full darkness. `max` below 1 keeps the layer visibly sparser than evidence (never solid);
   * high enough that a shaded robe or a palanquin holds as a dotted silhouette.
   */
  stipple: { floor: 0.1, max: 0.5, gamma: 1.15 },
  /**
   * Widest internal image, as width / height (360 × 3 = 1080 px). A wider host gets ink bars
   * at the sides instead of an ever wider texture.
   */
  maxAspect: 3,
} as const;

/**
 * Hover highlight, per pixel, from the hovered object's visible mask. The silhouette becomes a
 * paper line cased in ink on both sides (the inverse of the usual ink line), so it shows on
 * lit faces, in shade and against any background. Returns 1 = ink, 0 = paper, null = leave.
 * `outsideNear1` / `outsideNear2`: a pixel off the mask within 1 / 2 px (Chebyshev);
 * `insideNear1`: a pixel on the mask within 1 px. Mirrors the shader (`FRAG`).
 */
export function highlightStroke(p: {
  inside: boolean;
  insideNear1: boolean;
  outsideNear1: boolean;
  outsideNear2: boolean;
}): 0 | 1 | null {
  if (p.inside) {
    if (p.outsideNear1) return 0;
    if (p.outsideNear2) return 1;
    return null;
  }
  return p.insideNear1 ? 1 : null;
}

/** Testimony stipple: the share of pixels inked for a darkness 0 (paper) … 1 (ink). Mirrors the shader. */
export function stippleCoverage(darkness: number): number {
  const { floor, max, gamma } = ONEBIT.stipple;
  const d = Math.min(1, Math.max(0, darkness));
  if (d <= floor) return 0;
  return max * Math.pow((d - floor) / (1 - floor), gamma);
}

/** The shader's `hash12` (same arithmetic, in doubles). */
function hash12(x: number, y: number): number {
  const fr = (v: number) => v - Math.floor(v);
  let a = fr(x * 0.1031);
  let b = fr(y * 0.1031);
  let c = fr(x * 0.1031);
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  return fr((a + b) * c);
}

/**
 * Whether the stipple inks pixel (x, y) at `coverage`. Pixels go in 2 × 2 cells; a cell takes
 * floor(4 · coverage + h) dots (h hashed per cell, so the mean is exactly 4 · coverage), placed
 * in a hashed order that starts diagonal: up to 25 % coverage a cell holds at most one dot (single
 * scattered dots), by 50 % two (a loose grain, never a solid fill). Mirrors the shader.
 */
export function stippleInk(x: number, y: number, coverage: number): 0 | 1 {
  const cx = Math.floor(x / 2);
  const cy = Math.floor(y / 2);
  const ix = x - cx * 2;
  const iy = y - cy * 2;
  const idx = ix === iy ? ix : 2 + iy;
  const n = Math.floor(4 * coverage + hash12(cx, cy));
  const r = (idx + Math.floor(hash12(cx + 37, cy + 37) * 4)) % 4;
  return r < n ? 1 : 0;
}

/** Palette for a `?palette=` value: 'bw' = pure black / white, anything else = 먹 / 한지. */
export function paletteFor(param: string | null): Palette {
  if (param === 'bw') return { ink: '#000000', paper: '#ffffff' };
  return { ink: ONEBIT.ink, paper: ONEBIT.paper };
}

/**
 * Ordered-dither thresholds, row-major, length n·n. Values are (rank + 0.5) / (n·n), so all are
 * distinct and strictly inside (0, 1).
 */
export function bayerMatrix(n: 2 | 4 | 8): number[] {
  let m = [0];
  let size = 1;
  while (size < n) {
    const next = new Array<number>(size * 2 * size * 2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = 4 * m[y * size + x];
        const s2 = size * 2;
        next[y * s2 + x] = v;
        next[y * s2 + x + size] = v + 2;
        next[(y + size) * s2 + x] = v + 3;
        next[(y + size) * s2 + x + size] = v + 1;
      }
    }
    m = next;
    size *= 2;
  }
  return m.map((v) => (v + 0.5) / (n * n));
}

/**
 * Largest whole-number upscale of the internal image that fits the view (minimum 1). The
 * internal width follows the view's aspect unless given, so both axes are checked. Give the view
 * in device pixels (CSS size × devicePixelRatio) for a scale in device pixels.
 */
export function integerScale(
  viewW: number,
  viewH: number,
  internalH: number,
  internalW = Math.max(1, Math.round((internalH * viewW) / viewH)),
): number {
  if (!(viewW > 0) || !(viewH > 0) || !(internalH > 0)) return 1;
  // A hair of slack: CSS size × a fractional ratio can land a rounding error below a whole number.
  const fit = (view: number, internal: number) => Math.floor(view / internal + 1e-6);
  return Math.max(1, Math.min(fit(viewH, internalH), fit(viewW, internalW)));
}

export interface CanvasLayout {
  /** Drawing-buffer (internal) size. */
  w: number;
  h: number;
  /** Device pixels per internal pixel (a whole number: no uneven pixels on any screen). */
  scale: number;
  /** The devicePixelRatio the layout was made for (CSS px per internal px = scale / dpr). */
  dpr: number;
  /**
   * CSS box of the canvas inside the view, centred (w·scale × h·scale device pixels, its corner
   * on a device pixel); may be negative when scale 1 overflows.
   */
  cssW: number;
  cssH: number;
  left: number;
  top: number;
}

/**
 * Internal size + integer upscale + centred CSS box for a view of `viewW × viewH` CSS pixels on a
 * screen with `dpr` device pixels per CSS pixel (window.devicePixelRatio; a Windows laptop at
 * 125 % is 1.25). The scale is the largest whole number of DEVICE pixels per internal pixel that
 * fits, so a 1536 × 864 CSS view at 1.25 (1920 × 1080 device) gets 3, not a blurry 2.5.
 * The internal width is capped at `ONEBIT.maxAspect` × height.
 */
export function canvasLayout(viewW: number, viewH: number, dpr = 1): CanvasLayout {
  const r = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const size = internalSize(viewW, viewH);
  const h = size.h;
  const w = Math.min(size.w, Math.round(h * ONEBIT.maxAspect));
  const devW = Math.max(0, viewW) * r;
  const devH = Math.max(0, viewH) * r;
  const scale = integerScale(devW, devH, h, w);
  const pxW = w * scale;
  const pxH = h * scale;
  return {
    w,
    h,
    scale,
    dpr: r,
    cssW: pxW / r,
    cssH: pxH / r,
    left: Math.floor((devW - pxW) / 2) / r,
    top: Math.floor((devH - pxH) / 2) / r,
  };
}

/**
 * Calls `onChange` whenever `win.devicePixelRatio` changes (the window moved to the projector,
 * the browser zoom changed): a `(resolution: Xdppx)` media query for the current ratio, re-armed
 * for the new one each time. Returns the unsubscribe. Without matchMedia it does nothing.
 */
export function watchPixelRatio(win: Window, onChange: () => void): () => void {
  let off = () => {};
  const arm = () => {
    off();
    if (typeof win.matchMedia !== 'function') return;
    let mq: MediaQueryList;
    try {
      mq = win.matchMedia(`(resolution: ${win.devicePixelRatio || 1}dppx)`);
    } catch {
      return;
    }
    const fire = () => {
      arm();
      onChange();
    };
    mq.addEventListener?.('change', fire);
    off = () => mq.removeEventListener?.('change', fire);
  };
  arm();
  return () => {
    off();
    off = () => {};
  };
}

/**
 * Places `canvas` per `layout` inside its (position: relative / fixed, overflow hidden) host.
 * The host's own background should be the palette's ink: it shows around the canvas.
 */
export function fitCanvas(canvas: HTMLCanvasElement, layout: CanvasLayout): void {
  const s = canvas.style;
  s.position = 'absolute';
  s.left = `${layout.left}px`;
  s.top = `${layout.top}px`;
  s.width = `${layout.cssW}px`;
  s.height = `${layout.cssH}px`;
  s.imageRendering = 'pixelated';
  s.display = 'block';
}

const MASK_LINE = 'gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );';

/**
 * three's own normal material (same vertex path: skinning, morphs, instancing), with the alpha
 * channel carrying the hover mask instead of opacity.
 */
function createNormalMaskMaterial(mask: { value: number }): THREE.ShaderMaterial {
  const lib = THREE.ShaderLib.normal;
  if (!lib.fragmentShader.includes(MASK_LINE)) {
    throw new Error('OneBitPass: three normal shader changed; update MASK_LINE');
  }
  const fragmentShader = lib.fragmentShader
    .replace(MASK_LINE, 'gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, uMask );')
    .replace('uniform float opacity;', 'uniform float opacity;\nuniform float uMask;')
    .replace(/#ifdef OPAQUE[\s\S]*?#endif/, '');
  return new THREE.ShaderMaterial({
    vertexShader: lib.vertexShader,
    fragmentShader,
    uniforms: { ...THREE.UniformsUtils.clone(lib.uniforms), uMask: mask },
    side: THREE.DoubleSide,
  });
}

function hexToVec3(hex: string): THREE.Vector3 {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 0xff) / 255, ((n >> 8) & 0xff) / 255, (n & 0xff) / 255);
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// One pass, five steps: depth → distance; fog factor; tone; outline; two-colour dither.
// The colour target is sRGB8 storage, decoded to linear on sampling: convert back to sRGB so
// the dither ramp is perceptual. The quad writes palette colours (sRGB) straight to the screen.
const FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform sampler2D tNormal;
uniform vec2 uTexel;
uniform float uBayer[64];
uniform vec3 uInk;
uniform vec3 uPaper;
uniform float uNear;
uniform float uFar;
uniform float uOrtho;
uniform float uOutline;
uniform float uEdgeDepth;
uniform float uEdgeNormal;
uniform float uDensity;
uniform float uStipple;
uniform vec3 uStippleCurve; // floor, max, gamma
uniform float uFogDensity;
uniform float uFogTarget;
uniform float uBgFog;
uniform float uBlack;
uniform float uWhite;
uniform vec2 uOutlineFog;
uniform float uGamma;
uniform float uInvertBelow;
uniform float uHighlight;
varying vec2 vUv;

vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

// Distance along the view axis (positive), from the hardware depth buffer.
float dist(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float viewZ = uOrtho > 0.5
    ? d * (uNear - uFar) - uNear
    : (uNear * uFar) / ((uFar - uNear) * d - uFar);
  return -viewZ;
}

vec3 normalAt(vec2 uv) {
  return texture2D(tNormal, uv).xyz * 2.0 - 1.0;
}

// Hover mask: the normal pass writes alpha 1 where the hovered object is the visible surface.
float maskAt(vec2 uv) {
  return step(0.5, texture2D(tNormal, uv).a);
}

float normalDiff(vec2 uv, vec3 nc, float ic) {
  float nearer = step(uEdgeDepth * 2.0, (1.0 / dist(uv) - ic) / ic);
  return (1.0 - nearer) * (1.0 - dot(nc, normalAt(uv)));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec2 px = floor(gl_FragCoord.xy);
  float rawDepth = texture2D(tDepth, vUv).x;
  bool background = rawDepth >= 0.999999;
  float z = dist(vUv);

  // Fog (the scene's FogExp2 density, applied here so outlines fade with the tones).
  float fog = 0.0;
  if (uFogDensity > 0.0) {
    fog = background ? uBgFog : 1.0 - exp(-uFogDensity * uFogDensity * z * z);
  }

  // Tone: perceptual luminance through a small curve, then pushed toward the fog target.
  vec3 c = toSRGB(clamp(texture2D(tColor, vUv).rgb, 0.0, 1.0));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  l = pow(clamp((l - uBlack) / (uWhite - uBlack), 0.0, 1.0), uGamma);
  l = mix(l, uFogTarget, fog);

  int bi = int(mod(px.y, 8.0)) * 8 + int(mod(px.x, 8.0));
  float threshold = uBayer[bi];

  // Outline: the near side of a depth step (1 px), or a crease seen in the normals (1 px).
  float edge = 0.0;
  if (uOutline > 0.5 && !background) {
    vec2 dx = vec2(uTexel.x, 0.0);
    vec2 dy = vec2(0.0, uTexel.y);
    // 1/z is linear across a plane in screen space, so its second difference is ~0 on flat
    // surfaces (no false edges on a grazing floor) and negative on the near side of a step.
    float ic = 1.0 / z;
    float lx = (1.0 / dist(vUv - dx) + 1.0 / dist(vUv + dx) - 2.0 * ic) / ic;
    float ly = (1.0 / dist(vUv - dy) + 1.0 / dist(vUv + dy) - 2.0 * ic) / ic;
    float depthEdge = step(uEdgeDepth, max(-lx, -ly));

    // Creases: forward differences only (1 px). A neighbour clearly in front of this pixel is
    // skipped: its silhouette is the depth test's job, and counting it would double the line.
    vec3 nc = normalAt(vUv);
    float nd = max(normalDiff(vUv + dx, nc, ic), normalDiff(vUv + dy, nc, ic));
    float normalEdge = step(uEdgeNormal, nd);

    edge = max(depthEdge, normalEdge);
    // Dissolve outlines into the fog through the same dither, so distance hides shape too.
    edge *= step(threshold, 1.0 - smoothstep(uOutlineFog.x, uOutlineFog.y, fog));
  }

  // Two colours: ink where the (density-scaled) darkness beats the threshold.
  float inkAmt = (1.0 - l) * uDensity;
  float isInk;
  if (uStipple > 0.5) {
    // Coverage from the tone (stippleCoverage), then dots in 2 x 2 cells (stippleInk).
    float d = clamp(inkAmt, 0.0, 1.0);
    float cov = d <= uStippleCurve.x ? 0.0 : uStippleCurve.y * pow((d - uStippleCurve.x) / (1.0 - uStippleCurve.x), uStippleCurve.z);
    vec2 cell = floor(px / 2.0);
    vec2 inCell = px - cell * 2.0;
    float idx = inCell.x == inCell.y ? inCell.x : 2.0 + inCell.y;
    float n = floor(4.0 * cov + hash12(cell));
    float r = mod(idx + floor(hash12(cell + 37.0) * 4.0), 4.0);
    isInk = step(r + 0.5, n);
  } else {
    isInk = step(threshold, inkAmt);
  }

  float outlineColor = l < uInvertBelow ? 0.0 : 1.0; // 1 = ink, 0 = paper
  float ink = mix(isInk, outlineColor, edge);

  // Hover: the silhouette as a paper line cased in ink (see highlightStroke).
  if (uHighlight > 0.5) {
    float inside = maskAt(vUv);
    float in1 = 0.0;
    float out1 = 0.0;
    float out2 = 0.0;
    for (int j = -2; j <= 2; j++) {
      for (int i = -2; i <= 2; i++) {
        float m = maskAt(vUv + vec2(float(i), float(j)) * uTexel);
        float ring1 = (abs(i) <= 1 && abs(j) <= 1) ? 1.0 : 0.0;
        in1 = max(in1, m * ring1);
        out1 = max(out1, (1.0 - m) * ring1);
        out2 = max(out2, 1.0 - m);
      }
    }
    if (inside > 0.5) {
      if (out1 > 0.5) ink = 0.0;
      else if (out2 > 0.5) ink = 1.0;
    } else if (in1 > 0.5) {
      ink = 1.0;
    }
  }
  gl_FragColor = vec4(mix(uPaper, uInk, ink), 1.0);
}
`;

type Uniforms = {
  tColor: { value: THREE.Texture };
  tDepth: { value: THREE.Texture };
  tNormal: { value: THREE.Texture };
  uTexel: { value: THREE.Vector2 };
  uBayer: { value: number[] };
  uInk: { value: THREE.Vector3 };
  uPaper: { value: THREE.Vector3 };
  uNear: { value: number };
  uFar: { value: number };
  uOrtho: { value: number };
  uOutline: { value: number };
  uEdgeDepth: { value: number };
  uEdgeNormal: { value: number };
  uDensity: { value: number };
  uStipple: { value: number };
  uStippleCurve: { value: THREE.Vector3 };
  uFogDensity: { value: number };
  uFogTarget: { value: number };
  uBgFog: { value: number };
  uBlack: { value: number };
  uWhite: { value: number };
  uOutlineFog: { value: THREE.Vector2 };
  uGamma: { value: number };
  uInvertBelow: { value: number };
  uHighlight: { value: number };
};

/**
 * One-bit post-process. Each frame:
 * 1. the scene → a low-res colour target with a depth texture (scene fog switched off),
 * 2. the scene again with `MeshNormalMaterial` as override → a normal target (view-space
 *    normals; skipped when the layer has no outline and nothing is hovered). Objects on
 *    `LAYER_NO_OUTLINE_NO_RAY` are drawn in step 1 only,
 * 3. a full-screen quad turns colour + depth + normals into ink / paper: outlines, Bayer or
 *    stipple dither, and the scene's `FogExp2` density fading toward the fog target. Where
 *    nothing was drawn (the background), a plain `Color` background keeps its own tone (set it
 *    to the fog's tone), otherwise it is the fog target.
 * The renderer's drawing buffer is kept at the internal size; CSS upscales (see `fitCanvas`).
 */
export class OneBitPass {
  readonly colorTarget: THREE.WebGLRenderTarget;
  readonly normalTarget: THREE.WebGLRenderTarget;
  private readonly depthTexture: THREE.DepthTexture;
  private readonly normalMaterial: THREE.ShaderMaterial;
  private readonly maskUniform = { value: 0 };
  private highlight: THREE.Object3D | null = null;
  private readonly highlightSet = new Set<THREE.Object3D>();
  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Uniforms;
  private readonly savedClear = new THREE.Color();
  private readonly bufferSize = new THREE.Vector2();
  private currentLayer: Layer = 'present';
  private currentPalette: Palette;
  private size: CanvasLayout;

  constructor(opts?: { palette?: Palette }) {
    this.currentPalette = { ...(opts?.palette ?? paletteFor(null)) };
    this.size = canvasLayout(0, 0);
    const { w, h } = this.size;

    this.depthTexture = new THREE.DepthTexture(w, h);
    this.depthTexture.minFilter = THREE.NearestFilter;
    this.depthTexture.magFilter = THREE.NearestFilter;
    this.colorTarget = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
      depthTexture: this.depthTexture,
    });
    // SRGB8_ALPHA8 storage: dark tones keep their precision; decoded to linear on read.
    this.colorTarget.texture.colorSpace = THREE.SRGBColorSpace;
    this.normalTarget = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });

    this.normalMaterial = createNormalMaskMaterial(this.maskUniform);
    // Per object, during the normal pass: alpha 1 for the hovered object's meshes, else 0.
    this.normalMaterial.onBeforeRender = (_r, _s, _c, _g, object) => {
      const m = this.highlightSet.has(object) ? 1 : 0;
      if (this.maskUniform.value !== m) {
        this.maskUniform.value = m;
        this.normalMaterial.uniformsNeedUpdate = true;
      }
    };

    this.uniforms = {
      tColor: { value: this.colorTarget.texture },
      tDepth: { value: this.depthTexture },
      tNormal: { value: this.normalTarget.texture },
      uTexel: { value: new THREE.Vector2(1 / w, 1 / h) },
      uBayer: { value: bayerMatrix(ONEBIT.bayerSize) },
      uInk: { value: hexToVec3(this.currentPalette.ink) },
      uPaper: { value: hexToVec3(this.currentPalette.paper) },
      uNear: { value: 0.1 },
      uFar: { value: 100 },
      uOrtho: { value: 0 },
      uOutline: { value: 1 },
      uEdgeDepth: { value: ONEBIT.edgeDepth },
      uEdgeNormal: { value: ONEBIT.edgeNormal },
      uDensity: { value: 1 },
      uStipple: { value: 0 },
      uStippleCurve: { value: new THREE.Vector3(ONEBIT.stipple.floor, ONEBIT.stipple.max, ONEBIT.stipple.gamma) },
      uFogDensity: { value: 0 },
      uFogTarget: { value: 1 },
      uBgFog: { value: 1 },
      uBlack: { value: ONEBIT.black },
      uWhite: { value: ONEBIT.white },
      uOutlineFog: { value: new THREE.Vector2(...ONEBIT.outlineFog) },
      uGamma: { value: ONEBIT.gamma },
      uInvertBelow: { value: ONEBIT.outlineInvertBelow },
      uHighlight: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
    this.setLayer('present');
  }

  get layer(): Layer {
    return this.currentLayer;
  }

  get palette(): Palette {
    return { ...this.currentPalette };
  }

  /** Last layout computed by `setSize`. */
  get layout(): CanvasLayout {
    return { ...this.size };
  }

  setLayer(l: Layer): void {
    this.currentLayer = l;
    const style = ONEBIT.layers[l];
    this.uniforms.uOutline.value = style.outline ? 1 : 0;
    this.uniforms.uDensity.value = style.ditherDensity;
    this.uniforms.uStipple.value = style.stipple ? 1 : 0;
  }

  setPalette(p: Palette): void {
    this.currentPalette = { ...p };
    this.uniforms.uInk.value.copy(hexToVec3(p.ink));
    this.uniforms.uPaper.value.copy(hexToVec3(p.paper));
  }

  /**
   * Object whose visible silhouette gets the hover stroke (null = none). Costs nothing extra:
   * the mask rides in the normal pass's alpha (that pass then also runs on outline-less layers).
   */
  setHighlight(obj: THREE.Object3D | null): void {
    this.highlight = obj;
  }

  /**
   * What distant things (and the empty background, when the scene has fog) dissolve into:
   * paper (day, default), ink (night), or a tone 0 (ink) … 1 (paper) for a fog that is itself
   * dithered (the reconstructed moments).
   */
  setFogTarget(t: 'paper' | 'ink' | number): void {
    this.uniforms.uFogTarget.value = t === 'paper' ? 1 : t === 'ink' ? 0 : Math.min(1, Math.max(0, t));
  }

  get fogTarget(): number {
    return this.uniforms.uFogTarget.value;
  }

  /**
   * Resizes the internal targets for a view of `viewW × viewH` CSS pixels at `dpr` device pixels
   * per CSS pixel; returns the layout.
   */
  setSize(viewW: number, viewH: number, dpr = 1): CanvasLayout {
    this.size = canvasLayout(viewW, viewH, dpr);
    const { w, h } = this.size;
    this.colorTarget.setSize(w, h);
    this.normalTarget.setSize(w, h);
    this.uniforms.uTexel.value.set(1 / w, 1 / h);
    return this.layout;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const { w, h } = this.size;
    renderer.getDrawingBufferSize(this.bufferSize);
    if (this.bufferSize.x !== w || this.bufferSize.y !== h) {
      renderer.setPixelRatio(1);
      renderer.setSize(w, h, false);
    }

    const cam = camera as THREE.PerspectiveCamera | THREE.OrthographicCamera;
    this.uniforms.uNear.value = cam.near ?? 0.1;
    this.uniforms.uFar.value = cam.far ?? 100;
    this.uniforms.uOrtho.value = (cam as THREE.OrthographicCamera).isOrthographicCamera ? 1 : 0;

    const fog = scene.fog;
    this.uniforms.uFogDensity.value = fog instanceof THREE.FogExp2 ? fog.density : 0;
    const background = scene.background;
    // A plain-colour background is drawn as that colour (a fog-toned void shows what is drawn
    // over it, e.g. see-through fog); none or a texture fades fully into the fog target.
    this.uniforms.uBgFog.value = (background as THREE.Color | null)?.isColor ? 0 : 1;
    const override = scene.overrideMaterial;
    renderer.getClearColor(this.savedClear);
    const savedAlpha = renderer.getClearAlpha();
    // Fog is done in the quad (it must fade outlines too), so materials never see it. Because
    // the scene is always drawn here without fog, material programs do not flip-flop.
    scene.fog = null;
    this.highlightSet.clear();
    this.highlight?.traverse((o) => this.highlightSet.add(o));
    const highlight = this.highlightSet.size > 0;
    this.uniforms.uHighlight.value = highlight ? 1 : 0;
    // Layer LAYER_NO_OUTLINE_NO_RAY (fog faces, fog volumes) is drawn in colour only: it stays
    // out of the normal pass, so it adds no outline and never shows in the hover mask.
    const savedMask = camera.layers.mask;
    // The normal pass never samples shadows: it must not re-render the shadow map either.
    const shadowMap = renderer.shadowMap as THREE.WebGLRenderer['shadowMap'] | undefined;
    const savedAutoUpdate = shadowMap?.autoUpdate;
    try {
      camera.layers.enable(LAYER_NO_OUTLINE_NO_RAY);
      renderer.setRenderTarget(this.colorTarget);
      renderer.render(scene, camera);

      if (this.uniforms.uOutline.value > 0.5 || highlight) {
        camera.layers.disable(LAYER_NO_OUTLINE_NO_RAY);
        scene.background = null;
        scene.overrideMaterial = this.normalMaterial;
        if (shadowMap) {
          shadowMap.autoUpdate = false;
          shadowMap.needsUpdate = false;
        }
        this.maskUniform.value = 0;
        this.normalMaterial.uniformsNeedUpdate = true;
        // Alpha 0 = not the hovered object.
        renderer.setClearColor(0x808080, 0);
        renderer.setRenderTarget(this.normalTarget);
        renderer.render(scene, camera);
      }
    } finally {
      // needsUpdate is not restored: the colour pass has taken any requested update.
      if (shadowMap && savedAutoUpdate !== undefined) shadowMap.autoUpdate = savedAutoUpdate;
      camera.layers.mask = savedMask;
      scene.fog = fog;
      scene.background = background;
      scene.overrideMaterial = override;
      renderer.setClearColor(this.savedClear, savedAlpha);
      renderer.setRenderTarget(null);
    }
    renderer.render(this.quadScene, this.quadCam);
  }

  dispose(): void {
    this.colorTarget.dispose();
    this.depthTexture.dispose();
    this.normalTarget.dispose();
    this.normalMaterial.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
