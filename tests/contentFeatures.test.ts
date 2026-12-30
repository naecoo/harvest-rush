import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, FAMILY_BONUSES, ITEM_MAP, ITEMS, WEAPONS, baseStats } from '../src/game/content.ts';
import { acquireItem } from '../src/game/economy.ts';
import { buildCompendiumView, buildHudState, buildStatsView } from '../src/game/viewModels.ts';
import { updateWeaponsSystem, type WeaponContext } from '../src/game/weapons.ts';
import { createEnemy } from '../src/game/enemyFactory.ts';
import type { Enemy, PlayerState } from '../src/game/types.ts';

function makePlayer(): PlayerState {
  const stats = baseStats();
  return {
    x: 0, y: 0, hp: stats.maxHp, stats,
    level: 1, xp: 0, pendingLevels: 0, familyCounts: {}, materials: 0, totalMaterials: 0,
    weapons: [], bees: [], beeDamage: 7,
    invuln: 0, hitFlash: 0, faceLeft: false, moveTime: 0, moving: false,
    attackTimer: 0, hurtTimer: 0, kx: 0, ky: 0, stepTimer: 0,
    dashCd: 0, dashTime: 0, dashDirX: 0, dashDirY: 0, sprinklerTimer: 0,
  };
}

test('流派共鸣：同流派达到阈值触发一次且不重复，生命类加成会同步回复', () => {
  const p = makePlayer();
  assert.equal(acquireItem(p, ITEM_MAP.hat), null);
  assert.equal(p.familyCounts.vitality, 1);
  assert.equal(p.stats.maxHp, 120);
  assert.equal(p.hp, 120);
  // 第二件生机（堆肥）触发共鸣：最大生命再 +20 并回复
  assert.equal(acquireItem(p, ITEM_MAP.compost), 'vitality');
  assert.equal(p.familyCounts.vitality, 2);
  assert.equal(p.stats.maxHp, 170);
  assert.equal(p.hp, 170);
  assert.ok(Math.abs(p.stats.moveSpeed - 0.95) < 1e-9);

  // 润泽需要 3 件
  const w = makePlayer();
  assert.equal(acquireItem(w, ITEM_MAP.sprinkler), null);
  assert.equal(acquireItem(w, ITEM_MAP.raincloud), null);
  assert.equal(w.familyCounts.water, 2);
  assert.ok(Math.abs(w.stats.evapMult - 1.5) < 1e-9);
  assert.equal(acquireItem(w, ITEM_MAP.raindrop), 'water');
  assert.equal(w.familyCounts.water, 3);
  assert.ok(Math.abs(w.stats.wetDamageMult - 1.35) < 1e-9);
  assert.ok(Math.abs(w.stats.evapMult - 1.7) < 1e-9);
  // 第四件水流派不再重复触发共鸣
  assert.equal(acquireItem(w, ITEM_MAP.nozzle), null);
  assert.equal(w.familyCounts.water, 4);
  assert.ok(Math.abs(w.stats.evapMult - 1.7) < 1e-9);

  // 最大生命降低只夹紧当前生命，不会因低血量扣成负数
  const low = makePlayer();
  low.hp = 5;
  acquireItem(low, ITEM_MAP.pollen);
  assert.equal(low.stats.maxHp, 90);
  assert.equal(low.hp, 5);
  const full = makePlayer();
  acquireItem(full, ITEM_MAP.pollen);
  assert.equal(full.stats.maxHp, 90);
  assert.equal(full.hp, 90);
});

test('流派数据不变量：有 2 件以上道具的流派都有可达共鸣；新增内容完整', () => {
  const counts = new Map<string, number>();
  for (const it of ITEMS) counts.set(it.family, (counts.get(it.family) ?? 0) + 1);
  for (const [family, count] of counts) {
    const bonus = FAMILY_BONUSES[family];
    if (count >= 2) assert.ok(bonus, `${family} 有 ${count} 件道具但缺少共鸣`);
    if (bonus) assert.ok(bonus.threshold <= count, `${family} 共鸣阈值 ${bonus.threshold} 大于道具数 ${count}`);
  }
  for (const id of ['doll', 'pollen', 'chilisalt', 'barnkey']) {
    assert.ok(ITEM_MAP[id], `缺少道具 ${id}`);
    assert.ok(ITEM_MAP[id].family.length > 0);
  }
  for (const id of ['acorn', 'corncannon']) {
    assert.ok(WEAPONS[id], `缺少武器 ${id}`);
    assert.ok(WEAPONS[id].name && WEAPONS[id].cooldown > 0);
  }
});

test('buildStatsView：暂停面板显示流派共鸣进度与已触发效果', () => {
  const p = makePlayer();
  acquireItem(p, ITEM_MAP.hat);
  let rows = buildStatsView(p.stats, 'ahe', p.familyCounts);
  let row = rows.find(([k]) => k === '共鸣·生机');
  assert.ok(row);
  assert.equal(row[1], '1/2');
  acquireItem(p, ITEM_MAP.compost);
  rows = buildStatsView(p.stats, 'ahe', p.familyCounts);
  row = rows.find(([k]) => k === '共鸣·生机');
  assert.equal(row?.[1], '2/2 · 最大生命 +20');
});

test('buildHudState / buildCompendiumView：纯视图模型随内容表自动更新', () => {
  const p = makePlayer();
  const boss = createEnemy('vole', 0, 0, false, {
    wave: 10, mode: 'normal', rng: () => 0.5, rand: (a, b) => (a + b) / 2, atlasFrames: {},
  });
  boss.bossPhase = 2;
  const hud = buildHudState({ player: p, enemies: [boss], wave: 10, waveTime: 30, mode: 'normal', selectedChar: 'ahe' });
  assert.equal(hud.waveTotal, 20);
  assert.equal(hud.isBoss, true);
  assert.ok(hud.boss?.name.includes('田鼠大王') && hud.boss.name.includes('狂怒'));
  assert.equal(hud.dashSkill, '回旋收割');

  const view = buildCompendiumView(
    { weapons: new Set(['sickle']), items: new Set(['hat']), enemies: new Set(['snail']) },
    true,
  );
  assert.equal(view.counts.weapons[1], Object.keys(WEAPONS).length);
  assert.equal(view.counts.items[1], ITEMS.length);
  assert.equal(view.counts.enemies[1], Object.keys(ENEMIES).length);
  assert.deepEqual(view.counts.weapons, [1, Object.keys(WEAPONS).length]);
  assert.ok(view.weapons.find((w) => w.name === '镰刀')?.found);
});

test('新武器行为：橡果弹弓五连散射、玉米炮重型扇形炮击', () => {
  const makeCtx = (p: PlayerState, enemies: Enemy[]) => {
    const hits: { e: Enemy; raw: number }[] = [];
    const events: string[] = [];
    const sfx = new Proxy({}, { get: (_t, prop) => () => events.push(String(prop)) });
    const ctx: WeaponContext = {
      player: p,
      enemies,
      projectiles: [],
      effects: [],
      scarecrows: [],
      sfx: sfx as WeaponContext['sfx'],
      time: 0,
      rand: (a, b) => (a + b) / 2,
      fx: () => 0.5,
      hurtEnemy: (e, raw) => {
        hits.push({ e, raw });
        e.hp -= raw;
      },
      nearestEnemy: (x, y, max) => {
        let best: Enemy | null = null;
        let bestD = max;
        for (const e of enemies) {
          if (e.dead) continue;
          const d = Math.hypot(e.x - x, e.y - y);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        return best;
      },
      spawnSparks: () => {},
      punch: () => {
        events.push('punch');
      },
      shake: () => {
        events.push('shake');
      },
    };
    return { ctx, hits, events };
  };
  const spawn = () =>
    createEnemy('aphid', 0, 0, false, {
      wave: 1, mode: 'normal', rng: () => 0.5, rand: (a, b) => (a + b) / 2, atlasFrames: {},
    });

  // 橡果弹弓：5 发扇形
  {
    const p = makePlayer();
    p.weapons = [{ id: 'acorn', level: 1, timer: 0 }];
    const e = spawn();
    e.x = 100;
    e.y = 0;
    e.hp = 100;
    const { ctx } = makeCtx(p, [e]);
    updateWeaponsSystem(ctx, 1 / 60);
    assert.equal(ctx.projectiles.length, 5);
    assert.ok(ctx.projectiles.every((pr) => pr.friendly && pr.kind === 'seed' && Math.abs(pr.damage - 3.5) < 1e-9));
    const center = ctx.projectiles[2];
    assert.ok(Math.abs(center.vx - 280) < 1e-6 && Math.abs(center.vy) < 1e-6);
    assert.ok(ctx.projectiles[0].vy < center.vy && ctx.projectiles[4].vy > center.vy);
  }

  // 玉米炮：重型扇形命中并触发震屏/顿帧反馈
  {
    const p = makePlayer();
    p.weapons = [{ id: 'corncannon', level: 1, timer: 0 }];
    const e = spawn();
    e.x = 50;
    e.y = 0;
    e.hp = 100;
    const { ctx, hits, events } = makeCtx(p, [e]);
    updateWeaponsSystem(ctx, 1 / 60);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].raw, 24);
    assert.equal(e.hp, 76);
    assert.equal(p.attackTimer, 0.3);
    assert.ok(ctx.effects.some((ef) => ef.kind === 'slash'));
    assert.ok(events.includes('mallet') && events.includes('shake') && events.includes('punch'));
  }
});
