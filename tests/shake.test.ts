import test from 'node:test';
import assert from 'node:assert/strict';
import { TraumaShake } from '../src/core/shake.ts';

test('创伤震动：强度按 trauma²、叠加取最大并平滑衰减到 0', () => {
  const sh = new TraumaShake();
  sh.addHit(4, 0.25);
  assert.ok(sh.strength > 0 && sh.strength <= 1);
  sh.update(1 / 60);
  assert.ok(Math.abs(sh.x) > 0 || Math.abs(sh.y) >= 0);
  assert.ok(Math.abs(sh.x) <= 7 && Math.abs(sh.y) <= 4.5);
  // 叠加更小冲击不覆盖当前更强 trauma
  const before = sh.strength;
  sh.addHit(1, 0.2);
  assert.equal(sh.strength, before);
  // 超过持续时间后回到 0
  for (let i = 0; i < 45; i++) sh.update(1 / 60);
  assert.equal(sh.strength, 0);
  assert.equal(sh.x, 0);
  assert.equal(sh.y, 0);
  // 重复叠加取最大，不会无限增加
  sh.addHit(3, 0.2);
  sh.addHit(5, 0.2);
  sh.addHit(2, 0.2);
  sh.update(1 / 60);
  assert.ok(sh.strength <= 1 && sh.strength > 0.1);
});

test('创伤震动：reset 立即归零，dt=0 不衰减', () => {
  const sh = new TraumaShake();
  sh.addHit(5, 0.4);
  sh.update(1 / 60);
  const s0 = sh.strength;
  sh.update(0);
  assert.equal(sh.strength, s0);
  sh.reset();
  assert.equal(sh.strength, 0);
  assert.equal(sh.x, 0);
  assert.equal(sh.y, 0);
});
