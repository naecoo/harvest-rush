#!/usr/bin/env node
/**
 * 音效与环境音资产生成器（确定性、纯 Node DSP + ffmpeg 转 MP3，无外部素材、无版权问题）。
 * - 生成 public/audio/sfx/*.mp3（每个事件 1~3 个随机变体）
 * - 生成 public/audio/ambience/*.mp3（5 区域无缝环境音循环，24s）
 * - BGM 由本地 ACE-Step 1.5（MIT）生成，见 assets/audio/bgm.json；本脚本不覆盖 BGM
 *
 * 用法: node scripts/gen-audio.mjs [--only sfx|ambience] [--keep-wav]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public', 'audio');
const TMP = join(ROOT, 'assets', 'audio', '_raw');
const SR = 44100;
const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const ONLY = onlyIdx >= 0 ? args[onlyIdx + 1] : '';
const KEEP_WAV = args.includes('--keep-wav');

mkdirSync(join(OUT, 'sfx'), { recursive: true });
mkdirSync(join(OUT, 'ambience'), { recursive: true });
mkdirSync(join(OUT, 'bgm'), { recursive: true });
mkdirSync(TMP, { recursive: true });

// ───────────────────────── 基础工具 ─────────────────────────

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buf(sec) {
  return { n: Math.round(sec * SR), l: new Float32Array(Math.round(sec * SR)), r: new Float32Array(Math.round(sec * SR)) };
}

function midi(n) {
  return 440 * Math.pow(2, (n - 69) / 12);
}

/** 带限振荡器（相位以周期计） */
function osc(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === 'sine') return Math.sin(Math.PI * 2 * p);
  if (type === 'tri') return (2 / Math.PI) * Math.asin(Math.sin(Math.PI * 2 * p));
  if (type === 'saw') {
    let s = 0;
    for (let k = 1; k <= 8; k++) s += Math.sin(Math.PI * 2 * k * p) / k;
    return (s * 2) / Math.PI;
  }
  if (type === 'square') {
    let s = 0;
    for (let k = 1; k <= 9; k += 2) s += Math.sin(Math.PI * 2 * k * p) / k;
    return (s * 4) / Math.PI;
  }
  if (type === 'warm') {
    // 柔和的三角+正弦混合
    return 0.6 * Math.sin(Math.PI * 2 * p) + 0.4 * ((2 / Math.PI) * Math.asin(Math.sin(Math.PI * 2 * p)));
  }
  return Math.sin(Math.PI * 2 * p);
}

/**
 * 添加一个音（频率可滑变）
 * opts: start, dur, f, to, type, vol, attack, decay(指数衰减速率 1/s), fm(ratio), fmAmt, fmDecay, pan
 */
function tone(b, o) {
  const start = Math.max(0, Math.round((o.start ?? 0) * SR));
  const n = Math.min(b.n - start, Math.round((o.dur ?? 0.2) * SR));
  if (n <= 0) return;
  const attack = Math.max(0.001, o.attack ?? 0.005);
  const decay = o.decay ?? 7;
  const vol = o.vol ?? 0.3;
  const type = o.type ?? 'sine';
  const f0 = o.f ?? 440;
  const f1 = o.to ?? f0;
  const pan = o.pan ?? 0.5;
  const gl = Math.cos((pan * Math.PI) / 2);
  const gr = Math.sin((pan * Math.PI) / 2);
  let ph = 0;
  let mph = 0;
  const fmRatio = o.fm ?? 0;
  const fmAmt = o.fmAmt ?? 0;
  const fmDecay = o.fmDecay ?? 6;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const x = i / Math.max(1, n - 1);
    // 指数插值滑频
    const f = f0 * Math.pow(f1 / f0, x);
    ph += f / SR;
    let s = osc(type, ph);
    if (fmRatio > 0) {
      mph += (f * fmRatio) / SR;
      const idx = fmAmt * Math.exp(-fmDecay * t);
      s = Math.sin(Math.PI * 2 * ph + idx * Math.sin(Math.PI * 2 * mph));
    }
    let env = Math.min(1, t / attack) * Math.exp(-decay * t);
    env *= Math.min(1, (n - i) / (SR * 0.01)); // 尾部防爆音
    const v = s * env * vol;
    b.l[start + i] += v * gl * 1.414;
    b.r[start + i] += v * gr * 1.414;
  }
}

/** 状态变量滤波器 + 噪声 */
function noise(b, o) {
  const start = Math.max(0, Math.round((o.start ?? 0) * SR));
  const n = Math.min(b.n - start, Math.round((o.dur ?? 0.2) * SR));
  if (n <= 0) return;
  const r = rng(o.seed ?? 1);
  const vol = o.vol ?? 0.25;
  const decay = o.decay ?? 6;
  const attack = Math.max(0.001, o.attack ?? 0.004);
  const mode = o.mode ?? 'lp';
  const f0 = o.f ?? 1200;
  const f1 = o.to ?? f0;
  const q = o.q ?? 1.2;
  const pan = o.pan ?? 0.5;
  const gl = Math.cos((pan * Math.PI) / 2) * 1.414;
  const gr = Math.sin((pan * Math.PI) / 2) * 1.414;
  let low = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const x = i / Math.max(1, n - 1);
    const fc = Math.min(SR * 0.22, Math.max(30, f0 * Math.pow(f1 / f0, x)));
    const f = 2 * Math.sin((Math.PI * fc) / SR);
    const white = r() * 2 - 1;
    low += f * band;
    const high = white - low - band / q;
    band += f * high;
    let s;
    if (mode === 'lp') s = low;
    else if (mode === 'bp') s = band;
    else s = high;
    let env = Math.min(1, t / attack) * Math.exp(-decay * t);
    env *= Math.min(1, (n - i) / (SR * 0.012));
    const v = s * env * vol;
    b.l[start + i] += v * gl;
    b.r[start + i] += v * gr;
  }
}

/** 混响（简易梳状+全通，用于环境与音乐尾音） */
function reverb(b, mix = 0.18, delayMs = 70, feedback = 0.45) {
  const d = Math.round((delayMs / 1000) * SR);
  const outL = new Float32Array(b.l);
  const outR = new Float32Array(b.r);
  const d2 = Math.round((delayMs * 1.43 / 1000) * SR);
  for (let i = 0; i < b.n; i++) {
    if (i >= d) {
      outL[i] += outL[i - d] * feedback * mix * 2;
      outR[i] += outR[i - d] * feedback * mix * 2;
    }
    if (i >= d2) {
      outL[i] += outR[i - d2] * feedback * mix * 1.3;
      outR[i] += outL[i - d2] * feedback * mix * 1.3;
    }
  }
  b.l = outL;
  b.r = outR;
}

function normalize(b, peak = 0.86) {
  let max = 0;
  for (let i = 0; i < b.n; i++) max = Math.max(max, Math.abs(b.l[i]), Math.abs(b.r[i]));
  if (max < 1e-6) return;
  const g = peak / max;
  for (let i = 0; i < b.n; i++) {
    b.l[i] = Math.tanh(b.l[i] * g * 1.08) * 0.92;
    b.r[i] = Math.tanh(b.r[i] * g * 1.08) * 0.92;
  }
}

/** 裁掉首尾静音（保留 2ms 头 / 30ms 尾） */
function trim(b, thresh = 0.004) {
  let a = 0;
  let z = b.n - 1;
  for (let i = 0; i < b.n; i++) {
    if (Math.abs(b.l[i]) > thresh || Math.abs(b.r[i]) > thresh) {
      a = Math.max(0, i - Math.round(0.002 * SR));
      break;
    }
  }
  for (let i = b.n - 1; i >= 0; i--) {
    if (Math.abs(b.l[i]) > thresh || Math.abs(b.r[i]) > thresh) {
      z = Math.min(b.n - 1, i + Math.round(0.03 * SR));
      break;
    }
  }
  return { n: z - a + 1, l: b.l.slice(a, z + 1), r: b.r.slice(a, z + 1) };
}

/** 折叠尾部到头部，生成无缝循环（长度 L，生成素材需 L+fade） */
function makeLoop(b, fadeSec = 1.6) {
  const fade = Math.round(fadeSec * SR);
  const L = b.n - fade;
  const out = { n: L, l: new Float32Array(L), r: new Float32Array(L) };
  for (let i = 0; i < L; i++) {
    if (i < fade) {
      const t = i / fade;
      const w1 = Math.sin((t * Math.PI) / 2);
      const w2 = Math.cos((t * Math.PI) / 2);
      out.l[i] = b.l[i] * w1 + b.l[L + i] * w2;
      out.r[i] = b.r[i] * w1 + b.r[L + i] * w2;
    } else {
      out.l[i] = b.l[i];
      out.r[i] = b.r[i];
    }
  }
  return out;
}

function writeWav(path, b, sr = SR) {
  const n = b.n;
  const channels = 2;
  const data = Buffer.alloc(44 + n * channels * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + n * channels * 2, 4);
  data.write('WAVE', 8);
  data.write('fmt ', 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(channels, 22);
  data.writeUInt32LE(sr, 24);
  data.writeUInt32LE(sr * channels * 2, 28);
  data.writeUInt16LE(channels * 2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(n * channels * 2, 40);
  let off = 44;
  for (let i = 0; i < n; i++) {
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(b.l[i] * 32767))), off);
    data.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(b.r[i] * 32767))), off + 2);
    off += 4;
  }
  writeFileSync(path, data);
}

function encodeMp3(wavPath, mp3Path, bitrate) {
  const ff = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
  execFileSync(ff, ['-y', '-loglevel', 'error', '-i', wavPath, '-ac', '2', '-ar', String(SR), '-codec:a', 'libmp3lame', '-b:a', bitrate, mp3Path], {
    stdio: 'inherit',
  });
}

function renderSfx(name, build, bitrate = '96k') {
  const b = build();
  normalize(b, 0.88);
  const t = trim(b);
  const wav = join(TMP, `${name}.wav`);
  const mp3 = join(OUT, 'sfx', `${name}.mp3`);
  writeWav(wav, t);
  encodeMp3(wav, mp3, bitrate);
  if (!KEEP_WAV) rmSync(wav, { force: true });
  return mp3;
}

// ───────────────────────── 音效定义 ─────────────────────────

const SFX = {
  mallet: [1, 2, 3],
  frisbee: [1, 2],
  scarecrow: [1, 2],
  heartbeat: [1],
  splash: [1, 2, 3],
  dash: [1, 2],
  explode: [1, 2],
  pickup: [1, 2, 3],
  slash: [1, 2, 3],
  shoot: [1, 2, 3],
  hit: [1, 2, 3],
  crit: [1, 2],
  enemyDie: [1, 2, 3],
  hurt: [1, 2],
  bossDie: [1],
  levelUp: [1],
  waveStart: [1],
  buy: [1],
  gameOver: [1],
  win: [1],
  uiMove: [1, 2],
  uiClick: [1, 2],
};

function buildSfx(name, v) {
  const s = v * 17 + 3;
  const rd = rng(s);
  const jit = (a = 0.06) => 1 + (rd() * 2 - 1) * a;
  switch (name) {
    case 'mallet': {
      const b = buf(0.32);
      tone(b, { f: 190 * jit(), to: 62, dur: 0.2, type: 'sine', vol: 0.75, decay: 11 });
      tone(b, { f: 380 * jit(), to: 130, dur: 0.09, type: 'tri', vol: 0.28, decay: 18 });
      noise(b, { dur: 0.07, vol: 0.34, decay: 26, mode: 'lp', f: 1300, to: 550, seed: s + 1 });
      tone(b, { start: 0.015, f: 900, to: 500, dur: 0.03, type: 'square', vol: 0.08, decay: 30 });
      return b;
    }
    case 'frisbee': {
      const b = buf(0.34);
      noise(b, { dur: 0.28, vol: 0.36, decay: 7, mode: 'bp', f: 520, to: 1500, q: 2.2, seed: s });
      tone(b, { f: 560 * jit(0.03), to: 860, dur: 0.2, type: 'tri', vol: 0.16, decay: 9 });
      noise(b, { start: 0.06, dur: 0.12, vol: 0.12, decay: 14, mode: 'hp', f: 2500, seed: s + 2 });
      return b;
    }
    case 'scarecrow': {
      const b = buf(0.26);
      tone(b, { f: 320 * jit(), dur: 0.06, type: 'square', vol: 0.3, decay: 24 });
      tone(b, { start: 0.08, f: 245 * jit(), dur: 0.09, type: 'square', vol: 0.24, decay: 20 });
      noise(b, { dur: 0.04, vol: 0.3, decay: 30, mode: 'bp', f: 1800, q: 1.5, seed: s });
      noise(b, { start: 0.08, dur: 0.05, vol: 0.2, decay: 28, mode: 'bp', f: 1300, q: 1.5, seed: s + 1 });
      return b;
    }
    case 'heartbeat': {
      const b = buf(0.46);
      tone(b, { f: 74, to: 46, dur: 0.16, type: 'sine', vol: 0.9, decay: 14 });
      noise(b, { dur: 0.1, vol: 0.16, decay: 22, mode: 'lp', f: 180, seed: s });
      tone(b, { start: 0.17, f: 66, to: 42, dur: 0.15, type: 'sine', vol: 0.72, decay: 15 });
      return b;
    }
    case 'splash': {
      const b = buf(0.4);
      noise(b, { dur: 0.22, vol: 0.42, decay: 9, mode: 'bp', f: 1500, to: 850, q: 1.3, seed: s });
      for (let i = 0; i < 4; i++) {
        tone(b, { start: 0.02 + i * 0.035 + rd() * 0.02, f: 520 + rd() * 260, to: 280, dur: 0.09, type: 'sine', vol: 0.14, decay: 18 });
      }
      noise(b, { start: 0.03, dur: 0.2, vol: 0.12, decay: 10, mode: 'hp', f: 3200, seed: s + 3 });
      return b;
    }
    case 'dash': {
      const b = buf(0.28);
      noise(b, { dur: 0.22, vol: 0.4, decay: 8, mode: 'bp', f: 700, to: 2600, q: 1.6, seed: s });
      tone(b, { f: 390 * jit(), to: 760 * jit(), dur: 0.14, type: 'tri', vol: 0.28, decay: 9 });
      return b;
    }
    case 'explode': {
      const b = buf(0.65);
      noise(b, { dur: 0.5, vol: 0.7, decay: 5, mode: 'lp', f: 2200, to: 160, q: 1.1, seed: s });
      noise(b, { dur: 0.16, vol: 0.35, decay: 14, mode: 'hp', f: 1800, seed: s + 2 });
      tone(b, { f: 150, to: 42, dur: 0.36, type: 'saw', vol: 0.42, decay: 7 });
      tone(b, { f: 78, to: 34, dur: 0.4, type: 'sine', vol: 0.5, decay: 6 });
      return b;
    }
    case 'pickup': {
      const b = buf(0.26);
      const f = 840 * jit(0.05);
      tone(b, { f, to: f * 1.5, dur: 0.1, type: 'tri', vol: 0.36, decay: 12 });
      tone(b, { start: 0.055, f: f * 1.5, to: f * 1.5, dur: 0.13, type: 'sine', vol: 0.3, decay: 15 });
      tone(b, { start: 0.055, f: f * 3, dur: 0.08, type: 'sine', vol: 0.1, decay: 25 });
      return b;
    }
    case 'slash': {
      const b = buf(0.22);
      noise(b, { dur: 0.14, vol: 0.46, decay: 13, mode: 'bp', f: 3200, to: 900, q: 1.4, seed: s });
      tone(b, { f: 330 * jit(), to: 110, dur: 0.11, type: 'saw', vol: 0.14, decay: 15 });
      return b;
    }
    case 'shoot': {
      const b = buf(0.2);
      const f = 560 * jit(0.06);
      tone(b, { f, to: f * 0.48, dur: 0.12, type: 'square', vol: 0.22, decay: 13 });
      tone(b, { f: f * 2, to: f, dur: 0.06, type: 'tri', vol: 0.12, decay: 20 });
      noise(b, { dur: 0.04, vol: 0.16, decay: 30, mode: 'bp', f: 2400, seed: s });
      return b;
    }
    case 'hit': {
      const b = buf(0.18);
      const f = 240 * jit(0.08);
      tone(b, { f, to: f * 0.58, dur: 0.07, type: 'square', vol: 0.34, decay: 18 });
      noise(b, { dur: 0.05, vol: 0.3, decay: 26, mode: 'bp', f: 1100, q: 1.2, seed: s });
      tone(b, { f: f * 0.55, dur: 0.07, type: 'sine', vol: 0.3, decay: 20 });
      return b;
    }
    case 'crit': {
      const b = buf(0.3);
      const f = 1200 * jit(0.04);
      tone(b, { f, to: f * 1.45, dur: 0.1, type: 'square', vol: 0.24, decay: 12 });
      tone(b, { start: 0.04, f: f * 2, dur: 0.16, type: 'sine', vol: 0.24, decay: 13 });
      tone(b, { start: 0.04, f: f * 1.5, dur: 0.14, type: 'tri', vol: 0.16, decay: 14 });
      noise(b, { start: 0.02, dur: 0.08, vol: 0.14, decay: 22, mode: 'hp', f: 4200, seed: s });
      return b;
    }
    case 'enemyDie': {
      const b = buf(0.32);
      noise(b, { dur: 0.16, vol: 0.3, decay: 14, mode: 'lp', f: 1500, to: 600, seed: s });
      tone(b, { f: 430 * jit(), to: 190, dur: 0.13, type: 'tri', vol: 0.26, decay: 12 });
      tone(b, { start: 0.03, f: 860, to: 380, dur: 0.1, type: 'sine', vol: 0.1, decay: 18 });
      return b;
    }
    case 'hurt': {
      const b = buf(0.42);
      tone(b, { f: 195 * jit(0.03), to: 78, dur: 0.26, type: 'saw', vol: 0.36, decay: 7 });
      noise(b, { dur: 0.2, vol: 0.28, decay: 10, mode: 'lp', f: 950, to: 420, seed: s });
      noise(b, { start: 0.02, dur: 0.1, vol: 0.15, decay: 18, mode: 'bp', f: 2200, seed: s + 1 });
      return b;
    }
    case 'bossDie': {
      const b = buf(1.5);
      noise(b, { dur: 1.1, vol: 0.62, decay: 2.8, mode: 'lp', f: 1500, to: 90, q: 1.1, seed: s });
      tone(b, { f: 225, to: 48, dur: 0.9, type: 'saw', vol: 0.32, decay: 3.2 });
      tone(b, { f: 110, to: 36, dur: 1.0, type: 'sine', vol: 0.5, decay: 3 });
      for (let i = 0; i < 4; i++) tone(b, { start: 0.1 + i * 0.17, f: 220 * Math.pow(0.8, i), to: 70, dur: 0.4, type: 'tri', vol: 0.1, decay: 6 });
      return b;
    }
    case 'levelUp': {
      const b = buf(0.95);
      const notes = [72, 76, 79, 84, 88];
      notes.forEach((m, i) => {
        tone(b, { start: i * 0.085, f: midi(m), dur: 0.3, type: 'tri', vol: 0.32, decay: 8 });
        tone(b, { start: i * 0.085, f: midi(m) * 2, dur: 0.18, type: 'sine', vol: 0.12, decay: 10 });
      });
      tone(b, { start: 0.42, f: midi(84), dur: 0.45, type: 'sine', vol: 0.2, decay: 5 });
      tone(b, { start: 0.42, f: midi(88), dur: 0.4, type: 'sine', vol: 0.12, decay: 6 });
      reverb(b, 0.25, 85, 0.4);
      return b;
    }
    case 'waveStart': {
      const b = buf(0.55);
      tone(b, { f: midi(67), dur: 0.12, type: 'square', vol: 0.2, decay: 12 });
      tone(b, { start: 0.12, f: midi(72), dur: 0.2, type: 'square', vol: 0.2, decay: 9 });
      tone(b, { start: 0.12, f: midi(60), dur: 0.24, type: 'tri', vol: 0.22, decay: 8 });
      tone(b, { start: 0.2, f: midi(84), dur: 0.25, type: 'sine', vol: 0.12, decay: 9 });
      return b;
    }
    case 'buy': {
      const b = buf(0.5);
      tone(b, { f: 988, dur: 0.1, type: 'tri', vol: 0.34, decay: 11 });
      tone(b, { start: 0.08, f: 1319, dur: 0.2, type: 'tri', vol: 0.34, decay: 9 });
      tone(b, { start: 0.08, f: 2637, dur: 0.16, type: 'sine', vol: 0.14, decay: 14 });
      reverb(b, 0.2, 70, 0.35);
      return b;
    }
    case 'gameOver': {
      const b = buf(1.5);
      const seq = [67, 62, 59, 52];
      seq.forEach((m, i) => {
        tone(b, { start: i * 0.2, f: midi(m), dur: 0.36, type: 'tri', vol: 0.3, decay: 6 });
        tone(b, { start: i * 0.2, f: midi(m - 12), dur: 0.4, type: 'sine', vol: 0.2, decay: 5 });
      });
      reverb(b, 0.24, 90, 0.4);
      return b;
    }
    case 'win': {
      const b = buf(1.9);
      const seq = [72, 76, 79, 84, 88];
      seq.forEach((m, i) => {
        tone(b, { start: i * 0.12, f: midi(m), dur: 0.4, type: 'tri', vol: 0.28, decay: 6 });
        tone(b, { start: i * 0.12, f: midi(m) * 2, dur: 0.25, type: 'sine', vol: 0.12, decay: 8 });
      });
      tone(b, { start: 0.6, f: midi(84), dur: 0.9, type: 'sine', vol: 0.28, decay: 3 });
      tone(b, { start: 0.6, f: midi(88), dur: 0.9, type: 'sine', vol: 0.22, decay: 3 });
      tone(b, { start: 0.6, f: midi(79), dur: 0.9, type: 'tri', vol: 0.16, decay: 3 });
      reverb(b, 0.28, 95, 0.42);
      return b;
    }
    case 'uiMove': {
      const b = buf(0.09);
      const f = 920 * jit(0.04);
      tone(b, { f, to: f * 1.16, dur: 0.045, type: 'triangle', vol: 0.2, decay: 34 });
      tone(b, { f: f * 2, dur: 0.025, type: 'sine', vol: 0.07, decay: 45 });
      noise(b, { dur: 0.018, vol: 0.05, decay: 60, mode: 'hp', f: 3600, seed: s + 3 });
      return b;
    }
    case 'uiClick': {
      const b = buf(0.14);
      const f = 640 * jit(0.03);
      tone(b, { f, to: f * 1.28, dur: 0.06, type: 'triangle', vol: 0.26, decay: 25 });
      tone(b, { start: 0.01, f: f * 2.1, to: f * 2.5, dur: 0.04, type: 'sine', vol: 0.11, decay: 38 });
      noise(b, { dur: 0.022, vol: 0.08, decay: 52, mode: 'bp', f: 1900, q: 1.4, seed: s + 4 });
      return b;
    }
    default:
      throw new Error('unknown sfx ' + name);
  }
}

// ───────────────────────── 环境音循环（24s） ─────────────────────────

const AMBIENCE_LEN = 24;
const FADE = 2.0;

function wind(b, { seed, vol = 0.18, f0 = 380, f1 = 700, q = 0.8, lfo = 0.11 }) {
  // 双层滤波噪声模拟风
  noise(b, { dur: b.n / SR, vol: vol * 0.9, decay: 0, attack: 1, mode: 'lp', f: f0, to: f1, q, seed });
  // 缓慢阵风：在噪声上乘周期包络（单独噪声再乘不可行，改为叠加低频带通阵风）
  const r = rng(seed + 99);
  const start = 0;
  const len = b.n;
  const w = new Float32Array(len);
  let low = 0;
  let band = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const fc = f0 * 1.3 + Math.sin(2 * Math.PI * lfo * t + seed) * 140;
    const f = 2 * Math.sin((Math.PI * Math.min(SR * 0.2, fc)) / SR);
    low += f * band;
    const high = (r() * 2 - 1) - low - band / q;
    band += f * high;
    const gust = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * lfo * t + seed * 0.7), 2);
    w[i] = low * gust * vol * 0.35;
  }
  for (let i = 0; i < len; i++) {
    b.l[start + i] += w[i];
    b.r[start + i] += w[(i + 211) % len] * 0.92;
  }
}

function chirp(b, at, f, dur, vol, pan, seed) {
  const r = rng(seed);
  const notes = 2 + Math.floor(r() * 2);
  for (let k = 0; k < notes; k++) {
    const st = at + k * (0.09 + r() * 0.05);
    tone(b, { start: st, f: f * (0.9 + r() * 0.2), to: f * (1.25 + r() * 0.25), dur, type: 'sine', vol, decay: 24, pan });
    tone(b, { start: st, f: f * 2, to: f * 2.4, dur: dur * 0.8, type: 'sine', vol: vol * 0.28, decay: 28, pan });
  }
}

function cricket(b, seed, freq, rate, vol, pan) {
  const r = rng(seed);
  const groups = 10;
  for (let g = 0; g < groups; g++) {
    const at = (g / groups) * (b.n / SR) + r() * 0.6;
    const dur = 0.32 + r() * 0.25;
    const pulse = Math.round(rate * dur);
    for (let p = 0; p < pulse; p += 2) {
      tone(b, { start: at + p / rate, f: freq * (0.97 + r() * 0.06), dur: 1 / rate, type: 'sine', vol, decay: 30, pan });
    }
  }
}

function stream(b, seed, vol) {
  const r = rng(seed);
  const len = b.n;
  const w = new Float32Array(len);
  let low = 0;
  let band = 0;
  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const fc = 1050 + Math.sin(2 * Math.PI * 0.08 * t) * 260;
    const f = 2 * Math.sin((Math.PI * fc) / SR);
    low += f * band;
    const high = (r() * 2 - 1) - low - band / 1.6;
    band += f * high;
    const babble = 0.7 + 0.3 * Math.sin(2 * Math.PI * 0.7 * t + Math.sin(2 * Math.PI * 0.13 * t) * 2);
    w[i] = low * babble * vol;
  }
  for (let i = 0; i < len; i++) {
    b.l[i] += w[i] * 1.1;
    b.r[i] += w[(i + 173) % len] * 1.0;
  }
}

function shimmer(b, seed, vol) {
  // 神秘高音闪烁（月/冬）
  const r = rng(seed);
  for (let k = 0; k < 14; k++) {
    const at = r() * (b.n / SR - 1);
    const m = [76, 79, 81, 84, 88, 91][Math.floor(r() * 6)];
    tone(b, { start: at, f: midi(m), dur: 1.4, type: 'sine', vol: vol * (0.5 + r() * 0.5), decay: 2.4, pan: 0.2 + r() * 0.6, fm: 2, fmAmt: 0.6 });
  }
}

const AMBIENCE = {
  spring() {
    const b = buf(AMBIENCE_LEN + FADE);
    wind(b, { seed: 11, vol: 0.2, f0: 380, f1: 700, q: 0.7, lfo: 0.1 });
    const r = rng(2024);
    for (let k = 0; k < 26; k++) chirp(b, r() * (AMBIENCE_LEN + FADE - 1), 1900 + r() * 1600, 0.07 + r() * 0.05, 0.09 + r() * 0.06, 0.15 + r() * 0.7, 500 + k);
    noise(b, { dur: b.n / SR, vol: 0.045, decay: 0, attack: 1, mode: 'hp', f: 2600, seed: 31 });
    return b;
  },
  summer() {
    const b = buf(AMBIENCE_LEN + FADE);
    wind(b, { seed: 21, vol: 0.17, f0: 430, f1: 760, q: 0.75, lfo: 0.09 });
    stream(b, 41, 0.11);
    cricket(b, 61, 4300, 26, 0.07, 0.22);
    cricket(b, 62, 5100, 22, 0.055, 0.78);
    const r = rng(777);
    for (let k = 0; k < 8; k++) chirp(b, r() * 22, 2200 + r() * 900, 0.06, 0.06, 0.2 + r() * 0.6, 700 + k);
    return b;
  },
  autumn() {
    const b = buf(AMBIENCE_LEN + FADE);
    wind(b, { seed: 31, vol: 0.3, f0: 300, f1: 620, q: 0.9, lfo: 0.13 });
    wind(b, { seed: 35, vol: 0.15, f0: 620, f1: 1000, q: 1.1, lfo: 0.07 });
    const r = rng(909);
    // 落叶沙沙
    for (let k = 0; k < 12; k++) {
      noise(b, { start: r() * 23.5, dur: 0.5 + r() * 0.5, vol: 0.08 + r() * 0.05, decay: 2.2, attack: 0.15, mode: 'hp', f: 3000, to: 1800, seed: 300 + k, pan: r() });
    }
    for (let k = 0; k < 4; k++) chirp(b, 2 + r() * 20, 1600 + r() * 500, 0.08, 0.045, r(), 800 + k);
    return b;
  },
  winter() {
    const b = buf(AMBIENCE_LEN + FADE);
    wind(b, { seed: 41, vol: 0.32, f0: 220, f1: 430, q: 1.0, lfo: 0.08 });
    wind(b, { seed: 45, vol: 0.14, f0: 600, f1: 900, q: 1.4, lfo: 0.12 });
    shimmer(b, 454, 0.045);
    // 远处风铃
    const r = rng(313);
    for (let k = 0; k < 6; k++) tone(b, { start: r() * 23, f: midi([84, 88, 91, 96][Math.floor(r() * 4)]), dur: 1.6, type: 'sine', vol: 0.055, decay: 2, pan: 0.2 + r() * 0.6 });
    return b;
  },
  moon() {
    const b = buf(AMBIENCE_LEN + FADE);
    wind(b, { seed: 51, vol: 0.16, f0: 280, f1: 520, q: 1.1, lfo: 0.07 });
    // 温柔合成器铺底
    const pad = [45, 52, 57, 64];
    for (const m of pad) {
      tone(b, { dur: b.n / SR, f: midi(m), type: 'warm', vol: 0.03, decay: 0, attack: 2.5 });
      tone(b, { dur: b.n / SR, f: midi(m) * 1.003, type: 'sine', vol: 0.022, decay: 0, attack: 3, pan: 0.3 });
    }
    shimmer(b, 525, 0.07);
    cricket(b, 73, 3900, 18, 0.04, 0.3);
    return b;
  },
};

// ───────────────────────── 主流程 ─────────────────────────

let count = 0;
if (ONLY !== 'ambience') {
  for (const [name, variants] of Object.entries(SFX)) {
    for (const v of variants) {
      renderSfx(`${name}_${v}`, () => buildSfx(name, v), '96k');
      count++;
    }
  }
  console.log(`sfx: ${count} files`);
}

if (ONLY !== 'sfx') {
  let amb = 0;
  for (const [name, build] of Object.entries(AMBIENCE)) {
    const b = build();
    const loop = makeLoop(b, FADE);
    normalize(loop, 0.8);
    const wav = join(TMP, `ambience_${name}.wav`);
    const mp3 = join(OUT, 'ambience', `${name}.mp3`);
    writeWav(wav, loop);
    encodeMp3(wav, mp3, '80k');
    if (!KEEP_WAV) rmSync(wav, { force: true });
    amb++;
    console.log(`ambience ${name}: ${(loop.n / SR).toFixed(1)}s`);
  }
}

// 清单（供后端与校验脚本读取）
const manifest = {
  generator: 'scripts/gen-audio.mjs',
  license: 'CC0-1.0 (self-generated)',
  bgm: ['menu', 'field', 'summer', 'autumn', 'winter', 'moon', 'boss'],
  ambience: Object.keys(AMBIENCE),
  sfx: SFX,
};
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
try {
  if (!KEEP_WAV && existsSync(TMP)) rmSync(TMP, { recursive: true, force: true });
} catch {
  /* ignore */
}
console.log('audio assets generated: sfx + ambience');
