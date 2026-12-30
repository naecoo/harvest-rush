import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES, MAX_ACTIVE_ENEMIES, baseStats, xpToNext } from '../src/game/content.ts';
import { bossPhaseFor, steerAxis } from '../src/game/rules.ts';
import { mulberry32 } from '../src/game/rng.ts';
import { stepFlow, endWaveFlow, checkLevelUpFlow, chooseBoonFlow } from '../src/game/gameFlow.ts';
import { updateEnemyAISystem } from '../src/game/enemyAI.ts';
import { updateProjectilesSystem } from '../src/game/combatSystems.ts';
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

function makeEnemy(type: string, x: number, y: number): Enemy {
  const def = ENEMIES[type];
  return {
    type, ai: def.ai, x, y,
    hp: def.hp, maxHp: def.hp, speed: def.speed, radius: def.radius,
    damage: def.damage, drop: def.drop, sprite: def.sprite, scale: def.scale,
    flash: 0, elite: false, boss: !!def.boss, shootTimer: 99, dashTimer: 99,
    dashTime: 0, dashVx: 0, dashVy: 0, spawnTimer: 99, dead: false,
    phase: 0, kx: 0, ky: 0, spawnT: 1, windup: 0, dashDirX: 0, dashDirY: 0,
    burnTime: 0, burnDps: 0, volleyTimer: 99, wetTime: 0, bossPhase: 1,
    windupKind: '', hurtT: 0,
  };
}

/** 用最小端口搭建一个可单测的 World（玩法逻辑真实执行，表现层只记录事件） */
function makeWorld(seed = 12345, opts: { particles?: boolean } = {}) {
  const runSeed = seed >>> 0;
  const events: string[] = [];
  const sfxCalls: string[] = [];
  const sfx = new Proxy({}, {
    get: (_t, prop) =>
      (...args: unknown[]) => {
        sfxCalls.push(`${String(prop)}:${args.join(',')}`);
      },
  });
  const ui = {
    hideOverlay: () => events.push('hideOverlay'),
    showBanner: (t: string) => events.push(`banner:${t}`),
    showShop: () => events.push('shop'),
    showLevelUp: () => events.push('levelup'),
    showBossCutin: () => events.push('cutin'),
    showEnd: () => events.push('end'),
  };
  const w: any = {
    state: 'playing',
    player: makePlayer(),
    enemies: [] as Enemy[],
    projectiles: [], pickups: [], particles: [], effects: [], floatTexts: [],
    zones: [], afterimages: [], scarecrows: [],
    offers: [], boons: [], rerolls: 0,
    wave: 1, waveTime: 20, spawnTimer: 99,
    afterLevelup: 'play', bossJustDied: false, heartbeatTimer: 0,
    currentRegion: 'spring', mode: 'normal',
    time: 0,
    rng: mulberry32(runSeed),
    fx: mulberry32((runSeed ^ 0x9e3779b9) >>> 0),
    fxRand(a: number, b: number) { return a + this.fx() * (b - a); },
    rand(a: number, b: number) { return a + this.rng() * (b - a); },
    particlesEnabled: opts.particles ?? true,
    sfx, ui,
    renderer: { setRegion: () => {} },
    playerFrame: () => 'player',
    steerDir: () => ({ x: 0, y: 0 }),
    seededRoll(key: number, fn: () => void) {
      const saved = this.rng;
      this.rng = mulberry32((runSeed ^ Math.imul(key, 0x9e3779b1)) >>> 0);
      try { fn(); } finally { this.rng = saved; }
    },
    makeEnemy,
    spawnEnemy(type: string, elite: boolean) {
      if (this.enemies.length >= MAX_ACTIVE_ENEMIES) return;
      const pos = this.randomSpawnPos();
      this.enemies.push(this.makeEnemy(type, pos.x, pos.y, elite));
    },
    randomSpawnPos: () => ({ x: 100, y: 100 }),
    discover: () => {},
    finish(win: boolean) {
      if (this.state !== 'playing') return;
      this.state = win ? 'win' : 'gameover';
      events.push(`finish:${win}`);
    },
    spawnSparks: (_x: number, _y: number, _c: number, count: number) => {
      if (!w.particlesEnabled) return;
      for (let i = 0; i < count; i++) w.spawnParticle({ x: 0, y: 0, vx: w.fxRand(-1, 1), vy: w.fxRand(-1, 1), life: 0.3, maxLife: 0.3, size: 2, color: 0 });
    },
    spawnParticle(p: any) { if (w.particlesEnabled) w.particles.push(p); },
    hurtEnemy(e: Enemy, raw: number) {
      if (e.dead) return;
      e.hp -= raw;
      if (e.hp <= 0) this.killEnemy(e);
    },
    hurtPlayer(raw: number) {
      const p = this.player;
      if (p.invuln > 0 || this.state !== 'playing') return;
      p.hp -= raw;
      if (p.hp <= 0) {
        p.hp = 0;
        this.finish(false);
      }
    },
    killEnemy(e: Enemy) {
      if (e.dead) return;
      e.dead = true;
      if (e.boss) this.bossJustDied = true;
    },
    nearestEnemy(x: number, y: number, maxDist: number) {
      let best: Enemy | null = null;
      let bestD = maxDist;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bestD) { bestD = d; best = e; }
      }
      return best;
    },
    updateBossPhase(e: Enemy) {
      const want = bossPhaseFor(e.hp, e.maxHp);
      if (want > e.bossPhase) e.bossPhase = want;
      return e.bossPhase;
    },
    punch: () => {},
    shake: () => {},
  };
  w.events = events;
  w.sfxCalls = sfxCalls;
  return w;
}

test('状态机：同帧死亡不会被波次结束/通关覆盖', () => {
  const w = makeWorld();
  w.waveTime = 0; // 非 Boss 波计时器归零，本帧本应 endWaveFlow
  w.player.hp = 1;
  w.player.invuln = 0;
  const e = makeEnemy('aphid', 0, 0);
  e.damage = 50;
  w.enemies = [e];
  stepFlow(w, 1 / 60);
  assert.equal(w.state, 'gameover');
  assert.deepEqual(w.events.filter((x: string) => x === 'shop' || x === 'levelup'), []);
});

test('状态机：非 playing 状态 endWaveFlow 不生效', () => {
  const w = makeWorld();
  w.state = 'gameover';
  w.wave = 2;
  w.waveTime = 0;
  endWaveFlow(w);
  assert.equal(w.state, 'gameover');
  assert.equal(w.offers.length, 0);
});

test('连续升级：每次三选一种子不同（不会重复同一组选项）', () => {
  const w = makeWorld();
  const p = w.player;
  p.xp = xpToNext(1) + xpToNext(2);
  checkLevelUpFlow(w);
  assert.equal(w.state, 'levelup');
  assert.equal(p.pendingLevels, 2);
  const first = w.boons.map((b: { id: string }) => b.id);
  chooseBoonFlow(w, 0);
  assert.equal(w.state, 'levelup');
  assert.equal(p.pendingLevels, 1);
  const second = w.boons.map((b: { id: string }) => b.id);
  assert.notDeepEqual(first, second);
  chooseBoonFlow(w, 0);
  assert.equal(w.state, 'playing');
  assert.equal(p.pendingLevels, 0);
});

test('每日确定性：粒子开关与表现随机不影响玩法随机流', () => {
  const run = (particles: boolean) => {
    const w = makeWorld(777, { particles });
    w.enemies = [makeEnemy('snail', 80, 0), makeEnemy('hedgehog', -90, 20)];
    w.player.weapons = [{ id: 'sickle', level: 1, timer: 0 }];
    w.steerDir = () => steerAxis(100, 50, w.player.x, w.player.y);
    for (let i = 0; i < 90; i++) stepFlow(w, 1 / 60);
    return { nextRng: w.rng(), enemies: w.enemies.map((e: Enemy) => [e.type, +e.x.toFixed(6), +e.y.toFixed(6), +e.hp.toFixed(6)]) };
  };
  assert.deepEqual(run(true), run(false));
});

test('Boss 召唤受同屏上限约束，且同帧不会处理新召唤的敌人', () => {
  const w = makeWorld();
  w.enemies = [makeEnemy('vole', 0, 0)];
  w.enemies[0].spawnTimer = 0;
  w.enemies[0].hp = w.enemies[0].maxHp;
  w.player.x = 400;
  while (w.enemies.length < MAX_ACTIVE_ENEMIES) w.enemies.push(makeEnemy('aphid', 300 + (w.enemies.length % 50), 200));
  const before = w.enemies.length;
  updateEnemyAISystem(w, 1 / 60);
  assert.equal(w.enemies.length, before, '达到上限后不再追加');
  // 未满时新召唤的敌人留到下一帧处理
  const w2 = makeWorld();
  w2.enemies = [makeEnemy('vole', 0, 0)];
  w2.enemies[0].spawnTimer = 0;
  w2.player.x = 400;
  updateEnemyAISystem(w2, 1 / 60);
  assert.equal(w2.enemies.length, 4);
});

test('Boss 波结束：收起 Boss 阶段并切回区域音乐', () => {
  const w = makeWorld();
  w.wave = 10; // 第 10 波 Boss（田鼠大王），偶数波后进入商店
  w.currentRegion = 'autumn';
  endWaveFlow(w);
  assert.equal(w.state, 'shop');
  assert.ok(w.sfxCalls.includes('setBossPhase:0'));
  assert.ok(w.sfxCalls.includes('startMusic:autumn'));
});

test('弹道系统：友方投射物命中扣血、敌方投射物命中玩家', () => {
  const w = makeWorld();
  const e = makeEnemy('snail', 50, 0);
  w.enemies = [e];
  w.projectiles = [
    { x: 50, y: 0, vx: 0, vy: 0, radius: 4, damage: 10, life: 1, friendly: true, scale: 1, dead: false, kind: 'seed', age: 0 },
    { x: 0, y: 0, vx: 0, vy: 0, radius: 4, damage: 5, life: 1, friendly: false, scale: 1, dead: false, kind: 'enemy', age: 0 },
  ];
  const hpBefore = w.player.hp;
  updateProjectilesSystem(w, 1 / 60);
  assert.equal(e.hp, ENEMIES.snail.hp - 10);
  assert.equal(w.player.hp, hpBefore - 5);
});
