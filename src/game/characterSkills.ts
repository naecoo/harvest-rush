/**
 * 角色专属冲刺技（全输入设备共用：冲刺键/按钮触发，无需额外按键）。
 * - 阿禾 回旋收割：范围斩击，命中回复生命（最多 3）
 * - 老田 蛮牛冲撞：沿冲刺路径撞击，重击退 + 震屏
 * - 小蜜 蜂群突袭：向最近至多 5 个敌人齐射蜂刺（伤害随蜂群）
 * - 稻草 稻草替身：原地留下自动脉冲的稻草替身，并延长无敌帧
 *
 * 角色 → 技能行为的映射来自 content.ts 的 CharacterDef.skillKind，
 * 这里只维护行为表，新增角色无需改 trigger 分支。
 */
import { ARENA_W, ARENA_H } from '../core/arena.ts';
import { CHARACTERS, type CharacterSkillKind } from './content.ts';
import { clamp, DASH_SPEED, DASH_TIME } from './rules.ts';
import type { World } from './world';

export type CharacterSkillContext = Pick<
  World,
  'player' | 'enemies' | 'projectiles' | 'effects' | 'scarecrows' | 'sfx' | 'hurtEnemy' | 'spawnSparks' | 'shake' | 'punch'
>;

const clampX = (x: number) => clamp(x, -ARENA_W / 2 + 14, ARENA_W / 2 - 14);
const clampY = (y: number) => clamp(y, -ARENA_H / 2 + 14, ARENA_H / 2 - 14);

type SkillHandler = (ctx: CharacterSkillContext, ux: number, uy: number, lv: number) => void;

const SKILL_HANDLERS: Record<CharacterSkillKind, SkillHandler> = {
  /** 阿禾 回旋收割：范围斩，命中回血（至多 3） */
  spin(ctx, ux, uy, lv) {
    const p = ctx.player;
    const radius = 78 + 2 * (lv - 1);
    let hits = 0;
    for (const e of ctx.enemies.slice()) {
      if (e.dead) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) <= radius + e.radius) {
        ctx.hurtEnemy(e, 14 + 2 * (lv - 1), false, 1.3);
        hits++;
      }
    }
    const heal = Math.min(3, hits);
    if (heal > 0) p.hp = Math.min(p.stats.maxHp, p.hp + heal);
    ctx.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.28, maxLife: 0.28, radius, color: 0xfff2b0 });
    ctx.effects.push({
      kind: 'slash',
      x: p.x + ux * 18,
      y: p.y + uy * 18,
      rot: Math.atan2(uy, ux),
      life: 0.18,
      maxLife: 0.18,
      radius: 1.6,
      color: 0xffe58a,
    });
    ctx.spawnSparks(p.x, p.y, 0xffe58a, 6 + heal * 2, 110);
    ctx.sfx.slash();
  },

  /** 老田 蛮牛冲撞：冲刺路径撞击 + 重击退 */
  charge(ctx, ux, uy, lv) {
    const p = ctx.player;
    const dashLen = DASH_SPEED * DASH_TIME;
    const ex = clampX(p.x + ux * dashLen);
    const ey = clampY(p.y + uy * dashLen);
    const segX = ex - p.x;
    const segY = ey - p.y;
    const segLen2 = segX * segX + segY * segY || 1;
    const hitR = 36;
    p.invuln = Math.max(p.invuln, 0.42);
    for (const e of ctx.enemies.slice()) {
      if (e.dead) continue;
      const t = Math.max(0, Math.min(1, ((e.x - p.x) * segX + (e.y - p.y) * segY) / segLen2));
      const px = p.x + segX * t;
      const py = p.y + segY * t;
      if (Math.hypot(e.x - px, e.y - py) <= hitR + e.radius) {
        ctx.hurtEnemy(e, 16 + 2 * (lv - 1), false, 2.6);
      }
    }
    ctx.effects.push({ kind: 'ring', x: ex, y: ey, rot: 0, life: 0.26, maxLife: 0.26, radius: 46, color: 0xffb04a });
    ctx.spawnSparks(ex, ey, 0xffb04a, 10, 130);
    ctx.sfx.mallet();
    ctx.shake(2.4, 0.12);
    ctx.punch(0.03);
  },

  /** 小蜜 蜂群突袭：5 根蜂刺循环分配最近目标 */
  volley(ctx, ux, uy, lv) {
    const p = ctx.player;
    const dmg = Math.max(4, (p.beeDamage || 5) * 0.6 + 1.5 * (lv - 1));
    const targets = ctx.enemies
      .filter((e) => !e.dead)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .slice(0, 5);
    const count = 5;
    const dashAng = Math.atan2(uy, ux);
    for (let i = 0; i < count; i++) {
      // 目标不足时循环分配剩余蜂刺，保证单体也有完整 5 发爆发
      const t = targets.length > 0 ? targets[i % targets.length] : null;
      const ang = t ? Math.atan2(t.y - p.y, t.x - p.x) : dashAng + (i - (count - 1) / 2) * 0.52;
      ctx.projectiles.push({
        x: p.x + Math.cos(ang) * 6,
        y: p.y + Math.sin(ang) * 6,
        vx: Math.cos(ang) * 340,
        vy: Math.sin(ang) * 340,
        radius: 5,
        damage: dmg,
        life: 1.25,
        friendly: true,
        scale: 1.05,
        dead: false,
        kind: 'seed',
        age: 0,
      });
    }
    ctx.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.24, maxLife: 0.24, radius: 34, color: 0xffe08a });
    ctx.spawnSparks(p.x, p.y, 0xffe08a, 8, 120);
    ctx.sfx.shoot();
  },

  /** 稻草 稻草替身：原地留下脉冲替身并延长无敌 */
  decoy(ctx) {
    const p = ctx.player;
    ctx.scarecrows.push({ x: clampX(p.x), y: clampY(p.y), life: 3.6, maxLife: 3.6, timer: 0.15, level: 1 });
    p.invuln = Math.max(p.invuln, 0.55);
    ctx.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 26, color: 0xfff2b0 });
    ctx.spawnSparks(p.x, p.y, 0xfff2b0, 6, 90);
    ctx.sfx.scarecrow();
  },
};

export function triggerCharacterSkill(charId: string, ctx: CharacterSkillContext, dirX: number, dirY: number): void {
  const def = CHARACTERS.find((c) => c.id === charId);
  if (!def) return;
  const handler = SKILL_HANDLERS[def.skillKind];
  if (!handler) return;
  const len = Math.hypot(dirX, dirY) || 1;
  handler(ctx, dirX / len, dirY / len, ctx.player.level);
}
