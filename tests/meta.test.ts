import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMeta, serializeMeta, parseSettings, serializeSettings, DEFAULT_SETTINGS, sanitizeMode } from '../src/game/meta.ts';

test('设置解析：默认值、低端机粒子关闭、非法值钳制', () => {
  assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
  const low = parseSettings(null, true);
  assert.equal(low.particles, false);
  assert.equal(low.sound, true);
  const bad = parseSettings('not-json');
  assert.deepEqual(bad, DEFAULT_SETTINGS);
  const parsed = parseSettings(JSON.stringify({ volume: 99, sound: false, music: 'x', shake: false, particles: false }));
  assert.equal(parsed.volume, 2);
  assert.equal(parsed.sound, false);
  assert.equal(parsed.music, true);
  assert.equal(parsed.shake, false);
  assert.equal(parsed.particles, false);
  const neg = parseSettings(JSON.stringify({ volume: -3 }));
  assert.equal(neg.volume, 0);
  const rt = parseSettings(serializeSettings({ volume: 0, sound: false, music: false, shake: true, particles: true }));
  assert.equal(rt.volume, 0);
  assert.equal(rt.sound, false);
});

test('存档解析：默认解锁免费角色与模式校验', () => {
  const def = parseMeta(null, false);
  assert.equal(def.bestWave, 0);
  assert.equal(def.selectedChar, 'ahe');
  assert.equal(def.mode, 'normal');
  assert.ok(def.unlocked.includes('ahe') && def.unlocked.includes('laotian'));
  assert.ok(!def.unlocked.includes('xiaomi'));
  const all = parseMeta(null, true);
  assert.equal(all.unlocked.length, 4);
  assert.equal(sanitizeMode('endless', 0, false), 'normal');
  assert.equal(sanitizeMode('endless', 1, false), 'endless');
  assert.equal(sanitizeMode('endless', 0, true), 'endless');
  assert.equal(sanitizeMode('nonsense', 5, true), 'normal');
});

test('存档解析：旧版 selected 字段兼容、损坏回退、roundtrip', () => {
  const legacy = JSON.stringify({
    bestWave: 7, wins: 1, badges: 22, unlocked: ['xiaomi'], selected: 'xiaomi', mode: 'endless',
    dailyBest: { date: '2026-12-25', wave: 4 }, discovered: { weapons: ['sickle'], items: ['hat', 'thorn'], enemies: ['snail'] },
  });
  const m = parseMeta(legacy, false);
  assert.equal(m.bestWave, 7);
  assert.equal(m.selectedChar, 'xiaomi');
  assert.equal(m.mode, 'endless');
  assert.deepEqual(m.dailyBest, { date: '2026-12-25', wave: 4 });
  assert.deepEqual(m.discovered.weapons, ['sickle']);
  assert.ok(m.unlocked.includes('xiaomi') && m.unlocked.includes('ahe'));
  // 未解锁角色回退
  const un = parseMeta(JSON.stringify({ selected: 'daocao' }), false);
  assert.equal(un.selectedChar, 'ahe');
  // 损坏 / 类型错误
  const broken = parseMeta('{bad', false);
  assert.equal(broken.bestWave, 0);
  const weird = parseMeta(JSON.stringify({ bestWave: -5, wins: 'x', unlocked: [1, 'xiaomi'], mode: 3 }), false);
  assert.equal(weird.bestWave, 0);
  assert.equal(weird.wins, 0);
  assert.deepEqual(weird.unlocked.filter((x) => x === 'xiaomi'), ['xiaomi']);
  assert.equal(weird.mode, 'normal');
  // roundtrip
  const rt = parseMeta(serializeMeta(m), false);
  assert.equal(rt.bestWave, 7);
  assert.equal(rt.mode, 'endless');
  assert.equal(rt.selectedChar, 'xiaomi');
});
