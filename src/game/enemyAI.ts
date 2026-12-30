import { ARENA_W, ARENA_H } from '../core/arena.ts';
import { clamp, wetSlowFactor, TELEGRAPH_TIME } from './rules.ts';
import type { World } from './world.ts';
import { MAX_ACTIVE_ENEMIES } from './content.ts';

/** 敌人 / Boss AI 系统所需的最小端口 */
export type EnemyAIContext = Pick<
  World,
  | 'player'
  | 'enemies'
  | 'projectiles'
  | 'effects'
  | 'sfx'
  | 'time'
  | 'fx'
  | 'fxRand'
  | 'particlesEnabled'
  | 'rand'
  | 'hurtPlayer'
  | 'killEnemy'
  | 'makeEnemy'
  | 'randomSpawnPos'
  | 'spawnSparks'
  | 'updateBossPhase'
>;

/** 统一封装敌人生成：越过同屏上限时直接丢弃，避免 Boss 召唤绕过 260 上限 */
function addEnemy(ctx: EnemyAIContext, type: string, x: number, y: number, elite: boolean): void {
  if (ctx.enemies.length >= MAX_ACTIVE_ENEMIES) return;
  ctx.enemies.push(ctx.makeEnemy(type, x, y, elite));
}

export function updateEnemyAISystem(ctx: EnemyAIContext, dt: number): void {
    const p = ctx.player;
    // 快照遍历：本帧新召唤的敌人留到下一帧处理，避免同一帧被重复/即时结算
    const list = ctx.enemies.slice();
    for (const e of list) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.hurtT = Math.max(0, e.hurtT - dt);
      e.spawnT = Math.min(1, e.spawnT + dt);
      if (e.wetTime > 0) {
        e.wetTime -= dt;
        if (ctx.particlesEnabled && ctx.fx() < dt * 3) ctx.spawnSparks(e.x + ctx.fxRand(-3, 3), e.y - 2, 0xa6d8ff, 1, 20);
      }
      // 灼烧
      if (e.burnTime > 0) {
        e.burnTime -= dt;
        e.hp -= e.burnDps * dt;
        if (ctx.particlesEnabled && ctx.fx() < dt * 6) ctx.spawnSparks(e.x + ctx.fxRand(-3, 3), e.y + ctx.fxRand(-2, 2), 0xff8a3c, 1, 20);
        if (e.hp <= 0) {
          ctx.killEnemy(e);
          continue;
        }
      }
      // 击退位移与衰减
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      const ekd = Math.max(0, 1 - 9 * dt);
      e.kx *= ekd;
      e.ky *= ekd;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const wetSlow = wetSlowFactor(e.wetTime > 0, e.boss);
      const ai = e.ai;

      if (ai === 'sparrow') {
        const want = 105;
        let mvx = 0;
        let mvy = 0;
        if (e.windup <= 0) {
          if (dist < want - 15) {
            mvx -= dx / dist;
            mvy -= dy / dist;
          } else if (dist > want + 15) {
            mvx += dx / dist;
            mvy += dy / dist;
          }
          mvx += (-dy / dist) * 0.6;
          mvy += (dx / dist) * 0.6;
        }
        const len = Math.hypot(mvx, mvy) || 1;
        const moveScale = e.windup > 0 ? 0.25 : 1;
        e.x += (mvx / len) * e.speed * wetSlow * moveScale * dt;
        e.y += (mvy / len) * e.speed * wetSlow * moveScale * dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            ctx.projectiles.push({
              x: e.x,
              y: e.y,
              vx: (dx / dist) * 165,
              vy: (dy / dist) * 165,
              radius: 4,
              damage: e.damage,
              life: 2.5,
              friendly: false,
              scale: 1.1,
              dead: false,
              kind: 'enemy',
              age: 0,
            });
            e.shootTimer = ctx.rand(2.3, 2.9);
          }
        } else {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0) e.windup = TELEGRAPH_TIME.sparrow;
        }
      } else if (ai === 'hedgehog') {
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            const base = Math.atan2(dy, dx);
            for (let k = -1; k <= 1; k++) {
              const a = base + k * 0.28;
              ctx.projectiles.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 135,
                vy: Math.sin(a) * 135,
                radius: 4,
                damage: e.damage,
                life: 2.4,
                friendly: false,
                scale: 1.0,
                dead: false,
                kind: 'enemy',
                age: 0,
              });
            }
            e.shootTimer = ctx.rand(2.4, 3.2);
          }
        } else {
          e.x += (dx / dist) * e.speed * wetSlow * dt;
          e.y += (dy / dist) * e.speed * wetSlow * dt;
          e.shootTimer -= dt;
          if (e.shootTimer <= 0 && dist < 260) e.windup = TELEGRAPH_TIME.hedgehog;
        }
      } else if (ai === 'vole') {
        const ph = ctx.updateBossPhase(e);
        const spdMult = ph === 1 ? 1 : ph === 2 ? 1.25 : 1.5;
        e.spawnTimer -= dt;
        e.dashTimer -= dt;
        if (e.windup > 0) {
          // 蓄力预警，锁定方向后冲刺
          e.windup -= dt;
          if (e.windup <= 0) {
            e.dashTime = 0.5;
            const sp = ph === 1 ? 205 : ph === 2 ? 225 : 250;
            e.dashVx = e.dashDirX * sp;
            e.dashVy = e.dashDirY * sp;
            ctx.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 44 });
            ctx.sfx.dash();
          }
        } else if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (ctx.particlesEnabled && ctx.fx() < 0.5) ctx.spawnSparks(e.x, e.y - 4, 0xd9c7a0, 1, 30);
        } else {
          e.x += (dx / dist) * e.speed * wetSlow * spdMult * dt;
          e.y += (dy / dist) * e.speed * wetSlow * spdMult * dt;
          if (e.dashTimer <= 0) {
            e.dashTimer = ph === 1 ? 4.5 : ph === 2 ? 3.8 : 2.8;
            e.dashDirX = dx / dist;
            e.dashDirY = dy / dist;
            e.windup = ph === 1 ? 0.7 : ph === 2 ? 0.6 : 0.5;
          }
        }
        if (e.spawnTimer <= 0) {
          e.spawnTimer = ph === 1 ? 3.4 : ph === 2 ? 3.0 : 2.4;
          const n = ph === 1 ? 3 : 4;
          for (let i = 0; i < n; i++) {
            addEnemy(ctx, 'aphid', e.x + ctx.rand(-24, 24), e.y + ctx.rand(-24, 24), false);
          }
        }
        if (ph >= 2) {
          e.volleyTimer -= dt;
          if (e.volleyTimer <= 0) {
            e.volleyTimer = ph === 2 ? 3.8 : 2.8;
            ctx.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 56 });
            ctx.sfx.shoot();
            const n = ph === 2 ? 8 : 12;
            for (let i = 0; i < n; i++) {
              const a = (Math.PI * 2 * i) / n + ctx.time;
              ctx.projectiles.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 112,
                vy: Math.sin(a) * 112,
                radius: 4,
                damage: e.damage * 0.7,
                life: 3,
                friendly: false,
                scale: 1.1,
                dead: false,
                kind: 'enemy',
                age: 0,
              });
            }
          }
        }
      } else if (ai === 'crow') {
        const ph = ctx.updateBossPhase(e);
        e.spawnTimer -= dt;
        e.volleyTimer -= dt;
        e.dashTimer -= dt;
        e.shootTimer -= dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            if (e.windupKind === 'dash') {
              e.dashTime = 0.45;
              const sp = ph === 1 ? 220 : ph === 2 ? 245 : 270;
              e.dashVx = e.dashDirX * sp;
              e.dashVy = e.dashDirY * sp;
              ctx.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 44 });
              ctx.sfx.dash();
            } else {
              const base = Math.atan2(dy, dx);
              const n = ph === 1 ? 3 : 5;
              for (let i = 0; i < n; i++) {
                const a = base + (i - (n - 1) / 2) * 0.24;
                ctx.projectiles.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a) * 140,
                  vy: Math.sin(a) * 140,
                  radius: 4,
                  damage: e.damage,
                  life: 2.6,
                  friendly: false,
                  scale: 1.1,
                  dead: false,
                  kind: 'enemy',
                  age: 0,
                });
              }
              e.shootTimer = ph === 1 ? 2.8 : ph === 2 ? 2.4 : 2.0;
              ctx.sfx.shoot();
            }
          }
        } else if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (ctx.particlesEnabled && ctx.fx() < 0.5) ctx.spawnSparks(e.x, e.y - 4, 0xcfc6e0, 1, 30);
        } else {
          const want = 125;
          let mvx = 0;
          let mvy = 0;
          if (dist < want - 15) {
            mvx -= dx / dist;
            mvy -= dy / dist;
          } else if (dist > want + 15) {
            mvx += dx / dist;
            mvy += dy / dist;
          }
          mvx += (-dy / dist) * 0.55;
          mvy += (dx / dist) * 0.55;
          const len = Math.hypot(mvx, mvy) || 1;
          e.x += (mvx / len) * e.speed * wetSlow * dt;
          e.y += (mvy / len) * e.speed * wetSlow * dt;
          if (e.dashTimer <= 0) {
            e.dashTimer = ph === 1 ? 5.2 : ph === 2 ? 4.4 : 3.6;
            e.dashDirX = dx / dist;
            e.dashDirY = dy / dist;
            e.windup = ph === 1 ? 0.65 : ph === 2 ? 0.58 : 0.5;
            e.windupKind = 'dash';
          } else if (e.shootTimer <= 0) {
            e.windup = TELEGRAPH_TIME.crowShoot;
            e.windupKind = 'shoot';
          }
        }
        if (ph >= 2 && e.volleyTimer <= 0) {
          e.volleyTimer = ph === 2 ? 4.2 : 3.2;
          ctx.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 56 });
          ctx.sfx.shoot();
          const n = ph === 2 ? 8 : 12;
          for (let i = 0; i < n; i++) {
            const a = (Math.PI * 2 * i) / n + ctx.time;
            ctx.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 112,
              vy: Math.sin(a) * 112,
              radius: 4,
              damage: e.damage * 0.7,
              life: 3,
              friendly: false,
              scale: 1.1,
              dead: false,
              kind: 'enemy',
              age: 0,
            });
          }
        }
        if (ph >= 3 && e.spawnTimer <= 0) {
          e.spawnTimer = 4.2;
          for (let i = 0; i < 2; i++) {
            const pos = ctx.randomSpawnPos(80, 160);
            addEnemy(ctx, 'sparrow', pos.x, pos.y, false);
          }
        }
      } else if (ai === 'kingsui') {
        const ph = ctx.updateBossPhase(e);
        e.spawnTimer -= dt;
        e.volleyTimer -= dt;
        e.dashTimer -= dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            e.dashTime = 0.5;
            const sp = ph === 1 ? 210 : ph === 2 ? 235 : 260;
            e.dashVx = e.dashDirX * sp;
            e.dashVy = e.dashDirY * sp;
            ctx.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 44 });
            ctx.sfx.dash();
          }
        } else if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (ctx.particlesEnabled && ctx.fx() < 0.5) ctx.spawnSparks(e.x, e.y - 4, 0xffe58a, 1, 30);
        } else {
          const spd = e.speed * wetSlow * (ph === 1 ? 1 : ph === 2 ? 1.25 : 1.5);
          e.x += (dx / dist) * spd * dt;
          e.y += (dy / dist) * spd * dt;
          if (e.dashTimer <= 0) {
            e.dashTimer = ph === 1 ? 5.0 : ph === 2 ? 4.0 : 3.0;
            e.dashDirX = dx / dist;
            e.dashDirY = dy / dist;
            e.windup = ph === 1 ? 0.7 : ph === 2 ? 0.6 : 0.5;
            e.windupKind = 'dash';
          }
        }
        if (e.volleyTimer <= 0) {
          e.volleyTimer = ph === 1 ? 3.4 : ph === 2 ? 2.6 : 2.0;
          ctx.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.35, maxLife: 0.35, radius: 58, color: 0xffe58a });
          ctx.sfx.shoot();
          const n = ph === 1 ? 10 : ph === 2 ? 14 : 18;
          const sp = ph === 1 ? 105 : ph === 2 ? 120 : 135;
          for (let i = 0; i < n; i++) {
            const a = (Math.PI * 2 * i) / n + ctx.time * (ph === 3 ? 1.4 : 0.8);
            ctx.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              radius: 4,
              damage: e.damage * 0.65,
              life: 3.2,
              friendly: false,
              scale: 1.15,
              dead: false,
              kind: 'enemy',
              age: 0,
            });
          }
        }
        if (e.spawnTimer <= 0) {
          e.spawnTimer = ph === 1 ? 5.0 : ph === 2 ? 4.0 : 3.2;
          const pos = ctx.randomSpawnPos(80, 160);
          addEnemy(ctx, ph >= 3 ? 'sparrow' : 'ladybug', pos.x, pos.y, false);
        }
      } else {
        e.x += (dx / dist) * e.speed * wetSlow * dt;
        e.y += (dy / dist) * e.speed * wetSlow * dt;
      }

      e.x = clamp(e.x, -ARENA_W / 2 + 8, ARENA_W / 2 - 8);
      e.y = clamp(e.y, -ARENA_H / 2 + 8, ARENA_H / 2 - 8);

      // 移动/夹紧后重新计算距离，避免冲刺类敌人穿透或误判接触
      const contactDist = Math.hypot(p.x - e.x, p.y - e.y);
      if (contactDist < e.radius + 9 && p.invuln <= 0) {
        ctx.hurtPlayer(e.damage, e.x, e.y);
      }
    }

    // 敌群分离，避免全部叠在一起
    const arr = ctx.enemies;
    const n = Math.min(arr.length, 160);
    for (let i = 0; i < n; i++) {
      const a = arr[i];
      if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        const b = arr[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.radius + b.radius + 2;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * 0.5 * Math.min(1, dt * 12);
          const ux = dx / d;
          const uy = dy / d;
          if (!a.boss) {
            a.x -= ux * push;
            a.y -= uy * push;
          }
          if (!b.boss) {
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
    }
  }
