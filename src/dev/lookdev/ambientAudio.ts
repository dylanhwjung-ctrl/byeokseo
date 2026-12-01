/**
 * Phase 3 룩데브용 3층 공간 사운드 엔진 (Web Audio 절차적 레이어)
 *
 * 1) 공간 환경음: 어두운 한옥 방 공명 + 창호지 너머 가을 바람 + 호롱불 심지 미세 소리
 * 2) 적응형 긴장음: 절제된 저현(低絃) 드론 (질문 칸 줌인 시 미세하게 깊어짐)
 * 3) 질감 폴리(Foley): 카메라 이동 시 한지 스치는 소리 / 묵직한 저음 북 단타
 */
import type { LightingMood } from './joseonScene';

export class LookdevAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private crackleTimer: number | null = null;
  private enabled = false;
  private lampOn = true;

  isEnabled(): boolean {
    return this.enabled;
  }

  toggle(): boolean {
    if (this.enabled) {
      this.stop();
    } else {
      this.start();
    }
    return this.enabled;
  }

  start(): void {
    if (this.enabled) return;
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    if (!this.ctx) {
      this.ctx = new Ctor();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.68, now, 0.35);
    }
    this.enabled = true;
    this.scheduleCrackle();
  }

  stop(): void {
    this.enabled = false;
    if (this.crackleTimer !== null) {
      window.clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.25);
    }
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    // 1. Filtered pink/brown noise for room tone + autumn wind outside changhoji
    const noiseLen = ctx.sampleRate * 4;
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < noiseLen; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      data[i] = last * 3.2;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 260;
    windFilter.Q.value = 1.4;

    // Slow wind LFO modulation
    const windLfo = ctx.createOscillator();
    const windLfoGain = ctx.createGain();
    windLfo.frequency.value = 0.09;
    windLfoGain.gain.value = 85;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.14;

    noiseSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    noiseSrc.start();

    this.windFilter = windFilter;
    this.windGain = windGain;

    // 2. Restrained low bowed-string drone (D2 = 73.42Hz + A2 = 110Hz)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 220;
    droneFilter.Q.value = 1.8;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.095;

    for (const [freq, detune, type] of [
      [73.42, -4, 'sawtooth'],
      [73.42, 4, 'triangle'],
      [110.0, 2, 'sine'],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(droneFilter);
      osc.start();
    }

    // Slow breathing modulation on drone filter
    const droneLfo = ctx.createOscillator();
    const droneLfoGain = ctx.createGain();
    droneLfo.frequency.value = 0.14;
    droneLfoGain.gain.value = 38;
    droneLfo.connect(droneLfoGain);
    droneLfoGain.connect(droneFilter.frequency);
    droneLfo.start();

    droneFilter.connect(droneGain);
    droneGain.connect(master);
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;
  }

  private scheduleCrackle(): void {
    if (!this.enabled) return;
    const delay = 450 + Math.random() * 1400;
    this.crackleTimer = window.setTimeout(() => {
      if (this.enabled && this.lampOn) {
        this.playLampCrackle();
      }
      this.scheduleCrackle();
    }, delay);
  }

  private playLampCrackle(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.025);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0.045 + Math.random() * 0.035;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start();
  }

  setMood(mood: LightingMood): void {
    this.lampOn = mood !== 'ch1';
    if (!this.ctx || !this.windFilter || !this.windGain || !this.droneGain) return;
    const now = this.ctx.currentTime;
    if (mood === 'memory') {
      this.windFilter.frequency.setTargetAtTime(240, now, 0.4);
      this.windGain.gain.setTargetAtTime(0.13, now, 0.4);
      this.droneGain.gain.setTargetAtTime(0.1, now, 0.4);
    } else if (mood === 'ch0') {
      this.windFilter.frequency.setTargetAtTime(340, now, 0.4);
      this.windGain.gain.setTargetAtTime(0.22, now, 0.4);
      this.droneGain.gain.setTargetAtTime(0.13, now, 0.4);
    } else {
      this.windFilter.frequency.setTargetAtTime(420, now, 0.4);
      this.windGain.gain.setTargetAtTime(0.09, now, 0.4);
      this.droneGain.gain.setTargetAtTime(0.04, now, 0.4);
    }
  }

  setZoomed(zoomed: boolean): void {
    if (!this.ctx || !this.droneFilter || !this.droneGain) return;
    const now = this.ctx.currentTime;
    this.droneFilter.frequency.setTargetAtTime(zoomed ? 310 : 210, now, 0.35);
    this.droneGain.gain.setTargetAtTime(zoomed ? 0.135 : 0.095, now, 0.35);
  }

  /** Tactile hanji paper slide + low wooden thud on camera zoom */
  playCameraZoom(): void {
    if (!this.enabled || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Paper rustle burst
    const len = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      const env = Math.sin((i / len) * Math.PI);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(1900, now + 0.16);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.value = 0.085;
    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now);

    // Subtle deep drum resonance
    const osc = ctx.createOscillator();
    const og = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.24);
    og.gain.setValueAtTime(0.001, now);
    og.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(og);
    og.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
