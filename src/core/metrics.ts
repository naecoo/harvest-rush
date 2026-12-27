/** 轻量性能采样（平均 FPS / 最差帧），用于本地遥测与低端设备诊断 */
export class PerfSampler {
  frames = 0;
  elapsed = 0;
  worstMs = 0;

  push(dt: number) {
    if (!(dt > 0)) return;
    this.frames++;
    this.elapsed += dt;
    if (dt * 1000 > this.worstMs) this.worstMs = dt * 1000;
  }

  summary(): { frames: number; avgFps: number; worstMs: number } {
    return {
      frames: this.frames,
      avgFps: this.elapsed > 0 ? Number((this.frames / this.elapsed).toFixed(1)) : 0,
      worstMs: Number(this.worstMs.toFixed(1)),
    };
  }

  reset() {
    this.frames = 0;
    this.elapsed = 0;
    this.worstMs = 0;
  }
}

export const PERF_KEY = 'hr-perf-last';


export const PERF_HISTORY_KEY = 'hr-perf-history';

export interface PerfEntry {
  t: number;
  fps: number;
  worstMs: number;
}

export interface PerfHistory {
  samples: PerfEntry[];
  avgFps: number;
  worstMs: number;
  lowFps: number;
}

/**
 * 本地性能聚合历史（最近 max 个 5s 窗口）：
 * 只存本地存储，不上传；用于排查卡顿发生的时间点与平均 FPS。
 */
export function appendPerfHistory(
  raw: string | null,
  sample: { avgFps: number; worstMs: number },
  t = Date.now(),
  max = 30,
): PerfHistory {
  let samples: PerfEntry[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { samples?: unknown };
      if (Array.isArray(parsed?.samples)) {
        samples = parsed.samples
          .filter(
            (x): x is PerfEntry =>
              !!x && typeof x === 'object' && Number.isFinite((x as PerfEntry).fps) && Number.isFinite((x as PerfEntry).t),
          )
          .map((x) => ({
            t: Math.round(x.t),
            fps: Number(Number(x.fps).toFixed(1)),
            worstMs: Number(Number(x.worstMs || 0).toFixed(1)),
          }));
      }
    } catch {
      samples = [];
    }
  }
  samples.push({
    t: Math.round(t),
    fps: Number(Math.max(0, Number(sample.avgFps) || 0).toFixed(1)),
    worstMs: Number(Math.max(0, Number(sample.worstMs) || 0).toFixed(1)),
  });
  if (samples.length > max) samples = samples.slice(-max);
  const avgFps = Number((samples.reduce((a, x) => a + x.fps, 0) / Math.max(1, samples.length)).toFixed(1));
  const worstMs = Number(Math.max(...samples.map((x) => x.worstMs)).toFixed(1));
  const lowFps = samples.filter((x) => x.fps < 45).length;
  return { samples, avgFps, worstMs, lowFps };
}
