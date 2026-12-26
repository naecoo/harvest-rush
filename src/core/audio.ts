/**
 * 纯 WebAudio 程序化音效与循环 BGM（无外部音频资源）。
 * - 音效与音乐分路（可独立开关）
 * - 支持「田园 / Boss」两种音乐情绪
 */
type Bus = 'sfx' | 'music';
export type Mood = 'field' | 'summer' | 'autumn' | 'winter' | 'moon' | 'boss';

const MOOD_CFG: Record<Mood, { stepDur: number; transpose: number; leadType: OscillatorType; leadVol: number; drums: boolean }> = {
  field: { stepDur: 0.3, transpose: 0, leadType: 'square', leadVol: 0.026, drums: false },
  summer: { stepDur: 0.27, transpose: 2, leadType: 'triangle', leadVol: 0.034, drums: false },
  autumn: { stepDur: 0.32, transpose: -2, leadType: 'triangle', leadVol: 0.032, drums: false },
  winter: { stepDur: 0.36, transpose: 5, leadType: 'sine', leadVol: 0.042, drums: false },
  moon: { stepDur: 0.38, transpose: 7, leadType: 'sine', leadVol: 0.038, drums: false },
  boss: { stepDur: 0.22, transpose: 0, leadType: 'square', leadVol: 0.03, drums: true },
};

const CHORDS = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];
const LEAD = [
  523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 0, 659.25, 0, 587.33, 523.25, 440.0, 0, 392.0, 0,
];
// Boss 情绪：小调紧张进行
const BOSS_CHORDS = [
  [220.0, 261.63, 329.63],
  [164.81, 196.0, 246.94],
  [174.61, 220.0, 261.63],
  [196.0, 246.94, 293.66],
];
const BOSS_LEAD = [
  659.25, 783.99, 880.0, 659.25, 587.33, 659.25, 987.77, 880.0, 659.25, 783.99, 880.0, 987.77, 880.0, 659.25, 587.33, 523.25,
];

/** 游戏音频后端接口（Web 端由 Sfx/WebAudio 实现；小游戏端可实现同一接口接入平台音频） */
export interface GameAudio {
  unlock(): void;
  setVolume(level: number): void;
  setSfxEnabled(on: boolean): void;
  setMusicEnabled(on: boolean): void;
  startMusic(mood?: Mood): void;
  stopMusic(): void;
  mallet(): void;
  frisbee(): void;
  scarecrow(): void;
  heartbeat(): void;
  splash(): void;
  dash(): void;
  explode(): void;
  pickup(): void;
  slash(): void;
  shoot(): void;
  hit(): void;
  crit(): void;
  enemyDie(): void;
  hurt(): void;
  bossDie(): void;
  levelUp(): void;
  waveStart(): void;
  buy(): void;
  gameOver(): void;
  win(): void;
}

export class Sfx implements GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private lastAt: Record<string, number> = {};
  private musicTimer: number | null = null;
  private mood: Mood = 'field';
  private sfxOn = true;
  private musicOn = true;
  private volumeLevel = 1;

  setVolume(level: number) {
    this.volumeLevel = Math.max(0, Math.min(2, Math.round(level)));
    if (this.master) this.master.gain.value = [0.18, 0.32, 0.5][this.volumeLevel];
  }

  setSfxEnabled(on: boolean) {
    this.sfxOn = on;
    if (this.sfxBus) this.sfxBus.gain.value = on ? 1 : 0;
  }

  setMusicEnabled(on: boolean) {
    this.musicOn = on;
    if (this.musicBus) this.musicBus.gain.value = on ? 1 : 0;
  }

  unlock() {
    this.ensure();
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = [0.18, 0.32, 0.5][this.volumeLevel];
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? 1 : 0;
      this.musicBus.connect(this.master);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private bus(b: Bus): GainNode | null {
    return b === 'music' ? this.musicBus : this.sfxBus;
  }

  /** 节流：同一音效在 ms 内只播放一次，避免密集刷屏 */
  private allow(key: string, ms: number): boolean {
    const now = performance.now();
    if (now - (this.lastAt[key] ?? 0) < ms) return false;
    this.lastAt[key] = now;
    return true;
  }

  private tone(o: {
    freq: number;
    to?: number;
    dur: number;
    type?: OscillatorType;
    vol?: number;
    delay?: number;
    at?: number;
    bus?: Bus;
  }) {
    const ctx = this.ensure();
    const target = this.bus(o.bus ?? 'sfx');
    if (!ctx || !target) return;
    const t0 = o.at ?? ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(Math.max(1, o.freq), t0);
    if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + o.dur);
    const v = o.vol ?? 0.2;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(gain).connect(target);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.03);
  }

  private noise(dur: number, vol: number, lowpass = 2000, delay = 0, at?: number, bus: Bus = 'sfx') {
    const ctx = this.ensure();
    const target = this.bus(bus);
    if (!ctx || !target) return;
    const t0 = at ?? ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(target);
    src.start(t0);
  }

  // ───────── 音乐（程序化循环，支持田园 / Boss 情绪） ─────────

  startMusic(mood: Mood = 'field') {
    const ctx = this.ensure();
    if (!ctx || !this.musicBus) return;
    if (this.musicTimer !== null && this.mood === mood) return;
    this.stopMusic();
    this.mood = mood;
    const cfg = MOOD_CFG[mood] ?? MOOD_CFG.field;
    const boss = mood === 'boss';
    const stepDur = cfg.stepDur;
    const semis = Math.pow(2, cfg.transpose / 12);
    const chords = (boss ? BOSS_CHORDS : CHORDS).map((c) => c.map((f) => f * semis));
    const lead = (boss ? BOSS_LEAD : LEAD).map((f) => (f > 0 ? f * semis : 0));
    let step = 0;
    let nextTime = ctx.currentTime + 0.12;
    const schedule = () => {
      if (!this.ctx) return;
      while (nextTime < this.ctx.currentTime + 0.7) {
        const at = nextTime;
        const chord = chords[Math.floor(step / 4) % 4];
        if (step % (boss ? 2 : 4) === 0) {
          this.tone({ freq: chord[0] / 2, dur: boss ? 0.3 : 0.55, type: 'triangle', vol: boss ? 0.08 : 0.075, at, bus: 'music' });
        }
        if (step % 2 === 0) {
          this.tone({ freq: chord[(step / 2) % 3], dur: 0.2, type: 'triangle', vol: 0.026, at, bus: 'music' });
        }
        const note = lead[step % 16];
        if (note > 0) {
          this.tone({ freq: note, dur: boss ? 0.16 : 0.24, type: cfg.leadType, vol: cfg.leadVol, at, bus: 'music' });
        }
        if (step % 2 === 1) {
          this.noise(boss ? 0.05 : 0.04, boss ? 0.022 : 0.012, 7000, 0, at, 'music');
        }
        if (boss && step % 4 === 2) {
          this.tone({ freq: 90, to: 50, dur: 0.12, type: 'sine', vol: 0.12, at, bus: 'music' });
        }
        nextTime += stepDur;
        step++;
      }
    };
    schedule();
    this.musicTimer = window.setInterval(schedule, 120);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  // ───────── 游戏音效 ─────────

  mallet() {
    if (!this.allow('mallet', 90)) return;
    this.noise(0.18, 0.16, 700);
    this.tone({ freq: 180, to: 60, dur: 0.22, type: 'sawtooth', vol: 0.16 });
  }

  frisbee() {
    if (!this.allow('frisbee', 70)) return;
    this.noise(0.22, 0.08, 2400);
    this.tone({ freq: 620, to: 880, dur: 0.16, type: 'triangle', vol: 0.07 });
  }

  scarecrow() {
    if (!this.allow('scarecrow', 90)) return;
    this.tone({ freq: 300, dur: 0.06, type: 'square', vol: 0.08 });
    this.tone({ freq: 240, dur: 0.08, type: 'square', vol: 0.06, delay: 0.06 });
  }

  heartbeat() {
    this.tone({ freq: 70, to: 45, dur: 0.12, type: 'sine', vol: 0.28 });
    this.tone({ freq: 64, to: 40, dur: 0.12, type: 'sine', vol: 0.22, delay: 0.16 });
  }

  splash() {
    this.noise(0.12, 0.1, 1600);
    this.tone({ freq: 520, to: 300, dur: 0.1, type: 'triangle', vol: 0.07 });
  }

  dash() {
    this.noise(0.16, 0.12, 2200);
    this.tone({ freq: 380, to: 720, dur: 0.12, type: 'triangle', vol: 0.1 });
  }

  explode() {
    this.noise(0.26, 0.18, 1000);
    this.tone({ freq: 160, to: 60, dur: 0.22, type: 'sawtooth', vol: 0.14 });
  }

  pickup() {
    if (!this.allow('pickup', 45)) return;
    this.tone({ freq: 880 + Math.random() * 120, to: 1320, dur: 0.07, type: 'triangle', vol: 0.16 });
  }

  slash() {
    if (!this.allow('slash', 70)) return;
    this.noise(0.09, 0.1, 2200);
    this.tone({ freq: 320, to: 120, dur: 0.08, type: 'sawtooth', vol: 0.05 });
  }

  shoot() {
    if (!this.allow('shoot', 55)) return;
    this.tone({ freq: 560, to: 280, dur: 0.09, type: 'square', vol: 0.08 });
  }

  hit() {
    if (!this.allow('hit', 40)) return;
    this.tone({ freq: 240, to: 150, dur: 0.05, type: 'square', vol: 0.09 });
  }

  crit() {
    if (!this.allow('crit', 60)) return;
    this.tone({ freq: 1200, to: 1700, dur: 0.08, type: 'square', vol: 0.11 });
  }

  enemyDie() {
    if (!this.allow('die', 70)) return;
    this.noise(0.11, 0.09, 1400);
    this.tone({ freq: 420, to: 200, dur: 0.08, type: 'triangle', vol: 0.08 });
  }

  hurt() {
    this.tone({ freq: 190, to: 80, dur: 0.22, type: 'sawtooth', vol: 0.22 });
    this.noise(0.16, 0.12, 900);
  }

  bossDie() {
    this.noise(0.6, 0.3, 700);
    this.tone({ freq: 220, to: 60, dur: 0.5, type: 'sawtooth', vol: 0.2 });
  }

  levelUp() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this.tone({ freq: f, dur: 0.13, type: 'triangle', vol: 0.16, delay: i * 0.085 }));
  }

  waveStart() {
    this.tone({ freq: 392, dur: 0.09, type: 'square', vol: 0.1 });
    this.tone({ freq: 523, dur: 0.12, type: 'square', vol: 0.1, delay: 0.1 });
  }

  buy() {
    this.tone({ freq: 988, dur: 0.08, type: 'triangle', vol: 0.16 });
    this.tone({ freq: 1319, dur: 0.13, type: 'triangle', vol: 0.16, delay: 0.08 });
  }

  gameOver() {
    [392, 330, 262, 196].forEach((f, i) => this.tone({ freq: f, dur: 0.2, type: 'triangle', vol: 0.16, delay: i * 0.15 }));
  }

  win() {
    [523, 659, 784, 1046, 1319].forEach((f, i) =>
      this.tone({ freq: f, dur: 0.18, type: 'triangle', vol: 0.16, delay: i * 0.12 }),
    );
  }
}
