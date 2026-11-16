import * as THREE from 'three';
import { internalSize } from '../../render/diorama/lowres';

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
  /** Scattered dots (screen-space hash, one candidate dot per cell) instead of the Bayer grid. */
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
    testimony: { outline: false, ditherDensity: 0.9, stipple: true },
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
  /** Stipple cell size in internal pixels: at most one dot per cell (1 = any pixel). */
  stippleCell: 2,
  /** Stipple: dot probability = ink amount × gain, so shaded sides fill their cells and forms hold. */
  stippleGain: 1.8,
} as const;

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
 * internal width follows the view's aspect, so both axes are checked.
 */
export function integerScale(viewW: number, viewH: number, internalH: number): number {
  if (!(viewW > 0) || !(viewH > 0) || !(internalH > 0)) return 1;
  const internalW = Math.max(1, Math.round((internalH * viewW) / viewH));
  return Math.max(1, Math.min(Math.floor(viewH / internalH), Math.floor(viewW / internalW)));
}

export interface CanvasLayout {
  /** Drawing-buffer (internal) size. */
  w: number;
  h: number;
  scale: number;
  /** CSS box of the canvas inside the view, centred; may be negative when scale 1 overflows. */
  cssW: number;
  cssH: number;
  left: number;
  top: number;
}

/** Internal size + integer upscale + centred CSS box for a view of `viewW × viewH` CSS pixels. */
export function canvasLayout(viewW: number, viewH: number): CanvasLayout {
  const { w, h } = internalSize(viewW, viewH);
  const scale = integerScale(viewW, viewH, h);
  const cssW = w * scale;
  const cssH = h * scale;
  return { w, h, scale, cssW, cssH, left: Math.floor((viewW - cssW) / 2), top: Math.floor((viewH - cssH) / 2) };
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
uniform float uStippleCell;
uniform float uStippleGain;
uniform float uFogDensity;
uniform float uFogTarget;
uniform float uBlack;
uniform float uWhite;
uniform vec2 uOutlineFog;
uniform float uGamma;
uniform float uInvertBelow;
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
    fog = background ? 1.0 : 1.0 - exp(-uFogDensity * uFogDensity * z * z);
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
    // One candidate dot per cell, at a hashed position, lit by a hashed threshold.
    vec2 cell = floor(px / uStippleCell);
    vec2 spot = floor(vec2(hash12(cell + 17.0), hash12(cell + 71.0)) * uStippleCell);
    float isSpot = step(0.5, 1.0 - length(mod(px, uStippleCell) - spot));
    isInk = isSpot * step(hash12(cell), inkAmt * uStippleGain);
  } else {
    isInk = step(threshold, inkAmt);
  }

  float outlineColor = l < uInvertBelow ? 0.0 : 1.0; // 1 = ink, 0 = paper
  float ink = mix(isInk, outlineColor, edge);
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
  uStippleCell: { value: number };
  uStippleGain: { value: number };
  uFogDensity: { value: number };
  uFogTarget: { value: number };
  uBlack: { value: number };
  uWhite: { value: number };
  uOutlineFog: { value: THREE.Vector2 };
  uGamma: { value: number };
  uInvertBelow: { value: number };
};

/**
 * One-bit post-process. Each frame:
 * 1. the scene → a low-res colour target with a depth texture (scene fog switched off),
 * 2. the scene again with `MeshNormalMaterial` as override → a normal target (view-space
 *    normals; skipped when the layer has no outline),
 * 3. a full-screen quad turns colour + depth + normals into ink / paper: outlines, Bayer or
 *    stipple dither, and the scene's `FogExp2` density fading toward the fog target.
 * The renderer's drawing buffer is kept at the internal size; CSS upscales (see `fitCanvas`).
 */
export class OneBitPass {
  readonly colorTarget: THREE.WebGLRenderTarget;
  readonly normalTarget: THREE.WebGLRenderTarget;
  private readonly depthTexture: THREE.DepthTexture;
  private readonly normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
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
      uStippleCell: { value: ONEBIT.stippleCell },
      uStippleGain: { value: ONEBIT.stippleGain },
      uFogDensity: { value: 0 },
      uFogTarget: { value: 1 },
      uBlack: { value: ONEBIT.black },
      uWhite: { value: ONEBIT.white },
      uOutlineFog: { value: new THREE.Vector2(...ONEBIT.outlineFog) },
      uGamma: { value: ONEBIT.gamma },
      uInvertBelow: { value: ONEBIT.outlineInvertBelow },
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

  /** What distant things dissolve into: paper (day, default) or ink (night). */
  setFogTarget(t: 'paper' | 'ink'): void {
    this.uniforms.uFogTarget.value = t === 'paper' ? 1 : 0;
  }

  /** Resizes the internal targets for a view of `viewW × viewH` CSS pixels; returns the layout. */
  setSize(viewW: number, viewH: number): CanvasLayout {
    this.size = canvasLayout(viewW, viewH);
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
    const override = scene.overrideMaterial;
    renderer.getClearColor(this.savedClear);
    const savedAlpha = renderer.getClearAlpha();
    // Fog is done in the quad (it must fade outlines too), so materials never see it. Because
    // the scene is always drawn here without fog, material programs do not flip-flop.
    scene.fog = null;
    try {
      renderer.setRenderTarget(this.colorTarget);
      renderer.render(scene, camera);

      if (this.uniforms.uOutline.value > 0.5) {
        scene.background = null;
        scene.overrideMaterial = this.normalMaterial;
        renderer.setClearColor(0x808080, 1);
        renderer.setRenderTarget(this.normalTarget);
        renderer.render(scene, camera);
      }
    } finally {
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
