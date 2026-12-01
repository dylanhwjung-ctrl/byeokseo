/**
 * 본편용 4층 사운드 엔진:
 *  1) 조선 실내악 스릴러 프로시저럴 BGM (장면별 6개 곡, 거문고/가야금/해금/대금/북/잔향)
 *  2) 은은한 공간 환경음 (백색소음 느낌 제거 — 극히 절제된 원경 바람/호롱불/아침 새소리)
 *  3) 동물의 숲·역전재판 스타일 포먼트 캐릭터 음성 블립 (인물별 음색·억양·속도 차별화)
 *  4) 질감 폴리 효과음 (차 따르기, 달그락, 문갑, 한지, 발소리, 횃불 문 열림 등)
 */

export type AmbienceMode = 'silence' | 'ch0Night' | 'ch1Morning' | 'memoryDesk';

export type MusicTrack =
  | 'silence'
  | 'ch0Night'
  | 'ch0Climax'
  | 'ch1Morning'
  | 'ch1Investigate'
  | 'ch1Ending'
  | 'memoryDesk'
  | 'stealth';

export type VoiceProfileId = 'kang' | 'man' | 'jeong' | 'clerk' | 'seoha' | 'seohaThought' | 'narrator';

export type V2SfxId =
  | 'dogBark'
  | 'teaPour'
  | 'kettleSet'
  | 'teacupClink'
  | 'cupSlide'
  | 'cupSpill'
  | 'hooves'
  | 'gateCreak'
  | 'footsteps'
  | 'doorBang'
  | 'cabinetOpen'
  | 'paperUnfold'
  | 'paperRustle'
  | 'leavesRustle'
  | 'pageTurn'
  | 'noteRecord'
  | 'cabinetClose'
  | 'gravelSteps'
  | 'clashFreeze'
  | 'uiClick'
  | 'deskFocus'
  | 'cardPick'
  | 'cardUnpick'
  | 'paperInspect'
  | 'paperClose'
  | 'bundleMatch'
  | 'stampSeal'
  | 'nudgeSoft'
  | 'footstepWood'
  | 'footstepSoft'
  | 'pebbleToss'
  | 'guardHmm'
  | 'guardAlert'
  | 'stealthClear'
  | 'creakBoard'
  | 'lockClick'
  | 'lockFail'
  | 'lockOpen'
  | 'guardShout'
  | 'heartbeat'
  | 'evasionClear'
  | 'doorSlide'
  | 'lanternSnuff'
  | 'flintRelight'
  | 'chestHide';

interface VoiceSpec {
  readonly baseHz: number;
  readonly rangeHz: number;
  readonly f1: number;
  readonly f2: number;
  readonly q: number;
  readonly dur: number;
  readonly gain: number;
  readonly oscType: OscillatorType;
  readonly charMs: number;
  readonly brushAccent?: boolean;
}

const VOICE_SPECS: Record<VoiceProfileId, VoiceSpec> = {
  // 강석원: 낮고 거친 중저음 바리톤, 묵직한 호흡
  kang: {
    baseHz: 132,
    rangeHz: 36,
    f1: 500,
    f2: 1120,
    q: 2.3,
    dur: 0.072,
    gain: 0.42,
    oscType: 'sawtooth',
    charMs: 48,
  },
  // 사내(0장): 차갑고 낮게 가라앉은 절제된 톤
  man: {
    baseHz: 152,
    rangeHz: 26,
    f1: 450,
    f2: 1020,
    q: 2.6,
    dur: 0.062,
    gain: 0.38,
    oscType: 'triangle',
    charMs: 46,
  },
  // 정언각: 온화하면서도 깊은 노련한 학자의 저음
  jeong: {
    baseHz: 168,
    rangeHz: 38,
    f1: 560,
    f2: 1320,
    q: 2.4,
    dur: 0.068,
    gain: 0.4,
    oscType: 'sawtooth',
    charMs: 43,
  },
  // 의금부 문서방 서리: 피곤하지만 차분하고 실무적인 중년 저음
  clerk: {
    baseHz: 158,
    rangeHz: 30,
    f1: 520,
    f2: 1200,
    q: 2.3,
    dur: 0.06,
    gain: 0.36,
    oscType: 'triangle',
    charMs: 41,
  },
  // 윤서하(대화): 맑고 단정한 젊은 관원의 목소리
  seoha: {
    baseHz: 244,
    rangeHz: 52,
    f1: 720,
    f2: 1740,
    q: 2.5,
    dur: 0.056,
    gain: 0.36,
    oscType: 'triangle',
    charMs: 36,
  },
  // 윤서하(속마음·편지 관찰): 차분하지만 또렷한 속삭임·붓끝 톤
  seohaThought: {
    baseHz: 278,
    rangeHz: 42,
    f1: 800,
    f2: 1860,
    q: 2.8,
    dur: 0.044,
    gain: 0.23,
    oscType: 'sine',
    charMs: 33,
    brushAccent: true,
  },
  // 지문/내레이션
  narrator: {
    baseHz: 215,
    rangeHz: 28,
    f1: 640,
    f2: 1440,
    q: 2.4,
    dur: 0.04,
    gain: 0.2,
    oscType: 'sine',
    charMs: 36,
    brushAccent: true,
  },
};

export function resolveVoiceProfile(speaker?: string, isThought = false): VoiceProfileId {
  if (speaker === '강석원') return 'kang';
  if (speaker === '사내') return 'man';
  if (speaker === '정언각') return 'jeong';
  if (speaker === '서리') return 'clerk';
  if (speaker === '윤서하') return isThought ? 'seohaThought' : 'seoha';
  return 'narrator';
}

export function getVoiceCharDelayMs(profile: VoiceProfileId, ch: string): number {
  const base = VOICE_SPECS[profile].charMs;
  if (ch === ' ') return Math.round(base * 0.45);
  if (ch === '\n') return 170;
  if (ch === '…') return 220;
  if (ch === ',' || ch === '·') return 125;
  if (ch === '.' || ch === '?' || ch === '!') return 200;
  return base;
}

// MIDI note number to Hz
function midi(n: number): number {
  return 440 * Math.pow(2, (n - 69) / 12);
}

interface MusicSequence {
  readonly stepMs: number;
  // Plucked bass / geomungo (MIDI note or null)
  readonly bass: readonly (number | null)[];
  // Plucked gayageum / upper arpeggio (MIDI note or null)
  readonly harp: readonly (number | null)[];
  // Expressive sustained lead (haegeum / daegeum, [midi, steps] or null)
  readonly lead: readonly (readonly [number, number] | null)[];
  // Low buk drum hits (gain 0..1 or 0)
  readonly drum: readonly number[];
  readonly leadStyle: 'haegeum' | 'daegeum' | 'bell';
  readonly musicGain: number;
}

// D Gyemyeonjo (D F G A C) & subtle pentatonic chamber themes
const MUSIC_SCORES: Record<Exclude<MusicTrack, 'silence'>, MusicSequence> = {
  // 0장 적소의 밤: 낮고 서늘한 거문고 저음 + 느리고 구슬픈 해금 선율
  ch0Night: {
    stepMs: 460,
    bass: [38, null, null, null, 45, null, 41, null, 38, null, null, null, 36, null, 43, null],
    harp: [null, null, 62, null, null, 65, null, null, null, null, 69, null, 67, null, 65, null],
    lead: [
      [62, 4], null, null, null,
      [65, 3], null, null, [64, 1],
      [62, 4], null, null, null,
      [60, 2], null, [57, 2], null,
    ],
    drum: [0.35, 0, 0, 0, 0, 0, 0, 0, 0.25, 0, 0, 0, 0, 0, 0.18, 0],
    leadStyle: 'haegeum',
    musicGain: 0.72,
  },

  // 0장 금부 도사·횃불: 심장박동 같은 북소리 + 긴박한 저현 오스티나토
  ch0Climax: {
    stepMs: 280,
    bass: [38, null, 38, null, 41, null, 38, null, 36, null, 38, null, 43, null, 41, 38],
    harp: [62, null, 65, 69, null, 65, 62, null, 60, null, 65, 68, null, 67, 65, null],
    lead: [
      [74, 3], null, null, [73, 1],
      [72, 4], null, null, null,
      [69, 3], null, null, [68, 1],
      [69, 4], null, null, null,
    ],
    drum: [0.7, 0, 0.35, 0, 0.65, 0, 0.4, 0.25, 0.75, 0, 0.35, 0, 0.7, 0.3, 0.55, 0.35],
    leadStyle: 'haegeum',
    musicGain: 0.85,
  },

  // 1장 부제학의 다탁(가을 아침): 단아한 가야금 아르페지오 + 고요한 대금 선율 (평온 아래 은근한 서늘함)
  ch1Morning: {
    stepMs: 420,
    bass: [45, null, null, null, 40, null, null, null, 43, null, null, null, 41, null, 40, null],
    harp: [69, null, 72, null, 76, null, 72, null, 67, null, 71, null, 74, null, 72, 69],
    lead: [
      null, null, [76, 3], null,
      null, [74, 2], null, [72, 1],
      [71, 4], null, null, null,
      [69, 3], null, null, null,
    ],
    drum: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    leadStyle: 'daegeum',
    musicGain: 0.74,
  },

  // 1장 편지 관찰 4컷: 추리의 시작 — 또렷한 거문고 피치카토 오스티나토 + 미세한 목탁/박 펄스
  ch1Investigate: {
    stepMs: 310,
    bass: [45, null, null, 45, null, null, 43, null, 41, null, null, 41, null, null, 40, null],
    harp: [69, 72, 76, null, 74, 72, null, 69, 67, 71, 74, null, 72, null, 71, 69],
    lead: [
      [81, 2], null, null, null,
      [79, 2], null, [76, 2], null,
      [77, 2], null, null, null,
      [76, 2], null, [74, 2], null,
    ],
    drum: [0.3, 0, 0, 0.2, 0, 0, 0.28, 0, 0.3, 0, 0, 0.2, 0, 0.18, 0.25, 0],
    leadStyle: 'bell',
    musicGain: 0.78,
  },

  // 1장 결말(솟을대문 밖): 단정하면서도 결연한 여운
  ch1Ending: {
    stepMs: 460,
    bass: [45, null, null, null, 43, null, null, null, 41, null, null, null, 45, null, null, null],
    harp: [69, null, 74, null, 76, null, 79, null, 77, null, 76, null, 74, null, 76, null],
    lead: [
      [76, 4], null, null, null,
      [79, 3], null, null, [76, 1],
      [74, 4], null, null, null,
      [76, 4], null, null, null,
    ],
    drum: [0.22, 0, 0, 0, 0, 0, 0, 0, 0.22, 0, 0, 0, 0, 0, 0, 0],
    leadStyle: 'daegeum',
    musicGain: 0.72,
  },

  // 기억의 공간(Phase 5-2 대비): 고요하고 깊은 사유의 야상곡
  memoryDesk: {
    stepMs: 480,
    bass: [38, null, null, null, 43, null, null, null, 41, null, null, null, 40, null, null, null],
    harp: [62, null, 69, null, 67, null, 65, null, 62, null, 67, null, 65, null, 64, null],
    lead: [
      [74, 4], null, null, null,
      [72, 4], null, null, null,
      [69, 4], null, null, null,
      [67, 4], null, null, null,
    ],
    drum: [0.18, 0, 0, 0, 0, 0, 0, 0, 0.16, 0, 0, 0, 0, 0, 0, 0],
    leadStyle: 'bell',
    musicGain: 0.7,
  },

  // 제2장 서막 야간 문서방 잠입: 숨죽인 거문고 저현 펄스 + 심장박동 북 + 드문 해금 긴장음
  stealth: {
    stepMs: 360,
    bass: [38, null, null, 38, null, null, 41, null, 36, null, null, 38, null, 40, null, null],
    harp: [null, null, 57, null, null, 62, null, null, null, null, 56, null, null, 60, null, null],
    lead: [
      null, null, null, null,
      [69, 3], null, null, null,
      null, null, null, null,
      [68, 2], null, [67, 2], null,
    ],
    drum: [0.42, 0, 0, 0.22, 0, 0, 0, 0, 0.45, 0, 0, 0.24, 0, 0, 0.18, 0],
    leadStyle: 'haegeum',
    musicGain: 0.74,
  },
};

export class V2AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private muted = false;
  private started = false;
  private mode: AmbienceMode = 'silence';
  private track: MusicTrack = 'silence';
  private tension = 0;

  private ambientTimer: number | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private lastVoiceTime = 0;

  unlock(): void {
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
    if (!this.started) {
      this.started = true;
      this.applyMaster();
      this.applyAmbience();
      this.applyTension();
      this.scheduleAmbientAccent();
      this.startMusicLoop();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyMaster();
    return this.muted;
  }

  private applyMaster(): void {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(this.muted ? 0.0001 : 0.78, now, 0.12);
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    this.master = master;

    // Warm chamber music bus + gentle stereo-feel feedback delay reverb
    const musicBus = ctx.createGain();
    musicBus.gain.value = 0.72;
    const musicLowpass = ctx.createBiquadFilter();
    musicLowpass.type = 'lowpass';
    musicLowpass.frequency.value = 3400;
    musicBus.connect(musicLowpass);
    musicLowpass.connect(master);

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.34;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1450;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.36;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.3;

    musicBus.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    delayFilter.connect(delayWet);
    delayWet.connect(master);

    this.musicBus = musicBus;

    // Reusable 4s soft brown noise buffer (used ONLY for subtle room tone & foley)
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i += 1) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.024 * w) / 1.024;
      ch[i] = last * 2.6;
    }
    this.noiseBuf = buf;

    const windSrc = ctx.createBufferSource();
    windSrc.buffer = buf;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 240;
    windFilter.Q.value = 1.6;

    const windLfo = ctx.createOscillator();
    const windLfoGain = ctx.createGain();
    windLfo.frequency.value = 0.09;
    windLfoGain.gain.value = 55;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windFilter.frequency);
    windLfo.start();

    const windGain = ctx.createGain();
    windGain.gain.value = 0.0001;

    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    windSrc.start();

    this.windFilter = windFilter;
    this.windGain = windGain;

    // Very subtle low cello bed (only swells gently at high tension, never dominates)
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 145;
    droneFilter.Q.value = 1.1;

    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.0001;

    for (const [freq, detune, type] of [
      [73.42, -4, 'triangle'],
      [110.0, 3, 'sine'],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      osc.connect(droneFilter);
      osc.start();
    }

    droneFilter.connect(droneGain);
    droneGain.connect(master);
    this.droneFilter = droneFilter;
    this.droneGain = droneGain;
  }

  setAmbience(mode: AmbienceMode): void {
    this.mode = mode;
    this.applyAmbience();
  }

  setMusicTrack(track: MusicTrack): void {
    if (this.track === track) return;
    this.track = track;
    this.musicStep = 0;
    if (this.ctx && this.musicBus) {
      const now = this.ctx.currentTime;
      const targetGain = track === 'silence' ? 0.0001 : MUSIC_SCORES[track].musicGain * 0.68;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(targetGain, now, 0.25);
    }
    if (this.started) {
      this.startMusicLoop();
    }
  }

  setTension(level: number): void {
    this.tension = Math.max(0, Math.min(1, level));
    this.applyTension();
  }

  private applyAmbience(): void {
    if (!this.ctx || !this.windFilter || !this.windGain) return;
    const now = this.ctx.currentTime;
    // Keep room ambience whisper-quiet so music & voice blips shine without white-noise fatigue
    if (this.mode === 'silence') {
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.15);
    } else if (this.mode === 'ch0Night') {
      this.windFilter.frequency.setTargetAtTime(240, now, 0.4);
      this.windGain.gain.setTargetAtTime(0.048, now, 0.4);
    } else if (this.mode === 'ch1Morning') {
      this.windFilter.frequency.setTargetAtTime(360, now, 0.4);
      this.windGain.gain.setTargetAtTime(0.022, now, 0.4);
    } else {
      this.windFilter.frequency.setTargetAtTime(210, now, 0.4);
      this.windGain.gain.setTargetAtTime(0.032, now, 0.4);
    }
  }

  private applyTension(): void {
    if (!this.ctx || !this.droneFilter || !this.droneGain) return;
    const now = this.ctx.currentTime;
    const gain = this.tension <= 0.18 ? 0.0001 : (this.tension - 0.15) * 0.075;
    const cutoff = 125 + this.tension * 140;
    this.droneGain.gain.setTargetAtTime(gain, now, 0.4);
    this.droneFilter.frequency.setTargetAtTime(cutoff, now, 0.4);
  }

  // ================= Procedural Joseon Chamber Music Scheduler =================

  private startMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.track === 'silence') return;

    const tick = (): void => {
      if (this.track === 'silence') return;
      const score = MUSIC_SCORES[this.track];
      if (this.started && !this.muted && this.ctx && this.musicBus) {
        this.playMusicStep(score, this.musicStep);
      }
      this.musicStep = (this.musicStep + 1) % score.bass.length;
      this.musicTimer = window.setTimeout(tick, score.stepMs);
    };

    // Slight initial breath before first bar so SFX like teaPour lands clearly
    this.musicTimer = window.setTimeout(tick, 180);
  }

  private playMusicStep(score: MusicSequence, step: number): void {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime + 0.02;

    const bassNote = score.bass[step];
    if (bassNote !== null) {
      this.playPluckedString(midi(bassNote), now, 1.85, 0.17, 'geomungo');
    }

    const harpNote = score.harp[step];
    if (harpNote !== null) {
      this.playPluckedString(midi(harpNote), now, 1.35, 0.088, 'gayageum');
    }

    const leadEntry = score.lead[step];
    if (leadEntry !== null) {
      const [noteNum, stepsLen] = leadEntry;
      const dur = (stepsLen * score.stepMs) / 1000;
      if (score.leadStyle === 'haegeum') {
        this.playBowedHaegeum(midi(noteNum), now, dur, 0.072);
      } else if (score.leadStyle === 'daegeum') {
        this.playBambooDaegeum(midi(noteNum), now, dur, 0.068);
      } else {
        this.playPluckedString(midi(noteNum), now, dur * 1.1, 0.055, 'bell');
      }
    }

    const drumHit = score.drum[step];
    if (drumHit > 0) {
      this.playBukPulse(now, drumHit * 0.14, this.track === 'ch1Investigate');
    }
  }

  private playPluckedString(
    freq: number,
    startTime: number,
    dur: number,
    gainLevel: number,
    instrument: 'geomungo' | 'gayageum' | 'bell',
  ): void {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (instrument === 'geomungo') {
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      // Slight Korean string pitch-bend attack (시김새)
      osc1.frequency.exponentialRampToValueAtTime(freq * 1.008, startTime + 0.09);
      osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.35);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1800, freq * 8), startTime);
      filter.frequency.exponentialRampToValueAtTime(Math.max(180, freq * 1.8), startTime + dur);
      filter.Q.value = 1.4;
    } else if (instrument === 'gayageum') {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2.002, startTime);
      // Delicate vibrato/sigimsae tail
      osc1.frequency.setValueAtTime(freq * 0.994, startTime);
      osc1.frequency.exponentialRampToValueAtTime(freq, startTime + 0.06);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, startTime);
      filter.frequency.exponentialRampToValueAtTime(620, startTime + dur);
      filter.Q.value = 0.9;
    } else {
      // Crystalline harmonic bell/chime for investigative motif
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 3, startTime);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, startTime);
    }

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = instrument === 'bell' ? 0.14 : 0.28;

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainLevel, startTime + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc1.connect(filter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(filter);
    filter.connect(g);
    g.connect(this.musicBus);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.05);
    osc2.stop(startTime + dur + 0.05);
  }

  private playBowedHaegeum(freq: number, startTime: number, dur: number, gainLevel: number): void {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq * 0.97, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.18);

    // Expressive slow vibrato
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 4.6;
    vibGain.gain.setValueAtTime(0.5, startTime);
    vibGain.gain.linearRampToValueAtTime(freq * 0.014, startTime + dur * 0.65);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    // Nasal warm haegeum body bandpass + lowpass
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = Math.min(1450, freq * 2.1);
    formant.Q.value = 2.0;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainLevel, startTime + Math.min(0.28, dur * 0.3));
    g.gain.setValueAtTime(gainLevel * 0.88, startTime + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.15);

    osc.connect(formant);
    formant.connect(g);
    g.connect(this.musicBus);

    osc.start(startTime);
    vib.start(startTime);
    osc.stop(startTime + dur + 0.2);
    vib.stop(startTime + dur + 0.2);
  }

  private playBambooDaegeum(freq: number, startTime: number, dur: number, gainLevel: number): void {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 0.985, startTime);
    osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.12);

    const oscHarm = ctx.createOscillator();
    oscHarm.type = 'triangle';
    oscHarm.frequency.setValueAtTime(freq * 2, startTime);
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.14;

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.value = 4.2;
    vibGain.gain.value = freq * 0.009;
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(gainLevel, startTime + Math.min(0.22, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + dur + 0.14);

    osc.connect(g);
    oscHarm.connect(harmGain);
    harmGain.connect(g);
    g.connect(this.musicBus);

    // Subtle airy breath overtone
    if (this.noiseBuf) {
      const air = ctx.createBufferSource();
      air.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq * 2.2;
      bp.Q.value = 5.0;
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(0.0001, startTime);
      ag.gain.linearRampToValueAtTime(gainLevel * 0.28, startTime + 0.14);
      ag.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      air.connect(bp);
      bp.connect(ag);
      ag.connect(this.musicBus);
      air.start(startTime, Math.random(), dur + 0.08);
    }

    osc.start(startTime);
    oscHarm.start(startTime);
    vib.start(startTime);
    osc.stop(startTime + dur + 0.2);
    oscHarm.stop(startTime + dur + 0.2);
    vib.stop(startTime + dur + 0.2);
  }

  private playBukPulse(startTime: number, gainLevel: number, woodblock: boolean): void {
    if (!this.ctx || !this.musicBus) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    if (woodblock) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(720, startTime);
      osc.frequency.exponentialRampToValueAtTime(420, startTime + 0.045);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(gainLevel * 0.55, startTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.065);
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(startTime);
      osc.stop(startTime + 0.08);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, startTime);
      osc.frequency.exponentialRampToValueAtTime(46, startTime + 0.22);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(gainLevel, startTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.28);
      osc.connect(g);
      g.connect(this.musicBus);
      osc.start(startTime);
      osc.stop(startTime + 0.3);
    }
  }

  // ================= Animal-Crossing / Ace-Attorney Style Formant Voice Blips =================

  playVoiceBlip(profile: VoiceProfileId, ch: string, charIndex: number): void {
    if (!this.started || this.muted || !this.ctx || !this.master) return;
    // Skip spaces, punctuation, quotes
    if (/[\s.,?!…·'"“”‘’()\-—]/.test(ch)) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Prevent harsh overlapping buzz if typing rapidly
    if (now - this.lastVoiceTime < 0.036) return;
    this.lastVoiceTime = now;

    const spec = VOICE_SPECS[profile];
    const code = ch.charCodeAt(0);
    // Derive melodic intonation from syllable code + gentle Animal-Crossing pitch-envelope pop
    const syllableVar = ((code * 17 + charIndex * 7) % 11) / 10; // 0..1
    const pitch = spec.baseHz + syllableVar * spec.rangeHz;
    const pitchPeak = pitch * (charIndex % 2 === 0 ? 1.07 : 1.04);
    const pitchEnd = pitch * (charIndex % 3 === 0 ? 0.92 : 0.99);

    const osc = ctx.createOscillator();
    osc.type = spec.oscType;
    osc.frequency.setValueAtTime(pitch * 0.94, now);
    osc.frequency.exponentialRampToValueAtTime(pitchPeak, now + 0.014);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, pitchEnd), now + spec.dur);

    // Parallel warm vocal-body fundamental (gives clear audible speech presence over BGM!)
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(pitch * 0.95, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(pitchPeak, now + 0.014);
    bodyOsc.frequency.exponentialRampToValueAtTime(Math.max(60, pitchEnd), now + spec.dur);
    const bodyLp = ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.value = Math.min(1100, spec.f1 * 1.45);
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.42;

    // Two parallel vocal formant filters (vowel coloration — sounds organic like spoken voice!)
    const f1 = ctx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.frequency.value = spec.f1 * (0.88 + syllableVar * 0.28);
    f1.Q.value = spec.q;

    const f2 = ctx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.frequency.value = spec.f2 * (0.85 + ((code % 7) / 7) * 0.3);
    f2.Q.value = spec.q + 0.8;

    const g1 = ctx.createGain();
    g1.gain.value = 0.85;
    const g2 = ctx.createGain();
    g2.gain.value = 0.45;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(spec.gain, now + 0.007);
    env.gain.exponentialRampToValueAtTime(0.0001, now + spec.dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(g1);
    f2.connect(g2);
    g1.connect(env);
    g2.connect(env);

    bodyOsc.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(env);

    env.connect(this.master);

    osc.start(now);
    bodyOsc.start(now);
    osc.stop(now + spec.dur + 0.018);
    bodyOsc.stop(now + spec.dur + 0.018);

    // Subtle paper/brush tick on internal thoughts or narration
    if (spec.brushAccent && this.noiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2200 + (code % 5) * 240;
      hp.Q.value = 2.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.022, now + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
      src.connect(hp);
      hp.connect(ng);
      ng.connect(this.master);
      src.start(now, Math.random() * 2, 0.03);
    }
  }

  // ================= Subtle Room Accents & Foley =================

  private scheduleAmbientAccent(): void {
    if (this.ambientTimer !== null) window.clearTimeout(this.ambientTimer);
    const delay =
      this.mode === 'ch1Morning' ? 3200 + Math.random() * 4400 : 1200 + Math.random() * 2400;
    this.ambientTimer = window.setTimeout(() => {
      if (this.started && !this.muted && this.ctx && this.master) {
        if (this.mode === 'ch0Night' || this.mode === 'memoryDesk') {
          this.playLampCrackle();
        } else if (this.mode === 'ch1Morning') {
          this.playDistantBird();
        }
      }
      this.scheduleAmbientAccent();
    }, delay);
  }

  private playLampCrackle(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * 0.02);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2100;
    const g = ctx.createGain();
    g.gain.value = 0.022 + Math.random() * 0.016;
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start();
  }

  private playDistantBird(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const base = 2400 + Math.random() * 650;
    for (let k = 0; k < 2; k += 1) {
      const t = now + k * 0.16;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.16, t + 0.06);
      osc.frequency.exponentialRampToValueAtTime(base * 0.94, t + 0.13);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.01, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.15);
    }
  }

  private playNoiseBurst(opts: {
    dur: number;
    freqStart: number;
    freqEnd?: number;
    q?: number;
    gain: number;
    delay?: number;
    filterType?: BiquadFilterType;
  }): void {
    if (!this.ctx || !this.master || !this.noiseBuf) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'bandpass';
    filter.frequency.setValueAtTime(opts.freqStart, t);
    if (opts.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), t + opts.dur);
    }
    filter.Q.value = opts.q ?? 1.4;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + Math.min(0.03, opts.dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t, Math.random() * 1.5, opts.dur + 0.04);
  }

  private playTone(opts: {
    freqStart: number;
    freqEnd?: number;
    dur: number;
    gain: number;
    type?: OscillatorType;
    delay?: number;
  }): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(opts.freqStart, t);
    if (opts.freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, opts.freqEnd), t + opts.dur);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + opts.dur + 0.03);
  }

  playSfx(id: V2SfxId): void {
    if (!this.started || !this.ctx || !this.master) return;

    if (id === 'dogBark') {
      this.playTone({ freqStart: 310, freqEnd: 170, dur: 0.16, gain: 0.04, type: 'triangle', delay: 0.4 });
      this.playNoiseBurst({ dur: 0.14, freqStart: 500, freqEnd: 260, gain: 0.025, delay: 0.4 });
    } else if (id === 'teaPour') {
      this.playNoiseBurst({ dur: 1.35, freqStart: 950, freqEnd: 2300, q: 2.2, gain: 0.085 });
      this.playNoiseBurst({ dur: 1.2, freqStart: 1800, freqEnd: 3200, q: 3.0, gain: 0.04, delay: 0.12 });
      this.playTone({ freqStart: 135, freqEnd: 65, dur: 0.14, gain: 0.1, type: 'triangle', delay: 1.45 });
    } else if (id === 'kettleSet') {
      this.playTone({ freqStart: 130, freqEnd: 62, dur: 0.16, gain: 0.11, type: 'triangle' });
    } else if (id === 'teacupClink') {
      this.playTone({ freqStart: 1680, freqEnd: 1620, dur: 0.16, gain: 0.085, type: 'sine' });
      this.playTone({ freqStart: 2540, freqEnd: 2490, dur: 0.11, gain: 0.045, type: 'sine', delay: 0.01 });
      this.playTone({ freqStart: 195, freqEnd: 90, dur: 0.09, gain: 0.1, type: 'triangle' });
      this.playTone({ freqStart: 1720, freqEnd: 1690, dur: 0.09, gain: 0.04, type: 'sine', delay: 0.055 });
    } else if (id === 'cupSlide') {
      this.playNoiseBurst({ dur: 0.34, freqStart: 620, freqEnd: 480, q: 2.0, gain: 0.085 });
      this.playTone({ freqStart: 160, freqEnd: 110, dur: 0.12, gain: 0.05, type: 'triangle', delay: 0.25 });
    } else if (id === 'cupSpill') {
      this.playNoiseBurst({ dur: 0.28, freqStart: 900, freqEnd: 420, q: 1.4, gain: 0.12 });
      this.playTone({ freqStart: 1450, freqEnd: 1320, dur: 0.12, gain: 0.07, type: 'sine', delay: 0.04 });
      this.playNoiseBurst({ dur: 0.36, freqStart: 1400, freqEnd: 650, q: 1.2, gain: 0.075, delay: 0.12 });
    } else if (id === 'hooves') {
      for (let i = 0; i < 6; i += 1) {
        const d = i * 0.24 + (i % 2 === 1 ? 0.03 : 0);
        this.playTone({ freqStart: 95 + (i % 2) * 18, freqEnd: 48, dur: 0.09, gain: 0.05 + i * 0.01, type: 'triangle', delay: d });
      }
    } else if (id === 'gateCreak') {
      this.playTone({ freqStart: 280, freqEnd: 355, dur: 0.55, gain: 0.045, type: 'sawtooth' });
      this.playNoiseBurst({ dur: 0.5, freqStart: 420, freqEnd: 620, q: 3.5, gain: 0.04 });
    } else if (id === 'footsteps') {
      for (let i = 0; i < 4; i += 1) {
        this.playTone({ freqStart: 88, freqEnd: 44, dur: 0.14, gain: 0.085 + i * 0.015, type: 'triangle', delay: i * 0.36 });
      }
    } else if (id === 'doorBang') {
      this.playNoiseBurst({ dur: 0.24, freqStart: 520, freqEnd: 180, q: 0.8, gain: 0.24 });
      this.playTone({ freqStart: 110, freqEnd: 38, dur: 0.28, gain: 0.22, type: 'triangle' });
      this.setAmbience('silence');
      this.setMusicTrack('silence');
      this.setTension(0);
    } else if (id === 'cabinetOpen') {
      this.playTone({ freqStart: 1120, freqEnd: 920, dur: 0.07, gain: 0.05, type: 'triangle' });
      this.playNoiseBurst({ dur: 0.35, freqStart: 460, freqEnd: 320, q: 1.6, gain: 0.065, delay: 0.08 });
    } else if (id === 'cabinetClose') {
      this.playNoiseBurst({ dur: 0.22, freqStart: 380, freqEnd: 240, q: 1.5, gain: 0.06 });
      this.playTone({ freqStart: 1480, freqEnd: 1220, dur: 0.08, gain: 0.075, type: 'sine', delay: 0.22 });
    } else if (id === 'paperUnfold' || id === 'paperRustle') {
      this.playNoiseBurst({ dur: 0.26, freqStart: 1350, freqEnd: 2300, q: 1.3, gain: 0.17 });
      if (id === 'paperUnfold') {
        this.playNoiseBurst({ dur: 0.24, freqStart: 1750, freqEnd: 1100, q: 1.5, gain: 0.14, delay: 0.18 });
      }
    } else if (id === 'leavesRustle') {
      this.playNoiseBurst({ dur: 0.65, freqStart: 1900, freqEnd: 1200, q: 1.1, gain: 0.065 });
    } else if (id === 'pageTurn') {
      this.playNoiseBurst({ dur: 0.22, freqStart: 1550, freqEnd: 2450, q: 1.6, gain: 0.14 });
    } else if (id === 'noteRecord') {
      this.playNoiseBurst({ dur: 0.14, freqStart: 1500, freqEnd: 2100, q: 1.8, gain: 0.12 });
      this.playTone({ freqStart: 587.3, dur: 0.28, gain: 0.09, type: 'sine', delay: 0.04 });
    } else if (id === 'gravelSteps') {
      for (let i = 0; i < 4; i += 1) {
        this.playNoiseBurst({ dur: 0.14, freqStart: 1200, freqEnd: 700, q: 1.2, gain: 0.08, delay: i * 0.42 });
      }
    } else if (id === 'uiClick') {
      this.playTone({ freqStart: 560, freqEnd: 390, dur: 0.055, gain: 0.11, type: 'triangle' });
      this.playNoiseBurst({ dur: 0.045, freqStart: 1800, freqEnd: 1200, q: 1.6, gain: 0.07 });
    } else if (id === 'deskFocus') {
      // Tactile hanji slide + subtle brass seojin resonance
      this.playNoiseBurst({ dur: 0.22, freqStart: 1150, freqEnd: 2100, q: 1.4, gain: 0.18 });
      this.playTone({ freqStart: 220, freqEnd: 150, dur: 0.09, gain: 0.14, type: 'triangle', delay: 0.03 });
      this.playTone({ freqStart: 1180, freqEnd: 1140, dur: 0.12, gain: 0.055, type: 'sine', delay: 0.06 });
    } else if (id === 'cardPick') {
      // Crisp thick hanji card snap + warm rising wooden tap
      this.playNoiseBurst({ dur: 0.09, freqStart: 1700, freqEnd: 2800, q: 1.5, gain: 0.18 });
      this.playTone({ freqStart: 420, freqEnd: 620, dur: 0.07, gain: 0.16, type: 'triangle' });
    } else if (id === 'cardUnpick') {
      // Soft lower card release
      this.playNoiseBurst({ dur: 0.08, freqStart: 1500, freqEnd: 950, q: 1.6, gain: 0.13 });
      this.playTone({ freqStart: 420, freqEnd: 290, dur: 0.065, gain: 0.12, type: 'triangle' });
    } else if (id === 'paperInspect') {
      // Rich two-beat hanji unfold for opening card detail / original letter / last memory
      this.playNoiseBurst({ dur: 0.2, freqStart: 1250, freqEnd: 2400, q: 1.2, gain: 0.2 });
      this.playNoiseBurst({ dur: 0.22, freqStart: 1800, freqEnd: 1250, q: 1.4, gain: 0.16, delay: 0.13 });
      this.playTone({ freqStart: 320, freqEnd: 460, dur: 0.08, gain: 0.09, type: 'sine', delay: 0.04 });
    } else if (id === 'paperClose') {
      // Dry paper fold shut
      this.playNoiseBurst({ dur: 0.16, freqStart: 1750, freqEnd: 950, q: 1.4, gain: 0.17 });
      this.playTone({ freqStart: 280, freqEnd: 170, dur: 0.075, gain: 0.11, type: 'triangle', delay: 0.03 });
    } else if (id === 'bundleMatch') {
      // Warm 2-note gayageum harmonic insight chime (D5 -> A5)
      this.playTone({ freqStart: 587.3, freqEnd: 584, dur: 0.34, gain: 0.13, type: 'triangle' });
      this.playTone({ freqStart: 880.0, freqEnd: 876, dur: 0.42, gain: 0.12, type: 'sine', delay: 0.075 });
    } else if (id === 'stampSeal') {
      // Heavy wooden desk / brass seojin placement thud + crisp seal chime
      this.playTone({ freqStart: 155, freqEnd: 74, dur: 0.15, gain: 0.24, type: 'triangle' });
      this.playNoiseBurst({ dur: 0.11, freqStart: 1100, freqEnd: 520, q: 1.2, gain: 0.18 });
      this.playTone({ freqStart: 784.0, freqEnd: 780, dur: 0.3, gain: 0.085, type: 'sine', delay: 0.05 });
    } else if (id === 'nudgeSoft') {
      // Quiet low wooden double-knock for partial/unrelated bundle feedback
      this.playTone({ freqStart: 230, freqEnd: 150, dur: 0.08, gain: 0.15, type: 'triangle' });
      this.playTone({ freqStart: 195, freqEnd: 130, dur: 0.09, gain: 0.13, type: 'triangle', delay: 0.09 });
    } else if (id === 'footstepWood') {
      // Crisp wooden maru plank step
      this.playTone({ freqStart: 122, freqEnd: 56, dur: 0.075, gain: 0.14, type: 'triangle' });
      this.playNoiseBurst({ dur: 0.055, freqStart: 880, freqEnd: 420, q: 1.5, gain: 0.08 });
    } else if (id === 'footstepSoft') {
      // Muted crouched step
      this.playNoiseBurst({ dur: 0.045, freqStart: 640, freqEnd: 320, q: 1.8, gain: 0.045 });
    } else if (id === 'pebbleToss') {
      // Small pebble clack & bounce on wooden floor
      this.playTone({ freqStart: 1480, freqEnd: 980, dur: 0.045, gain: 0.16, type: 'triangle' });
      this.playNoiseBurst({ dur: 0.05, freqStart: 2200, freqEnd: 1200, q: 2.0, gain: 0.14 });
      this.playTone({ freqStart: 1260, freqEnd: 880, dur: 0.038, gain: 0.09, type: 'triangle', delay: 0.11 });
    } else if (id === 'guardHmm') {
      // Low questioning guard murmur + lantern chain clink
      this.playTone({ freqStart: 145, freqEnd: 192, dur: 0.16, gain: 0.17, type: 'sawtooth' });
      this.playTone({ freqStart: 1620, freqEnd: 1420, dur: 0.07, gain: 0.05, type: 'sine', delay: 0.04 });
    } else if (id === 'guardAlert') {
      // Sharp Joseon dramatic alert strike
      this.playTone({ freqStart: 130, freqEnd: 52, dur: 0.34, gain: 0.28, type: 'triangle' });
      this.playTone({ freqStart: 440, freqEnd: 392, dur: 0.24, gain: 0.15, type: 'sawtooth' });
      this.playNoiseBurst({ dur: 0.18, freqStart: 1100, freqEnd: 400, q: 1.2, gain: 0.18 });
    } else if (id === 'stealthClear') {
      // Relieved resonant gayageum triad (D4 -> A4 -> D5)
      this.playTone({ freqStart: 293.66, freqEnd: 292, dur: 0.45, gain: 0.13, type: 'triangle' });
      this.playTone({ freqStart: 440.0, freqEnd: 438, dur: 0.5, gain: 0.13, type: 'triangle', delay: 0.12 });
      this.playTone({ freqStart: 587.33, freqEnd: 585, dur: 0.72, gain: 0.15, type: 'sine', delay: 0.26 });
    } else if (id === 'creakBoard') {
      // Dry wooden plank groan + snap
      this.playTone({ freqStart: 220, freqEnd: 340, dur: 0.24, gain: 0.16, type: 'sawtooth' });
      this.playTone({ freqStart: 330, freqEnd: 185, dur: 0.22, gain: 0.12, type: 'triangle', delay: 0.16 });
      this.playNoiseBurst({ dur: 0.26, freqStart: 700, freqEnd: 1250, q: 3.2, gain: 0.11 });
    } else if (id === 'lockClick') {
      // Crisp metallic brass pin set
      this.playTone({ freqStart: 1920, freqEnd: 1580, dur: 0.055, gain: 0.14, type: 'sine' });
      this.playNoiseBurst({ dur: 0.04, freqStart: 2800, freqEnd: 1800, q: 2.2, gain: 0.1 });
    } else if (id === 'lockFail') {
      // Loud jarring metallic slip clank
      this.playTone({ freqStart: 620, freqEnd: 280, dur: 0.14, gain: 0.22, type: 'sawtooth' });
      this.playTone({ freqStart: 1440, freqEnd: 920, dur: 0.1, gain: 0.15, type: 'triangle', delay: 0.03 });
      this.playNoiseBurst({ dur: 0.12, freqStart: 2000, freqEnd: 850, q: 1.4, gain: 0.18 });
    } else if (id === 'lockOpen') {
      // Heavy brass butterfly clasp sliding open
      this.playTone({ freqStart: 480, freqEnd: 740, dur: 0.12, gain: 0.14, type: 'triangle' });
      this.playTone({ freqStart: 1320, freqEnd: 1280, dur: 0.26, gain: 0.12, type: 'sine', delay: 0.08 });
      this.playNoiseBurst({ dur: 0.18, freqStart: 1200, freqEnd: 650, q: 1.8, gain: 0.12, delay: 0.05 });
    } else if (id === 'guardShout') {
      // Urgent guard callout
      this.playTone({ freqStart: 175, freqEnd: 245, dur: 0.18, gain: 0.22, type: 'sawtooth' });
      this.playTone({ freqStart: 230, freqEnd: 165, dur: 0.18, gain: 0.16, type: 'sawtooth', delay: 0.16 });
    } else if (id === 'heartbeat') {
      // Deep tense lub-dub thump
      this.playTone({ freqStart: 78, freqEnd: 42, dur: 0.14, gain: 0.22, type: 'sine' });
      this.playTone({ freqStart: 68, freqEnd: 38, dur: 0.16, gain: 0.16, type: 'sine', delay: 0.17 });
    } else if (id === 'evasionClear') {
      // Relieved low bamboo-flute / bell exhale
      this.playTone({ freqStart: 392, freqEnd: 440, dur: 0.42, gain: 0.12, type: 'sine' });
      this.playTone({ freqStart: 587.3, freqEnd: 584, dur: 0.55, gain: 0.11, type: 'triangle', delay: 0.15 });
    } else if (id === 'doorSlide') {
      // Dry Joseon changhoji wooden sliding-door rail glide + gentle frame stop
      this.playNoiseBurst({ dur: 0.34, freqStart: 520, freqEnd: 340, q: 1.8, gain: 0.14 });
      this.playTone({ freqStart: 185, freqEnd: 138, dur: 0.24, gain: 0.08, type: 'triangle' });
      this.playTone({ freqStart: 130, freqEnd: 68, dur: 0.09, gain: 0.13, type: 'triangle', delay: 0.28 });
    } else if (id === 'lanternSnuff') {
      // Soft breath puff extinguishing a wall horongbul oil wick
      this.playNoiseBurst({ dur: 0.22, freqStart: 1400, freqEnd: 480, q: 1.3, gain: 0.16 });
      this.playTone({ freqStart: 320, freqEnd: 110, dur: 0.14, gain: 0.05, type: 'sine', delay: 0.05 });
    } else if (id === 'flintRelight') {
      // Two sharp flint-on-steel spark ticks followed by soft flame catch whoosh
      this.playTone({ freqStart: 2800, freqEnd: 1650, dur: 0.032, gain: 0.12, type: 'triangle' });
      this.playTone({ freqStart: 3100, freqEnd: 1800, dur: 0.032, gain: 0.13, type: 'triangle', delay: 0.14 });
      this.playNoiseBurst({ dur: 0.24, freqStart: 420, freqEnd: 980, q: 1.2, gain: 0.14, delay: 0.22 });
    } else if (id === 'chestHide') {
      // Heavy hollow wooden chest lid creak + muted latch thud
      this.playTone({ freqStart: 240, freqEnd: 310, dur: 0.18, gain: 0.1, type: 'sawtooth' });
      this.playNoiseBurst({ dur: 0.18, freqStart: 560, freqEnd: 320, q: 2.0, gain: 0.1 });
      this.playTone({ freqStart: 115, freqEnd: 52, dur: 0.16, gain: 0.18, type: 'triangle', delay: 0.18 });
    } else if (id === 'clashFreeze') {
      if (this.droneGain && this.windGain && this.musicBus) {
        const now = this.ctx.currentTime;
        this.droneGain.gain.setTargetAtTime(0.0001, now, 0.02);
        this.windGain.gain.setTargetAtTime(0.0001, now, 0.02);
        this.musicBus.gain.setTargetAtTime(0.0001, now, 0.02);
      }
      this.playTone({ freqStart: 118, freqEnd: 46, dur: 0.36, gain: 0.22, type: 'triangle' });
      this.playTone({ freqStart: 311, freqEnd: 294, dur: 0.28, gain: 0.08, type: 'sawtooth', delay: 0.02 });
    }
  }

  dispose(): void {
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
