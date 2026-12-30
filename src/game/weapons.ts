import { ARENA_W, ARENA_H } from '../core/arena.ts';
import { clamp } from './rules.ts';
import { WEAPONS, type WeaponDef } from './content.ts';
import type { Enemy } from './types';
import type { World } from './world.ts';

/** 武器/召唤物系统所需的最小端口（从 World 收窄，减少与流程/渲染状态的耦合） */
export type WeaponContext = Pick<
  World,
  | 'player'
  | 'enemies'
  | 'projectiles'
  | 'effects'
  | 'scarecrows'
  | 'sfx'
  | 'time'
  | 'rand'
  | 'fx'
  | 'hurtEnemy'
  | 'nearestEnemy'
  | 'spawnSparks'
  | 'punch'
  | 'shake'
>;

export function updateWeaponsSystem(ctx: WeaponContext, dt: number): void {
    const p = ctx.player;
    for (const w of p.weapons) {
      const def = WEAPONS[w.id];
      if (!def) continue;
      w.timer -= dt * p.stats.attackSpeed;
      if (w.timer > 0) continue;
      const lvMult = 1 + 0.35 * (w.level - 1);
      switch (def.kind) {
        case 'hive':
          w.timer = def.cooldown;
          break;
        case 'arc':
          w.timer = def.cooldown;
          if (def.attackTimer) p.attackTimer = def.attackTimer;
          fireArc(ctx, w.level, lvMult, def);
          break;
        case 'projectile':
          w.timer = def.cooldown;
          if (def.attackTimer) p.attackTimer = def.attackTimer;
          fireProjectile(ctx, w.level, lvMult, def);
          break;
        case 'chili':
          w.timer = def.cooldown;
          if (def.attackTimer) p.attackTimer = def.attackTimer;
          fireChili(ctx, lvMult, def);
          break;
        case 'summon':
          summonScarecrow(ctx, w, def);
          break;
      }
    }
  }

function fireArc(ctx: WeaponContext, level: number, lvMult: number, def: WeaponDef): void {
  const p = ctx.player;
  const target = ctx.nearestEnemy(p.x, p.y, def.searchRange ?? 160);
  const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
  const range = (def.range ?? 0) + (def.rangePerLevel ?? 0) * (level - 1);
  const half = def.arcHalf ?? 0;
  const candidates: { e: Enemy; d: number }[] = [];
  for (const e of ctx.enemies.slice()) {
    if (e.dead) continue;
    const dx = e.x - p.x;
    const dy = e.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > range + e.radius) continue;
    const ang = Math.atan2(dy, dx);
    const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
    if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) candidates.push({ e, d });
  }
  if (def.maxTargets) {
    candidates.sort((a, b) => a.d - b.d);
    candidates.splice(def.maxTargets);
  }
  for (const { e } of candidates) {
    ctx.hurtEnemy(e, (def.damage ?? 0) * lvMult, def.fire ?? false, def.knock ?? 1);
    if (!e.dead && def.wetTime) e.wetTime = Math.max(e.wetTime, def.wetTime);
    if (def.hitSparks) ctx.spawnSparks(e.x, e.y, def.hitSparks.color, def.hitSparks.count, def.hitSparks.speed);
  }
  if (def.slash) {
    ctx.effects.push({
      kind: 'slash',
      x: p.x + Math.cos(aim) * def.slash.offset,
      y: p.y + Math.sin(aim) * def.slash.offset,
      rot: aim,
      life: def.slash.life ?? 0.14,
      maxLife: def.slash.life ?? 0.14,
      radius: def.slash.radius,
      ...(def.slash.color !== undefined ? { color: def.slash.color } : {}),
    });
  }
  if (def.sound) ctx.sfx[def.sound]();
  if (def.shake) ctx.shake(def.shake.mag, def.shake.dur);
  if (def.punch) ctx.punch(def.punch);
}

function fireProjectile(ctx: WeaponContext, level: number, lvMult: number, def: WeaponDef): void {
  const p = ctx.player;
  const pr = def.projectile!;
  const pattern = def.pattern ?? 'aimed';
  let aim = 0;
  if (pattern !== 'radial') {
    const target = ctx.nearestEnemy(p.x, p.y, def.searchRange ?? 420);
    aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
  }
  if (def.sound) ctx.sfx[def.sound]();
  const count = (def.count ?? 1) + (def.countPerLevel ?? 0) * (level - 1);
  for (let i = 0; i < count; i++) {
    let a: number;
    if (pattern === 'radial') a = (Math.PI * 2 * i) / count + (def.rotateWithTime ? ctx.time : 0);
    else if (pattern === 'spread') a = aim + (i - (count - 1) / 2) * (def.spread ?? 0);
    else a = aim;
    ctx.projectiles.push({
      x: p.x,
      y: p.y,
      vx: Math.cos(a) * pr.speed,
      vy: Math.sin(a) * pr.speed,
      radius: pr.radius,
      damage: pr.damage * lvMult,
      life: pr.life,
      friendly: true,
      scale: pr.scale,
      dead: false,
      kind: pr.kind,
      age: 0,
      ...(pr.kind === 'boomerang' ? { hitSet: new Set<Enemy>() } : {}),
    });
  }
  if (def.ring) {
    ctx.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.25, maxLife: 0.25, radius: def.ring.radius, color: def.ring.color });
  }
}

function fireChili(ctx: WeaponContext, lvMult: number, def: WeaponDef): void {
  const p = ctx.player;
  const pr = def.projectile!;
  const target = ctx.nearestEnemy(p.x, p.y, def.searchRange ?? 300);
  const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
  const jitter = def.jitter ?? 8;
  const tx = target ? target.x + ctx.rand(-jitter, jitter) : p.x + Math.cos(aim) * (def.fallbackDist ?? 140);
  const ty = target ? target.y + ctx.rand(-jitter, jitter) : p.y + Math.sin(aim) * (def.fallbackDist ?? 140);
  if (def.sound) ctx.sfx[def.sound]();
  ctx.projectiles.push({
    x: p.x,
    y: p.y,
    vx: 0,
    vy: 0,
    radius: pr.radius,
    damage: pr.damage * lvMult,
    life: pr.life,
    friendly: true,
    scale: pr.scale,
    dead: false,
    kind: 'chili',
    age: 0,
    sx: p.x,
    sy: p.y,
    tx,
    ty,
  });
}

function summonScarecrow(ctx: WeaponContext, w: { level: number; timer: number }, def: WeaponDef): void {
  const p = ctx.player;
  const s = def.summon!;
  const maxCount = s.maxCount + (s.extraAtLevel && w.level >= s.extraAtLevel ? 1 : 0);
  if (ctx.scarecrows.length < maxCount) {
    const target = ctx.nearestEnemy(p.x, p.y, s.searchRange);
    const sx = clamp(target ? target.x : p.x + (p.faceLeft ? -s.placeOffset : s.placeOffset), -ARENA_W / 2 + 20, ARENA_W / 2 - 20);
    const sy = clamp(target ? target.y : p.y + s.yOffset, -ARENA_H / 2 + 20, ARENA_H / 2 - 20);
    ctx.scarecrows.push({ x: sx, y: sy, life: s.lifetime, maxLife: s.lifetime, timer: s.placeTimer, level: w.level });
    ctx.effects.push({ kind: 'ring', x: sx, y: sy, rot: 0, life: 0.3, maxLife: 0.3, radius: s.ringRadius });
    if (def.sound) ctx.sfx[def.sound]();
    p.attackTimer = s.placeAttackTimer;
    w.timer = def.cooldown;
  } else {
    w.timer = s.idleCooldown;
  }
}

export function updateScarecrowsSystem(ctx: WeaponContext, dt: number): void {
    const s = WEAPONS.scarecrow.summon!;
    for (const sc of ctx.scarecrows) {
      sc.life -= dt;
      sc.timer -= dt;
      if (sc.timer <= 0 && sc.life > 0) {
        sc.timer = s.pulseInterval;
        const lvMult = 1 + 0.35 * (sc.level - 1);
        ctx.effects.push({ kind: 'ring', x: sc.x, y: sc.y, rot: 0, life: 0.22, maxLife: 0.22, radius: s.pulseRingRadius });
        for (const e of ctx.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - sc.x, e.y - sc.y) < s.pulseRadius + e.radius) ctx.hurtEnemy(e, s.pulseDamage * lvMult);
        }
        ctx.sfx.hit();
      }
    }
    let keep = 0;
    for (const sc of ctx.scarecrows) if (sc.life > 0) ctx.scarecrows[keep++] = sc;
    ctx.scarecrows.length = keep;
  }

export const BEE_RANGE = 95;
export const BEE_ATTACK_INTERVAL = 0.95;
/** 蜜蜂俯冲蜇刺动画时长（秒）：飞向目标 ≈ 0.42 时结算，再返回环绕轨道 */
export const BEE_LUNGE_TIME = 0.32;

export function updateBeesSystem(ctx: WeaponContext, dt: number): void {
    const p = ctx.player;
    const hive = p.weapons.find((w) => w.id === 'beehive');
    if (!hive) return;
    const want = 2 + (hive.level - 1) + p.stats.beeBonus;
    while (p.bees.length < want) {
      p.bees.push({
        angle: ctx.fx() * Math.PI * 2,
        x: p.x,
        y: p.y,
        hitTimer: 0,
        lungeT: 0,
        lungeDur: BEE_LUNGE_TIME,
        stung: false,
        tx: p.x,
        ty: p.y,
        pendingDmg: 0,
        target: null,
      });
    }
    p.beeDamage = 4.5 * (1 + 0.4 * (hive.level - 1)) * p.stats.beeDmgMult;
    for (const bee of p.bees) {
      bee.angle += dt * 2.4;
      const ox = p.x + Math.cos(bee.angle) * 38;
      const oy = p.y + Math.sin(bee.angle) * 32;
      bee.hitTimer = Math.max(0, bee.hitTimer - dt);

      if (bee.lungeT > 0) {
        // 俯冲蜇刺：前半程飞向目标，约 42% 处结算伤害 + 冲击环，后半程返回环绕点
        bee.lungeT = Math.max(0, bee.lungeT - dt);
        const prog = 1 - bee.lungeT / bee.lungeDur;
        const t = bee.target;
        if (t && !t.dead && !bee.stung) {
          bee.tx = t.x;
          bee.ty = t.y;
        }
        if (!bee.stung && prog >= 0.42) {
          bee.stung = true;
          if (t && !t.dead) {
            const tx = t.x;
            const ty = t.y;
            ctx.hurtEnemy(t, bee.pendingDmg);
            // 蜂刺溅射：主目标周围 26px 内的其他敌人受到 55% 蜂毒伤害（应对怪潮）
            for (const other of ctx.enemies.slice()) {
              if (other === t || other.dead) continue;
              if (Math.hypot(other.x - tx, other.y - ty) <= 32 + other.radius) {
                ctx.hurtEnemy(other, bee.pendingDmg * 0.65);
              }
            }
            ctx.effects.push({ kind: 'ring', x: tx, y: ty, rot: 0, life: 0.18, maxLife: 0.18, radius: 32, color: 0xffe08a });
            ctx.spawnSparks(tx, ty, 0xffe08a, 2, 60);
          }
        }
        let k = prog <= 0.5 ? prog / 0.5 : (1 - prog) / 0.5;
        k = Math.max(0, Math.min(1, k));
        k = k * k * (3 - 2 * k);
        bee.x = ox + (bee.tx - ox) * k;
        bee.y = oy + (bee.ty - oy) * k;
        if (bee.lungeT <= 0) {
          bee.target = null;
          bee.x = ox;
          bee.y = oy;
        }
      } else {
        bee.x = ox;
        bee.y = oy;
        if (bee.hitTimer <= 0) {
          // 自动攻击玩家附近（BEE_RANGE 内）最近的敌人：俯冲过去蜇刺
          let target: Enemy | null = null;
          let best = BEE_RANGE;
          for (const e of ctx.enemies) {
            if (e.dead) continue;
            const d = Math.hypot(e.x - p.x, e.y - p.y) - e.radius;
            if (d <= best) {
              best = d;
              target = e;
            }
          }
          if (target) {
            bee.hitTimer = BEE_ATTACK_INTERVAL;
            bee.lungeT = BEE_LUNGE_TIME;
            bee.lungeDur = BEE_LUNGE_TIME;
            bee.stung = false;
            bee.tx = target.x;
            bee.ty = target.y;
            bee.pendingDmg = p.beeDamage;
            bee.target = target;
          }
        }
      }
    }
  }
