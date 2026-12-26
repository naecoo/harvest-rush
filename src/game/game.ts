import { ARENA_W, ARENA_H, VIEW_W, VIEW_H, type Renderer } from '../render/renderer';
import type { Input } from '../core/input';
import type { GameAudio } from '../core/audio';
import {
  ITEMS,
  ITEM_MAP,
  WEAPONS,
  WEAPON_IDS,
  ENEMIES,
  WAVES,
  baseStats,
  xpToNext,
  pickWeighted,
  upgradePrice,
  MAX_WEAPON_SLOTS,
  CHARACTERS,
  MODES,
  waveDef,
  maxWaves,
  dailyKey,
  dailySeed,
  regionForWave,
  REGIONS,
  type RegionId,
  type Stats,
  type ItemDef,
  type ModeId,
} from './content';
import { Ui, type ShopView, type EndView, type MenuView, type CompendiumView } from './ui';
import type { State, Weapon, Bee, Enemy, AfterImage, ProjectileKind, Projectile, Zone, Pickup, Particle, Effect, FloatText, Decor, Offer, PlayerState, ScarecrowUnit, SettingsState } from './types';
import { storage } from '../platform/storage';
import { mulberry32 } from './rng';
import { armorDamage, resolveHit, bossPhaseFor, wetSlowFactor, steerAxis, DASH_COOLDOWN, DASH_TIME, DASH_SPEED, CHILI_FUSE } from './rules';
import { resolvePlayerFrame, type PlayerAnimKind } from './playerAnim';
import { resolveEnemyFrame, type EnemyAnimKind } from './enemyAnim';
import { renderGame } from './gameRender';
import { buildDecorations } from './decor';
import { updateWeaponsSystem, updateBeesSystem, updateScarecrowsSystem, type WeaponContext } from './weapons';
import { updateEnemyAISystem, type EnemyAIContext } from './enemyAI';
import { updateProjectilesSystem, updatePickupsSystem, updateParticlesSystem, type CombatContext } from './combatSystems';
import {
  stepFlow,
  startWaveFlow,
  endWaveFlow,
  buyOfferFlow,
  rerollFlow,
  nextWaveFlow,
  chooseBoonFlow,
  type FlowHost,
} from './gameFlow';
import { META_KEY, SETTINGS_KEY, parseMeta, serializeMeta, parseSettings, serializeSettings } from './meta';
import { rerollCost as calcRerollCost, badgesEarned, buildOfferPool, pickOffers, pickBoons, toOffer } from './economy';
import { triggerCharacterSkill } from './characterSkills';
import { detectDeviceTier } from '../platform/device';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 临时开发开关：为 true 时开放全部角色与模式（不做徽章/通关前置校验），正式发布前可改回 false */
const UNLOCK_ALL = true;


export class Game {
  private state: State = 'menu';
  private player!: PlayerState;
  private enemies: Enemy[] = [];
  private projectiles: Projectile[] = [];
  private pickups: Pickup[] = [];
  private particles: Particle[] = [];
  private effects: Effect[] = [];
  private floatTexts: FloatText[] = [];
  private zones: Zone[] = [];
  private afterimages: AfterImage[] = [];
  private scarecrows: ScarecrowUnit[] = [];
  private decor: Decor[] = [];
  private regionDecor: Record<string, Decor[]> = {};

  private wave = 0;
  private waveTime = 0;
  private spawnTimer = 0;
  private kills = 0;
  private offers: Offer[] = [];
  private boons: ItemDef[] = [];
  private rerolls = 0;
  private afterLevelup: 'play' | 'shop' | 'next' = 'play';
  private bossJustDied = false;
  private time = 0;
  private accum = 0;
  private paused = false;
  private hitStop = 0;
  private heartbeatTimer = 0;
  private rng: () => number = Math.random;
  private runSeed = 0;
  private dailyBest = { date: '', wave: 0 };
  private discovered = {
    weapons: new Set<string>(),
    items: new Set<string>(),
    enemies: new Set<string>(),
  };
  private compendiumOpen = false;
  private helpOpen = false;

  private bestWave = 0;
  private wins = 0;
  private badges = 0;
  private unlocked = new Set<string>();
  private selectedChar = 'ahe';
  private mode: ModeId = 'normal';
  private settings: SettingsState = { master: 2, music: 2, sfx: 2, shake: true, flash: true, particles: true };
  private sfxRemember = 2;
  private currentRegion: RegionId | '' = '';
  private settingsReturn: 'menu' | 'pause' = 'menu';
  private inSettings = false;

  constructor(
    private renderer: Renderer,
    private input: Input,
    private ui: Ui,
    private sfx: GameAudio,
  ) {
    this.loadMeta();
    this.loadSettings();
    this.sfx.setVolume('master', this.settings.master);
    this.sfx.setVolume('music', this.settings.music);
    this.sfx.setVolume('sfx', this.settings.sfx);
    this.input.onPress = (code) => this.handleKey(code);
    this.resetPlayer();
    this.buildDecor();
    this.showMenuView();
    this.renderer.updateCamera(0, 0, 0, true);
  }

  private discover(kind: 'weapons' | 'items' | 'enemies', id: string) {
    const set = this.discovered[kind];
    if (!set.has(id)) {
      set.add(id);
      this.saveMeta();
    }
  }

  openCompendium() {
    if (this.state !== 'menu') return;
    this.compendiumOpen = true;
    this.ui.showCompendium(this.buildCompendiumView());
  }

  closeCompendium() {
    this.compendiumOpen = false;
    this.showMenuView();
  }

  openHelp() {
    if (this.state !== 'menu' || this.compendiumOpen || this.inSettings) return;
    this.helpOpen = true;
    this.ui.showHelp();
  }

  closeHelp() {
    this.helpOpen = false;
    this.showMenuView();
  }

  private buildCompendiumView(): CompendiumView {
    const weapons = WEAPON_IDS.map((id) => {
      const def = WEAPONS[id];
      return {
        icon: 'icon_' + id,
        name: def.name,
        desc: def.desc,
        found: this.discovered.weapons.has(id),
      };
    });
    const items = ITEMS.map((it) => ({
      icon: 'icon_' + it.id,
      name: it.name,
      desc: it.desc,
      found: this.discovered.items.has(it.id),
    }));
    const enemySprite: Record<string, string> = { crow: this.renderer.atlas.frames['crow'] ? 'crow' : 'sparrow' };
    const enemies = Object.keys(ENEMIES).map((type) => {
      const def = ENEMIES[type];
      return {
        icon: enemySprite[type] ?? def.sprite,
        name: def.name,
        desc: `生命 ${def.hp}`,
        found: this.discovered.enemies.has(type),
      };
    });
    const wc = weapons.filter((w) => w.found).length;
    const ic = items.filter((i) => i.found).length;
    const ec = enemies.filter((e) => e.found).length;
    return {
      weapons,
      items,
      enemies,
      counts: {
        weapons: [wc, weapons.length],
        items: [ic, items.length],
        enemies: [ec, enemies.length],
      },
    };
  }

  private showMenuView() {
    this.sfx.setPaused(false);
    this.sfx.startMusic('menu');
    this.sfx.setAmbience(null);
    const chars = CHARACTERS.map((c) => ({
      id: c.id,
      name: c.name,
      cost: c.cost,
      unlocked: UNLOCK_ALL || this.unlocked.has(c.id),
      selected: this.selectedChar === c.id,
    }));
    const sel = CHARACTERS.find((c) => c.id === this.selectedChar) ?? CHARACTERS[0];
    const modes = MODES.map((m) => ({
      id: m.id,
      name: m.name,
      unlocked: UNLOCK_ALL || this.wins >= m.winReq,
      selected: this.mode === m.id,
    }));
    const selMode = MODES.find((m) => m.id === this.mode) ?? MODES[0];
    let modeDesc = `${selMode.name} · ${selMode.desc}`;
    if (this.mode === 'daily') {
      const today = dailyKey();
      const best = this.dailyBest.date === today ? this.dailyBest.wave : 0;
      modeDesc = `每日 · 今日最佳 ${best > 0 ? `第 ${best} 波` : '—'}`;
    }
    const view: MenuView = {
      bestWave: this.bestWave,
      wins: this.wins,
      badges: this.badges,
      chars,
      selectedDesc: `${sel.name} · ${sel.desc}`,
      modes,
      selectedModeDesc: modeDesc,
    };
    this.ui.showMenu(view);
  }

  selectMode(id: string) {
    if (this.state !== 'menu') return;
    const m = MODES.find((x) => x.id === id);
    if (!m || (!UNLOCK_ALL && this.wins < m.winReq)) return;
    this.mode = m.id;
    this.saveMeta();
    this.showMenuView();
  }

  get soundEnabled() {
    return this.settings.sfx > 0;
  }

  toggleSound() {
    if (this.settings.sfx > 0) {
      this.sfxRemember = this.settings.sfx;
      this.settings.sfx = 0;
    } else {
      this.settings.sfx = this.sfxRemember || 2;
    }
    this.sfx.setVolume('sfx', this.settings.sfx);
    this.ui.updateMute(!this.soundEnabled);
    this.saveSettings();
  }

  openSettings() {
    if (this.state === 'menu') this.settingsReturn = 'menu';
    else if (this.state === 'playing' && this.paused) this.settingsReturn = 'pause';
    else return;
    this.inSettings = true;
    this.ui.showSettings({ ...this.settings });
  }

  toggleSetting(key: string) {
    if (key === 'master' || key === 'music' || key === 'sfx') {
      const next = (this.settings[key] + 1) % 4;
      this.settings[key] = next;
      this.sfx.setVolume(key, next);
      if (key === 'sfx') {
        this.ui.updateMute(!this.soundEnabled);
        if (next > 0) this.sfxRemember = next;
      }
      this.saveSettings();
    } else if (key === 'shake') {
      this.settings.shake = !this.settings.shake;
      this.saveSettings();
    } else if (key === 'flash') {
      this.settings.flash = !this.settings.flash;
      this.saveSettings();
    } else if (key === 'particles') {
      this.settings.particles = !this.settings.particles;
      this.saveSettings();
    }
    this.ui.refreshSettings({ ...this.settings });
  }

  closeSettings() {
    this.inSettings = false;
    if (this.settingsReturn === 'pause') this.ui.showPause(this.buildStatsView());
    else this.showMenuView();
  }

  returnToMenu() {
    this.state = 'menu';
    this.helpOpen = false;
    this.compendiumOpen = false;
    this.paused = false;
    this.inSettings = false;
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.effects = [];
    this.floatTexts = [];
    this.zones = [];
    this.scarecrows = [];
    this.afterimages = [];
    this.resetPlayer();
    this.renderer.updateCamera(0, 0, 0, true);
    this.showMenuView();
  }

  selectCharacter(id: string) {
    if (this.state !== 'menu') return;
    const ch = CHARACTERS.find((c) => c.id === id);
    if (!ch) return;
    if (!this.unlocked.has(id)) {
      if (!UNLOCK_ALL) {
        if (this.badges < ch.cost) return;
        this.badges -= ch.cost;
        this.sfx.unlock();
        this.sfx.buy();
      }
      this.unlocked.add(id);
    }
    this.selectedChar = id;
    this.saveMeta();
    this.showMenuView();
  }

  // ───────────────────────── meta ─────────────────────────

  private loadMeta() {
    const m = parseMeta(storage.get(META_KEY), UNLOCK_ALL);
    this.bestWave = m.bestWave;
    this.wins = m.wins;
    this.badges = m.badges;
    this.unlocked = new Set(m.unlocked);
    this.selectedChar = m.selectedChar;
    this.mode = m.mode;
    this.dailyBest = m.dailyBest;
    this.discovered = {
      weapons: new Set(m.discovered.weapons),
      items: new Set(m.discovered.items),
      enemies: new Set(m.discovered.enemies),
    };
  }

  private saveMeta() {
    storage.set(
      META_KEY,
      serializeMeta({
        bestWave: this.bestWave,
        wins: this.wins,
        badges: this.badges,
        unlocked: [...this.unlocked],
        selectedChar: this.selectedChar,
        mode: this.mode,
        dailyBest: this.dailyBest,
        discovered: {
          weapons: [...this.discovered.weapons],
          items: [...this.discovered.items],
          enemies: [...this.discovered.enemies],
        },
      }),
    );
  }

  private loadSettings() {
    this.settings = parseSettings(storage.get(SETTINGS_KEY), detectDeviceTier() === 'low');
  }

  private saveSettings() {
    storage.set(SETTINGS_KEY, serializeSettings(this.settings));
  }

  // ───────────────────────── setup ─────────────────────────

  private resetPlayer() {
    const stats = baseStats();
    const ch = CHARACTERS.find((c) => c.id === this.selectedChar) ?? CHARACTERS[0];
    ch.apply(stats);
    this.player = {
      x: 0,
      y: 0,
      hp: stats.maxHp,
      stats,
      level: 1,
      xp: 0,
      pendingLevels: 0,
      materials: 0,
      totalMaterials: 0,
      weapons: [{ id: ch.weapon, level: 1, timer: 0 }],
      bees: [],
      beeDamage: 7,
      invuln: 0,
      hitFlash: 0,
      faceLeft: false,
      moveTime: 0,
      moving: false,
      attackTimer: 0,
      hurtTimer: 0,
      kx: 0,
      ky: 0,
      stepTimer: 0,
      dashCd: 0,
      dashTime: 0,
      dashDirX: 0,
      dashDirY: 0,
      sprinklerTimer: 0,
    };
  }

  private buildDecor() {
    const built = buildDecorations(this.renderer.atlas);
    this.decor = built.decor;
    this.regionDecor = built.regionDecor;
  }

  // ───────────────────────── public API ─────────────────────────

  startRun() {
    this.runSeed = this.mode === 'daily' ? dailySeed() : (Math.random() * 0xffffffff) >>> 0;
    this.rng = mulberry32(this.runSeed);
    this.resetPlayer();
    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.effects = [];
    this.wave = 0;
    this.kills = 0;
    this.offers = [];
    this.boons = [];
    this.rerolls = 0;
    this.floatTexts = [];
    this.zones = [];
    this.afterimages = [];
    this.scarecrows = [];
    this.afterLevelup = 'play';
    this.bossJustDied = false;
    this.accum = 0;
    this.paused = false;
    this.inSettings = false;
    this.currentRegion = '';
    this.hitStop = 0;
    this.sfx.unlock();
    this.sfx.setPaused(false);
    this.renderer.updateCamera(0, 0, 0, true);
    this.ui.showHud();
    for (const w of this.player.weapons) this.discover('weapons', w.id);
    this.startWave(1);
  }

  pause() {
    this.setPaused(true);
  }

  resume() {
    this.setPaused(false);
  }

  private setPaused(p: boolean) {
    if (this.state !== 'playing' || this.paused === p) return;
    this.paused = p;
    this.sfx.setPaused(p);
    this.inSettings = false;
    this.accum = 0;
    if (p) this.ui.showPause(this.buildStatsView());
    else this.ui.hideOverlay();
  }

  private playerFrame(kind: PlayerAnimKind = 'idle', phase = 0): string {
    return resolvePlayerFrame(this.selectedChar, kind, phase, {
      frames: this.renderer.atlas.frames,
      overridden: this.renderer.atlas.overridden,
    });
  }

  private weaponContext(): WeaponContext {
    return {
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      effects: this.effects,
      scarecrows: this.scarecrows,
      sfx: this.sfx,
      time: this.time,
      rand: (a, b) => this.rand(a, b),
      rng: () => this.rng(),
      hurtEnemy: (e, raw, fire, knock) => this.hurtEnemy(e, raw, fire, knock),
      nearestEnemy: (x, y, max) => this.nearestEnemy(x, y, max),
      spawnSparks: (x, y, c, n, s) => this.spawnSparks(x, y, c, n, s),
      punch: (a) => this.punch(a),
      shake: (m, d) => this.shake(m, d),
    };
  }

  private enemyAIContext(): EnemyAIContext {
    return {
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      effects: this.effects,
      sfx: this.sfx,
      time: this.time,
      rng: () => this.rng(),
      rand: (a, b) => this.rand(a, b),
      hurtPlayer: (raw, sx, sy) => this.hurtPlayer(raw, sx, sy),
      killEnemy: (e) => this.killEnemy(e),
      makeEnemy: (type, x, y, elite) => this.makeEnemy(type, x, y, elite),
      randomSpawnPos: (minR, maxR) => this.randomSpawnPos(minR, maxR),
      spawnSparks: (x, y, c, n, s) => this.spawnSparks(x, y, c, n, s),
      updateBossPhase: (e) => this.updateBossPhase(e),
    };
  }

  private combatContext(): CombatContext {
    return {
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      pickups: this.pickups,
      particles: this.particles,
      effects: this.effects,
      floatTexts: this.floatTexts,
      zones: this.zones,
      afterimages: this.afterimages,
      sfx: this.sfx,
      rng: () => this.rng(),
      rand: (a, b) => this.rand(a, b),
      hurtEnemy: (e, raw, fire, knock) => this.hurtEnemy(e, raw, fire, knock),
      hurtPlayer: (raw, sx, sy) => this.hurtPlayer(raw, sx, sy),
      spawnSparks: (x, y, c, n, s) => this.spawnSparks(x, y, c, n, s),
      shake: (m, d) => this.shake(m, d),
    };
  }

  private step(dt: number) {
    stepFlow(this.flowHost(), dt);
  }

  startWave(n: number) {
    startWaveFlow(this.flowHost(), n);
  }

  endWave() {
    endWaveFlow(this.flowHost());
  }

  buyOffer(i: number) {
    buyOfferFlow(this.flowHost(), i);
  }

  reroll() {
    rerollFlow(this.flowHost());
  }

  nextWave() {
    nextWaveFlow(this.flowHost());
  }

  chooseBoon(i: number) {
    chooseBoonFlow(this.flowHost(), i);
  }

  private flowHost(): FlowHost {
    const g = this;
    return {
      get state() { return g.state; },
      set state(v) { g.state = v; },
      get player() { return g.player; },
      get enemies() { return g.enemies; },
      set enemies(v) { g.enemies = v; },
      get projectiles() { return g.projectiles; },
      set projectiles(v) { g.projectiles = v; },
      get pickups() { return g.pickups; },
      set pickups(v) { g.pickups = v; },
      get particles() { return g.particles; },
      set particles(v) { g.particles = v; },
      get effects() { return g.effects; },
      set effects(v) { g.effects = v; },
      get floatTexts() { return g.floatTexts; },
      set floatTexts(v) { g.floatTexts = v; },
      get zones() { return g.zones; },
      set zones(v) { g.zones = v; },
      get afterimages() { return g.afterimages; },
      set afterimages(v) { g.afterimages = v; },
      get scarecrows() { return g.scarecrows; },
      set scarecrows(v) { g.scarecrows = v; },
      get offers() { return g.offers; },
      set offers(v) { g.offers = v; },
      get boons() { return g.boons; },
      set boons(v) { g.boons = v; },
      get rerolls() { return g.rerolls; },
      set rerolls(v) { g.rerolls = v; },
      get wave() { return g.wave; },
      set wave(v) { g.wave = v; },
      get waveTime() { return g.waveTime; },
      set waveTime(v) { g.waveTime = v; },
      get spawnTimer() { return g.spawnTimer; },
      set spawnTimer(v) { g.spawnTimer = v; },
      get afterLevelup() { return g.afterLevelup; },
      set afterLevelup(v) { g.afterLevelup = v; },
      get bossJustDied() { return g.bossJustDied; },
      set bossJustDied(v) { g.bossJustDied = v; },
      get heartbeatTimer() { return g.heartbeatTimer; },
      set heartbeatTimer(v) { g.heartbeatTimer = v; },
      get currentRegion() { return g.currentRegion; },
      set currentRegion(v) { g.currentRegion = v; },
      get mode() { return g.mode; },
      get rng() { return g.rng; },
      get sfx() { return g.sfx; },
      get ui() { return g.ui; },
      get renderer() { return g.renderer; },
      playerFrame: (kind, phase) => g.playerFrame(kind, phase ?? 0),
      steerDir: () => g.steerDir(),
      rand: (a, b) => g.rand(a, b),
      spawnSparks: (x, y, c, n, s) => g.spawnSparks(x, y, c, n, s),
      seededRoll: (key, fn) => g.seededRoll(key, fn),
      makeEnemy: (type, x, y, elite) => g.makeEnemy(type, x, y, elite),
      randomSpawnPos: (minR, maxR) => g.randomSpawnPos(minR, maxR),
      spawnEnemy: (type, elite) => g.spawnEnemy(type, elite),
      discover: (kind, id) => g.discover(kind, id),
      finish: (win) => g.finish(win),
      weaponContext: () => g.weaponContext(),
      enemyAIContext: () => g.enemyAIContext(),
      combatContext: () => g.combatContext(),
    };
  }

  private buildStatsView(): [string, string][] {
    const s = this.player.stats;
    const ch = CHARACTERS.find((c) => c.id === this.selectedChar);
    return [
      ['角色', ch ? ch.name : '阿禾'],
      ['最大生命', `${Math.round(s.maxHp)}`],
      ['伤害', `${Math.round(s.damageMult * 100)}%`],
      ['攻击速度', `${Math.round(s.attackSpeed * 100)}%`],
      ['暴击率', `${Math.round(s.crit * 100)}%`],
      ['暴击伤害', `${Math.round(s.critDmg * 100)}%`],
      ['护甲', `${s.armor}`],
      ['移动速度', `${Math.round(s.moveSpeed * 100)}%`],
      ['拾取范围', `${Math.round(s.pickupRange)}`],
      ['每秒回复', `${s.regen.toFixed(1)}`],
      ['每波收获', `${s.harvest}`],
      ['受击反伤', `${s.thorns}`],
      ['灼烧', `${s.burn}/s`],
      ['击杀迸发', `${s.dandelion}`],
      ['湿润概率', `${Math.round(s.wetChance * 100)}%`],
      ['湿润增伤', `+${Math.round((s.wetDamageMult - 1) * 100)}%`],
      ['蜜蜂', `${s.beeBonus} · +${Math.round((s.beeDmgMult - 1) * 100)}%`],
    ];
  }

  private shake(mag: number, dur = 0.25) {
    if (this.settings.shake) this.renderer.addShake(mag, dur);
  }

  private rand(a: number, b: number) {
    return a + this.rng() * (b - a);
  }

  /** 使用独立种子流执行一次随机过程（用于每日挑战的商店/天赋确定性） */
  private seededRoll(key: number, fn: () => void) {
    const saved = this.rng;
    this.rng = mulberry32((this.runSeed ^ Math.imul(key, 0x9e3779b1)) >>> 0);
    fn();
    this.rng = saved;
  }

  requestDash() {
    if (this.state === 'playing' && !this.paused) this.tryDash();
  }

  private punch(amount: number) {
    if (this.settings.shake) this.renderer.zoomPunch(amount);
  }

  /** 输入方向：键盘/手柄/触屏/鼠标（按住左键朝光标）统一入口 */
  private steerDir(): { x: number; y: number } {
    if (this.input.isUsingMouse) {
      const p = this.player;
      const target = this.input.mouseWorldTarget(this.renderer.camX, this.renderer.camY, VIEW_W, VIEW_H);
      return target ? steerAxis(target.x, target.y, p.x, p.y, 6) : { x: 0, y: 0 };
    }
    return this.input.axis();
  }

  private tryDash() {
    const p = this.player;
    if (p.dashCd > 0 || p.dashTime > 0) return;
    let dx = 0;
    let dy = 0;
    if (this.input.isUsingMouse) {
      const target = this.input.mouseWorldTarget(this.renderer.camX, this.renderer.camY, VIEW_W, VIEW_H, true);
      const m = target ? steerAxis(target.x, target.y, p.x, p.y, 6) : { x: 0, y: 0 };
      dx = m.x;
      dy = m.y;
    } else {
      const ax = this.input.axis();
      dx = ax.x;
      dy = ax.y;
    }
    if (dx === 0 && dy === 0) {
      dx = p.faceLeft ? -1 : 1;
      dy = 0;
    }
    const len = Math.hypot(dx, dy) || 1;
    p.dashDirX = dx / len;
    p.dashDirY = dy / len;
    p.dashTime = DASH_TIME;
    p.dashCd = DASH_COOLDOWN;
    p.invuln = Math.max(p.invuln, 0.24);
    p.faceLeft = p.dashDirX < 0;
    this.sfx.dash();
    this.spawnSparks(p.x, p.y, 0xfff3d6, 6, 90);
    triggerCharacterSkill(this.selectedChar, this.weaponContext(), p.dashDirX, p.dashDirY);
  }

  private handleKey(code: string) {
    if (code === 'KeyM') {
      this.toggleSound();
      return;
    }
    if (code === 'KeyH' && this.state === 'menu' && !this.compendiumOpen && !this.inSettings && !this.helpOpen) {
      this.openHelp();
      return;
    }
    if (this.helpOpen) {
      if (code === 'Escape') this.closeHelp();
      return;
    }
    if (this.compendiumOpen) {
      if (code === 'Escape') this.closeCompendium();
      return;
    }
    if (this.inSettings) {
      if (code === 'Escape') this.closeSettings();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.state === 'playing') this.setPaused(!this.paused);
      return;
    }
    if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      if (this.state === 'playing' && !this.paused) this.tryDash();
      return;
    }
    if (this.state !== 'levelup') return;
    const map: Record<string, number> = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };
    if (code in map) this.chooseBoon(map[code]);
  }

  // ───────────────────────── waves & shop ─────────────────────────

  private finish(win: boolean) {
    this.state = win ? 'win' : 'gameover';
    if (win) this.wins += 1;
    if (this.wave > this.bestWave) this.bestWave = this.wave;
    const earned = badgesEarned(this.wave, win, this.mode);
    this.badges += earned;
    if (this.mode === 'daily') {
      const today = dailyKey();
      const reached = win ? maxWaves('daily') : this.wave;
      if (this.dailyBest.date !== today || reached > this.dailyBest.wave) {
        this.dailyBest = { date: today, wave: reached };
      }
    }
    this.saveMeta();
    this.sfx.stopMusic();
    this.sfx.setPaused(false);
    if (win) this.sfx.win();
    else this.sfx.gameOver();
    const view: EndView = {
      win,
      wave: win ? maxWaves(this.mode) || this.wave : this.wave,
      waveTotal: maxWaves(this.mode),
      level: this.player.level,
      kills: this.kills,
      totalMaterials: this.player.totalMaterials,
      badgesEarned: earned,
      badgesTotal: this.badges,
      seed: this.runSeed.toString(16).toUpperCase().padStart(8, '0'),
      modeName: MODES.find((m) => m.id === this.mode)?.name ?? this.mode,
    };
    this.ui.showEnd(view);
  }

  // ───────────────────────── level up ─────────────────────────

  // ───────────────────────── spawning ─────────────────────────

  private randomSpawnPos(minR = 270, maxR = 340): { x: number; y: number } {
    const p = this.player;
    const a = this.rng() * Math.PI * 2;
    const r = this.rand(minR, maxR);
    return {
      x: clamp(p.x + Math.cos(a) * r, -ARENA_W / 2 + 16, ARENA_W / 2 - 16),
      y: clamp(p.y + Math.sin(a) * r, -ARENA_H / 2 + 16, ARENA_H / 2 - 16),
    };
  }

  private makeEnemy(type: string, x: number, y: number, elite: boolean): Enemy {
    const def = ENEMIES[type];
    const isBoss = type === 'vole' || type === 'crow' || type === 'kingsui';
    let hp = def.hp * (1 + 0.09 * Math.max(0, this.wave - 1));
    if (isBoss) {
      const tier = (base: number) => Math.pow(1.75, Math.floor(Math.max(0, this.wave - base) / 20));
      if (type === 'kingsui') {
        hp = 1600 * tier(20);
      } else if (type === 'crow') {
        hp = 1000 * (this.wave < 20 ? 0.8 : 1) * tier(20);
      } else {
        const early = this.wave < 10 ? 0.75 : 1;
        hp = 420 * early * tier(10);
      }
    }
    if (elite) hp *= 12;
    if (this.mode === 'hard') hp *= 1.3;
    const frames = this.renderer.atlas.frames;
    const sprite = def.sprite === 'crow' && !frames['crow'] ? 'sparrow' : def.sprite === 'kingsui' && !frames['kingsui'] ? 'vole' : def.sprite;
    return {
      type,
      x,
      y,
      hp,
      maxHp: hp,
      speed: def.speed * (elite ? 0.8 : 1) * (this.mode === 'hard' ? 1.1 : 1),
      radius: def.radius * (elite ? 1.45 : 1),
      damage: def.damage * (elite ? 1.5 : 1) * (this.mode === 'hard' ? 1.25 : 1),
      drop: def.drop * (elite ? 5 : 1) * (this.mode === 'hard' ? 1.2 : 1),
      sprite,
      scale: def.scale * (elite ? 1.45 : 1),
      flash: 0,
      hurtT: 0,
      elite,
      boss: isBoss,
      shootTimer: this.rand(1, 2.2),
      dashTimer: this.rand(2.5, 4.5),
      dashTime: 0,
      dashVx: 0,
      dashVy: 0,
      spawnTimer: 2.5,
      dead: false,
      phase: this.rng() * Math.PI * 2,
      kx: 0,
      ky: 0,
      spawnT: 0,
      windup: 0,
      dashDirX: 0,
      dashDirY: 0,
      burnTime: 0,
      burnDps: 0,
      volleyTimer: this.rand(1.5, 3),
      wetTime: 0,
      bossPhase: 1,
      windupKind: '',
    };
  }

  private spawnEnemy(type: string, elite: boolean) {
    const pos = this.randomSpawnPos();
    this.enemies.push(this.makeEnemy(type, pos.x, pos.y, elite));
  }

  private updateBossPhase(e: Enemy): number {
    const want = bossPhaseFor(e.hp, e.maxHp);
    if (want > e.bossPhase) {
      e.bossPhase = want;
      this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.45, maxLife: 0.45, radius: 84 });
      this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 46, color: 0xff9a6a });
      this.spawnSparks(e.x, e.y, 0xffd75e, 16, 150);
      this.shake(4, 0.3);
      this.punch(0.04);
      this.hitStop = Math.max(this.hitStop, 0.05);
      this.sfx.explode();
      e.flash = 0.3;
      this.sfx.setBossPhase(e.bossPhase);
    }
    return e.bossPhase;
  }

  private nearestEnemy(x: number, y: number, maxDist: number): Enemy | null {
    let best: Enemy | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  // ───────────────────────── combat ─────────────────────────

  private hurtEnemy(e: Enemy, raw: number, fire = false, knock = 1) {
    if (e.dead) return;
    const hit = resolveHit(raw, this.player.stats, this.rng(), fire, e.wetTime > 0);
    const dmg = hit.dmg;
    const crit = hit.crit;
    if (hit.evaporated) {
      e.wetTime = 0;
      this.spawnSparks(e.x, e.y, 0xdff4ff, 8, 80);
    }
    e.hp -= dmg;
    e.flash = 0.12;
    e.hurtT = 0.14;
    // 击退
    const ang = Math.atan2(e.y - this.player.y, e.x - this.player.x);
    const kb = (crit ? 130 : 75) * knock * (e.boss ? 0.12 : e.elite ? 0.45 : 1);
    e.kx += Math.cos(ang) * kb;
    e.ky += Math.sin(ang) * kb;
    this.spawnDamageText(e.x, e.y + e.radius + 8, dmg, crit);
    this.spawnSparks(e.x, e.y, crit ? 0xffd75e : 0xfff2c0, crit ? 6 : 3, 80);
    if (this.player.stats.burn > 0) {
      e.burnTime = Math.max(e.burnTime, 2);
      e.burnDps = Math.max(e.burnDps, this.player.stats.burn);
    }
    if (crit) {
      this.hitStop = Math.max(this.hitStop, 0.022);
      this.sfx.crit();
      this.punch(0.018);
    } else {
      this.sfx.hit();
    }
    // 喷嘴：命中概率施加湿润（配合火焰/蒸发或雨滴瓶增伤）
    const wetChance = this.player.stats.wetChance;
    if (e.hp > 0 && wetChance > 0 && e.wetTime <= 0 && this.rng() < wetChance) {
      e.wetTime = Math.max(e.wetTime, 1.8);
      this.spawnSparks(e.x, e.y, 0xa6d8ff, 3, 60);
    }
    if (e.hp <= 0) this.killEnemy(e);
  }

  private spawnDamageText(x: number, y: number, amount: number, crit: boolean) {
    this.floatTexts.push({
      x: x + this.rand(-4, 4),
      y,
      vy: 28,
      life: 0.55,
      maxLife: 0.55,
      text: String(Math.max(1, Math.round(amount))),
      color: crit ? 0xffd75e : 0xfff6dc,
      crit,
    });
  }

  private killEnemy(e: Enemy) {
    if (e.dead) return;
    e.dead = true;
    this.kills += 1;
    this.discover('enemies', e.type);
    this.spawnPickups(e.x, e.y, e.drop);
    this.spawnSparks(e.x, e.y, e.boss ? 0xffe58a : 0xfff2c0, e.boss ? 30 : 9, e.boss ? 160 : 100);
    this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.25, maxLife: 0.25, radius: e.boss ? 64 : e.radius * 3 });
    const seeds = this.player.stats.dandelion;
    if (seeds > 0 && !e.boss) {
      for (let i = 0; i < seeds; i++) {
        const a = (Math.PI * 2 * i) / seeds + this.rng() * 0.5;
        this.projectiles.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 220,
          vy: Math.sin(a) * 220,
          radius: 5,
          damage: 5,
          life: 0.5,
          friendly: true,
          scale: 1.05,
          dead: false,
          kind: 'seed',
          age: 0,
        });
      }
    }
    if (e.boss) {
      this.bossJustDied = true;
      this.shake(6, 0.5);
      this.punch(0.05);
      this.hitStop = 0.1;
      this.sfx.bossDie();
    } else {
      this.sfx.enemyDie();
    }
  }

  private spawnPickups(x: number, y: number, total: number) {
    const n = Math.min(8, Math.max(1, Math.ceil(total / 3)));
    const per = total / n;
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = this.rand(25, 85);
      this.pickups.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, value: per, age: 0, dead: false });
    }
  }

  private spawnSparks(x: number, y: number, color: number, count: number, speed: number) {
    if (!this.settings.particles) return;
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = this.rand(speed * 0.3, speed);
      const life = this.rand(0.22, 0.5);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        maxLife: life,
        size: this.rand(2, 4),
        color,
      });
    }
  }

  private hurtPlayer(raw: number, srcX?: number, srcY?: number) {
    const p = this.player;
    if (p.invuln > 0 || this.state !== 'playing') return;
    const dmg = armorDamage(raw, p.stats.armor);
    p.hp -= dmg;
    p.invuln = 0.6;
    p.hurtTimer = 0.28;
    p.hitFlash = this.settings.flash ? 0.18 : 0.06;
    this.shake(4, 0.25);
    this.punch(0.03);
    if (this.settings.flash) this.ui.flashHurt();
    this.sfx.hurt();
    if (srcX !== undefined && srcY !== undefined) {
      const a = Math.atan2(p.y - srcY, p.x - srcX);
      p.kx += Math.cos(a) * 180;
      p.ky += Math.sin(a) * 180;
    }
    this.spawnSparks(p.x, p.y, 0xff7a5c, 8, 100);
    if (p.stats.thorns > 0) {
      for (const e of this.enemies.slice()) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 72 + e.radius) {
          this.hurtEnemy(e, p.stats.thorns);
        }
      }
      this.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.22, maxLife: 0.22, radius: 70 });
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.finish(false);
    }
  }

  // ───────────────────────── update ─────────────────────────

  update(dt: number) {
    this.time += dt;
    if (this.state === 'playing') {
      if (this.paused) {
        this.accum = 0;
        return;
      }
      if (this.hitStop > 0) {
        this.hitStop = Math.max(0, this.hitStop - dt);
        this.accum = 0;
        return;
      }
      this.accum += dt;
      let steps = 0;
      while (this.accum >= 1 / 60 && steps < 5 && this.state === 'playing') {
        this.accum -= 1 / 60;
        this.step(1 / 60);
        steps += 1;
      }
      if (steps >= 5) this.accum = 0;
    } else {
      this.accum = 0;
    }
  }

  // ───────────────────────── render ─────────────────────────

  render(dt: number) {
    renderGame(this.renderer, this.ui, {
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      pickups: this.pickups,
      particles: this.particles,
      effects: this.effects,
      floatTexts: this.floatTexts,
      zones: this.zones,
      afterimages: this.afterimages,
      scarecrows: this.scarecrows,
      decor: this.decor,
      regionDecor: this.regionDecor,
      selectedChar: this.selectedChar,
      settings: this.settings,
      currentRegion: this.currentRegion,
      mode: this.mode,
      state: this.state,
      wave: this.wave,
      waveTime: this.waveTime,
      time: this.time,
    }, dt);
  }
}
