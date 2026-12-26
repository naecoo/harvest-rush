import test from 'node:test';
import assert from 'node:assert/strict';
import { rerollCost, badgesEarned, buildOfferPool, pickOffers, pickBoons, shuffle, toOffer } from '../src/game/economy.ts';
import { mulberry32 } from '../src/game/rng.ts';

const weapons = {
  sickle: { name: '镰刀', desc: '近战扇形', price: 22 },
  slingshot: { name: '弹弓', desc: '远程自动', price: 24 },
  watering: { name: '水壶', desc: '湿润', price: 20 },
};
const items = [
  { id: 'hat', name: '草帽', desc: '生命+15', price: 16 },
  { id: 'honey', name: '蜂蜜罐', desc: '回复+0.5', price: 18 },
  { id: 'scissors', name: '剪刀', desc: '暴击+8%', price: 18 },
  { id: 'pumpkin', name: '南瓜灯', desc: '伤害+10%', price: 20 },
  { id: 'brush', name: '蜂蜜刷', desc: '攻速+10%', price: 20 },
];
const up = (lv: number, base: number) => Math.round(base * 0.6 + 10 * lv);

test('刷新价格与徽章奖励', () => {
  assert.equal(rerollCost(0), 10);
  assert.equal(rerollCost(1), 18);
  assert.equal(rerollCost(3), 34);
  assert.equal(badgesEarned(1, false, 'normal'), 1);
  assert.equal(badgesEarned(20, true, 'normal'), 40);
  assert.equal(badgesEarned(10, false, 'hard'), 13);
  assert.equal(badgesEarned(20, true, 'hard'), 50);
});

test('商店池：满级不再出现、槽满不出新武器、道具全部纳入', () => {
  const pool = buildOfferPool({
    weaponIds: ['sickle', 'slingshot', 'watering'], weapons, items, maxSlots: 6,
    owned: [{ id: 'sickle', level: 4 }, { id: 'slingshot', level: 2 }],
    upgradePrice: up,
  });
  assert.ok(!pool.some((o) => o.id === 'sickle'));
  const sl = pool.find((o) => o.id === 'slingshot')!;
  assert.equal(sl.kind, 'weapon');
  assert.equal(sl.tag, '升级');
  assert.equal(sl.price, up(2, 24));
  assert.ok(pool.some((o) => o.id === 'watering' && o.tag === '武器'));
  assert.equal(pool.filter((o) => o.kind === 'item').length, items.length);

  const full = buildOfferPool({
    weaponIds: ['sickle', 'slingshot', 'watering'], weapons, items, maxSlots: 2,
    owned: [{ id: 'sickle', level: 2 }, { id: 'slingshot', level: 2 }],
    upgradePrice: up,
  });
  assert.ok(!full.some((o) => o.id === 'watering'));
  assert.ok(full.some((o) => o.id === 'sickle' && o.tag === '升级'));
});

test('抽取：种子可复现、数量正确、不修改原池', () => {
  const pool = buildOfferPool({
    weaponIds: ['sickle', 'slingshot', 'watering'], weapons, items, maxSlots: 6,
    owned: [{ id: 'sickle', level: 1 }], upgradePrice: up,
  });
  const a = pickOffers(mulberry32(7), pool, 4);
  const b = pickOffers(mulberry32(7), pool, 4);
  assert.deepEqual(a.map((o) => o.id), b.map((o) => o.id));
  assert.equal(a.length, 4);
  assert.equal(new Set(a.map((o) => o.id)).size, 4);
  assert.equal(pool.length, 8);
  const small = pickOffers(mulberry32(1), pool.slice(0, 2), 4);
  assert.equal(small.length, 2);
  const o = toOffer(pool[0]);
  assert.equal(o.sold, false);
  assert.notEqual(o, pool[0]);
  const boons = pickBoons(mulberry32(99), items, 3);
  assert.deepEqual(boons.map((x) => x.id), pickBoons(mulberry32(99), items, 3).map((x) => x.id));
  assert.equal(new Set(boons.map((x) => x.id)).size, 3);
  const sh = shuffle(() => 0, [1, 2, 3, 4]);
  assert.deepEqual(sh, [2, 3, 4, 1]);
  assert.deepEqual([1, 2, 3, 4], [1, 2, 3, 4]);
});
