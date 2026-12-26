/**
 * Web 端音频后端：加载 public/audio 下的文件素材（BGM / 环境音 / 音效），
 * 基于 WebAudio 做 BGM 交叉淡入淡出、区域环境音叠加、三路独立音量、暂停压低、
 * 音效多声道限流与随机变体/音高；文件尚未加载或失败时回退到程序化合成。
 */
import {
  clampVolume,
  volumeGain,
  type AmbienceId,
  type GameAudio,
  type Mood,
  SFX_VARIANTS,
  type SfxName,
  type VolumeChannel,
} from '../core/audio';
import { synthSfx } from '../core/audioSynth';

/** 同一音效节流间隔 ms（0 不节流） */
const SFX_THROTTLE: Record<SfxName, number> = {
  mallet: 90,
  frisbee: 70,
  scarecrow: 90,
  heartbeat: 0,
  splash: 60,
  dash: 70,
  explode: 80,
  pickup: 45,
  slash: 70,
  shoot: 55,
  hit: 40,
  crit: 60,
  enemyDie: 70,
  hurt: 90,
  bossDie: 0,
  levelUp: 0,
  waveStart: 0,
  buy: 0,
  gameOver: 0,
  win: 0,
};

const MAX_VOICES = 24;

interface ManagedLoop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

export class WebAudioBackend implements GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private musicDuck: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private levels: Record<VolumeChannel, number> = { master: 2, music: 2, sfx: 2 };
  private unlocked = false;
  private paused = false;
  private decodeCache = new Map<string, Promise<AudioBuffer | null>>();
  private decoded = new Map<string, AudioBuffer>();
  private failed = new Set<string>();
  private lastAt: Partial<Record<SfxName, number>> = {};
  private activeVoices = 0;
  private preloaded = false;

  private wantedMood: Mood | null = null;
  private currentMood: Mood | null = null;
  private loadingMood: Mood | null = null;
  private bgm: ManagedLoop | null = null;
  private bgmToken = 0;

  private wantedAmbience: AmbienceId | null = null;
  private currentAmbience: AmbienceId | null = null;
  private loadingAmbience: AmbienceId | null = null;
  private amb: ManagedLoop | null = null;
  private ambToken = 0;

  // ───────── 上下文与总线 ─────────

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
      } catch {
        return null;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = volumeGain(this.levels.master);
      this.master.connect(ctx.destination);
      this.musicDuck = ctx.createGain();
      this.musicDuck.gain.value = this.paused ? 0.4 : 1;
      this.musicDuck.connect(this.master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = volumeGain(this.levels.music);
      this.musicBus.connect(this.musicDuck);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = volumeGain(this.levels.sfx);
      this.sfxBus.connect(this.master);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  setVolume(channel: VolumeChannel, level: number): void {
    this.levels[channel] = clampVolume(level);
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (channel === 'master' && this.master) this.master.gain.setTargetAtTime(volumeGain(this.levels.master), now, 0.03);
    if (channel === 'music' && this.musicBus) this.musicBus.gain.setTargetAtTime(volumeGain(this.levels.music), now, 0.03);
    if (channel === 'sfx' && this.sfxBus) this.sfxBus.gain.setTargetAtTime(volumeGain(this.levels.sfx), now, 0.03);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    const ctx = this.ctx;
    if (ctx && this.musicDuck) this.musicDuck.gain.setTargetAtTime(paused ? 0.4 : 1, ctx.currentTime, 0.12);
  }

  unlock(): void {
    const ctx = this.ensure();
    if (!ctx || this.unlocked) return;
    this.unlocked = true;
    this.preloadSfx();
    if (this.wantedMood) void this.switchBgm(this.wantedMood);
    if (this.wantedAmbience) void this.switchAmbience(this.wantedAmbience);
  }

  // ───────── 素材加载 ─────────

  private audioUrl(rel: string): string {
    return new URL(`audio/${rel}`, document.baseURI).href;
  }

  private loadBuffer(rel: string): Promise<AudioBuffer | null> {
    const cached = this.decodeCache.get(rel);
    if (cached) return cached;
    const p = (async (): Promise<AudioBuffer | null> => {
      const ctx = this.ensure();
      if (!ctx) return null;
      try {
        const res = await fetch(this.audioUrl(rel));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const raw = await res.arrayBuffer();
        const buf = await new Promise<AudioBuffer>((resolve, reject) => {
          let done = false;
          const ok = (b: AudioBuffer) => {
            if (!done) {
              done = true;
              resolve(b);
            }
          };
          const bad = (e: unknown) => {
            if (!done) {
              done = true;
              reject(e);
            }
          };
          try {
            const maybe = ctx.decodeAudioData(raw, ok, bad) as unknown as Promise<AudioBuffer> | undefined;
            if (maybe && typeof maybe.then === 'function') maybe.then(ok, bad);
          } catch (e) {
            bad(e);
          }
        });
        this.decoded.set(rel, buf);
        return buf;
      } catch {
        this.failed.add(rel);
        return null;
      }
    })();
    this.decodeCache.set(rel, p);
    return p;
  }

  private preloadSfx(): void {
    if (this.preloaded) return;
    this.preloaded = true;
    for (const name of Object.keys(SFX_VARIANTS) as SfxName[]) {
      for (let v = 1; v <= SFX_VARIANTS[name]; v++) void this.loadBuffer(`sfx/${name}_${v}.mp3`);
    }
  }

  // ───────── BGM ─────────

  startMusic(mood: Mood = 'field'): void {
    if (this.wantedMood === mood && (this.currentMood === mood || this.loadingMood === mood)) return;
    this.wantedMood = mood;
    if (!this.unlocked) return;
    void this.switchBgm(mood);
  }

  stopMusic(): void {
    this.wantedMood = null;
    this.wantedAmbience = null;
    this.currentMood = null;
    this.currentAmbience = null;
    this.loadingMood = null;
    this.loadingAmbience = null;
    this.bgmToken++;
    this.ambToken++;
    const ctx = this.ctx;
    if (ctx) {
      if (this.bgm) this.fadeOutAndStop(ctx, this.bgm, 0.45);
      if (this.amb) this.fadeOutAndStop(ctx, this.amb, 0.45);
    }
    this.bgm = null;
    this.amb = null;
  }

  private fadeOutAndStop(ctx: AudioContext, loop: ManagedLoop, dur: number): void {
    try {
      const now = ctx.currentTime;
      const g = loop.gain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.exponentialRampToValueAtTime(0.0001, now + dur);
      loop.source.stop(now + dur + 0.05);
    } catch {
      /* already stopped */
    }
  }

  private async switchBgm(mood: Mood): Promise<void> {
    const ctx = this.ensure();
    if (!ctx || !this.musicBus) return;
    const token = ++this.bgmToken;
    this.loadingMood = mood;
    this.currentMood = null;
    if (this.bgm) {
      this.fadeOutAndStop(ctx, this.bgm, 0.5);
      this.bgm = null;
    }
    const buf = await this.loadBuffer(`bgm/${mood}.mp3`);
    if (token !== this.bgmToken || this.wantedMood !== mood || !this.ctx || !this.musicBus) {
      if (this.loadingMood === mood) this.loadingMood = null;
      return;
    }
    this.loadingMood = null;
    if (!buf) return;
    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(1, now + 0.7);
    source.connect(gain).connect(this.musicBus);
    source.start(now);
    this.bgm = { source, gain };
    this.currentMood = mood;
  }

  // ───────── 环境音 ─────────

  setAmbience(region: AmbienceId | null): void {
    if (this.wantedAmbience === region && (this.currentAmbience === region || this.loadingAmbience === region)) return;
    this.wantedAmbience = region;
    if (!this.unlocked) return;
    void this.switchAmbience(region);
  }

  private async switchAmbience(region: AmbienceId | null): Promise<void> {
    const ctx = this.ensure();
    if (!ctx || !this.musicBus) return;
    const token = ++this.ambToken;
    this.loadingAmbience = region;
    this.currentAmbience = null;
    if (this.amb) {
      this.fadeOutAndStop(ctx, this.amb, 0.6);
      this.amb = null;
    }
    if (!region) {
      this.loadingAmbience = null;
      return;
    }
    const buf = await this.loadBuffer(`ambience/${region}.mp3`);
    if (token !== this.ambToken || this.wantedAmbience !== region || !this.ctx || !this.musicBus) {
      if (this.loadingAmbience === region) this.loadingAmbience = null;
      return;
    }
    this.loadingAmbience = null;
    if (!buf) return;
    const source = ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    // 环境音作为 BGM 下的轻柔铺底
    gain.gain.exponentialRampToValueAtTime(0.5, now + 0.9);
    source.connect(gain).connect(this.musicBus);
    source.start(now);
    this.amb = { source, gain };
    this.currentAmbience = region;
  }

  // ───────── 音效 ─────────

  private play(name: SfxName): void {
    const throttle = SFX_THROTTLE[name] ?? 0;
    if (throttle > 0) {
      const now = performance.now();
      if (now - (this.lastAt[name] ?? 0) < throttle) return;
      this.lastAt[name] = now;
    }
    const ctx = this.ensure();
    if (!ctx || !this.sfxBus) return;
    if (!this.unlocked) {
      this.unlocked = true;
      this.preloadSfx();
      if (this.wantedMood) void this.switchBgm(this.wantedMood);
      if (this.wantedAmbience) void this.switchAmbience(this.wantedAmbience);
    }
    const variants = SFX_VARIANTS[name] ?? 1;
    const key = `sfx/${name}_${1 + Math.floor(Math.random() * variants)}.mp3`;
    const buf = this.decoded.get(key);
    if (buf) {
      this.playBuffer(ctx, buf);
      return;
    }
    if (!this.failed.has(key)) void this.loadBuffer(key);
    // 文件尚未就绪/解码失败：程序化合成兜底
    synthSfx(name, ctx, this.sfxBus);
  }

  private playBuffer(ctx: AudioContext, buf: AudioBuffer): void {
    if (!this.sfxBus || this.activeVoices >= MAX_VOICES) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;
    src.connect(this.sfxBus);
    this.activeVoices++;
    src.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        src.disconnect();
      } catch {
        /* ignore */
      }
    };
    src.start();
  }

  mallet(): void { this.play('mallet'); }
  frisbee(): void { this.play('frisbee'); }
  scarecrow(): void { this.play('scarecrow'); }
  heartbeat(): void { this.play('heartbeat'); }
  splash(): void { this.play('splash'); }
  dash(): void { this.play('dash'); }
  explode(): void { this.play('explode'); }
  pickup(): void { this.play('pickup'); }
  slash(): void { this.play('slash'); }
  shoot(): void { this.play('shoot'); }
  hit(): void { this.play('hit'); }
  crit(): void { this.play('crit'); }
  enemyDie(): void { this.play('enemyDie'); }
  hurt(): void { this.play('hurt'); }
  bossDie(): void { this.play('bossDie'); }
  levelUp(): void { this.play('levelUp'); }
  waveStart(): void { this.play('waveStart'); }
  buy(): void { this.play('buy'); }
  gameOver(): void { this.play('gameOver'); }
  win(): void { this.play('win'); }
}

let backend: GameAudio | null = null;

/**
 * 平台音频后端工厂：Web 端返回文件 + WebAudio 实现。
 * 接入小游戏（wx/tt）时可在此检测环境并返回基于平台 API 的 GameAudio 实现。
 */
export function createAudioBackend(): GameAudio {
  if (!backend) backend = new WebAudioBackend();
  return backend;
}
