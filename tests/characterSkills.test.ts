import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARACTERS } from '../src/game/content.ts';
import { triggerCharacterSkill, type CharacterSkillContext } from '../src/game/characterSkills.ts';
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
    },
    level: 1,
    xp: 0,
    pendingLevels: 0,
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
  assert.deepEqual(weapons, ['sickle', 'mallet', 'beehive', 'pitchfork']);
  assert.equal(new Set(weapons).size, 4);
  assert.equal(new Set(skills).size, 4);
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
  assert.ok(flags.shake >= 2 && flags.punch > 0);
  assert.ok(ctx.effects.some((e) => e.kind === 'ring' && e.radius === 46));
});

test('小蜜·蜂群突袭：向最近 5 个敌人发射 5 根友方蜂刺，伤害随蜂群', () => {
  const enemies = [0, 1, 2, 3, 4, 5].map((i) => makeEnemy(40 + i * 10, i * 4));
  const { ctx, flags } = makeCtx(enemies, 12);
  triggerCharacterSkill('xiaomi', ctx, 1, 0);
  assert.equal(ctx.projectiles.length, 5);
  assert.equal(ctx.projectiles.every((p) => p.friendly && p.kind === 'seed' && p.damage === 15), true);
  assert.equal(ctx.projectiles.some((p) => p.damage === 15 && p.vx > 0), true);
  assert.deepEqual(flags.sfx, ['shoot']);
  assert.equal(ctx.player.invuln, 0);
});

test('稻草·稻草替身：原地留下脉冲替身并延长无敌帧', () => {
  const { ctx, flags } = makeCtx([]);
  triggerCharacterSkill('daocao', ctx, 1, 0);
  assert.equal(ctx.scarecrows.length, 1);
  assert.equal(ctx.scarecrows[0].life, 3.6);
  assert.equal(ctx.scarecrows[0].x, 0);
  assert.ok(ctx.player.invuln >= 0.55);
  assert.ok(ctx.effects.some((e) => e.kind === 'ring' && e.radius === 26));
  assert.deepEqual(flags.sfx, ['scarecrow']);
});
