/** 敌人实例工厂：按数据表与波次/模式/精英倍率生成 Enemy（纯逻辑，可单测） */
import {
  ENEMIES,
  ELITE_TUNING,
  NORMAL_DROP_MULT,
  MODE_TUNING,
  waveHpMult,
  waveDamageMult,
  waveSpeedMult,
  type ModeId,
} from './content.ts';
import type { Enemy } from './types.ts';

export interface EnemySpawnContext {
  wave: number;
  mode: ModeId;
  rng: () => number;
  rand: (a: number, b: number) => number;
  atlasFrames: Record<string, unknown>;
}

export function createEnemy(type: string, x: number, y: number, elite: boolean, ctx: EnemySpawnContext): Enemy {
  const def = ENEMIES[type];
  const isBoss = !!def.boss;
  const modeTune = MODE_TUNING[ctx.mode];
  let hp = def.hp * waveHpMult(ctx.wave);
  if (isBoss && def.hpScaling) {
    const tier = Math.pow(1.75, Math.floor(Math.max(0, ctx.wave - def.hpScaling.baseWave) / 20));
    hp = def.hp * (ctx.wave < def.hpScaling.baseWave ? def.hpScaling.belowBaseMult : 1) * tier;
  }
  if (elite) hp *= ELITE_TUNING.hpMult;
  hp *= modeTune.hpMult;
  const frames = ctx.atlasFrames;
  const fallback = def.sprite === 'crow' ? 'sparrow' : def.sprite === 'kingsui' ? 'vole' : def.sprite;
  const sprite = !frames[def.sprite] && fallback !== def.sprite ? fallback : def.sprite;
  return {
    type,
    ai: def.ai,
    x,
    y,
    hp,
    maxHp: hp,
    speed: def.speed * (elite ? ELITE_TUNING.speedMult : 1) * waveSpeedMult(ctx.wave) * modeTune.speedMult,
    radius: def.radius * (elite ? ELITE_TUNING.radiusMult : 1),
    damage: def.damage * (elite ? ELITE_TUNING.damageMult : 1) * waveDamageMult(ctx.wave) * modeTune.damageMult,
    // 怪潮数量大幅提高，普通怪掉落略降以保持经济/升级节奏
    drop: def.drop * (elite ? ELITE_TUNING.dropMult : 1) * (isBoss ? 1 : NORMAL_DROP_MULT) * modeTune.dropMult,
    sprite,
    scale: def.scale * (elite ? ELITE_TUNING.radiusMult : 1),
    flash: 0,
    hurtT: 0,
    elite,
    boss: isBoss,
    shootTimer: ctx.rand(1, 2.2),
    dashTimer: ctx.rand(2.5, 4.5),
    dashTime: 0,
    dashVx: 0,
    dashVy: 0,
    spawnTimer: 2.5,
    dead: false,
    phase: ctx.rng() * Math.PI * 2,
    kx: 0,
    ky: 0,
    spawnT: 0,
    windup: 0,
    dashDirX: 0,
    dashDirY: 0,
    burnTime: 0,
    burnDps: 0,
    volleyTimer: ctx.rand(1.5, 3),
    wetTime: 0,
    bossPhase: 1,
    windupKind: '',
  };
}
