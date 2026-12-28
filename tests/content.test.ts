import test from 'node:test';
import assert from 'node:assert/strict';
import {
  xpToNext,
  waveHpMult,
  waveDamageMult,
  waveSpeedMult,
  MAX_ACTIVE_ENEMIES,
  WAVES,
  maxWaves,
  waveDef,
  regionForWave,
  dailyKey,
  dailySeed,
  pickWeighted,
  baseStats,
  upgradePrice,
  ITEMS,
  WEAPONS,
  CHARACTERS,
  MODES,
  ENEMIES,
} from '../src/game/content.ts';
import { mulberry32 } from '../src/game/rng.ts';

test('经验曲线递增', () => {
  assert.equal(xpToNext(1), 16);
  for (let lv = 1; lv < 30; lv++) assert.ok(xpToNext(lv + 1) > xpToNext(lv));
});

test('模式波数', () => {
  assert.equal(maxWaves('normal'), 20);
  assert.equal(maxWaves('hard'), 20);
  assert.equal(maxWaves('short'), 8);
  assert.equal(maxWaves('daily'), 10);
  assert.equal(maxWaves('endless'), 0);
});

test('波次定义：短局 8 波 Boss、Boss 波与无尽生成', () => {
  const shortBoss = waveDef(8, 'short');
  assert.equal(shortBoss.boss, 'vole');
  assert.equal(shortBoss.duration, 40);
  assert.equal(waveDef(10).boss, 'vole');
  assert.equal(waveDef(15).boss, 'crow');
  assert.equal(waveDef(20).boss, 'kingsui');
  assert.equal(waveDef(19).boss, undefined);
  const e21 = waveDef(21);
  assert.equal(e21.boss, undefined);
  assert.equal(e21.duration, 35);
  assert.equal(waveDef(30).boss, 'vole');
  assert.equal(waveDef(35).boss, 'crow');
  assert.equal(waveDef(40).boss, 'kingsui');
  assert.ok(waveDef(60).interval >= 0.45);
});

test('五区域与每日挑战种子', () => {
  assert.equal(regionForWave(1), 'spring');
  assert.equal(regionForWave(4), 'spring');
  assert.equal(regionForWave(5), 'summer');
  assert.equal(regionForWave(9), 'autumn');
  assert.equal(regionForWave(13), 'winter');
  assert.equal(regionForWave(17), 'moon');
  assert.equal(regionForWave(20), 'moon');
  const d = new Date(2026, 11, 25);
  assert.equal(dailyKey(d), '2026-12-25');
  assert.equal(dailySeed(d), dailySeed(new Date(2026, 11, 25)));
  assert.notEqual(dailySeed(d), dailySeed(new Date(2026, 11, 26)));
});

test('pickWeighted 使用种子 RNG 可复现', () => {
  const types = [
    { type: 'a', w: 1 },
    { type: 'b', w: 3 },
  ];
  const r1 = mulberry32(42);
  const r2 = mulberry32(42);
  for (let i = 0; i < 20; i++) {
    assert.equal(pickWeighted(types, r1), pickWeighted(types, r2));
  }
  assert.equal(pickWeighted([{ type: 'only', w: 0 }], mulberry32(1)), 'only');
});

test('数据表基础约束', () => {
  assert.ok(WEAPONS.sickle && WEAPONS.watering);
  assert.equal(new Set(Object.keys(WEAPONS)).size, Object.keys(WEAPONS).length);
  assert.ok(ITEMS.length > 0 && new Set(ITEMS.map((it) => it.id)).size === ITEMS.length);
  assert.ok(ITEMS.every((it) => it.family.length > 0));
  assert.equal(new Set(CHARACTERS.map((c) => c.frameBase)).size, CHARACTERS.length);
  assert.equal(new Set(CHARACTERS.map((c) => c.skillKind)).size, CHARACTERS.length);
  assert.ok(MODES.length > 0);
  assert.ok(ENEMIES.kingsui && ENEMIES.kingsui.hp >= 1000);
  // 行为表字段齐全：武器按 kind 有对应参数、敌人有 ai、Boss 有缩放配置
  for (const w of Object.values(WEAPONS)) {
    if (w.kind === 'projectile' || w.kind === 'chili') assert.ok(w.projectile, `${w.id} 缺少 projectile`);
    if (w.kind === 'summon') assert.ok(w.summon, `${w.id} 缺少 summon`);
    if (w.kind === 'arc') assert.ok(w.damage && w.arcHalf !== undefined, `${w.id} 缺少 arc 参数`);
  }
  for (const e of Object.values(ENEMIES)) {
    assert.ok(e.ai, `${e.type} 缺少 ai`);
    if (e.boss) assert.ok(e.hpScaling, `${e.type} 缺少 hpScaling`);
  }
  const s = baseStats();
  assert.equal(s.maxHp, 100);
  assert.equal(s.evapMult, 1);
  assert.equal(s.beeDmgMult, 1);
  assert.ok(upgradePrice(1, 22) < upgradePrice(3, 22));
});


test('难度曲线与怪潮：波次敌人成长、Boss 基础血量、密度与同屏上限', () => {
  assert.equal(waveHpMult(1), 1);
  assert.ok(Math.abs(waveHpMult(10) - 1.9) < 1e-9);
  assert.ok(Math.abs(waveHpMult(20) - 2.9) < 1e-9);
  assert.ok(waveHpMult(21) / waveHpMult(20) > 1.06, '20 波后无尽继续指数成长');
  assert.ok(Math.abs(waveDamageMult(20) - 1.285) < 1e-9);
  assert.ok(waveDamageMult(40) > waveDamageMult(20));
  assert.equal(waveSpeedMult(1), 1);
  assert.ok(waveSpeedMult(20) <= 1.2 && waveSpeedMult(100) <= 1.2);
  assert.ok(ENEMIES.vole.hp >= 500 && ENEMIES.crow.hp >= 1100 && ENEMIES.kingsui.hp >= 2000);
  assert.equal(MAX_ACTIVE_ENEMIES, 260);
  // 波末 25% 收尾怪潮依据：后期单包 4~6 只、间隔 ≤ 1.0s
  assert.ok(WAVES[15].count >= 5 && WAVES[15].interval <= 0.95);
  assert.ok(WAVES[18].count >= 6 && WAVES[18].interval <= 0.9);
  // 短局 8 波变体仍保持 40s Boss
  assert.equal(waveDef(8, 'short').duration, 40);
  assert.equal(waveDef(8, 'short').boss, 'vole');
});
