/**
 * 运行时 WebAudio 程序化合成兜底：当音频文件尚未加载/加载失败时使用，
 * 也保证弱网或离线场景下仍有音效。
 */
import type { SfxName } from './audio';

type Ctx = AudioContext;

function tone(
  ctx: Ctx,
  dest: AudioNode,
  o: { freq: number; to?: number; dur: number; type?: OscillatorType; vol?: number; delay?: number; at?: number },
): void {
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
  osc.connect(gain).connect(dest);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.03);
}

function noise(ctx: Ctx, dest: AudioNode, dur: number, vol: number, lowpass = 2000, delay = 0): void {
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
  src.connect(filter).connect(gain).connect(dest);
  src.start(t0);
}

export function synthSfx(name: SfxName, ctx: Ctx, dest: AudioNode): void {
  const t = (o: Parameters<typeof tone>[2]) => tone(ctx, dest, o);
  const n = (dur: number, vol: number, lp = 2000, delay = 0) => noise(ctx, dest, dur, vol, lp, delay);
  switch (name) {
    case 'mallet':
      n(0.18, 0.16, 700);
      t({ freq: 180, to: 60, dur: 0.22, type: 'sawtooth', vol: 0.16 });
      break;
    case 'frisbee':
      n(0.22, 0.08, 2400);
      t({ freq: 620, to: 880, dur: 0.16, type: 'triangle', vol: 0.07 });
      break;
    case 'scarecrow':
      t({ freq: 300, dur: 0.06, type: 'square', vol: 0.08 });
      t({ freq: 240, dur: 0.08, type: 'square', vol: 0.06, delay: 0.06 });
      break;
    case 'heartbeat':
      t({ freq: 70, to: 45, dur: 0.12, type: 'sine', vol: 0.28 });
      t({ freq: 64, to: 40, dur: 0.12, type: 'sine', vol: 0.22, delay: 0.16 });
      break;
    case 'splash':
      n(0.12, 0.1, 1600);
      t({ freq: 520, to: 300, dur: 0.1, type: 'triangle', vol: 0.07 });
      break;
    case 'dash':
      n(0.16, 0.12, 2200);
      t({ freq: 380, to: 720, dur: 0.12, type: 'triangle', vol: 0.1 });
      break;
    case 'explode':
      n(0.26, 0.18, 1000);
      t({ freq: 160, to: 60, dur: 0.22, type: 'sawtooth', vol: 0.14 });
      break;
    case 'pickup':
      t({ freq: 880 + Math.random() * 120, to: 1320, dur: 0.07, type: 'triangle', vol: 0.16 });
      break;
    case 'slash':
      n(0.09, 0.1, 2200);
      t({ freq: 320, to: 120, dur: 0.08, type: 'sawtooth', vol: 0.05 });
      break;
    case 'shoot':
      t({ freq: 560, to: 280, dur: 0.09, type: 'square', vol: 0.08 });
      break;
    case 'hit':
      t({ freq: 240, to: 150, dur: 0.05, type: 'square', vol: 0.09 });
      break;
    case 'crit':
      t({ freq: 1200, to: 1700, dur: 0.08, type: 'square', vol: 0.11 });
      break;
    case 'enemyDie':
      n(0.11, 0.09, 1400);
      t({ freq: 420, to: 200, dur: 0.08, type: 'triangle', vol: 0.08 });
      break;
    case 'hurt':
      t({ freq: 190, to: 80, dur: 0.22, type: 'sawtooth', vol: 0.22 });
      n(0.16, 0.12, 900);
      break;
    case 'bossDie':
      n(0.6, 0.3, 700);
      t({ freq: 220, to: 60, dur: 0.5, type: 'sawtooth', vol: 0.2 });
      break;
    case 'levelUp':
      [523, 659, 784, 1046].forEach((f, i) => t({ freq: f, dur: 0.13, type: 'triangle', vol: 0.16, delay: i * 0.085 }));
      break;
    case 'waveStart':
      t({ freq: 392, dur: 0.09, type: 'square', vol: 0.1 });
      t({ freq: 523, dur: 0.12, type: 'square', vol: 0.1, delay: 0.1 });
      break;
    case 'buy':
      t({ freq: 988, dur: 0.08, type: 'triangle', vol: 0.16 });
      t({ freq: 1319, dur: 0.13, type: 'triangle', vol: 0.16, delay: 0.08 });
      break;
    case 'gameOver':
      [392, 330, 262, 196].forEach((f, i) => t({ freq: f, dur: 0.2, type: 'triangle', vol: 0.16, delay: i * 0.15 }));
      break;
    case 'win':
      [523, 659, 784, 1046, 1319].forEach((f, i) =>
        t({ freq: f, dur: 0.18, type: 'triangle', vol: 0.16, delay: i * 0.12 }),
      );
      break;
    case 'uiMove':
      t({ freq: 940, to: 1080, dur: 0.04, type: 'triangle', vol: 0.09 });
      break;
    case 'uiClick':
      t({ freq: 660, to: 840, dur: 0.055, type: 'triangle', vol: 0.13 });
      break;
  }
}
