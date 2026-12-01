/**
 * 본편용 360p 저해상도 컬러 스릴러 렌더 파이프라인 (Phase 3 확정 톤)
 *
 * - 3D 세계는 360p(가로세로비 유지) + 4×4 컬러 베이어 디더링 + 《남한산성》 저채도 톤으로 렌더링.
 * - 암전(fade), 백색 횃불 플래시(flash), 모순 정지 주홍 비네트(clash)를 GPU 셰이더에서 부드럽게 처리.
 * - 읽는 모든 글씨는 이 캔버스 위의 고해상도 DOM 레이어에서 선명하게 출력.
 */
import * as THREE from 'three';

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAG = /* glsl */ `
precision highp float;

uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uFade;       // 0.0 = visible, 1.0 = solid black
uniform float uFlash;      // 0.0 = none, 1.0 = warm-white torch flash
uniform float uClash;      // 0.0 = none, 1.0 = muted vermilion contradiction vignette
uniform int uPregraded;    // 1 = 2.5D pre-graded Style 3 plate (skip double-grade), 0 = raw 3D scene

varying vec2 vUv;

float bayer4(vec2 coord) {
  int x = int(mod(coord.x, 4.0));
  int y = int(mod(coord.y, 4.0));
  int idx = y * 4 + x;
  float m = 0.0;
  if (idx == 0) m = 0.0;   else if (idx == 1) m = 8.0;   else if (idx == 2) m = 2.0;   else if (idx == 3) m = 10.0;
  else if (idx == 4) m = 12.0; else if (idx == 5) m = 4.0; else if (idx == 6) m = 14.0; else if (idx == 7) m = 6.0;
  else if (idx == 8) m = 3.0;  else if (idx == 9) m = 11.0; else if (idx == 10) m = 1.0; else if (idx == 11) m = 9.0;
  else if (idx == 12) m = 15.0; else if (idx == 13) m = 7.0; else if (idx == 14) m = 13.0; else m = 5.0;
  return (m + 0.5) / 16.0 - 0.5;
}

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 gradeNamhansanseong(vec3 col) {
  // Gentle shadow lift so props and faces stay readable at 360p
  col = col * 1.12 + vec3(0.014, 0.015, 0.018);
  col = clamp(col, 0.0, 1.0);

  float g = luma(col);
  col = mix(vec3(g), col, 0.68);

  // Cool slate shadows, restrained dusty warm highlights
  vec3 coolShadow = vec3(0.88, 0.93, 1.0);
  vec3 warmHigh = vec3(1.04, 1.0, 0.93);
  float t = smoothstep(0.08, 0.72, g);
  col *= mix(coolShadow, warmHigh, t);

  col = clamp(col, 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.16);
  return col;
}

void main() {
  vec3 col = texture2D(tDiffuse, vUv).rgb;
  vec2 centered = vUv - 0.5;
  float dist = length(centered * vec2(1.2, 1.0));

  if (uPregraded == 0) {
    col = gradeNamhansanseong(col);
    // Ordered 4x4 Bayer color dithering on the 360p pixel grid
    vec2 lowCoord = floor(vUv * uResolution);
    float d = bayer4(lowCoord);
    float levels = 18.0;
    col = floor(col * levels + 0.5 + d * 0.78) / levels;
    col = clamp(col, 0.0, 1.0);
    float vig = smoothstep(0.98, 0.3, dist);
    col *= mix(0.62, 1.0, vig);
  } else {
    // Subtle 360p unifying vignette while preserving exact Style 3 plate tones & dithering
    float vig = smoothstep(1.05, 0.36, dist);
    col *= mix(0.76, 1.0, vig);
  }

  // Optional contradiction vermilion edge pulse
  if (uClash > 0.001) {
    float edge = smoothstep(0.32, 0.85, dist);
    col = mix(col, vec3(0.55, 0.16, 0.12), edge * uClash * 0.65);
  }

  // Optional warm-white torch flash (Ch0 door burst)
  if (uFlash > 0.001) {
    col = mix(col, vec3(0.96, 0.92, 0.84), clamp(uFlash, 0.0, 1.0));
  }

  // Fade to black
  col *= (1.0 - clamp(uFade, 0.0, 1.0));

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const TARGET_HEIGHT = 360;

export class LowresPipeline {
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private readonly target: THREE.WebGLRenderTarget;

  constructor() {
    this.target = new THREE.WebGLRenderTarget(640, TARGET_HEIGHT, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
    });

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: this.target.texture },
        uResolution: { value: new THREE.Vector2(640, TARGET_HEIGHT) },
        uFade: { value: 0 },
        uFlash: { value: 0 },
        uClash: { value: 0 },
        uPregraded: { value: 0 },
      },
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quadScene.add(quad);
  }

  setSize(cssWidth: number, cssHeight: number): void {
    const aspect = Math.max(0.5, cssWidth / Math.max(1, cssHeight));
    const lowW = Math.max(200, Math.round(aspect * TARGET_HEIGHT));
    this.target.setSize(lowW, TARGET_HEIGHT);
    this.material.uniforms.uResolution.value.set(lowW, TARGET_HEIGHT);
  }

  setEffects(opts: { fade?: number; flash?: number; clash?: number; pregraded?: boolean }): void {
    if (opts.fade !== undefined) this.material.uniforms.uFade.value = opts.fade;
    if (opts.flash !== undefined) this.material.uniforms.uFlash.value = opts.flash;
    if (opts.clash !== undefined) this.material.uniforms.uClash.value = opts.clash;
    if (opts.pregraded !== undefined) this.material.uniforms.uPregraded.value = opts.pregraded ? 1 : 0;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    renderer.setRenderTarget(this.target);
    renderer.render(scene, camera);

    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
