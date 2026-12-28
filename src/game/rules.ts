/** 纯核心数值规则（可单测） */

/** 冲刺冷却（秒）与辣椒炸弹引信（秒），渲染 HUD 与逻辑共用 */
export const DASH_COOLDOWN = 2.2;
export const DASH_TIME = 0.14;
export const DASH_SPEED = 620;
export const CHILI_FUSE = 0.42;

/** 敌人攻击前摇时长（秒）：AI 与渲染预警线共用，避免两处分别写死 */
export const TELEGRAPH_TIME = { sparrow: 0.5, hedgehog: 0.45, crowShoot: 0.5 } as const;


export interface HitStats {
  damageMult: number;
  crit: number;
  critDmg: number;
  evapMult: number;
  wetDamageMult?: number;
}

export interface HitResult {
  dmg: number;
  crit: boolean;
  evaporated: boolean;
}

/** 护甲减伤：damage × 100 / (100 + armor) */
export function armorDamage(raw: number, armor: number): number {
  return raw * (100 / (100 + Math.max(0, armor)));
}

/** 单次命中结算：全局伤害倍率 → 暴击 → 湿 + 火蒸发（×1.5 × evapMult） */
export function resolveHit(base: number, stats: HitStats, critRoll: number, fire: boolean, wet: boolean): HitResult {
  let dmg = base * stats.damageMult;
  const crit = critRoll < stats.crit;
  if (crit) dmg *= stats.critDmg;
  if (wet) dmg *= stats.wetDamageMult ?? 1;
  let evaporated = false;
  if (fire && wet) {
    evaporated = true;
    dmg *= 1.5 * stats.evapMult;
  }
  return { dmg, crit, evaporated };
}

/** 湿润减速系数（Boss 减速较轻） */
export function wetSlowFactor(wet: boolean, boss = false): number {
  if (!wet) return 1;
  return boss ? 0.85 : 0.65;
}

/** Boss 阶段阈值：>66% 一阶段，>33% 二阶段，其余三阶段 */
export function bossPhaseFor(hp: number, maxHp: number): number {
  const r = maxHp > 0 ? hp / maxHp : 0;
  return r > 0.66 ? 1 : r > 0.33 ? 2 : 3;
}

/** Boss 阶段显示名（HUD 与 cut-in 共用，避免两处各写一套判断） */
export function bossPhaseLabel(phase: number): string {
  return phase === 2 ? '狂怒' : phase >= 3 ? '狂暴' : '';
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function hpPercent(hp: number, maxHp: number): number {
  if (maxHp <= 0) return 0;
  return clamp((hp / maxHp) * 100, 0, 100);
}

/** 朝目标点移动的归一化方向（鼠标按住时的单手操作）；距离小于死区返回 0 */
export function steerAxis(tx: number, ty: number, px: number, py: number, deadzone = 6): { x: number; y: number } {
  const dx = tx - px;
  const dy = ty - py;
  const d = Math.hypot(dx, dy);
  if (d <= deadzone) return { x: 0, y: 0 };
  return { x: dx / d, y: dy / d };
}
