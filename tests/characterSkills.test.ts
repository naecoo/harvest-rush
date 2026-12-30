import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS, WEAPONS } from '../src/game/content.ts';
import { triggerCharacterSkill, type CharacterSkillContext } from '../src/game/characterSkills.ts';
import { updateBeesSystem, BEE_ATTACK_INTERVAL } from '../src/game/weapons.ts';
import type { Enemy, PlayerState, Projectile, ScarecrowUnit, Effect } from '../src/game/types.ts';

function makePlayer(): PlayerState {
  return {
    x: 0,
    y: 0,
    hp: 80,
    stats: {
      maxHp: 100,
      damageMult: 1,
      attackSpeed: 1,
      moveSpeed: 1,
      crit: 0.05,
      critDmg: 1.5,
      armor: 0,
      pickupRange: 75,
      regen: 0,
      harvest: 0,
      thorns: 0,
      dandelion: 0,
      beeBonus: 0,
      beeDmgMult: 1,
      burn: 0,
      evapMult: 1,
      sprinkler: 0,
      wetChance: 0,
      wetDamageMult: 1,
    },
    level: 1,
    xp: 0,
    pendingLevels: 0,
    familyCounts: {},
    materials: 0,
    totalMaterials: 0,
    weapons: [],
    bees: [],
    beeDamage: 9,
    invuln: 0,
    hitFlash: 0,
    faceLeft: false,
    moveTime: 0,
    moving: false,
    attackTimer: 0,
    hurtTimer: 0,
    kx: 0,
    ky: 0,
    stepTimer: 0,
    dashCd: 0,
    dashTime: 0,
    dashDirX: 0,
    dashDirY: 0,
    sprinklerTimer: 0,
  };
}

function makeEnemy(x: number, y: number): Enemy {
  return {
    type: 'aphid',
    ai: 'chase',
    x,
    y,
    hp: 100,
    maxHp: 100,
    speed: 40,
    radius: 6,
    damage: 4,
    drop: 1,
    sprite: 'aphid',
    scale: 1,
    flash: 0,
    elite: false,
    boss: false,
    shootTimer: 0,
    dashTimer: 0,
    dashTime: 0,
    dashVx: 0,
    dashVy: 0,
    spawnTimer: 0,
    dead: false,
    phase: 0,
    kx: 0,
    ky: 0,
    spawnT: 1,
    windup: 0,
    dashDirX: 0,
    dashDirY: 0,
    burnTime: 0,
    burnDps: 0,
    volleyTimer: 0,
    wetTime: 0,
    bossPhase: 1,
    windupKind: '',
    hurtT: 0,
  };
}

function makeCtx(enemies: Enemy[], beeDamage = 9): {
  ctx: CharacterSkillContext;
  hits: { e: Enemy; raw: number; knock?: number }[];
  flags: { shake: number; punch: number; sfx: string[]; sparks: number };
} {
  const player = makePlayer();
  player.beeDamage = beeDamage;
  const hits: { e: Enemy; raw: number; knock?: number }[] = [];
  const flags = { shake: 0, punch: 0, sfx: [] as string[], sparks: 0 };
  const effects: Effect[] = [];
  const projectiles: Projectile[] = [];
  const scarecrows: ScarecrowUnit[] = [];
  const sfx = new Proxy(
    {},
    {
      get: (_t, prop) => () => {
        flags.sfx.push(String(prop));
      },
    },
  );
  const ctx: CharacterSkillContext = {
    player,
    enemies,
    projectiles,
    effects,
    scarecrows,
    sfx: sfx as CharacterSkillContext['sfx'],
    hurtEnemy: (e, raw, _fire, knock) => {
      hits.push({ e, raw, knock });
      e.hp -= raw;
    },
    spawnSparks: () => {
      flags.sparks++;
    },
    shake: (m) => {
      flags.shake = Math.max(flags.shake, m);
    },
    punch: (a) => {
      flags.punch += a;
    },
  };
  return { ctx, hits, flags };
}

test('角色专属：起始武器与冲刺技名称互不重复', () => {
  const weapons = CHARACTERS.map((c) => c.weapon);
  const skills = CHARACTERS.map((c) => c.skill);
  for (const id of weapons) assert.ok(WEAPONS[id], `${id} 应为已定义武器`);
  assert.equal(new Set(weapons).size, CHARACTERS.length);
  assert.equal(new Set(skills).size, CHARACTERS.length);
  assert.equal(new Set(CHARACTERS.map((c) => c.skillKind)).size, CHARACTERS.length);
  for (const c of CHARACTERS) assert.ok(c.desc.includes(c.skill), `${c.id} desc 应展示技能名`);
});

test('阿禾·回旋收割：范围伤害并按命中数回血（至多 3）', () => {
  const near1 = makeEnemy(30, 10);
  const near2 = makeEnemy(60, 0);
  const far = makeEnemy(200, 0);
  const { ctx, hits } = makeCtx([near1, near2, far]);
  triggerCharacterSkill('ahe', ctx, 1, 0);
  assert.equal(hits.length, 2);
  assert.deepEqual(hits.map((h) => h.e), [near1, near2]);
  assert.equal(hits[0].raw, 14);
  assert.equal(ctx.player.hp, 82); // 80 + min(3, 2)
  assert.ok(ctx.effects.some((e) => e.kind === 'ring' && e.radius >= 78));
});

test('老田·蛮牛冲撞：只命中冲刺路径附近敌人并施加重击退', () => {
  const onPath = makeEnemy(50, 12);
  const offPath = makeEnemy(50, 70);
  const behind = makeEnemy(-60, 0);
  const { ctx, hits, flags } = makeCtx([onPath, offPath, behind]);
  triggerCharacterSkill('laotian', ctx, 1, 0);
  assert.deepEqual(hits.map((h) => h.e), [onPath]);
  assert.equal(hits[0].knock, 2.6);
  assert.ok(ctx.player.invuln >= 0.42, '蛮牛冲撞自带短暂霸体');
  assert.ok(flags.shake >= 2 && flags.punch > 0);
  assert.ok(ctx.effects.some((e) => e.kind === 'ring' && e.radius === 46));
});

test('小蜜·蜂群突袭：5 根友方蜂刺循环分配目标，单体也吃满 5 发，伤害随蜂群', () => {
  const enemies = [0, 1, 2, 3, 4, 5].map((i) => makeEnemy(40 + i * 10, i * 4));
  const { ctx, flags } = makeCtx(enemies, 12);
  triggerCharacterSkill('xiaomi', ctx, 1, 0);
  assert.equal(ctx.projectiles.length, 5);
  assert.equal(ctx.projectiles.every((p) => p.friendly && p.kind === 'seed' && Math.abs(p.damage - 7.2) < 1e-9), true);
  assert.equal(ctx.projectiles.some((p) => p.vx > 0), true);
  assert.deepEqual(flags.sfx, ['shoot']);
  assert.equal(ctx.player.invuln, 0);
  // 单体目标：5 发全部锁向同一敌人
  const one = makeCtx([makeEnemy(60, 0)], 12);
  triggerCharacterSkill('xiaomi', one.ctx, 0, 1);
  assert.equal(one.ctx.projectiles.length, 5);
  assert.equal(one.ctx.projectiles.every((p) => p.vx > 0 && Math.abs(p.vy) < 1e-9), true);
});

test('蜂巢数值：小蜜 3 只蜂 / 单蜂伤害 5.85 / 自动攻击附近最近敌人 / 间隔 0.95s', () => {
  const p = makePlayer();
  p.stats.beeBonus = 1;
  p.stats.beeDmgMult = 1.3;
  p.weapons = [{ id: 'beehive', level: 1, timer: 0 }];
  const e = makeEnemy(70, 0);
  const near = makeEnemy(82, 0); // 主目标 12px 内：吃 65% 蜂毒溅射
  const far = makeEnemy(200, 0); // 溅射范围外
  const hits: { e: Enemy; raw: number }[] = [];
  const ctx = {
    player: p,
    enemies: [e, near, far],
    projectiles: [],
    effects: [],
    scarecrows: [],
    sfx: {} as CharacterSkillContext['sfx'],
    time: 0,
    rand: () => 0.5,
    rng: () => 0.5,
    fx: () => 0.5,
    fxRand: (a: number) => a,
    particlesEnabled: true,
    spawnParticle: () => {},
    hurtEnemy: (en: Enemy, raw: number) => {
      hits.push({ e: en, raw });
    },
    nearestEnemy: () => e,
    spawnSparks: () => {},
    punch: () => {},
    shake: () => {},
  };
  updateBeesSystem(ctx, 1 / 60);
  assert.equal(p.bees.length, 3);
  assert.ok(Math.abs(p.beeDamage - 5.85) < 1e-9);
  // 敌人进入 95px 后蜜蜂先起步俯冲（lungeT > 0），不再瞬间无动画扣血
  assert.ok(p.bees.some((b) => b.lungeT > 0 && b.target === e));
  assert.equal(hits.length, 0);
  assert.equal(BEE_ATTACK_INTERVAL, 0.95);
  assert.ok(Math.abs(p.bees[0].hitTimer - 0.95) < 1e-9);
  // 俯冲约 42% 行程处结算主目标伤害 + 近邻 65% 溅射，远处不受影响，并产生冲击环
  for (let i = 0; i < 12; i++) updateBeesSystem(ctx, 1 / 60);
  assert.ok(hits.some((h) => h.e === e && Math.abs(h.raw - 5.85) < 1e-9));
  assert.ok(hits.some((h) => h.e === near && Math.abs(h.raw - 5.85 * 0.65) < 1e-9));
  assert.equal(hits.some((h) => h.e === far), false);
  assert.ok(ctx.effects.some((ef) => ef.kind === 'ring' && ef.radius === 32));
  // 蜇刺结束后蜜蜂回到环绕轨道（不与玩家距离过远）
  for (let i = 0; i < 30; i++) updateBeesSystem(ctx, 1 / 60);
  for (const b of p.bees) {
    assert.ok(b.lungeT === 0);
    assert.ok(Math.hypot(b.x - p.x, b.y - p.y) < 46);
  }
});
