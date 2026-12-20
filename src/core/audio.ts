/**
 * 纯 WebAudio 程序化音效（无外部音频资源）。
 * 首次用户手势后解锁 AudioContext。
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastAt: Record<string, number> = {};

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
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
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
  }) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type ?? 'square';
    osc.frequency.setValueAtTime(Math.max(1, o.freq), t0);
    if (o.to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + o.dur);
    const v = o.vol ?? 0.2;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(v, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.03);
  }

  private noise(dur: number, vol: number, lowpass = 2000, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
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
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  // ───────── 游戏音效 ─────────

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
