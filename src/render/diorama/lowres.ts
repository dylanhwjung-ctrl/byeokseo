import * as THREE from 'three';

/** Internal render height in pixels; the width follows the view's aspect ratio. */
export const INTERNAL_HEIGHT = 360;

/** Low-res render size for a view of `viewW × viewH` CSS pixels. */
export function internalSize(viewW: number, viewH: number): { w: number; h: number } {
  const h = INTERNAL_HEIGHT;
  if (!(viewW > 0) || !(viewH > 0)) return { w: Math.round((h * 16) / 9), h };
  return { w: Math.max(1, Math.round((h * viewW) / viewH)), h };
}

/**
 * 먹·한지 palette. Tones run ink → mid → paper by luminance; `hueKeep` lets some of the
 * scene's own colour (time-of-day light) through; strongly saturated reds (lanterns, seals)
 * survive as `accent`. All colours are sRGB.
 */
export const PALETTE = {
  ink: '#1a1410',
  mid: '#7a6448',
  paper: '#efe4c8',
  accent: '#a8301f',
  /** Number of luminance steps. */
  steps: 6,
  /** 0 = pure ink/paper ramp, 1 = quantised original colour. */
  hueKeep: 0.35,
  /** Red purity (r − max(g,b)) / r above which a pixel is kept as accent red. */
  accentMin: 0.7,
} as const;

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

// Works in sRGB. The scene target is stored as sRGB8 (8 bits spent where the eye needs them,
// so night tones do not band) but the GPU decodes it on sampling, so texture2D still returns
// linear values: convert once here. The screen expects sRGB.
const FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform vec3 uInk;
uniform vec3 uMid;
uniform vec3 uPaper;
uniform vec3 uAccent;
uniform float uSteps;
uniform float uHueKeep;
uniform float uAccentMin;
varying vec2 vUv;

vec3 toSRGB(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

void main() {
  vec3 c = toSRGB(clamp(texture2D(tScene, vUv).rgb, 0.0, 1.0));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  float q = clamp(floor(l * (uSteps - 1.0) + 0.5) / (uSteps - 1.0), 0.0, 1.0);

  vec3 tone = q < 0.5 ? mix(uInk, uMid, q * 2.0) : mix(uMid, uPaper, q * 2.0 - 1.0);
  vec3 hue = clamp(c / max(l, 1e-3) * q, 0.0, 1.0);
  vec3 col = mix(tone, hue, uHueKeep);

  float redPurity = (c.r - max(c.g, c.b)) / max(c.r, 1e-3);
  float accent = smoothstep(uAccentMin, uAccentMin + 0.1, redPurity) * step(0.2, c.r);
  col = mix(col, uAccent * (0.5 + q), accent);

  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Renders a scene into a 360px-tall target, then draws it full-screen with nearest
 * filtering through the palette shader.
 */
export class LowResPass {
  readonly target: THREE.WebGLRenderTarget;
  private readonly quadScene = new THREE.Scene();
  private readonly quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor() {
    const { w, h } = internalSize(0, 0);
    this.target = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      generateMipmaps: false,
      depthBuffer: true,
    });
    // SRGB8_ALPHA8 storage: three writes linear, the GPU encodes on write / decodes on read.
    this.target.texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: {
        tScene: { value: this.target.texture },
        uInk: { value: hexToVec3(PALETTE.ink) },
        uMid: { value: hexToVec3(PALETTE.mid) },
        uPaper: { value: hexToVec3(PALETTE.paper) },
        uAccent: { value: hexToVec3(PALETTE.accent) },
        uSteps: { value: PALETTE.steps },
        uHueKeep: { value: PALETTE.hueKeep },
        uAccentMin: { value: PALETTE.accentMin },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  /** Resizes the internal target for a view; returns the internal size. */
  setSize(viewW: number, viewH: number): { w: number; h: number } {
    const size = internalSize(viewW, viewH);
    this.target.setSize(size.w, size.h);
    return size;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCam);
  }

  dispose(): void {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
  }
}
