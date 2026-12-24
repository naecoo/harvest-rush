import test from 'node:test';
import assert from 'node:assert/strict';
import { armorDamage, resolveHit, wetSlowFactor, bossPhaseFor, hpPercent } from '../src/game/rules.ts';

test('armorDamage 护甲减伤公式', () => {
  assert.equal(armorDamage(100, 0), 100);
  assert.equal(armorDamage(100, 100), 50);
  assert.equal(armorDamage(50, -10), 50);
});

test('resolveHit 暴击与湿润蒸发', () => {
  const stats = { damageMult: 2, crit: 0.5, critDmg: 2, evapMult: 1 };
  const critEvap = resolveHit(10, stats, 0.1, true, true);
  assert.equal(critEvap.crit, true);
  assert.equal(critEvap.evaporated, true);
  assert.equal(critEvap.dmg, 10 * 2 * 2 * 1.5);

  const plain = resolveHit(10, stats, 0.9, true, false);
  assert.equal(plain.crit, false);
  assert.equal(plain.evaporated, false);
  assert.equal(plain.dmg, 20);

  const rain = resolveHit(10, { ...stats, evapMult: 1.5 }, 0.9, true, true);
  assert.equal(rain.evaporated, true);
  assert.equal(rain.dmg, 20 * 1.5 * 1.5);

  const nonFire = resolveHit(10, stats, 0.9, false, true);
  assert.equal(nonFire.evaporated, false);
});

test('wetSlowFactor 与 bossPhaseFor', () => {
  assert.equal(wetSlowFactor(false), 1);
  assert.equal(wetSlowFactor(true), 0.65);
  assert.equal(wetSlowFactor(true, true), 0.85);
  assert.equal(bossPhaseFor(100, 100), 1);
  assert.equal(bossPhaseFor(67, 100), 1);
  assert.equal(bossPhaseFor(66, 100), 2);
  assert.equal(bossPhaseFor(34, 100), 2);
  assert.equal(bossPhaseFor(33, 100), 3);
  assert.equal(bossPhaseFor(10, 0), 3);
  assert.equal(hpPercent(50, 200), 25);
  assert.equal(hpPercent(-5, 100), 0);
});
