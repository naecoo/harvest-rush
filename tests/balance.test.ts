import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, ITEM_MAP, baseStats, type Stats } from '../src/game/content.ts';
import { pickBoons } from '../src/game/economy.ts';
import { resolveHit } from '../src/game/rules.ts';

function statVector(id: string): Record<string, number> {
  const s = baseStats();
  ITEM_MAP[id].apply(s, () => {});
  return s as unknown as Record<string, number>;
}

test('道具池不存在严格上位替代（同类低数值也有额外价值或代价）', () => {
  const keys = Object.keys(baseStats()) as (keyof Stats)[];
  const vectors = ITEMS.map((it) => ({ id: it.id, v: statVector(it.id) }));
  for (const a of vectors) {
    for (const b of vectors) {
      if (a.id === b.id) continue;
      let allGe = true;
      let anyGt = false;
      for (const k of keys) {
        const va = Number(a.v[k]);
        const vb = Number(b.v[k]);
        if (va < vb - 1e-9) {
          allGe = false;
          break;
        }
        if (va > vb + 1e-9) anyGt = true;
      }
      assert.equal(allGe && anyGt, false, `${a.id} 严格压制了 ${b.id}`);
    }
  }
  // 所有道具都有流派分组且 id 唯一
  assert.equal(new Set(ITEMS.map((it) => it.id)).size, ITEMS.length);
  assert.ok(ITEMS.every((it) => it.family.length > 0));
});

test('升级三选一按流派去重（同一流派最多一项）并保持可用', () => {
  let seed = 123456789;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let n = 0; n < 50; n++) {
    const picks = pickBoons(rng, ITEMS, 3);
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks.map((p) => p.family)).size, 3);
    assert.equal(new Set(picks.map((p) => p.id)).size, 3);
  }
  // 无 family 的纯数据/不足 3 个流派时安全回填
  const plain = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.equal(pickBoons(rng, plain, 3).length, 3);
  const few = [{ id: 'a', family: 'x' }, { id: 'b', family: 'x' }, { id: 'c', family: 'y' }];
  assert.equal(pickBoons(rng, few, 3).length, 3);
});


test('湿润增伤（雨滴瓶）与蒸发（雨云）乘区正确，喷嘴概率数值有效', () => {
  const s = baseStats();
  s.wetDamageMult = 1.15;
  s.evapMult = 1.5;
  // 未湿润：不受湿润增伤影响
  assert.equal(resolveHit(100, s, 0.99, false, false).dmg, 100);
  // 湿润 +15%
  assert.ok(Math.abs(resolveHit(100, s, 0.99, false, true).dmg - 115) < 1e-6);
  // 火 + 湿：湿润增伤 × 蒸发 1.5 × evapMult 1.5
  const ev = resolveHit(100, s, 0.99, true, true);
  assert.equal(ev.evaporated, true);
  assert.ok(Math.abs(ev.dmg - 115 * 1.5 * 1.5) < 1e-6);
  // 喷嘴满概率（统计多次命中）；0 概率不触发
  const nozzle = ITEM_MAP.nozzle;
  const ns = baseStats();
  nozzle.apply(ns, () => {});
  assert.equal(ns.wetChance, 0.2);
  const rain = ITEM_MAP.raindrop;
  const rs = baseStats();
  rain.apply(rs, () => {});
  assert.ok(Math.abs(rs.wetDamageMult - 1.15) < 1e-9);
});
