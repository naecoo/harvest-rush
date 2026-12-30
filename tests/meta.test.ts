import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMeta, serializeMeta, parseSettings, serializeSettings, DEFAULT_SETTINGS, sanitizeMode } from '../src/game/meta.ts';

test('设置解析：三路音量默认值、低端机粒子关闭、非法值钳制', () => {
  assert.deepEqual(parseSettings(null), DEFAULT_SETTINGS);
  const low = parseSettings(null, true);
  assert.equal(low.particles, false);
  assert.equal(low.sfx, 2);
  const bad = parseSettings('not-json');
  assert.deepEqual(bad, DEFAULT_SETTINGS);
  const parsed = parseSettings(JSON.stringify({ master: 99, music: -2, sfx: 3, shake: false, flash: false, particles: false }));
  assert.equal(parsed.master, 3);
  assert.equal(parsed.music, 0);
  assert.equal(parsed.sfx, 3);
  assert.equal(parsed.shake, false);
  assert.equal(parsed.flash, false);
  assert.equal(parsed.particles, false);
  const rt = parseSettings(serializeSettings({ master: 0, music: 1, sfx: 3, shake: true, particles: true }));
  assert.equal(rt.master, 0);
  assert.equal(rt.music, 1);
  assert.equal(rt.sfx, 3);
});

test('设置解析：旧版 volume/sound/music 字段迁移', () => {
  const legacy = parseSettings(JSON.stringify({ volume: 2, sound: false, music: true, shake: false, particles: true }));
  assert.equal(legacy.master, 3);
  assert.equal(legacy.sfx, 0);
  assert.equal(legacy.music, 2);
  assert.equal(legacy.shake, false);
  const old0 = parseSettings(JSON.stringify({ volume: 0, sound: true, music: false }));
  assert.equal(old0.master, 1);
  assert.equal(old0.sfx, 2);
  assert.equal(old0.music, 0);
});

test('存档解析：默认解锁免费角色与模式校验', () => {
  const def = parseMeta(null, false);
  assert.equal(def.bestWave, 0);
  assert.equal(def.selectedChar, 'ahe');
  assert.equal(def.mode, 'normal');
  assert.equal(def.onboarded, false);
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
  assert.equal(parseMeta(JSON.stringify({ onboarded: true }), false).onboarded, true);
});
