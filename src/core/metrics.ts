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
