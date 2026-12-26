/**
 * 创伤式屏幕震动（Trauma shake）
 * - 平滑叠加正弦波代替逐帧随机抖动，避免“静止噪点”式抖动
 * - 按真实渲染帧 dt 衰减：hit-stop 冻结游戏逻辑时震动仍会自然衰减
 * - 位移由 trauma² 驱动，叠加时取最大值，不会无限累积
 */
export class TraumaShake {
  private trauma = 0;
  private decay = 2.2;
  private phase = 0;
  private offsetX = 0;
  private offsetY = 0;

  /** 当前震动强度 0..1（trauma² 后的可见强度） */
  get strength(): number {
    return this.trauma * this.trauma;
  }

  get x(): number {
    return this.offsetX;
  }

  get y(): number {
    return this.offsetY;
  }

  /** 直接注入 trauma（0..1）；duration 为预计衰减到 0 的秒数 */
  add(trauma: number, duration = 0.25): void {
    const t = Math.max(0, Math.min(1, Math.max(0, trauma)));
    if (t <= 0) return;
    this.trauma = Math.min(1, Math.max(this.trauma, t));
    this.decay = this.trauma / Math.max(0.06, duration);
  }

  /** 兼容旧接口：冲击强度（约 0..6）映射到 trauma；同时保留原语义的持续时间 */
  addHit(magnitude: number, duration = 0.25): void {
    this.add(Math.min(1, Math.max(0, magnitude / 5)), duration);
  }

  update(dt: number): void {
    if (this.trauma <= 0) {
      this.offsetX = 0;
      this.offsetY = 0;
      return;
    }
    const d = Math.max(0, dt);
    this.phase += d * 32;
    this.trauma = Math.max(0, this.trauma - this.decay * d);
    const s = this.trauma * this.trauma;
    // 两组不同频率正弦叠加：比单频随机更自然，也不产生逐帧噪点
    this.offsetX =
      (Math.sin(this.phase * 1.7) * 0.65 + Math.sin(this.phase * 2.9 + 1.1) * 0.35) * s * 7;
    this.offsetY =
      (Math.sin(this.phase * 2.3 + 0.5) * 0.65 + Math.sin(this.phase * 3.7 + 2.1) * 0.35) * s * 4.5;
    if (this.trauma <= 1e-4) {
      this.trauma = 0;
      this.offsetX = 0;
      this.offsetY = 0;
    }
  }

  reset(): void {
    this.trauma = 0;
    this.phase = 0;
    this.offsetX = 0;
    this.offsetY = 0;
  }
}
