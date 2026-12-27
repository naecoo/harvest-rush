import type { GameAudio } from '../core/audio';
import type { Renderer } from '../render/renderer';
import { ARENA_W, ARENA_H } from '../render/renderer';
import { clamp, DASH_SPEED } from './rules';
import type { Ui, ShopView } from './ui';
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
  type ItemDef,
  type ModeId,
  type RegionId,
  MAX_ACTIVE_ENEMIES,
} from './content';
import { buildOfferPool, pickOffers, pickBoons, toOffer, rerollCost as calcRerollCost } from './economy';
import type { WeaponContext } from './weapons';
import type { EnemyAIContext } from './enemyAI';
import type { CombatContext } from './combatSystems';
import { updateProjectilesSystem, updatePickupsSystem, updateParticlesSystem } from './combatSystems';
import { updateWeaponsSystem, updateBeesSystem, updateScarecrowsSystem } from './weapons';
import { updateEnemyAISystem } from './enemyAI';
import type { PlayerAnimKind } from './playerAnim';
import type {
  AfterImage,
  Effect,
  Enemy,
  FloatText,
  Offer,
  Particle,
  Pickup,
  PlayerState,
  Projectile,
  ScarecrowUnit,
  State,
  Zone,
} from './types';

/** 游戏流程宿主：由 Game 用 getter/setter 桥接自身状态（便于把流程逻辑与状态容器分离） */
export interface FlowHost {
  state: State;
  player: PlayerState;
  enemies: Enemy[];
  projectiles: Projectile[];
  pickups: Pickup[];
  particles: Particle[];
  effects: Effect[];
  floatTexts: FloatText[];
  zones: Zone[];
  afterimages: AfterImage[];
  scarecrows: ScarecrowUnit[];
  offers: Offer[];
  boons: ItemDef[];
  rerolls: number;
  wave: number;
  waveTime: number;
  spawnTimer: number;
  afterLevelup: 'play' | 'shop' | 'next';
  bossJustDied: boolean;
  heartbeatTimer: number;
  currentRegion: RegionId | '';
  mode: ModeId;
  rng: () => number;
  sfx: GameAudio;
  ui: Ui;
  renderer: Renderer;
  playerFrame(kind: PlayerAnimKind, phase?: number): string;
  steerDir(): { x: number; y: number };
  rand(a: number, b: number): number;
  spawnSparks(x: number, y: number, color: number, count: number, speed: number): void;
  seededRoll(key: number, fn: () => void): void;
  makeEnemy(type: string, x: number, y: number, elite: boolean): Enemy;
  randomSpawnPos(minR?: number, maxR?: number): { x: number; y: number };
  spawnEnemy(type: string, elite: boolean): void;
  discover(kind: 'weapons' | 'items' | 'enemies', id: string): string | void;
  finish(win: boolean): void;
  weaponContext(): WeaponContext;
  enemyAIContext(): EnemyAIContext;
  combatContext(): CombatContext;
}

export function stepFlow(host: FlowHost, dt: number): void {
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
      if (host.rng() < 0.8) {
        host.particles.push({
          x: p.x + host.rand(-3, 3),
          y: p.y + host.rand(-5, 5),
          vx: -p.dashDirX * 40 + host.rand(-10, 10),
          vy: -p.dashDirY * 40 + host.rand(-10, 10),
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
        host.particles.push({
          x: p.x + host.rand(-3, 3),
          y: p.y - 7 + host.rand(-2, 2),
          vx: -ax.x * 18 + host.rand(-8, 8),
          vy: -ax.y * 18 + host.rand(-4, 4),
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

    const wctx = host.weaponContext();
    updateWeaponsSystem(wctx, dt);
    updateBeesSystem(wctx, dt);
    updateScarecrowsSystem(wctx, dt);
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
    updateEnemyAISystem(host.enemyAIContext(), dt);
    const cctx = host.combatContext();
    updateProjectilesSystem(cctx, dt);
    updatePickupsSystem(cctx, dt);
    updateParticlesSystem(cctx, dt);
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

    if (host.bossJustDied) {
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
        const pos = host.randomSpawnPos(160, 240);
        host.enemies.push(host.makeEnemy('ladybug', pos.x, pos.y, true));
      }
    }
    if (def?.boss) {
      const pos = host.randomSpawnPos(150, 210);
      host.enemies.push(host.makeEnemy(def.boss, pos.x, pos.y, false));
    }
  }

export function endWaveFlow(host: FlowHost): void {
    const maxW = maxWaves(host.mode);
    if (maxW > 0 && host.wave >= maxW) {
      host.finish(true);
      return;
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
    while (true) {
      const need = xpToNext(p.level);
      if (p.xp < need) break;
      p.xp -= need;
      p.level += 1;
      p.pendingLevels += 1;
    }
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
    if (!def.boss && host.waveTime <= 0) {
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
    host.seededRoll(host.wave * 131 + host.player.level * 17 + 3, () => {
      host.boons = pickBoons(host.rng, ITEMS, 3);
    });
    host.state = 'levelup';
    host.sfx.levelUp();
    host.ui.showLevelUp(host.player.level, host.boons.map((b) => ({ id: b.id, name: b.name, desc: b.desc })));
  }

export function checkLevelUpFlow(host: FlowHost): void {
    const p = host.player;
    let leveled = false;
    while (true) {
      const need = xpToNext(p.level);
      if (p.xp < need) break;
      p.xp -= need;
      p.level += 1;
      p.pendingLevels += 1;
      leveled = true;
    }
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

export function calcRerollCostFlow(host: FlowHost): number {
    return calcRerollCost(host.rerolls);
  }
