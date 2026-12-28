import { ARENA_W, ARENA_H } from '../core/arena.ts';
import { clamp, DASH_SPEED } from './rules.ts';
import type { ShopView } from './viewTypes.ts';
import {
  ITEMS,
  ITEM_MAP,
  WEAPONS,
  WEAPON_IDS,
  MAX_WEAPON_SLOTS,
  upgradePrice,
  xpToNext,
  regionForWave,
  REGIONS,
  waveDef,
  maxWaves,
  pickWeighted,
  MAX_ACTIVE_ENEMIES,
  ELITE_TYPE,
} from './content.ts';
import { buildOfferPool, pickOffers, pickBoons, toOffer, rerollCost as calcRerollCost } from './economy.ts';
import { updateProjectilesSystem, updatePickupsSystem, updateParticlesSystem } from './combatSystems.ts';
import { updateWeaponsSystem, updateBeesSystem, updateScarecrowsSystem } from './weapons.ts';
import { updateEnemyAISystem } from './enemyAI.ts';
import type { World } from './world.ts';

/** 游戏流程宿主：直接使用共享的 World 契约，不再逐字段镜像 Game */
export type FlowHost = World;

export function stepFlow(host: FlowHost, dt: number): void {
    if (host.state !== 'playing') return;
    const p = host.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 3);

    // 受击击退
    p.x += p.kx * dt;
    p.y += p.ky * dt;
    const pkd = Math.max(0, 1 - 9 * dt);
    p.kx *= pkd;
    p.ky *= pkd;

    // 移动 / 冲刺
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    const ax = host.steerDir();
    const speed = 120 * p.stats.moveSpeed;
    p.moving = ax.x !== 0 || ax.y !== 0;
    if (p.dashTime > 0) {
      p.dashTime = Math.max(0, p.dashTime - dt);
      p.x += p.dashDirX * DASH_SPEED * dt;
      p.y += p.dashDirY * DASH_SPEED * dt;
      p.moving = true;
      p.moveTime += dt;
      {
        const ph = p.moveTime * 6.5;
        host.afterimages.push({
          x: p.x,
          y: p.y,
          frame: host.playerFrame(p.hurtTimer > 0 ? 'hurt' : p.dashTime > 0 ? 'dash' : p.attackTimer > 0 ? 'attack' : 'walk', ph),
          flip: p.faceLeft,
          rot: Math.sin(ph) * 0.055,
          life: 0.22,
          maxLife: 0.22,
        });
      }
      if (host.particlesEnabled && host.fx() < 0.8) {
        host.spawnParticle({
          x: p.x + host.fxRand(-3, 3),
          y: p.y + host.fxRand(-5, 5),
          vx: -p.dashDirX * 40 + host.fxRand(-10, 10),
          vy: -p.dashDirY * 40 + host.fxRand(-10, 10),
          life: 0.26,
          maxLife: 0.26,
          size: 4,
          color: 0xfff3d6,
        });
      }
    } else if (p.moving) {
      p.x += ax.x * speed * dt;
      p.y += ax.y * speed * dt;
      if (Math.abs(ax.x) > 0.25) p.faceLeft = ax.x < 0;
      p.moveTime += dt;
      p.stepTimer -= dt;
      if (p.stepTimer <= 0) {
        p.stepTimer = 0.22;
        host.spawnParticle({
          x: p.x + host.fxRand(-3, 3),
          y: p.y - 7 + host.fxRand(-2, 2),
          vx: -ax.x * 18 + host.fxRand(-8, 8),
          vy: -ax.y * 18 + host.fxRand(-4, 4),
          life: 0.28,
          maxLife: 0.28,
          size: 3,
          color: 0xfff3d6,
        });
      }
    }
    p.x = clamp(p.x, -ARENA_W / 2 + 14, ARENA_W / 2 - 14);
    p.y = clamp(p.y, -ARENA_H / 2 + 14, ARENA_H / 2 - 14);

    // 回血
    if (p.stats.regen > 0 && p.hp < p.stats.maxHp) {
      p.hp = Math.min(p.stats.maxHp, p.hp + p.stats.regen * dt);
    }
    // 低血量心跳
    if (p.hp > 0 && p.hp < p.stats.maxHp * 0.3) {
      host.heartbeatTimer -= dt;
      if (host.heartbeatTimer <= 0) {
        host.heartbeatTimer = 0.95;
        host.sfx.heartbeat();
      }
    } else {
      host.heartbeatTimer = 0.4;
    }

    updateWeaponsSystem(host, dt);
    updateBeesSystem(host, dt);
    updateScarecrowsSystem(host, dt);
    if (host.state !== 'playing') return;
    // 自动洒水器
    if (p.stats.sprinkler > 0) {
      p.sprinklerTimer -= dt;
      if (p.sprinklerTimer <= 0) {
        p.sprinklerTimer = 4 / Math.max(1, p.stats.sprinkler);
        const radius = 58;
        host.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.3, maxLife: 0.3, radius, color: 0xa6d8ff });
        host.spawnSparks(p.x, p.y, 0xa6d8ff, 8, 90);
        for (const e of host.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) < radius + e.radius) e.wetTime = Math.max(e.wetTime, 2.5);
        }
      }
    }
    updateEnemyAISystem(host, dt);
    // 玩家可能在敌人接触/投射物结算中死亡：立即中止本帧，避免同帧波次结算覆盖失败
    if (host.state !== 'playing') return;
    updateProjectilesSystem(host, dt);
    if (host.state !== 'playing') return;
    updatePickupsSystem(host, dt);
    updateParticlesSystem(host, dt);
    updateWaveFlow(host, dt);

    // 清理
    host.enemies = host.enemies.filter((e) => !e.dead);
    host.projectiles = host.projectiles.filter((pr) => !pr.dead);
    host.pickups = host.pickups.filter((pk) => !pk.dead);
    host.particles = host.particles.filter((pt) => pt.life > 0);
    host.effects = host.effects.filter((ef) => ef.life > 0);
    host.floatTexts = host.floatTexts.filter((ft) => ft.life > 0);
    host.zones = host.zones.filter((z) => z.life > 0);
    host.afterimages = host.afterimages.filter((a) => a.life > 0);

    if (host.state === 'playing' && host.bossJustDied) {
      host.bossJustDied = false;
      endWaveFlow(host);
      return;
    }
    if (host.state === 'playing') checkLevelUpFlow(host);
  }

export function startWaveFlow(host: FlowHost, n: number): void {
    host.wave = n;
    const def = waveDef(n, host.mode);
    host.waveTime = def?.duration ?? 20;
    host.spawnTimer = 0.5;
    host.afterLevelup = 'play';
    host.state = 'playing';
    host.ui.hideOverlay();
    host.sfx.waveStart();
    const region = regionForWave(n);
    host.sfx.startMusic(def?.boss ? 'boss' : region === 'spring' ? 'field' : region);
    host.sfx.setAmbience(region);
    host.sfx.setBossPhase(def?.boss ? 1 : 0);
    const regionChanged = region !== host.currentRegion;
    host.currentRegion = region;
    host.renderer.setRegion(region);
    const regionName = REGIONS.find((r) => r.id === region)?.name ?? '';
    host.ui.showBanner(def?.boss ? 'BOSS 来袭' : regionChanged ? regionName : `第 ${n} 波`);
    if (def?.elite) {
      for (let i = 0; i < def.elite; i++) {
        if (host.enemies.length >= MAX_ACTIVE_ENEMIES) break;
        const pos = host.randomSpawnPos(160, 240);
        host.enemies.push(host.makeEnemy(ELITE_TYPE, pos.x, pos.y, true));
      }
    }
    if (def?.boss) {
      const pos = host.randomSpawnPos(150, 210);
      host.enemies.push(host.makeEnemy(def.boss, pos.x, pos.y, false));
    }
  }

export function endWaveFlow(host: FlowHost): void {
    if (host.state !== 'playing') return;
    const maxW = maxWaves(host.mode);
    if (maxW > 0 && host.wave >= maxW) {
      host.finish(true);
      return;
    }
    // Boss 波结束进入商店/升级时，收起 Boss 阶段音层并切回区域音乐
    const waveDefNow = waveDef(host.wave, host.mode);
    if (waveDefNow?.boss) {
      host.sfx.setBossPhase(0);
      const region = host.currentRegion || 'spring';
      host.sfx.startMusic(region === 'spring' ? 'field' : region);
    }
    const p = host.player;
    host.enemies = [];
    host.projectiles = [];
    host.zones = [];
    host.scarecrows = [];
    const harvest = p.stats.harvest;
    if (harvest > 0) {
      p.materials += harvest;
      p.totalMaterials += harvest;
      p.xp += harvest;
    }
    // 处理收获带来的升级
    grantPendingLevels(p);
    // 每两波开一次商店，其余波次直接进入下一波
    const shopTime = host.wave % 2 === 0;
    host.afterLevelup = shopTime ? 'shop' : 'next';
    if (p.pendingLevels > 0) {
      openLevelUpFlow(host);
    } else if (shopTime) {
      enterShopFlow(host);
    } else {
      startWaveFlow(host, host.wave + 1);
    }
  }

export function updateWaveFlow(host: FlowHost, dt: number): void {
    if (host.state !== 'playing') return;
    const def = waveDef(host.wave, host.mode);
    if (!def) return;
    host.waveTime -= dt;
    host.spawnTimer -= dt;
    if (host.spawnTimer <= 0) {
      // 波末 25% 进入“收尾怪潮”：出怪间隔更快并额外多 1 只
      const lateRush = !def.boss && host.waveTime <= def.duration * 0.25;
      host.spawnTimer = def.interval * (lateRush ? 0.7 : 1);
      const count = def.count + (lateRush ? 1 : 0);
      for (let i = 0; i < count; i++) {
        if (host.enemies.length >= MAX_ACTIVE_ENEMIES) break;
        host.spawnEnemy(pickWeighted(def.types, host.rng), false);
      }
    }
    if (!def.boss && host.waveTime <= 0 && host.state === 'playing') {
      endWaveFlow(host);
    }
  }

export function enterShopFlow(host: FlowHost): void {
    host.state = 'shop';
    host.rerolls = 0;
    host.seededRoll(host.wave * 101 + 7, () => rollOffersFlow(host));
    showShopFlow(host);
  }

export function rollOffersFlow(host: FlowHost): void {
    const p = host.player;
    const pool = buildOfferPool({
      weaponIds: WEAPON_IDS,
      weapons: WEAPONS,
      items: ITEMS,
      owned: p.weapons,
      maxSlots: MAX_WEAPON_SLOTS,
      upgradePrice,
    });
    host.offers = pickOffers(host.rng, pool).map(toOffer);
  }

export function showShopFlow(host: FlowHost): void {
    const p = host.player;
    const view: ShopView = {
      wave: host.wave,
      materials: p.materials,
      rerollCost: calcRerollCost(host.rerolls),
      offers: host.offers.map((o) => ({
        id: o.id,
        kind: o.kind,
        name: o.name,
        desc: o.desc,
        price: o.price,
        sold: o.sold,
        tag: o.tag,
        affordable: p.materials >= o.price,
      })),
    };
    host.ui.showShop(view);
  }

export function openLevelUpFlow(host: FlowHost): void {
    // pendingLevels 参与种子：连续升多级时每次三选一使用不同 key，避免重复选项
    host.seededRoll(host.wave * 131 + host.player.level * 17 + host.player.pendingLevels * 53 + 3, () => {
      host.boons = pickBoons(host.rng, ITEMS, 3);
    });
    host.state = 'levelup';
    host.sfx.levelUp();
    host.ui.showLevelUp(host.player.level, host.boons.map((b) => ({ id: b.id, name: b.name, desc: b.desc })));
  }

function grantPendingLevels(p: World['player']): boolean {
  let leveled = false;
  while (true) {
    const need = xpToNext(p.level);
    if (p.xp < need) break;
    p.xp -= need;
    p.level += 1;
    p.pendingLevels += 1;
    leveled = true;
  }
  return leveled;
}

export function checkLevelUpFlow(host: FlowHost): void {
    const p = host.player;
    const leveled = grantPendingLevels(p);
    if (leveled && p.pendingLevels > 0 && host.state === 'playing') {
      host.afterLevelup = 'play';
      openLevelUpFlow(host);
    }
  }

export function buyOfferFlow(host: FlowHost, i: number): void {
    if (host.state !== 'shop') return;
    const offer = host.offers[i];
    if (!offer || offer.sold) return;
    const p = host.player;
    if (p.materials < offer.price) return;
    if (offer.kind === 'weapon') {
      const owned = p.weapons.find((w) => w.id === offer.id);
      if (owned && owned.level >= 4) return;
      if (!owned && p.weapons.length >= MAX_WEAPON_SLOTS) return;
    }
    p.materials -= offer.price;
    offer.sold = true;
    if (offer.kind === 'weapon') {
      const owned = p.weapons.find((w) => w.id === offer.id);
      if (owned) {
        owned.level += 1;
      } else {
        p.weapons.push({ id: offer.id, level: 1, timer: 0 });
      }
      host.discover('weapons', offer.id);
    } else {
      const item = ITEM_MAP[offer.id];
      if (item) item.apply(p.stats, (n) => (p.hp = Math.min(p.stats.maxHp, p.hp + n)));
      host.discover('items', offer.id);
    }
    host.sfx.buy();
    showShopFlow(host);
  }

export function rerollFlow(host: FlowHost): void {
    if (host.state !== 'shop') return;
    const cost = calcRerollCost(host.rerolls);
    if (host.player.materials < cost) return;
    host.player.materials -= cost;
    host.rerolls += 1;
    const rr = host.rerolls;
    host.seededRoll(host.wave * 101 + 7 + rr * 997, () => rollOffersFlow(host));
    showShopFlow(host);
  }

export function nextWaveFlow(host: FlowHost): void {
    if (host.state !== 'shop') return;
    startWaveFlow(host, host.wave + 1);
  }

export function chooseBoonFlow(host: FlowHost, i: number): void {
    if (host.state !== 'levelup') return;
    const item = host.boons[i];
    if (!item) return;
    const p = host.player;
    host.discover('items', item.id);
    item.apply(p.stats, (n) => (p.hp = Math.min(p.stats.maxHp, p.hp + n)));
    p.pendingLevels = Math.max(0, p.pendingLevels - 1);
    if (p.pendingLevels > 0) {
      openLevelUpFlow(host);
      return;
    }
    if (host.afterLevelup === 'shop') {
      host.afterLevelup = 'play';
      enterShopFlow(host);
    } else if (host.afterLevelup === 'next') {
      host.afterLevelup = 'play';
      startWaveFlow(host, host.wave + 1);
    } else {
      host.state = 'playing';
      host.ui.hideOverlay();
    }
  }

