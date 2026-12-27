import type { GameAudio } from '../core/audio';
import { ARENA_W, ARENA_H } from '../core/arena.ts';
import { clamp } from './rules.ts';
import type { Effect, Enemy, PlayerState, Projectile, ScarecrowUnit } from './types';

/** 武器/召唤物系统所需上下文（由 Game 提供，便于独立扩展新武器而不改 Game 主体） */
export interface WeaponContext {
  player: PlayerState;
  enemies: Enemy[];
  projectiles: Projectile[];
  effects: Effect[];
  scarecrows: ScarecrowUnit[];
  sfx: GameAudio;
  time: number;
  rand(a: number, b: number): number;
  rng(): number;
  hurtEnemy(e: Enemy, raw: number, fire?: boolean, knock?: number): void;
  nearestEnemy(x: number, y: number, maxDist: number): Enemy | null;
  spawnSparks(x: number, y: number, color: number, count: number, speed: number): void;
  punch(amount: number): void;
  shake(mag: number, dur?: number): void;
}

export function updateWeaponsSystem(ctx: WeaponContext, dt: number): void {
    const p = ctx.player;
    for (const w of p.weapons) {
      w.timer -= dt * p.stats.attackSpeed;
      if (w.timer > 0) continue;
      const lvMult = 1 + 0.35 * (w.level - 1);
      if (w.id === 'sickle') {
        w.timer = 0.45;
        p.attackTimer = 0.24;
        const target = ctx.nearestEnemy(p.x, p.y, 160);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 54 + 4 * (w.level - 1);
        const half = 1.0;
        const snapshot = ctx.enemies.slice();
        for (const e of snapshot) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            ctx.hurtEnemy(e, 8 * lvMult);
          }
        }
        ctx.effects.push({ kind: 'slash', x: p.x + Math.cos(aim) * 24, y: p.y + Math.sin(aim) * 24, rot: aim, life: 0.14, maxLife: 0.14, radius: 0 });
        ctx.sfx.slash();
      } else if (w.id === 'slingshot') {
        w.timer = 0.55;
        p.attackTimer = 0.18;
        const target = ctx.nearestEnemy(p.x, p.y, 420);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const sp = 300;
        ctx.sfx.shoot();
        ctx.projectiles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(aim) * sp,
          vy: Math.sin(aim) * sp,
          radius: 5,
          damage: 7 * lvMult,
          life: 1.3,
          friendly: true,
          scale: 1.3,
          dead: false,
          kind: 'seed',
          age: 0,
        });
      } else if (w.id === 'beehive') {
        w.timer = 0.5;
      } else if (w.id === 'frisbee') {
        w.timer = 1.0;
        p.attackTimer = 0.18;
        const target = ctx.nearestEnemy(p.x, p.y, 420);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        ctx.sfx.frisbee();
        ctx.projectiles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(aim) * 270,
          vy: Math.sin(aim) * 270,
          radius: 6,
          damage: 9 * lvMult,
          life: 1.5,
          friendly: true,
          scale: 1.2,
          dead: false,
          kind: 'boomerang',
          age: 0,
          hitSet: new Set(),
        });
      } else if (w.id === 'chili') {
        w.timer = 1.8;
        p.attackTimer = 0.2;
        const target = ctx.nearestEnemy(p.x, p.y, 300);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const tx = target ? target.x + ctx.rand(-8, 8) : p.x + Math.cos(aim) * 140;
        const ty = target ? target.y + ctx.rand(-8, 8) : p.y + Math.sin(aim) * 140;
        ctx.sfx.shoot();
        ctx.projectiles.push({
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          radius: 6,
          damage: 14 * lvMult,
          life: 1.2,
          friendly: true,
          scale: 1.4,
          dead: false,
          kind: 'chili',
          age: 0,
          sx: p.x,
          sy: p.y,
          tx,
          ty,
        });
      } else if (w.id === 'watering') {
        w.timer = 0.8;
        p.attackTimer = 0.24;
        const target = ctx.nearestEnemy(p.x, p.y, 160);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 60 + 4 * (w.level - 1);
        const half = 0.95;
        for (const e of ctx.enemies.slice()) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            ctx.hurtEnemy(e, 6 * lvMult);
            if (!e.dead) e.wetTime = Math.max(e.wetTime, 2.5);
            ctx.spawnSparks(e.x, e.y, 0xa6d8ff, 3, 60);
          }
        }
        ctx.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 22,
          y: p.y + Math.sin(aim) * 22,
          rot: aim,
          life: 0.14,
          maxLife: 0.14,
          radius: 0,
          color: 0xa6d8ff,
        });
        ctx.sfx.splash();
      } else if (w.id === 'mallet') {
        w.timer = 1.65;
        p.attackTimer = 0.3;
        const target = ctx.nearestEnemy(p.x, p.y, 200);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 78 + 5 * (w.level - 1);
        const half = 1.25;
        for (const e of ctx.enemies.slice()) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            ctx.hurtEnemy(e, 26 * lvMult, false, 2.4);
          }
        }
        ctx.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 28,
          y: p.y + Math.sin(aim) * 28,
          rot: aim,
          life: 0.16,
          maxLife: 0.16,
          radius: 1.7,
          color: 0xffc25a,
        });
        ctx.sfx.mallet();
        ctx.shake(1.5, 0.1);
        ctx.punch(0.022);
      } else if (w.id === 'scarecrow') {
        const maxCount = 1 + (w.level >= 3 ? 1 : 0);
        if (ctx.scarecrows.length < maxCount) {
          const target = ctx.nearestEnemy(p.x, p.y, 160);
          const sx = clamp(target ? target.x : p.x + (p.faceLeft ? -30 : 30), -ARENA_W / 2 + 20, ARENA_W / 2 - 20);
          const sy = clamp(target ? target.y : p.y + 8, -ARENA_H / 2 + 20, ARENA_H / 2 - 20);
          ctx.scarecrows.push({ x: sx, y: sy, life: 5, maxLife: 5, timer: 0.35, level: w.level });
          ctx.effects.push({ kind: 'ring', x: sx, y: sy, rot: 0, life: 0.3, maxLife: 0.3, radius: 22 });
          ctx.sfx.scarecrow();
          p.attackTimer = 0.22;
          w.timer = 3.5;
        } else {
          w.timer = 0.6;
        }
      } else if (w.id === 'pitchfork') {
        w.timer = 0.75;
        const target = ctx.nearestEnemy(p.x, p.y, 200);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 88 + 5 * (w.level - 1);
        const half = 0.35;
        p.attackTimer = 0.22;
        const hits: { e: Enemy; d: number }[] = [];
        for (const e of ctx.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) hits.push({ e, d });
        }
        hits.sort((a, b) => a.d - b.d);
        for (const { e } of hits.slice(0, 3)) ctx.hurtEnemy(e, 12 * lvMult, false, 0.7);
        ctx.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 34,
          y: p.y + Math.sin(aim) * 34,
          rot: aim,
          life: 0.14,
          maxLife: 0.14,
          radius: 1.25,
          color: 0xfff2b0,
        });
        ctx.sfx.slash();
      } else if (w.id === 'peashooter') {
        w.timer = 0.9;
        const target = ctx.nearestEnemy(p.x, p.y, 420);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        p.attackTimer = 0.16;
        ctx.sfx.shoot();
        for (let k = -1; k <= 1; k++) {
          const a = aim + k * 0.1;
          ctx.projectiles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 330,
            vy: Math.sin(a) * 330,
            radius: 4,
            damage: 4.5 * lvMult,
            life: 1.2,
            friendly: true,
            scale: 0.95,
            dead: false,
            kind: 'seed',
            age: 0,
          });
        }
      } else if (w.id === 'bugnet') {
        w.timer = 1.1;
        const target = ctx.nearestEnemy(p.x, p.y, 160);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 52 + 4 * (w.level - 1);
        const half = 1.35;
        p.attackTimer = 0.22;
        for (const e of ctx.enemies.slice()) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            ctx.hurtEnemy(e, 5 * lvMult);
            if (!e.dead) e.wetTime = Math.max(e.wetTime, 1.6);
            ctx.spawnSparks(e.x, e.y, 0xffffff, 2, 50);
          }
        }
        ctx.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 22,
          y: p.y + Math.sin(aim) * 22,
          rot: aim,
          life: 0.16,
          maxLife: 0.16,
          radius: 1.5,
          color: 0xffffff,
        });
        ctx.sfx.splash();
      } else if (w.id === 'sunflower') {
        w.timer = 2.2;
        const n = 8 + (w.level - 1) * 2;
        p.attackTimer = 0.26;
        ctx.sfx.shoot();
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n + ctx.time;
          ctx.projectiles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 210,
            vy: Math.sin(a) * 210,
            radius: 5,
            damage: 5 * lvMult,
            life: 0.72,
            friendly: true,
            scale: 1.15,
            dead: false,
            kind: 'seed',
            age: 0,
          });
        }
        ctx.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.25, maxLife: 0.25, radius: 28, color: 0xffe58a });
      }
    }
  }

export function updateScarecrowsSystem(ctx: WeaponContext, dt: number): void {
    for (const sc of ctx.scarecrows) {
      sc.life -= dt;
      sc.timer -= dt;
      if (sc.timer <= 0 && sc.life > 0) {
        sc.timer = 0.75;
        const lvMult = 1 + 0.35 * (sc.level - 1);
        ctx.effects.push({ kind: 'ring', x: sc.x, y: sc.y, rot: 0, life: 0.22, maxLife: 0.22, radius: 46 });
        for (const e of ctx.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - sc.x, e.y - sc.y) < 48 + e.radius) ctx.hurtEnemy(e, 6 * lvMult);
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
        angle: ctx.rng() * Math.PI * 2,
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
