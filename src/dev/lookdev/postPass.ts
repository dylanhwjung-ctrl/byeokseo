/**
 * Phase 3 룩데브 포스트프로세싱 패스 — 저해상도 컬러 스릴러(확정 톤) + 해상도 비교
 *
 * - 3D 세계는 지정한 저해상도(270p / 360p / 480p) + 4×4 컬러 베이어 디더링으로 렌더링.
 * - 읽어야 하는 글씨는 이 패스 위의 고해상도 UI 레이어에서 뭉개짐 없이 선명하게 표시.
 * - 어둡게 죽지 않도록 암부 톤을 부드럽게 살리고 《남한산성》 저채도 색감을 유지.
 */
import * as THREE from 'three';

export type LookdevResPreset = '270p' | '360p' | '480p' | 'native';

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
uniform vec2 uTexel;
uniform float uTime;
uniform int uDither; // 1 = low-res color Bayer dither, 0 = native cinematic reference

varying vec2 vUv;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// 4x4 Bayer ordered dither matrix normalized to [-0.5, +0.5]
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

// Restrained Namhansanseong-inspired desaturated film grade without crushing shadows
vec3 gradeNamhansanseong(vec3 col, float sat) {
  // Gentle shadow lift so desk details stay legible
  col = col * 1.12 + vec3(0.014, 0.015, 0.018);
  col = clamp(col, 0.0, 1.0);

  float g = luma(col);
  col = mix(vec3(g), col, sat);

  // Split tone: cool slate-blue shadows, restrained dusty warm highlights
  vec3 coolShadow = vec3(0.88, 0.93, 1.0);
  vec3 warmHigh = vec3(1.04, 1.0, 0.93);
  float t = smoothstep(0.08, 0.72, g);
  col *= mix(coolShadow, warmHigh, t);

  // Mild S-curve for crisp tonal separation without muddying midtones
  col = clamp(col, 0.0, 1.0);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.16);
  return col;
}

void main() {
  vec3 col = texture2D(tDiffuse, vUv).rgb;
  vec2 centered = vUv - 0.5;
  float dist = length(centered * vec2(1.2, 1.0));

  col = gradeNamhansanseong(col, 0.68);

  if (uDither == 1) {
    // Ordered 4x4 Bayer color dithering on the low-res pixel grid
    vec2 lowCoord = floor(vUv * uResolution);
    float d = bayer4(lowCoord);
    float levels = 18.0;
    col = floor(col * levels + 0.5 + d * 0.78) / levels;
    col = clamp(col, 0.0, 1.0);

    // Subtle vignette that keeps the desk area clearly lit
    float vig = smoothstep(0.98, 0.3, dist);
    col *= mix(0.62, 1.0, vig);
  } else {
    float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * 0.025;
    col += grain;
    float vig = smoothstep(0.98, 0.3, dist);
    col *= mix(0.66, 1.0, vig);
  }

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class LookdevPostPass {
  private readonly quadScene = new THREE.Scene();
  private readonly quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private targetHi: THREE.WebGLRenderTarget;
  private targetLow: THREE.WebGLRenderTarget;
  private preset: LookdevResPreset = '360p';
  private cssWidth = 1280;
  private cssHeight = 720;
  private dpr = 1;

  constructor() {
    this.targetHi = this.makeTarget(1280, 720, THREE.LinearFilter);
    this.targetLow = this.makeTarget(640, 360, THREE.NearestFilter);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: this.targetLow.texture },
        uResolution: { value: new THREE.Vector2(640, 360) },
        uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
        uTime: { value: 0 },
        uDither: { value: 1 },
      },
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.quadScene.add(quad);
  }

  private makeTarget(w: number, h: number, filter: THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(w, h, {
      minFilter: filter,
      magFilter: filter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
      samples: filter === THREE.LinearFilter ? 4 : 0,
    });
  }

  private updateLowSize(): void {
    const lowH = this.preset === '270p' ? 270 : this.preset === '480p' ? 480 : 360;
    const lowW = Math.max(160, Math.round((this.cssWidth / Math.max(1, this.cssHeight)) * lowH));
    this.targetLow.setSize(lowW, lowH);
  }

  setPreset(preset: LookdevResPreset): void {
    this.preset = preset;
    this.material.uniforms.uDither.value = preset === 'native' ? 0 : 1;
    if (preset !== 'native') {
      this.updateLowSize();
    }
  }

  setSize(cssWidth: number, cssHeight: number, pixelRatio: number): void {
    this.cssWidth = Math.max(1, Math.floor(cssWidth));
    this.cssHeight = Math.max(1, Math.floor(cssHeight));
    this.dpr = Math.min(pixelRatio, 2);

    const hiW = Math.max(1, Math.floor(this.cssWidth * this.dpr));
    const hiH = Math.max(1, Math.floor(this.cssHeight * this.dpr));
    this.targetHi.setSize(hiW, hiH);
    this.updateLowSize();
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, elapsed: number): void {
    const useLow = this.preset !== 'native';
    const rt = useLow ? this.targetLow : this.targetHi;

    renderer.setRenderTarget(rt);
    renderer.render(scene, camera);

    this.material.uniforms.tDiffuse.value = rt.texture;
    this.material.uniforms.uResolution.value.set(rt.width, rt.height);
    this.material.uniforms.uTexel.value.set(1 / rt.width, 1 / rt.height);
    this.material.uniforms.uTime.value = elapsed;

    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCamera);
  }

  dispose(): void {
    this.targetHi.dispose();
    this.targetLow.dispose();
    this.material.dispose();
  }
}
