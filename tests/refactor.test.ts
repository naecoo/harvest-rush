import test from 'node:test';
import assert from 'node:assert/strict';
import { MetaStore } from '../src/game/metaStore.ts';
import { createEnemy } from '../src/game/enemyFactory.ts';
import { buildMenuView } from '../src/game/viewModels.ts';
import type { KeyValueStore } from '../src/platform/storage.ts';

function makeStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => void data.set(k, v),
    remove: (k) => void data.delete(k),
  };
}

test('MetaStore：存档读写往返、发现记录持久化', () => {
  const kv = makeStore();
  const meta = new MetaStore(kv);
  assert.equal(meta.bestWave, 0);
  assert.equal(meta.mode, 'normal');
  assert.ok(meta.unlocked.has('ahe'));

  meta.bestWave = 12;
  meta.wins = 2;
  meta.badges = 45;
  meta.selectedChar = 'xiaomi';
  meta.unlocked.add('xiaomi');
  meta.dailyBest = { date: '2026-01-02', wave: 7 };
  meta.save();

  assert.equal(meta.discover('weapons', 'sickle'), true);
  assert.equal(meta.discover('weapons', 'sickle'), false);

  const reloaded = new MetaStore(kv);
  assert.equal(reloaded.bestWave, 12);
  assert.equal(reloaded.wins, 2);
  assert.equal(reloaded.badges, 45);
  assert.equal(reloaded.selectedChar, 'xiaomi');
  assert.equal(reloaded.dailyBest.wave, 7);
  assert.equal(reloaded.discovered.weapons.has('sickle'), true);
});

test('createEnemy：普通/精英/模式/Boss 波次缩放集中在工厂', () => {
  const ctx = (wave: number, mode: 'normal' | 'hard' = 'normal') => ({
    wave,
    mode,
    rng: () => 0.5,
    rand: (a: number, b: number) => (a + b) / 2,
    atlasFrames: {} as Record<string, unknown>,
  });
  const aphid = createEnemy('aphid', 0, 0, false, ctx(1));
  assert.equal(aphid.hp, 7);
  const elite = createEnemy('ladybug', 0, 0, true, ctx(1));
  assert.equal(elite.hp, 18 * 12);
  assert.equal(elite.elite, true);
  const hard = createEnemy('aphid', 0, 0, false, ctx(1, 'hard'));
  assert.ok(Math.abs(hard.hp - 7 * 1.3) < 1e-9);

  assert.equal(createEnemy('vole', 0, 0, false, ctx(10)).hp, 520);
  assert.equal(createEnemy('vole', 0, 0, false, ctx(20)).hp, 520);
  assert.ok(Math.abs(createEnemy('vole', 0, 0, false, ctx(30)).hp - 520 * 1.75) < 1e-9);
  assert.ok(Math.abs(createEnemy('crow', 0, 0, false, ctx(10)).hp - 1150 * 0.8) < 1e-9);
  assert.equal(createEnemy('kingsui', 0, 0, false, ctx(20)).hp, 2000);
  const boss = createEnemy('kingsui', 0, 0, false, ctx(20));
  assert.equal(boss.boss, true);
  // 缺少 crow 帧时回退 sparrow
  const crow = createEnemy('crow', 0, 0, false, ctx(20));
  assert.equal(crow.sprite, 'sparrow');
});

test('buildMenuView：模式解锁、每日最佳与锁定角色展示正确', () => {
  const view = buildMenuView({
    unlocked: new Set(['ahe']),
    selectedChar: 'ahe',
    wins: 1,
    mode: 'daily',
    badges: 30,
    bestWave: 9,
    dailyBest: { date: '2026-01-02', wave: 6 },
    unlockAll: false,
    now: new Date(2026, 0, 2),
  });
  assert.equal(view.chars.find((c) => c.id === 'ahe')?.unlocked, true);
  assert.equal(view.chars.find((c) => c.id === 'xiaomi')?.unlocked, false);
  assert.equal(view.modes.find((m) => m.id === 'endless')?.unlocked, true);
  assert.equal(view.selectedModeDesc, '每日 · 今日最佳 第 6 波');
  assert.equal(view.bestWave, 9);

  const expired = buildMenuView({
    unlocked: new Set(['ahe']),
    selectedChar: 'ahe',
    wins: 0,
    mode: 'daily',
    badges: 0,
    bestWave: 0,
    dailyBest: { date: '2026-01-01', wave: 6 },
    now: new Date(2026, 0, 2),
  });
  assert.equal(expired.selectedModeDesc, '每日 · 今日最佳 —');
});
