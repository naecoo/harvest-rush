#!/usr/bin/env node
/**
 * BGM 后期处理：把 assets/audio/raw/<id>.mp3（ACE-Step 原始输出）做成无缝循环 + 响度归一 + 112kbps MP3。
 * - 以 BPM 对齐的小节长度作为循环长度，末尾 3s 等功率交叉折叠进开头
 * - ffmpeg loudnorm 到 -16 LUFS
 * 用法: node scripts/post-audio.mjs [--only menu,field] [--fade 3]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SR = 44100;
const FF = existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';
const cfg = JSON.parse(readFileSync(join(ROOT, 'assets/audio/bgm.json'), 'utf8'));
const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const ONLY = onlyIdx >= 0 ? args[onlyIdx + 1].split(',') : null;
const fadeIdx = args.indexOf('--fade');
const FADE = fadeIdx >= 0 ? Number(args[fadeIdx + 1]) : 3;

const RAW = join(ROOT, 'assets/audio/raw');
const OUT = join(ROOT, 'public/audio/bgm');
const TMP = join(ROOT, 'assets/audio/_tmp');
mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

function decode(path) {
  const buf = execFileSync(FF, ['-v', 'error', '-i', path, '-ac', '2', '-ar', String(SR), '-f', 'f32le', 'pipe:1'], {
    maxBuffer: 1 << 30,
  });
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  return new Float32Array(ab);
}

function writeWav(path, samples) {
  const frames = Math.floor(samples.length / 2);
  const data = Buffer.alloc(44 + frames * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + frames * 4, 4);
  data.write('WAVE', 8);
  data.write('fmt ', 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(frames * 4, 40);
  let off = 44;
  for (let i = 0; i < frames * 2; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(v * 32767), off);
    off += 2;
  }
  writeFileSync(path, data);
}

for (const tr of cfg.tracks) {
  if (ONLY && !ONLY.includes(tr.id)) continue;
  const rawPath = join(RAW, `${tr.id}.mp3`);
  if (!existsSync(rawPath)) {
    console.warn(`[skip] ${tr.id}: raw not found`);
    continue;
  }
  const pcm = decode(rawPath);
  const frames = Math.floor(pcm.length / 2);
  // 仅在开头确有明显静音（>20ms）时裁掉，保留生成音频的拍点相位
  let start = 0;
  for (let i = 0; i < Math.min(frames, SR * 2); i++) {
    if (Math.abs(pcm[i * 2]) > 0.004 || Math.abs(pcm[i * 2 + 1]) > 0.004) {
      if (i > Math.round(SR * 0.02)) start = Math.max(0, i - Math.round(SR * 0.02));
      break;
    }
  }
  const barSec = (60 / tr.bpm) * 4;
  const availSec = (frames - start) / SR - FADE;
  let bars = Math.floor(availSec / barSec);
  if (bars >= 8) bars = Math.floor(bars / 4) * 4; // 对齐 4 小节乐句
  if (bars < 4) bars = Math.max(4, Math.floor(availSec / barSec));
  const loopFrames = Math.round(bars * barSec * SR);
  const fadeFrames = Math.min(Math.round(FADE * SR), loopFrames);
  if (loopFrames + fadeFrames > frames - start) {
    console.warn(`[warn] ${tr.id}: source too short for ${bars} bars, skipping`);
    continue;
  }
  const out = new Float32Array(loopFrames * 2);
  const s0 = start;
  for (let i = 0; i < loopFrames; i++) {
    for (let ch = 0; ch < 2; ch++) {
      if (i < fadeFrames) {
        const t = i / fadeFrames;
        const w1 = Math.sin((t * Math.PI) / 2);
        const w2 = Math.cos((t * Math.PI) / 2);
        out[i * 2 + ch] = pcm[(s0 + i) * 2 + ch] * w1 + pcm[(s0 + loopFrames + i) * 2 + ch] * w2;
      } else {
        out[i * 2 + ch] = pcm[(s0 + i) * 2 + ch];
      }
    }
  }
  const wav = join(TMP, `${tr.id}.wav`);
  writeWav(wav, out);
  const mp3 = join(OUT, `${tr.id}.mp3`);
  execFileSync(
    FF,
    ['-y', '-loglevel', 'error', '-i', wav, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-codec:a', 'libmp3lame', '-b:a', '112k', mp3],
    { stdio: 'inherit' },
  );
  rmSync(wav, { force: true });
  console.log(`${tr.id}: source ${(frames / SR).toFixed(1)}s -> loop ${bars} bars = ${(loopFrames / SR).toFixed(2)}s, fade ${FADE}s`);
}
try {
  rmSync(TMP, { recursive: true, force: true });
} catch {
  /* ignore */
}
