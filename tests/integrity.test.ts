import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WEAPONS, ITEMS, ENEMIES, WAVES, MODES, maxWaves, waveDef, regionForWave, REGIONS } from '../src/game/content.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const recipe = JSON.parse(fs.readFileSync(path.join(root, 'assets/recipes/art.json'), 'utf8')) as { entries: { id: string }[] };
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'assets/generated-assets.json'), 'utf8')) as {
  assets: { id: string; file?: string; status?: string }[];
};
const recipeIds = new Set(recipe.entries.map((e) => e.id));
const manifestIds = new Set(manifest.assets.map((a) => a.id));

test('数据表交叉引用：波次类型/区域覆盖 1-20 波', () => {
  for (const w of WAVES) {
    for (const t of w.types) assert.ok(ENEMIES[t.type], 'missing enemy ' + t.type);
    if (w.boss) assert.ok(ENEMIES[w.boss], 'missing boss ' + w.boss);
  }
  for (let w = 1; w <= 20; w++) assert.ok(regionForWave(w), 'no region for wave ' + w);
  const regions = new Set(Array.from({ length: 20 }, (_, i) => regionForWave(i + 1)));
  assert.equal(regions.size, 5);
  assert.ok(REGIONS.length === 5);
  for (const m of MODES) assert.ok(maxWaves(m.id) >= 0);
  assert.equal(waveDef(20).boss, 'kingsui');
});

test('美术资源完整性：武器/道具图标与敌人基准帧都有配方/成品', () => {
  for (const id of Object.keys(WEAPONS)) {
    assert.ok(recipeIds.has('icon_' + id), 'recipe icon_' + id);
    assert.ok(manifestIds.has('icon_' + id), 'manifest icon_' + id);
  }
  for (const it of ITEMS) {
    assert.ok(recipeIds.has('icon_' + it.id), 'recipe icon_' + it.id);
    assert.ok(manifestIds.has('icon_' + it.id), 'manifest icon_' + it.id);
  }
  const bossTypes = new Set(['vole', 'crow', 'kingsui']);
  for (const type of Object.keys(ENEMIES)) {
    const base = (bossTypes.has(type) ? 'boss_' : 'enemy_') + type;
    assert.ok(recipeIds.has(base), 'recipe ' + base);
    assert.ok(manifestIds.has(base), 'manifest ' + base);
  }
  for (const a of manifest.assets) {
    const rel = a.file ?? `assets/conformed/${a.id}.png`;
    assert.ok(fs.existsSync(path.join(root, rel)), 'missing conformed file ' + rel);
  }
  assert.ok(manifest.assets.length >= 121);
});

test('终 Boss 金穗动作帧与角色冲刺帧配方/成品齐全', () => {
  for (const kind of ['walk1', 'walk2', 'attack', 'hurt']) {
    const id = 'boss_kingsui_' + kind;
    assert.ok(recipeIds.has(id), 'recipe ' + id);
    assert.ok(manifestIds.has(id), 'manifest ' + id);
  }
  for (const cid of ['ahe', 'laotian', 'xiaomi', 'daocao']) {
    const id = `char_${cid}_dash`;
    assert.ok(recipeIds.has(id), 'recipe ' + id);
    assert.ok(manifestIds.has(id), 'manifest ' + id);
    for (const suffix of ['idle', 'death']) {
      const aid = `char_${cid}_${suffix}`;
      assert.ok(recipeIds.has(aid), 'recipe ' + aid);
      assert.ok(manifestIds.has(aid), 'manifest ' + aid);
    }
  }
});

test('打磨美术资产：Boss 阶段立绘与区域地标配方/成品齐全', () => {
  for (const id of ['boss_kingsui_phase2', 'boss_kingsui_phase3']) {
    assert.ok(recipeIds.has(id), 'recipe ' + id);
    assert.ok(manifestIds.has(id), 'manifest ' + id);
  }
  for (const id of [
    'decor_flower_arch',
    'decor_waterwheel',
    'decor_scarecrow_farm',
    'decor_winter_greenhouse',
    'decor_moon_greenhouse',
  ]) {
    assert.ok(recipeIds.has(id), 'recipe ' + id);
    assert.ok(manifestIds.has(id), 'manifest ' + id);
  }
});
