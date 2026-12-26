import type { GameAudio } from '../core/audio';
import { ARENA_W, ARENA_H } from '../render/renderer';
import { CHILI_FUSE } from './rules';
import type {
  AfterImage,
  Effect,
  Enemy,
  FloatText,
  Particle,
  Pickup,
  PlayerState,
  Projectile,
  ProjectileKind,
  Zone,
} from './types';

/** 弹道 / 拾取 / 粒子 / 火焰区域系统上下文 */
export interface CombatContext {
  player: PlayerState;
  enemies: Enemy[];
  projectiles: Projectile[];
  pickups: Pickup[];
  particles: Particle[];
  effects: Effect[];
  floatTexts: FloatText[];
  zones: Zone[];
  afterimages: AfterImage[];
  sfx: GameAudio;
  rng(): number;
  rand(a: number, b: number): number;
  hurtEnemy(e: Enemy, raw: number, fire?: boolean, knock?: number): void;
  hurtPlayer(raw: number, srcX?: number, srcY?: number): void;
  spawnSparks(x: number, y: number, color: number, count: number, speed: number): void;
  shake(mag: number, dur?: number): void;
}

export function updateProjectilesSystem(ctx: CombatContext, dt: number): void {

    const p = ctx.player;
    for (const pr of ctx.projectiles) {
      if (pr.dead) continue;
      const kind: ProjectileKind = pr.kind ?? (pr.friendly ? 'seed' : 'enemy');
      pr.age = (pr.age ?? 0) + dt;
      pr.life -= dt;

      if (kind === 'chili') {
        const t = Math.min(1, (pr.age ?? 0) / CHILI_FUSE);
        const sx = pr.sx ?? p.x;
        const sy = pr.sy ?? p.y;
        pr.x = sx + ((pr.tx ?? p.x) - sx) * t;
        pr.y = sy + ((pr.ty ?? p.y) - sy) * t;
        if (t >= 1) explodeChiliSystem(ctx, pr);
        continue;
      }

      const out =
        pr.x < -ARENA_W / 2 - 40 ||
        pr.x > ARENA_W / 2 + 40 ||
        pr.y < -ARENA_H / 2 - 40 ||
        pr.y > ARENA_H / 2 + 40;
      if (pr.life <= 0 || out) {
        pr.dead = true;
        continue;
      }

      if (kind === 'boomerang') {
        const distP = Math.hypot(p.x - pr.x, p.y - pr.y);
        if ((pr.age ?? 0) > 0.32) {
          const inv = 1 / (distP || 1);
          const k = Math.min(1, dt * 10);
          pr.vx += ((p.x - pr.x) * inv * 320 - pr.vx) * k;
          pr.vy += ((p.y - pr.y) * inv * 320 - pr.vy) * k;
          if (distP < 16) {
            pr.dead = true;
            continue;
          }
        }
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        const set = pr.hitSet ?? (pr.hitSet = new Set());
        for (const e of ctx.enemies) {
          if (e.dead || set.has(e)) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + pr.radius) {
            set.add(e);
            ctx.hurtEnemy(e, pr.damage);
            ctx.spawnSparks(pr.x, pr.y, 0xffe58a, 3, 60);
          }
        }
        continue;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.friendly) {
        for (const e of ctx.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + pr.radius) {
            ctx.hurtEnemy(e, pr.damage);
            pr.dead = true;
            ctx.spawnSparks(pr.x, pr.y, 0xffe58a, 3, 50);
            break;
          }
        }
      } else if (Math.hypot(p.x - pr.x, p.y - pr.y) < 8 + pr.radius) {
        pr.dead = true;
        ctx.hurtPlayer(pr.damage, pr.x, pr.y);
      }
    }
}

export function explodeChiliSystem(ctx: CombatContext, pr: Projectile): void {

    pr.dead = true;
    const x = pr.tx ?? pr.x;
    const y = pr.ty ?? pr.y;
    const radius = 44;
    ctx.sfx.explode();
    ctx.shake(2.5, 0.18);
    ctx.effects.push({ kind: 'ring', x, y, rot: 0, life: 0.3, maxLife: 0.3, radius });
    ctx.spawnSparks(x, y, 0xff8a3c, 14, 150);
    ctx.spawnSparks(x, y, 0xffd75e, 8, 100);
    ctx.zones.push({ x, y, radius: 34, life: 2, maxLife: 2, tick: 0 });
    for (const e of ctx.enemies.slice()) {
      if (e.dead) continue;
      if (Math.hypot(e.x - x, e.y - y) < radius + e.radius) {
        ctx.hurtEnemy(e, pr.damage, true);
        if (!e.dead) {
          e.burnTime = Math.max(e.burnTime, 2);
          e.burnDps = Math.max(e.burnDps, 4);
        }
      }
    }
}

export function updatePickupsSystem(ctx: CombatContext, dt: number): void {

    const p = ctx.player;
    const range = p.stats.pickupRange;
    let collected = false;
    for (const pk of ctx.pickups) {
      if (pk.dead) continue;
      pk.age += dt;
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      if (pk.age > 0.12 && dist < range) {
        const pull = 250 + Math.min(220, pk.age * 80);
        const move = Math.min(dist, pull * dt);
        pk.x += (dx / dist) * move;
        pk.y += (dy / dist) * move;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        const damp = Math.max(0, 1 - 3.5 * dt);
        pk.vx *= damp;
        pk.vy *= damp;
      }
      if (Math.hypot(p.x - pk.x, p.y - pk.y) < 9) {
        pk.dead = true;
        p.materials += pk.value;
        p.xp += pk.value;
        p.totalMaterials += pk.value;
        collected = true;
      }
    }
    if (collected) ctx.sfx.pickup();
}

export function updateParticlesSystem(ctx: CombatContext, dt: number): void {

    for (const pt of ctx.particles) {
      pt.life -= dt;
      if (pt.life <= 0) continue;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const damp = Math.max(0, 1 - 2.5 * dt);
      pt.vx *= damp;
      pt.vy *= damp;
    }
    for (const ef of ctx.effects) ef.life -= dt;
    for (const ft of ctx.floatTexts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.max(0, 1 - 2 * dt);
    }
    for (const a of ctx.afterimages) a.life -= dt;
    for (const z of ctx.zones) {
      z.life -= dt;
      z.tick -= dt;
      if (ctx.rng() < dt * 10) {
        const a = ctx.rng() * Math.PI * 2;
        const r = ctx.rng() * z.radius;
        ctx.particles.push({
          x: z.x + Math.cos(a) * r,
          y: z.y + Math.sin(a) * r,
          vx: ctx.rand(-8, 8),
          vy: ctx.rand(12, 30),
          life: 0.35,
          maxLife: 0.35,
          size: 3,
          color: 0xff9a4a,
        });
      }
      if (z.tick <= 0 && z.life > 0) {
        z.tick = 0.35;
        for (const e of ctx.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) < z.radius + e.radius) {
            e.burnTime = Math.max(e.burnTime, 1.5);
            e.burnDps = Math.max(e.burnDps, 3);
            ctx.hurtEnemy(e, 4, true);
          }
        }
      }
    }
}
