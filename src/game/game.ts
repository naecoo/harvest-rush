import { ARENA_W, ARENA_H, VIEW_W, VIEW_H, type Renderer } from '../render/renderer';
import type { Input } from '../core/input';
import type { Sfx } from '../core/audio';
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
import { storage } from '../platform/storage';
import { mulberry32 } from './rng';
import { armorDamage, resolveHit, bossPhaseFor, wetSlowFactor, steerAxis } from './rules';
import { resolvePlayerFrame, type PlayerAnimKind } from './playerAnim';
import { resolveEnemyFrame, type EnemyAnimKind } from './enemyAnim';

type State = 'menu' | 'playing' | 'levelup' | 'shop' | 'gameover' | 'win';

interface Weapon {
  id: string;
  level: number;
  timer: number;
}

interface Bee {
  angle: number;
  x: number;
  y: number;
  hitTimer: number;
}

interface Enemy {
  type: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  damage: number;
  drop: number;
  sprite: string;
  scale: number;
  flash: number;
  elite: boolean;
  boss: boolean;
  shootTimer: number;
  dashTimer: number;
  dashTime: number;
  dashVx: number;
  dashVy: number;
  spawnTimer: number;
  dead: boolean;
  phase: number;
  kx: number;
  ky: number;
  spawnT: number;
  windup: number;
  dashDirX: number;
  dashDirY: number;
  burnTime: number;
  burnDps: number;
  volleyTimer: number;
  wetTime: number;
  bossPhase: number;
  windupKind: string;
  hurtT: number;
}

interface AfterImage {
  x: number;
  y: number;
  frame: string;
  flip: boolean;
  rot: number;
  life: number;
  maxLife: number;
}

type ProjectileKind = 'seed' | 'enemy' | 'boomerang' | 'chili';

interface Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  friendly: boolean;
  scale: number;
  dead: boolean;
  kind?: ProjectileKind;
  age?: number;
  sx?: number;
  sy?: number;
  tx?: number;
  ty?: number;
  hitSet?: Set<Enemy>;
}

interface Zone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tick: number;
}

interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  age: number;
  dead: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

interface Effect {
  kind: 'slash' | 'ring';
  x: number;
  y: number;
  rot: number;
  life: number;
  maxLife: number;
  radius: number;
  color?: number;
}

interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: number;
  crit: boolean;
}

interface Decor {
  frame: string;
  x: number;
  y: number;
  scale: number;
  w: number;
  h: number;
}

interface Offer {
  kind: 'weapon' | 'item';
  id: string;
  name: string;
  desc: string;
  price: number;
  tag: string;
  sold: boolean;
}

interface PlayerState {
  x: number;
  y: number;
  hp: number;
  stats: Stats;
  level: number;
  xp: number;
  pendingLevels: number;
  materials: number;
  totalMaterials: number;
  weapons: Weapon[];
  bees: Bee[];
  beeDamage: number;
  invuln: number;
  hitFlash: number;
  faceLeft: boolean;
  moveTime: number;
  moving: boolean;
  attackTimer: number;
  hurtTimer: number;
  kx: number;
  ky: number;
  stepTimer: number;
  dashCd: number;
  dashTime: number;
  dashDirX: number;
  dashDirY: number;
  sprinklerTimer: number;
}

interface ScarecrowUnit {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  timer: number;
  level: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** 临时开发开关：为 true 时开放全部角色与模式（不做徽章/通关前置校验），正式发布前可改回 false */
const UNLOCK_ALL = true;

const META_KEY = 'harvest_rush_meta_v1';
const SETTINGS_KEY = '{{SECRET_kw8j06fe}}';

interface SettingsState {
  volume: number;
  sound: boolean;
  music: boolean;
  shake: boolean;
  particles: boolean;
}
const DASH_COOLDOWN = 2.2;
const DASH_TIME = 0.14;
const DASH_SPEED = 620;
const CHILI_FUSE = 0.42;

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

  private bestWave = 0;
  private wins = 0;
  private badges = 0;
  private unlocked = new Set<string>();
  private selectedChar = 'ahe';
  private mode: ModeId = 'normal';
  private settings: SettingsState = { volume: 1, sound: true, music: true, shake: true, particles: true };
  private currentRegion: RegionId | '' = '';
  private settingsReturn: 'menu' | 'pause' = 'menu';
  private inSettings = false;

  constructor(
    private renderer: Renderer,
    private input: Input,
    private ui: Ui,
    private sfx: Sfx,
  ) {
    this.loadMeta();
    this.loadSettings();
    this.sfx.setVolume(this.settings.volume);
    this.sfx.setSfxEnabled(this.settings.sound);
    this.sfx.setMusicEnabled(this.settings.music);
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
    return this.settings.sound;
  }

  toggleSound() {
    this.settings.sound = !this.settings.sound;
    this.sfx.setSfxEnabled(this.settings.sound);
    this.ui.updateMute(!this.settings.sound);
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
    if (key === 'sound') {
      this.toggleSound();
    } else if (key === 'music') {
      this.settings.music = !this.settings.music;
      this.sfx.setMusicEnabled(this.settings.music);
      this.saveSettings();
    } else if (key === 'volume') {
      this.settings.volume = (this.settings.volume + 1) % 3;
      this.sfx.setVolume(this.settings.volume);
      this.saveSettings();
    } else if (key === 'shake') {
      this.settings.shake = !this.settings.shake;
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
    this.sfx.stopMusic();
    this.state = 'menu';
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
    try {
      const raw = storage.get(META_KEY);
      if (raw) {
        const data = JSON.parse(raw) as {
          bestWave?: number;
          wins?: number;
          badges?: number;
          unlocked?: string[];
          selected?: string;
          mode?: string;
          dailyBest?: { date?: string; wave?: number };
          discovered?: { weapons?: string[]; items?: string[]; enemies?: string[] };
        };
        this.bestWave = data.bestWave ?? 0;
        this.wins = data.wins ?? 0;
        this.badges = data.badges ?? 0;
        this.unlocked = new Set(data.unlocked ?? []);
        this.selectedChar = data.selected ?? 'ahe';
        if (['normal', 'hard', 'endless', 'short', 'daily'].includes(data.mode ?? '')) {
          this.mode = data.mode as ModeId;
        }
        this.dailyBest = {
          date: data.dailyBest?.date ?? '',
          wave: data.dailyBest?.wave ?? 0,
        };
        this.discovered = {
          weapons: new Set(data.discovered?.weapons ?? []),
          items: new Set(data.discovered?.items ?? []),
          enemies: new Set(data.discovered?.enemies ?? []),
        };
      }
    } catch {
      /* ignore */
    }
    for (const c of CHARACTERS) {
      if (c.cost === 0 || UNLOCK_ALL) this.unlocked.add(c.id);
    }
    if (!this.unlocked.has(this.selectedChar)) this.selectedChar = 'ahe';
    const mdef = MODES.find((m) => m.id === this.mode);
    if (!mdef || (!UNLOCK_ALL && this.wins < mdef.winReq)) this.mode = 'normal';
  }

  private saveMeta() {
    try {
      storage.set(
        META_KEY,
        JSON.stringify({
          bestWave: this.bestWave,
          wins: this.wins,
          badges: this.badges,
          unlocked: [...this.unlocked],
          selected: this.selectedChar,
          mode: this.mode,
          dailyBest: this.dailyBest,
          discovered: {
            weapons: [...this.discovered.weapons],
            items: [...this.discovered.items],
            enemies: [...this.discovered.enemies],
          },
        }),
      );
    } catch {
      /* ignore */
    }
  }

  private loadSettings() {
    try {
      const raw = storage.get(SETTINGS_KEY);
      if (raw) {
        const d = JSON.parse(raw) as Partial<SettingsState>;
        this.settings = {
          volume: typeof d.volume === 'number' ? Math.max(0, Math.min(2, Math.round(d.volume))) : 1,
          sound: d.sound ?? true,
          music: d.music ?? true,
          shake: d.shake ?? true,
          particles: d.particles ?? true,
        };
      }
    } catch {
      /* ignore */
    }
  }

  private saveSettings() {
    try {
      storage.set(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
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
      beeDamage: 6,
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
    let seed = 1357911;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const atlas = this.renderer.atlas;
    const add = (frame: string, x: number, y: number, scale: number) => {
      const f = atlas.frames[frame];
      if (!f) return;
      this.decor.push({ frame, x, y, scale, w: f.w * scale, h: f.h * scale });
    };

    for (let i = 0; i < 240; i++) {
      const x = (rnd() - 0.5) * (ARENA_W - 40);
      const y = (rnd() - 0.5) * (ARENA_H - 40);
      if (Math.hypot(x, y) < 46) continue;
      const r = rnd();
      if (r < 0.4) {
        add('grass', x, y, 1);
      } else if (r < 0.6) {
        add(rnd() < 0.5 ? 'flower_k' : rnd() < 0.5 ? 'flower_y' : 'flower_w', x, y, 1);
      } else if (r < 0.74) {
        add('bush', x, y, 0.85 + rnd() * 0.45);
      } else if (r < 0.83) {
        add('rock', x, y, 0.85 + rnd() * 0.35);
      } else if (r < 0.93) {
        add('wheat', x, y, 0.9 + rnd() * 0.25);
      } else {
        add('hay', x, y, 0.9 + rnd() * 0.2);
      }
    }

    // 树木
    let trees = 0;
    let guard = 0;
    while (trees < 14 && guard++ < 200) {
      const x = (rnd() - 0.5) * (ARENA_W - 120);
      const y = (rnd() - 0.5) * (ARENA_H - 120);
      if (Math.hypot(x, y) < 120) continue;
      const scale = 0.8 + rnd() * 0.35;
      add('tree', x, y, scale);
      add('shadow', x, y - 18 * scale, 2.6 * scale);
      trees++;
    }

    // 四周边界灌木
    for (let x = -ARENA_W / 2 + 24; x <= ARENA_W / 2 - 24; x += 46) {
      add('bush', x + (rnd() - 0.5) * 10, ARENA_H / 2 - 8 + (rnd() - 0.5) * 6, 1.05 + rnd() * 0.25);
      add('bush', x + (rnd() - 0.5) * 10, -ARENA_H / 2 + 8 + (rnd() - 0.5) * 6, 1.05 + rnd() * 0.25);
    }
    for (let y = -ARENA_H / 2 + 40; y <= ARENA_H / 2 - 40; y += 46) {
      add('bush', -ARENA_W / 2 + 8 + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 10, 1.05 + rnd() * 0.25);
      add('bush', ARENA_W / 2 - 8 + (rnd() - 0.5) * 6, y + (rnd() - 0.5) * 10, 1.05 + rnd() * 0.25);
    }

    // 区域专属装饰（按当前区域显示）
    const addReg = (region: string, frame: string, x: number, y: number, scale = 1) => {
      const f = atlas.frames[frame];
      if (!f) return;
      (this.regionDecor[region] ??= []).push({ frame, x, y, scale, w: f.w * scale, h: f.h * scale });
    };
    const scatter = (region: string, frame: string, count: number, scale: number, minR = 70) => {
      let placed = 0;
      let guard2 = 0;
      while (placed < count && guard2++ < count * 20) {
        const x = (rnd() - 0.5) * (ARENA_W - 130);
        const y = (rnd() - 0.5) * (ARENA_H - 130);
        if (Math.hypot(x, y) < minR) continue;
        addReg(region, frame, x, y, scale * (0.9 + rnd() * 0.25));
        placed++;
      }
    };
    scatter('spring', 'flowerbed', 8, 1);
    scatter('summer', 'pond', 4, 1, 110);
    scatter('summer', 'lilypad', 10, 1, 60);
    scatter('autumn', 'pumpkinpatch', 8, 1);
    scatter('winter', 'snowpile', 10, 1);
    scatter('moon', 'moonflower', 12, 1);
    scatter('moon', 'pond', 2, 1.1, 120);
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
    this.renderer.updateCamera(0, 0, 0, true);
    this.ui.showHud();
    for (const w of this.player.weapons) this.discover('weapons', w.id);
    this.startWave(1);
  }

  buyOffer(i: number) {
    if (this.state !== 'shop') return;
    const offer = this.offers[i];
    if (!offer || offer.sold) return;
    const p = this.player;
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
      this.discover('weapons', offer.id);
    } else {
      const item = ITEM_MAP[offer.id];
      if (item) item.apply(p.stats, (n) => (p.hp = Math.min(p.stats.maxHp, p.hp + n)));
      this.discover('items', offer.id);
    }
    this.sfx.buy();
    this.showShop();
  }

  reroll() {
    if (this.state !== 'shop') return;
    const cost = this.rerollCost();
    if (this.player.materials < cost) return;
    this.player.materials -= cost;
    this.rerolls += 1;
    const rr = this.rerolls;
    this.seededRoll(this.wave * 101 + 7 + rr * 997, () => this.rollOffers());
    this.showShop();
  }

  nextWave() {
    if (this.state !== 'shop') return;
    this.startWave(this.wave + 1);
  }

  chooseBoon(i: number) {
    if (this.state !== 'levelup') return;
    const item = this.boons[i];
    if (!item) return;
    const p = this.player;
    this.discover('items', item.id);
    item.apply(p.stats, (n) => (p.hp = Math.min(p.stats.maxHp, p.hp + n)));
    p.pendingLevels = Math.max(0, p.pendingLevels - 1);
    if (p.pendingLevels > 0) {
      this.openLevelUp();
      return;
    }
    if (this.afterLevelup === 'shop') {
      this.afterLevelup = 'play';
      this.enterShop();
    } else if (this.afterLevelup === 'next') {
      this.afterLevelup = 'play';
      this.startWave(this.wave + 1);
    } else {
      this.state = 'playing';
      this.ui.hideOverlay();
    }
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
  }

  private handleKey(code: string) {
    if (code === 'KeyM') {
      this.toggleSound();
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

  private startWave(n: number) {
    this.wave = n;
    const def = waveDef(n, this.mode);
    this.waveTime = def?.duration ?? 20;
    this.spawnTimer = 0.5;
    this.afterLevelup = 'play';
    this.state = 'playing';
    this.ui.hideOverlay();
    this.sfx.waveStart();
    const region = regionForWave(n);
    this.sfx.startMusic(def?.boss ? 'boss' : region === 'spring' ? 'field' : region);
    const regionChanged = region !== this.currentRegion;
    this.currentRegion = region;
    this.renderer.setRegion(region);
    const regionName = REGIONS.find((r) => r.id === region)?.name ?? '';
    this.ui.showBanner(def?.boss ? 'BOSS 来袭' : regionChanged ? regionName : `第 ${n} 波`);
    if (def?.elite) {
      for (let i = 0; i < def.elite; i++) {
        const pos = this.randomSpawnPos(160, 240);
        this.enemies.push(this.makeEnemy('ladybug', pos.x, pos.y, true));
      }
    }
    if (def?.boss) {
      const pos = this.randomSpawnPos(150, 210);
      this.enemies.push(this.makeEnemy(def.boss, pos.x, pos.y, false));
    }
  }

  private endWave() {
    const maxW = maxWaves(this.mode);
    if (maxW > 0 && this.wave >= maxW) {
      this.finish(true);
      return;
    }
    const p = this.player;
    this.enemies = [];
    this.projectiles = [];
    this.zones = [];
    this.scarecrows = [];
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
    const shopTime = this.wave % 2 === 0;
    this.afterLevelup = shopTime ? 'shop' : 'next';
    if (p.pendingLevels > 0) {
      this.openLevelUp();
    } else if (shopTime) {
      this.enterShop();
    } else {
      this.startWave(this.wave + 1);
    }
  }

  private finish(win: boolean) {
    this.state = win ? 'win' : 'gameover';
    if (win) this.wins += 1;
    if (this.wave > this.bestWave) this.bestWave = this.wave;
    const earned = Math.round((Math.max(1, this.wave) + (win ? 20 : 0)) * (this.mode === 'hard' ? 1.25 : 1));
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
    };
    this.ui.showEnd(view);
  }

  private enterShop() {
    this.state = 'shop';
    this.rerolls = 0;
    this.seededRoll(this.wave * 101 + 7, () => this.rollOffers());
    this.showShop();
  }

  private rerollCost() {
    return 10 + 8 * this.rerolls;
  }

  private rollOffers() {
    const p = this.player;
    const pool: Omit<Offer, 'sold'>[] = [];
    for (const id of WEAPON_IDS) {
      const def = WEAPONS[id];
      const owned = p.weapons.find((w) => w.id === id);
      if (owned) {
        if (owned.level < 4) {
          pool.push({
            kind: 'weapon',
            id,
            name: def.name,
            desc: `升级 Lv.${owned.level} → Lv.${owned.level + 1}`,
            price: upgradePrice(owned.level, def.price),
            tag: '升级',
          });
        }
      } else if (p.weapons.length < MAX_WEAPON_SLOTS) {
        pool.push({ kind: 'weapon', id, name: def.name, desc: def.desc, price: def.price, tag: '武器' });
      }
    }
    for (const item of ITEMS) {
      pool.push({ kind: 'item', id: item.id, name: item.name, desc: item.desc, price: item.price, tag: '道具' });
    }
    // 洗牌
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.offers = pool.slice(0, 4).map((o) => ({ ...o, sold: false }));
  }

  private showShop() {
    const p = this.player;
    const view: ShopView = {
      wave: this.wave,
      materials: p.materials,
      rerollCost: this.rerollCost(),
      offers: this.offers.map((o) => ({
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
    this.ui.showShop(view);
  }

  // ───────────────────────── level up ─────────────────────────

  private openLevelUp() {
    const pool = [...ITEMS];
    this.seededRoll(this.wave * 131 + this.player.level * 17 + 3, () => {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      this.boons = pool.slice(0, 3);
    });
    this.state = 'levelup';
    this.sfx.levelUp();
    this.ui.showLevelUp(this.player.level, this.boons.map((b) => ({ id: b.id, name: b.name, desc: b.desc })));
  }

  private checkLevelUp() {
    const p = this.player;
    let leveled = false;
    while (true) {
      const need = xpToNext(p.level);
      if (p.xp < need) break;
      p.xp -= need;
      p.level += 1;
      p.pendingLevels += 1;
      leveled = true;
    }
    if (leveled && p.pendingLevels > 0 && this.state === 'playing') {
      this.afterLevelup = 'play';
      this.openLevelUp();
    }
  }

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
    p.hitFlash = 0.18;
    this.shake(4, 0.25);
    this.punch(0.03);
    this.ui.flashHurt();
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

  private step(dt: number) {
    const p = this.player;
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
    const ax = this.steerDir();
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
        this.afterimages.push({
          x: p.x,
          y: p.y,
          frame: this.playerFrame(p.hurtTimer > 0 ? 'hurt' : p.dashTime > 0 ? 'dash' : p.attackTimer > 0 ? 'attack' : 'walk', ph),
          flip: p.faceLeft,
          rot: Math.sin(ph) * 0.055,
          life: 0.22,
          maxLife: 0.22,
        });
      }
      if (this.rng() < 0.8) {
        this.particles.push({
          x: p.x + this.rand(-3, 3),
          y: p.y + this.rand(-5, 5),
          vx: -p.dashDirX * 40 + this.rand(-10, 10),
          vy: -p.dashDirY * 40 + this.rand(-10, 10),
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
        this.particles.push({
          x: p.x + this.rand(-3, 3),
          y: p.y - 7 + this.rand(-2, 2),
          vx: -ax.x * 18 + this.rand(-8, 8),
          vy: -ax.y * 18 + this.rand(-4, 4),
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
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.95;
        this.sfx.heartbeat();
      }
    } else {
      this.heartbeatTimer = 0.4;
    }

    this.updateWeapons(dt);
    this.updateBees(dt);
    this.updateScarecrows(dt);
    // 自动洒水器
    if (p.stats.sprinkler > 0) {
      p.sprinklerTimer -= dt;
      if (p.sprinklerTimer <= 0) {
        p.sprinklerTimer = 4 / Math.max(1, p.stats.sprinkler);
        const radius = 58;
        this.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.3, maxLife: 0.3, radius, color: 0xa6d8ff });
        this.spawnSparks(p.x, p.y, 0xa6d8ff, 8, 90);
        for (const e of this.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) < radius + e.radius) e.wetTime = Math.max(e.wetTime, 2.5);
        }
      }
    }
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateWave(dt);

    // 清理
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.projectiles = this.projectiles.filter((pr) => !pr.dead);
    this.pickups = this.pickups.filter((pk) => !pk.dead);
    this.particles = this.particles.filter((pt) => pt.life > 0);
    this.effects = this.effects.filter((ef) => ef.life > 0);
    this.floatTexts = this.floatTexts.filter((ft) => ft.life > 0);
    this.zones = this.zones.filter((z) => z.life > 0);
    this.afterimages = this.afterimages.filter((a) => a.life > 0);

    if (this.bossJustDied) {
      this.bossJustDied = false;
      this.endWave();
      return;
    }
    if (this.state === 'playing') this.checkLevelUp();
  }

  private updateWeapons(dt: number) {
    const p = this.player;
    for (const w of p.weapons) {
      w.timer -= dt * p.stats.attackSpeed;
      if (w.timer > 0) continue;
      const lvMult = 1 + 0.35 * (w.level - 1);
      if (w.id === 'sickle') {
        w.timer = 0.45;
        p.attackTimer = 0.24;
        const target = this.nearestEnemy(p.x, p.y, 160);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 54 + 4 * (w.level - 1);
        const half = 1.0;
        const snapshot = this.enemies.slice();
        for (const e of snapshot) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            this.hurtEnemy(e, 8 * lvMult);
          }
        }
        this.effects.push({ kind: 'slash', x: p.x + Math.cos(aim) * 24, y: p.y + Math.sin(aim) * 24, rot: aim, life: 0.14, maxLife: 0.14, radius: 0 });
        this.sfx.slash();
      } else if (w.id === 'slingshot') {
        w.timer = 0.55;
        p.attackTimer = 0.18;
        const target = this.nearestEnemy(p.x, p.y, 420);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const sp = 300;
        this.sfx.shoot();
        this.projectiles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(aim) * sp,
          vy: Math.sin(aim) * sp,
          radius: 5,
          damage: 7 * lvMult,
          life: 1.3,
          friendly: true,
          scale: 1.3,
          dead: false,
          kind: 'seed',
          age: 0,
        });
      } else if (w.id === 'beehive') {
        w.timer = 0.5;
      } else if (w.id === 'frisbee') {
        w.timer = 1.0;
        p.attackTimer = 0.18;
        const target = this.nearestEnemy(p.x, p.y, 420);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        this.sfx.frisbee();
        this.projectiles.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(aim) * 270,
          vy: Math.sin(aim) * 270,
          radius: 6,
          damage: 9 * lvMult,
          life: 1.5,
          friendly: true,
          scale: 1.2,
          dead: false,
          kind: 'boomerang',
          age: 0,
          hitSet: new Set(),
        });
      } else if (w.id === 'chili') {
        w.timer = 1.8;
        p.attackTimer = 0.2;
        const target = this.nearestEnemy(p.x, p.y, 300);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const tx = target ? target.x + this.rand(-8, 8) : p.x + Math.cos(aim) * 140;
        const ty = target ? target.y + this.rand(-8, 8) : p.y + Math.sin(aim) * 140;
        this.sfx.shoot();
        this.projectiles.push({
          x: p.x,
          y: p.y,
          vx: 0,
          vy: 0,
          radius: 6,
          damage: 14 * lvMult,
          life: 1.2,
          friendly: true,
          scale: 1.4,
          dead: false,
          kind: 'chili',
          age: 0,
          sx: p.x,
          sy: p.y,
          tx,
          ty,
        });
      } else if (w.id === 'watering') {
        w.timer = 0.8;
        p.attackTimer = 0.24;
        const target = this.nearestEnemy(p.x, p.y, 160);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 60 + 4 * (w.level - 1);
        const half = 0.95;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            this.hurtEnemy(e, 6 * lvMult);
            if (!e.dead) e.wetTime = Math.max(e.wetTime, 2.5);
            this.spawnSparks(e.x, e.y, 0xa6d8ff, 3, 60);
          }
        }
        this.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 22,
          y: p.y + Math.sin(aim) * 22,
          rot: aim,
          life: 0.14,
          maxLife: 0.14,
          radius: 0,
          color: 0xa6d8ff,
        });
        this.sfx.splash();
      } else if (w.id === 'mallet') {
        w.timer = 1.9;
        p.attackTimer = 0.3;
        const target = this.nearestEnemy(p.x, p.y, 200);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 72 + 5 * (w.level - 1);
        const half = 1.25;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            this.hurtEnemy(e, 26 * lvMult, false, 2.4);
          }
        }
        this.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 28,
          y: p.y + Math.sin(aim) * 28,
          rot: aim,
          life: 0.16,
          maxLife: 0.16,
          radius: 1.7,
          color: 0xffc25a,
        });
        this.sfx.mallet();
        this.shake(1.5, 0.1);
        this.punch(0.022);
      } else if (w.id === 'scarecrow') {
        const maxCount = 1 + (w.level >= 3 ? 1 : 0);
        if (this.scarecrows.length < maxCount) {
          const target = this.nearestEnemy(p.x, p.y, 160);
          const sx = clamp(target ? target.x : p.x + (p.faceLeft ? -30 : 30), -ARENA_W / 2 + 20, ARENA_W / 2 - 20);
          const sy = clamp(target ? target.y : p.y + 8, -ARENA_H / 2 + 20, ARENA_H / 2 - 20);
          this.scarecrows.push({ x: sx, y: sy, life: 5, maxLife: 5, timer: 0.35, level: w.level });
          this.effects.push({ kind: 'ring', x: sx, y: sy, rot: 0, life: 0.3, maxLife: 0.3, radius: 22 });
          this.sfx.scarecrow();
          p.attackTimer = 0.22;
          w.timer = 3.5;
        } else {
          w.timer = 0.6;
        }
      } else if (w.id === 'pitchfork') {
        w.timer = 0.75;
        const target = this.nearestEnemy(p.x, p.y, 200);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 88 + 5 * (w.level - 1);
        const half = 0.35;
        p.attackTimer = 0.22;
        const hits: { e: Enemy; d: number }[] = [];
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) hits.push({ e, d });
        }
        hits.sort((a, b) => a.d - b.d);
        for (const { e } of hits.slice(0, 2)) this.hurtEnemy(e, 12 * lvMult, false, 0.7);
        this.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 34,
          y: p.y + Math.sin(aim) * 34,
          rot: aim,
          life: 0.14,
          maxLife: 0.14,
          radius: 1.25,
          color: 0xfff2b0,
        });
        this.sfx.slash();
      } else if (w.id === 'peashooter') {
        w.timer = 0.9;
        const target = this.nearestEnemy(p.x, p.y, 420);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        p.attackTimer = 0.16;
        this.sfx.shoot();
        for (let k = -1; k <= 1; k++) {
          const a = aim + k * 0.1;
          this.projectiles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 330,
            vy: Math.sin(a) * 330,
            radius: 4,
            damage: 4.5 * lvMult,
            life: 1.2,
            friendly: true,
            scale: 0.95,
            dead: false,
            kind: 'seed',
            age: 0,
          });
        }
      } else if (w.id === 'bugnet') {
        w.timer = 1.1;
        const target = this.nearestEnemy(p.x, p.y, 160);
        const aim = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.faceLeft ? Math.PI : 0;
        const range = 52 + 4 * (w.level - 1);
        const half = 1.35;
        p.attackTimer = 0.22;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue;
          const dx = e.x - p.x;
          const dy = e.y - p.y;
          const d = Math.hypot(dx, dy);
          if (d > range + e.radius) continue;
          const ang = Math.atan2(dy, dx);
          const diff = Math.atan2(Math.sin(ang - aim), Math.cos(ang - aim));
          if (Math.abs(diff) <= half + e.radius / Math.max(d, 8)) {
            this.hurtEnemy(e, 5 * lvMult);
            if (!e.dead) e.wetTime = Math.max(e.wetTime, 1.6);
            this.spawnSparks(e.x, e.y, 0xffffff, 2, 50);
          }
        }
        this.effects.push({
          kind: 'slash',
          x: p.x + Math.cos(aim) * 22,
          y: p.y + Math.sin(aim) * 22,
          rot: aim,
          life: 0.16,
          maxLife: 0.16,
          radius: 1.5,
          color: 0xffffff,
        });
        this.sfx.splash();
      } else if (w.id === 'sunflower') {
        w.timer = 2.2;
        const n = 8 + (w.level - 1) * 2;
        p.attackTimer = 0.26;
        this.sfx.shoot();
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n + this.time;
          this.projectiles.push({
            x: p.x,
            y: p.y,
            vx: Math.cos(a) * 210,
            vy: Math.sin(a) * 210,
            radius: 5,
            damage: 5 * lvMult,
            life: 0.72,
            friendly: true,
            scale: 1.15,
            dead: false,
            kind: 'seed',
            age: 0,
          });
        }
        this.effects.push({ kind: 'ring', x: p.x, y: p.y, rot: 0, life: 0.25, maxLife: 0.25, radius: 28, color: 0xffe58a });
      }
    }
  }

  private updateScarecrows(dt: number) {
    for (const sc of this.scarecrows) {
      sc.life -= dt;
      sc.timer -= dt;
      if (sc.timer <= 0 && sc.life > 0) {
        sc.timer = 0.75;
        const lvMult = 1 + 0.35 * (sc.level - 1);
        this.effects.push({ kind: 'ring', x: sc.x, y: sc.y, rot: 0, life: 0.22, maxLife: 0.22, radius: 46 });
        for (const e of this.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - sc.x, e.y - sc.y) < 48 + e.radius) this.hurtEnemy(e, 6 * lvMult);
        }
        this.sfx.hit();
      }
    }
    this.scarecrows = this.scarecrows.filter((sc) => sc.life > 0);
  }

  private updateBees(dt: number) {
    const p = this.player;
    const hive = p.weapons.find((w) => w.id === 'beehive');
    if (!hive) return;
    const want = 2 + (hive.level - 1) + p.stats.beeBonus;
    while (p.bees.length < want) {
      p.bees.push({ angle: this.rng() * Math.PI * 2, x: p.x, y: p.y, hitTimer: 0 });
    }
    p.beeDamage = 6 * (1 + 0.35 * (hive.level - 1)) * p.stats.beeDmgMult;
    for (const bee of p.bees) {
      bee.angle += dt * 2.4;
      bee.x = p.x + Math.cos(bee.angle) * 34;
      bee.y = p.y + Math.sin(bee.angle) * 29;
      bee.hitTimer = Math.max(0, bee.hitTimer - dt);
      if (bee.hitTimer <= 0) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - bee.x, e.y - bee.y) < e.radius + 9) {
            this.hurtEnemy(e, p.beeDamage);
            bee.hitTimer = 0.42;
            break;
          }
        }
      }
    }
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.hurtT = Math.max(0, e.hurtT - dt);
      e.spawnT = Math.min(1, e.spawnT + dt);
      if (e.wetTime > 0) {
        e.wetTime -= dt;
        if (this.rng() < dt * 3) this.spawnSparks(e.x + this.rand(-3, 3), e.y - 2, 0xa6d8ff, 1, 20);
      }
      // 灼烧
      if (e.burnTime > 0) {
        e.burnTime -= dt;
        e.hp -= e.burnDps * dt;
        if (this.rng() < dt * 6) this.spawnSparks(e.x + this.rand(-3, 3), e.y + this.rand(-2, 2), 0xff8a3c, 1, 20);
        if (e.hp <= 0) {
          this.killEnemy(e);
          continue;
        }
      }
      // 击退位移与衰减
      e.x += e.kx * dt;
      e.y += e.ky * dt;
      const ekd = Math.max(0, 1 - 9 * dt);
      e.kx *= ekd;
      e.ky *= ekd;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      const wetSlow = wetSlowFactor(e.wetTime > 0, e.boss);

      if (e.type === 'sparrow') {
        const want = 105;
        let mvx = 0;
        let mvy = 0;
        if (e.windup <= 0) {
          if (dist < want - 15) {
            mvx -= dx / dist;
            mvy -= dy / dist;
          } else if (dist > want + 15) {
            mvx += dx / dist;
            mvy += dy / dist;
          }
          mvx += (-dy / dist) * 0.6;
          mvy += (dx / dist) * 0.6;
        }
        const len = Math.hypot(mvx, mvy) || 1;
        const moveScale = e.windup > 0 ? 0.25 : 1;
        e.x += (mvx / len) * e.speed * wetSlow * moveScale * dt;
        e.y += (mvy / len) * e.speed * wetSlow * moveScale * dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            this.projectiles.push({
              x: e.x,
              y: e.y,
              vx: (dx / dist) * 165,
              vy: (dy / dist) * 165,
              radius: 4,
              damage: e.damage,
              life: 2.5,
              friendly: false,
              scale: 1.1,
              dead: false,
              kind: 'enemy',
              age: 0,
            });
            e.shootTimer = this.rand(2.3, 2.9);
          }
        } else {
          e.shootTimer -= dt;
          if (e.shootTimer <= 0) e.windup = 0.5;
        }
      } else if (e.type === 'hedgehog') {
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            const base = Math.atan2(dy, dx);
            for (let k = -1; k <= 1; k++) {
              const a = base + k * 0.28;
              this.projectiles.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 135,
                vy: Math.sin(a) * 135,
                radius: 4,
                damage: e.damage,
                life: 2.4,
                friendly: false,
                scale: 1.0,
                dead: false,
                kind: 'enemy',
                age: 0,
              });
            }
            e.shootTimer = this.rand(2.4, 3.2);
          }
        } else {
          e.x += (dx / dist) * e.speed * wetSlow * dt;
          e.y += (dy / dist) * e.speed * wetSlow * dt;
          e.shootTimer -= dt;
          if (e.shootTimer <= 0 && dist < 260) e.windup = 0.45;
        }
      } else if (e.type === 'vole') {
        const ph = this.updateBossPhase(e);
        const spdMult = ph === 1 ? 1 : ph === 2 ? 1.25 : 1.5;
        e.spawnTimer -= dt;
        e.dashTimer -= dt;
        if (e.windup > 0) {
          // 蓄力预警，锁定方向后冲刺
          e.windup -= dt;
          if (e.windup <= 0) {
            e.dashTime = 0.5;
            const sp = ph === 1 ? 205 : ph === 2 ? 225 : 250;
            e.dashVx = e.dashDirX * sp;
            e.dashVy = e.dashDirY * sp;
            this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 44 });
            this.sfx.dash();
          }
        } else if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (this.rng() < 0.5) this.spawnSparks(e.x, e.y - 4, 0xd9c7a0, 1, 30);
        } else {
          e.x += (dx / dist) * e.speed * wetSlow * spdMult * dt;
          e.y += (dy / dist) * e.speed * wetSlow * spdMult * dt;
          if (e.dashTimer <= 0) {
            e.dashTimer = ph === 1 ? 4.5 : ph === 2 ? 3.8 : 2.8;
            e.dashDirX = dx / dist;
            e.dashDirY = dy / dist;
            e.windup = ph === 1 ? 0.7 : ph === 2 ? 0.6 : 0.5;
          }
        }
        if (e.spawnTimer <= 0) {
          e.spawnTimer = ph === 1 ? 3.4 : ph === 2 ? 3.0 : 2.4;
          const n = ph === 1 ? 3 : 4;
          for (let i = 0; i < n; i++) {
            this.enemies.push(this.makeEnemy('aphid', e.x + this.rand(-24, 24), e.y + this.rand(-24, 24), false));
          }
        }
        if (ph >= 2) {
          e.volleyTimer -= dt;
          if (e.volleyTimer <= 0) {
            e.volleyTimer = ph === 2 ? 3.8 : 2.8;
            this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 56 });
            this.sfx.shoot();
            const n = ph === 2 ? 8 : 12;
            for (let i = 0; i < n; i++) {
              const a = (Math.PI * 2 * i) / n + this.time;
              this.projectiles.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(a) * 112,
                vy: Math.sin(a) * 112,
                radius: 4,
                damage: e.damage * 0.7,
                life: 3,
                friendly: false,
                scale: 1.1,
                dead: false,
                kind: 'enemy',
                age: 0,
              });
            }
          }
        }
      } else if (e.type === 'crow') {
        const ph = this.updateBossPhase(e);
        e.spawnTimer -= dt;
        e.volleyTimer -= dt;
        e.dashTimer -= dt;
        e.shootTimer -= dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            if (e.windupKind === 'dash') {
              e.dashTime = 0.45;
              const sp = ph === 1 ? 220 : ph === 2 ? 245 : 270;
              e.dashVx = e.dashDirX * sp;
              e.dashVy = e.dashDirY * sp;
              this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 44 });
              this.sfx.dash();
            } else {
              const base = Math.atan2(dy, dx);
              const n = ph === 1 ? 3 : 5;
              for (let i = 0; i < n; i++) {
                const a = base + (i - (n - 1) / 2) * 0.24;
                this.projectiles.push({
                  x: e.x,
                  y: e.y,
                  vx: Math.cos(a) * 140,
                  vy: Math.sin(a) * 140,
                  radius: 4,
                  damage: e.damage,
                  life: 2.6,
                  friendly: false,
                  scale: 1.1,
                  dead: false,
                  kind: 'enemy',
                  age: 0,
                });
              }
              e.shootTimer = ph === 1 ? 2.8 : ph === 2 ? 2.4 : 2.0;
              this.sfx.shoot();
            }
          }
        } else if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (this.rng() < 0.5) this.spawnSparks(e.x, e.y - 4, 0xcfc6e0, 1, 30);
        } else {
          const want = 125;
          let mvx = 0;
          let mvy = 0;
          if (dist < want - 15) {
            mvx -= dx / dist;
            mvy -= dy / dist;
          } else if (dist > want + 15) {
            mvx += dx / dist;
            mvy += dy / dist;
          }
          mvx += (-dy / dist) * 0.55;
          mvy += (dx / dist) * 0.55;
          const len = Math.hypot(mvx, mvy) || 1;
          e.x += (mvx / len) * e.speed * wetSlow * dt;
          e.y += (mvy / len) * e.speed * wetSlow * dt;
          if (e.dashTimer <= 0) {
            e.dashTimer = ph === 1 ? 5.2 : ph === 2 ? 4.4 : 3.6;
            e.dashDirX = dx / dist;
            e.dashDirY = dy / dist;
            e.windup = ph === 1 ? 0.65 : ph === 2 ? 0.58 : 0.5;
            e.windupKind = 'dash';
          } else if (e.shootTimer <= 0) {
            e.windup = 0.5;
            e.windupKind = 'shoot';
          }
        }
        if (ph >= 2 && e.volleyTimer <= 0) {
          e.volleyTimer = ph === 2 ? 4.2 : 3.2;
          this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 56 });
          this.sfx.shoot();
          const n = ph === 2 ? 8 : 12;
          for (let i = 0; i < n; i++) {
            const a = (Math.PI * 2 * i) / n + this.time;
            this.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * 112,
              vy: Math.sin(a) * 112,
              radius: 4,
              damage: e.damage * 0.7,
              life: 3,
              friendly: false,
              scale: 1.1,
              dead: false,
              kind: 'enemy',
              age: 0,
            });
          }
        }
        if (ph >= 3 && e.spawnTimer <= 0) {
          e.spawnTimer = 4.2;
          for (let i = 0; i < 2; i++) {
            const pos = this.randomSpawnPos(80, 160);
            this.enemies.push(this.makeEnemy('sparrow', pos.x, pos.y, false));
          }
        }
      } else if (e.type === 'kingsui') {
        const ph = this.updateBossPhase(e);
        e.spawnTimer -= dt;
        e.volleyTimer -= dt;
        e.dashTimer -= dt;
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) {
            e.dashTime = 0.5;
            const sp = ph === 1 ? 210 : ph === 2 ? 235 : 260;
            e.dashVx = e.dashDirX * sp;
            e.dashVy = e.dashDirY * sp;
            this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.3, maxLife: 0.3, radius: 44 });
            this.sfx.dash();
          }
        } else if (e.dashTime > 0) {
          e.dashTime -= dt;
          e.x += e.dashVx * dt;
          e.y += e.dashVy * dt;
          if (this.rng() < 0.5) this.spawnSparks(e.x, e.y - 4, 0xffe58a, 1, 30);
        } else {
          const spd = e.speed * wetSlow * (ph === 1 ? 1 : ph === 2 ? 1.25 : 1.5);
          e.x += (dx / dist) * spd * dt;
          e.y += (dy / dist) * spd * dt;
          if (e.dashTimer <= 0) {
            e.dashTimer = ph === 1 ? 5.0 : ph === 2 ? 4.0 : 3.0;
            e.dashDirX = dx / dist;
            e.dashDirY = dy / dist;
            e.windup = ph === 1 ? 0.7 : ph === 2 ? 0.6 : 0.5;
            e.windupKind = 'dash';
          }
        }
        if (e.volleyTimer <= 0) {
          e.volleyTimer = ph === 1 ? 3.4 : ph === 2 ? 2.6 : 2.0;
          this.effects.push({ kind: 'ring', x: e.x, y: e.y, rot: 0, life: 0.35, maxLife: 0.35, radius: 58, color: 0xffe58a });
          this.sfx.shoot();
          const n = ph === 1 ? 10 : ph === 2 ? 14 : 18;
          const sp = ph === 1 ? 105 : ph === 2 ? 120 : 135;
          for (let i = 0; i < n; i++) {
            const a = (Math.PI * 2 * i) / n + this.time * (ph === 3 ? 1.4 : 0.8);
            this.projectiles.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              radius: 4,
              damage: e.damage * 0.65,
              life: 3.2,
              friendly: false,
              scale: 1.15,
              dead: false,
              kind: 'enemy',
              age: 0,
            });
          }
        }
        if (e.spawnTimer <= 0) {
          e.spawnTimer = ph === 1 ? 5.0 : ph === 2 ? 4.0 : 3.2;
          const pos = this.randomSpawnPos(80, 160);
          this.enemies.push(this.makeEnemy(ph >= 3 ? 'sparrow' : 'ladybug', pos.x, pos.y, false));
        }
      } else {
        e.x += (dx / dist) * e.speed * wetSlow * dt;
        e.y += (dy / dist) * e.speed * wetSlow * dt;
      }

      e.x = clamp(e.x, -ARENA_W / 2 + 8, ARENA_W / 2 - 8);
      e.y = clamp(e.y, -ARENA_H / 2 + 8, ARENA_H / 2 - 8);

      if (dist < e.radius + 9 && p.invuln <= 0) {
        this.hurtPlayer(e.damage, e.x, e.y);
      }
    }

    // 敌群分离，避免全部叠在一起
    const arr = this.enemies;
    const n = Math.min(arr.length, 160);
    for (let i = 0; i < n; i++) {
      const a = arr[i];
      if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        const b = arr[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minD = a.radius + b.radius + 2;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = (minD - d) * 0.5 * Math.min(1, dt * 12);
          const ux = dx / d;
          const uy = dy / d;
          if (!a.boss) {
            a.x -= ux * push;
            a.y -= uy * push;
          }
          if (!b.boss) {
            b.x += ux * push;
            b.y += uy * push;
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      const kind: ProjectileKind = pr.kind ?? (pr.friendly ? 'seed' : 'enemy');
      pr.age = (pr.age ?? 0) + dt;
      pr.life -= dt;

      if (kind === 'chili') {
        const t = Math.min(1, (pr.age ?? 0) / CHILI_FUSE);
        const sx = pr.sx ?? p.x;
        const sy = pr.sy ?? p.y;
        pr.x = sx + ((pr.tx ?? p.x) - sx) * t;
        pr.y = sy + ((pr.ty ?? p.y) - sy) * t;
        if (t >= 1) this.explodeChili(pr);
        continue;
      }

      const out =
        pr.x < -ARENA_W / 2 - 40 ||
        pr.x > ARENA_W / 2 + 40 ||
        pr.y < -ARENA_H / 2 - 40 ||
        pr.y > ARENA_H / 2 + 40;
      if (pr.life <= 0 || out) {
        pr.dead = true;
        continue;
      }

      if (kind === 'boomerang') {
        const distP = Math.hypot(p.x - pr.x, p.y - pr.y);
        if ((pr.age ?? 0) > 0.32) {
          const inv = 1 / (distP || 1);
          const k = Math.min(1, dt * 10);
          pr.vx += ((p.x - pr.x) * inv * 320 - pr.vx) * k;
          pr.vy += ((p.y - pr.y) * inv * 320 - pr.vy) * k;
          if (distP < 16) {
            pr.dead = true;
            continue;
          }
        }
        pr.x += pr.vx * dt;
        pr.y += pr.vy * dt;
        const set = pr.hitSet ?? (pr.hitSet = new Set());
        for (const e of this.enemies) {
          if (e.dead || set.has(e)) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + pr.radius) {
            set.add(e);
            this.hurtEnemy(e, pr.damage);
            this.spawnSparks(pr.x, pr.y, 0xffe58a, 3, 60);
          }
        }
        continue;
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;

      if (pr.friendly) {
        for (const e of this.enemies) {
          if (e.dead) continue;
          if (Math.hypot(e.x - pr.x, e.y - pr.y) < e.radius + pr.radius) {
            this.hurtEnemy(e, pr.damage);
            pr.dead = true;
            this.spawnSparks(pr.x, pr.y, 0xffe58a, 3, 50);
            break;
          }
        }
      } else if (Math.hypot(p.x - pr.x, p.y - pr.y) < 8 + pr.radius) {
        pr.dead = true;
        this.hurtPlayer(pr.damage, pr.x, pr.y);
      }
    }
  }

  private explodeChili(pr: Projectile) {
    pr.dead = true;
    const x = pr.tx ?? pr.x;
    const y = pr.ty ?? pr.y;
    const radius = 44;
    this.sfx.explode();
    this.shake(2.5, 0.18);
    this.effects.push({ kind: 'ring', x, y, rot: 0, life: 0.3, maxLife: 0.3, radius });
    this.spawnSparks(x, y, 0xff8a3c, 14, 150);
    this.spawnSparks(x, y, 0xffd75e, 8, 100);
    this.zones.push({ x, y, radius: 34, life: 2, maxLife: 2, tick: 0 });
    for (const e of this.enemies.slice()) {
      if (e.dead) continue;
      if (Math.hypot(e.x - x, e.y - y) < radius + e.radius) {
        this.hurtEnemy(e, pr.damage, true);
        if (!e.dead) {
          e.burnTime = Math.max(e.burnTime, 2);
          e.burnDps = Math.max(e.burnDps, 4);
        }
      }
    }
  }

  private updatePickups(dt: number) {
    const p = this.player;
    const range = p.stats.pickupRange;
    let collected = false;
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      pk.age += dt;
      const dx = p.x - pk.x;
      const dy = p.y - pk.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      if (pk.age > 0.12 && dist < range) {
        const pull = 250 + Math.min(220, pk.age * 80);
        const move = Math.min(dist, pull * dt);
        pk.x += (dx / dist) * move;
        pk.y += (dy / dist) * move;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        const damp = Math.max(0, 1 - 3.5 * dt);
        pk.vx *= damp;
        pk.vy *= damp;
      }
      if (Math.hypot(p.x - pk.x, p.y - pk.y) < 9) {
        pk.dead = true;
        p.materials += pk.value;
        p.xp += pk.value;
        p.totalMaterials += pk.value;
        collected = true;
      }
    }
    if (collected) this.sfx.pickup();
  }

  private updateParticles(dt: number) {
    for (const pt of this.particles) {
      pt.life -= dt;
      if (pt.life <= 0) continue;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const damp = Math.max(0, 1 - 2.5 * dt);
      pt.vx *= damp;
      pt.vy *= damp;
    }
    for (const ef of this.effects) ef.life -= dt;
    for (const ft of this.floatTexts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= Math.max(0, 1 - 2 * dt);
    }
    for (const a of this.afterimages) a.life -= dt;
    for (const z of this.zones) {
      z.life -= dt;
      z.tick -= dt;
      if (this.rng() < dt * 10) {
        const a = this.rng() * Math.PI * 2;
        const r = this.rng() * z.radius;
        this.particles.push({
          x: z.x + Math.cos(a) * r,
          y: z.y + Math.sin(a) * r,
          vx: this.rand(-8, 8),
          vy: this.rand(12, 30),
          life: 0.35,
          maxLife: 0.35,
          size: 3,
          color: 0xff9a4a,
        });
      }
      if (z.tick <= 0 && z.life > 0) {
        z.tick = 0.35;
        for (const e of this.enemies.slice()) {
          if (e.dead) continue;
          if (Math.hypot(e.x - z.x, e.y - z.y) < z.radius + e.radius) {
            e.burnTime = Math.max(e.burnTime, 1.5);
            e.burnDps = Math.max(e.burnDps, 3);
            this.hurtEnemy(e, 4, true);
          }
        }
      }
    }
  }

  private updateWave(dt: number) {
    const def = waveDef(this.wave, this.mode);
    if (!def) return;
    this.waveTime -= dt;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = def.interval;
      for (let i = 0; i < def.count; i++) {
        this.spawnEnemy(pickWeighted(def.types, this.rng), false);
      }
    }
    if (!def.boss && this.waveTime <= 0) {
      this.endWave();
    }
  }

  // ───────────────────────── render ─────────────────────────

  render(dt: number) {
    const r = this.renderer;
    const batch = r.batch;
    const p = this.player;
    const atlas = r.atlas;

    r.updateCamera(p.x, p.y + 10, dt, false);

    batch.begin();

    // 背景装饰（始终在角色之下）
    for (const d of this.decor) {
      batch.push({ frame: d.frame, x: d.x, y: d.y, w: d.w, h: d.h, order: -1000 - d.y * 0.01 });
    }
    for (const d of this.regionDecor[this.currentRegion || 'spring'] ?? []) {
      batch.push({ frame: d.frame, x: d.x, y: d.y, w: d.w, h: d.h, order: -999 - d.y * 0.01 });
    }

    // 火焰区域
    for (const z of this.zones) {
      const lifeT = z.life / z.maxLife;
      const pulse = 0.6 + 0.4 * Math.sin(this.time * 12 + z.x);
      const r = z.radius * (0.85 + 0.15 * pulse);
      batch.push({ frame: 'ring', x: z.x, y: z.y, w: r * 2, h: r * 2, alpha: Math.min(1, lifeT * 2) * 0.45, tint: 0xff7a3c, order: -2000 });
      batch.push({ frame: 'ring', x: z.x, y: z.y, w: r * 1.2, h: r * 1.2, alpha: Math.min(1, lifeT * 2) * 0.3, tint: 0xffd75e, order: -1999 });
    }

    // 掉落物
    for (const pk of this.pickups) {
      if (pk.dead) continue;
      const bob = Math.sin(this.time * 5 + pk.x * 0.1) * 1.5;
      batch.push({ frame: 'shadow', x: pk.x, y: pk.y - 2, w: 8, h: 4, alpha: 0.7, order: -pk.y - 0.2 });
      batch.push({ frame: 'pickup', x: pk.x, y: pk.y + bob + 1, order: -pk.y });
    }

    // 敌人
    for (const e of this.enemies) {
      if (e.dead) continue;
      const animKind: EnemyAnimKind = e.hurtT > 0 ? 'hurt' : e.windup > 0 || e.dashTime > 0 ? 'attack' : 'walk';
      const enemyFrame = resolveEnemyFrame(e.type, e.sprite, animKind, this.time * (e.boss ? 5 : 8) + e.phase, atlas.frames);
      const f = atlas.frames[enemyFrame] ?? atlas.frames[e.sprite];
      if (!f) continue;
      // 出场弹入
      const st = Math.min(1, e.spawnT / 0.25);
      const pop = st < 1 ? 0.4 + 0.6 * st + Math.sin(st * Math.PI) * 0.18 : 1;
      const ph = this.time * 1.0 + e.phase;
      let bob = 0;
      let rot = 0;
      let sy = 1;
      switch (e.type) {
        case 'aphid':
          bob = Math.abs(Math.sin(ph * 10)) * 2.4;
          rot = Math.sin(ph * 10) * 0.13;
          break;
        case 'ladybug':
          bob = Math.abs(Math.sin(ph * 7)) * 1.4;
          rot = Math.sin(ph * 7) * 0.08;
          break;
        case 'snail':
          bob = Math.sin(ph * 3) * 0.8;
          rot = Math.sin(ph * 3) * 0.04;
          break;
        case 'sparrow':
          bob = Math.sin(ph * 8) * 1.4;
          sy = 0.92 + Math.abs(Math.sin(ph * 16)) * 0.18;
          break;
        case 'vole':
          bob = Math.abs(Math.sin(ph * 4)) * 2.2;
          sy = 1 - Math.abs(Math.sin(ph * 4)) * 0.03;
          rot = Math.sin(ph * 4) * 0.025;
          break;
      }
      const w = f.w * e.scale * pop;
      const h = f.h * e.scale * pop * sy;

      // 攻击预警线
      if ((e.type === 'sparrow' || e.type === 'hedgehog') && e.windup > 0) {
        const base = Math.atan2(this.player.y - e.y, this.player.x - e.x);
        const len = 130;
        const total = e.type === 'hedgehog' ? 0.45 : 0.5;
        const prog = 1 - Math.max(0, e.windup) / total;
        const spread = e.type === 'hedgehog' ? [-0.28, 0, 0.28] : [0];
        for (const off of spread) {
          const ang = base + off;
          batch.push({
            frame: 'spark',
            x: e.x + Math.cos(ang) * (len / 2),
            y: e.y + Math.sin(ang) * (len / 2),
            w: len,
            h: 1 + prog * 1.5,
            rot: ang,
            alpha: 0.12 + prog * 0.38,
            tint: 0xff5a3c,
            order: -e.y + 0.25,
          });
        }
      }
      if (e.type === 'vole' && e.windup > 0) {
        const ang = Math.atan2(e.dashDirY, e.dashDirX);
        const len = 130;
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 24);
        batch.push({
          frame: 'spark',
          x: e.x + e.dashDirX * (len / 2),
          y: e.y + e.dashDirY * (len / 2),
          w: len,
          h: 3 + pulse * 2,
          rot: ang,
          alpha: 0.25 + pulse * 0.35,
          tint: 0xff4a3c,
          order: -e.y + 0.25,
        });
      }
      if (e.type === 'crow' && e.windup > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 24);
        if (e.windupKind === 'dash') {
          const ang = Math.atan2(e.dashDirY, e.dashDirX);
          const len = 140;
          batch.push({
            frame: 'spark',
            x: e.x + e.dashDirX * (len / 2),
            y: e.y + e.dashDirY * (len / 2),
            w: len,
            h: 3 + pulse * 2,
            rot: ang,
            alpha: 0.25 + pulse * 0.35,
            tint: 0xff4a3c,
            order: -e.y + 0.25,
          });
        } else {
          const base = Math.atan2(this.player.y - e.y, this.player.x - e.x);
          const len = 140;
          const prog = 1 - Math.max(0, e.windup) / 0.5;
          for (const off of [-0.24, 0, 0.24]) {
            const ang = base + off;
            batch.push({
              frame: 'spark',
              x: e.x + Math.cos(ang) * (len / 2),
              y: e.y + Math.sin(ang) * (len / 2),
              w: len,
              h: 1 + prog * 1.5,
              rot: ang,
              alpha: 0.12 + prog * 0.38,
              tint: 0xff5a3c,
              order: -e.y + 0.25,
            });
          }
        }
      }

      if (e.type === 'kingsui' && e.windup > 0) {
        const ang = Math.atan2(e.dashDirY, e.dashDirX);
        const len = 140;
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 24);
        batch.push({
          frame: 'spark',
          x: e.x + e.dashDirX * (len / 2),
          y: e.y + e.dashDirY * (len / 2),
          w: len,
          h: 3 + pulse * 2,
          rot: ang,
          alpha: 0.25 + pulse * 0.35,
          tint: 0xffd75e,
          order: -e.y + 0.25,
        });
      }

      if (e.elite) {
        const ar = e.radius * 4.6;
        batch.push({
          frame: 'ring',
          x: e.x,
          y: e.y - e.radius * 0.4,
          w: ar,
          h: ar * 0.55,
          alpha: 0.3 + 0.16 * Math.sin(this.time * 6 + e.phase),
          tint: 0xffd75e,
          order: -e.y - 0.3,
        });
      }
      batch.push({
        frame: 'shadow',
        x: e.x,
        y: e.y - f.h * e.scale * 0.36,
        w: w * 0.62,
        h: w * 0.31,
        alpha: 0.9 * st,
        order: -e.y - 0.2,
      });
      batch.push({
        frame: enemyFrame,
        x: e.x,
        y: e.y + bob,
        w,
        h,
        rot,
        order: -e.y,
        flash: e.flash > 0 ? Math.min(1, e.flash / 0.12) : e.windup > 0 ? 0.18 + 0.18 * Math.sin(this.time * 26) : 0,
        tint: e.elite
          ? 0xfff0c8
          : e.boss
            ? e.bossPhase >= 3
              ? 0xff9a8a
              : e.bossPhase === 2
                ? 0xffc2b0
                : e.type === 'crow' && !atlas.frames['crow']
                  ? 0x9a93c2
                  : undefined
            : e.wetTime > 0
              ? 0xbfe6ff
              : undefined,
      });
    }

    // 冲刺残影
    if (this.settings.particles) for (const a of this.afterimages) {
      if (a.life <= 0) continue;
      const af = atlas.frames[a.frame];
      if (!af) continue;
      batch.push({
        frame: a.frame,
        x: a.x,
        y: a.y,
        w: af.w,
        h: af.h,
        rot: a.rot,
        flip: a.flip,
        alpha: (a.life / a.maxLife) * 0.5,
        tint: 0x9be7ff,
        order: -a.y + 0.01,
      });
    }

    // 玩家
    {
      const blink = p.invuln > 0 && Math.floor(p.invuln * 24) % 2 === 0;
      const baseFrame = this.selectedChar === 'ahe' ? 'player' : `char_${this.selectedChar}`;
      const aiChar = !!atlas.overridden[baseFrame];
      const kind: PlayerAnimKind =
        p.hurtTimer > 0 ? 'hurt' : p.dashTime > 0 ? 'dash' : p.attackTimer > 0 ? 'attack' : p.moving ? 'walk' : 'idle';
      const ph = p.moveTime * 6.5;
      const frame = this.playerFrame(kind, ph);
      // AI 动作帧已包含姿态变化：不再叠加起伏/倾斜/压缩（修复“忽高忽低”）；旧程序化精灵仍保留原动效
      let bob = 0;
      let rot = 0;
      let sy = 1;
      if (!aiChar) {
        bob = Math.sin(this.time * 2.4) * 0.6;
        sy = 1 + Math.sin(this.time * 2.4) * 0.015;
        if (p.moving) {
          bob = Math.abs(Math.sin(ph)) * 1.8;
          rot = Math.sin(ph) * 0.055;
          sy = 1 + Math.sin(ph) * 0.025;
        }
      }
      const pf = atlas.frames[frame] ?? atlas.frames.player;
      batch.push({
        frame: 'shadow',
        x: p.x,
        y: p.y + bob - pf.h * 0.42,
        w: pf.w + 2,
        h: (pf.w + 2) * 0.5,
        alpha: 0.9,
        order: -p.y - 0.2,
      });
      batch.push({
        frame,
        x: p.x,
        y: p.y + bob,
        w: pf.w,
        h: pf.h * sy,
        rot,
        flip: p.faceLeft,
        order: -p.y,
        flash: p.hitFlash > 0 ? 0.6 : 0,
        alpha: blink ? 0.45 : 1,
      });
    }

    // 蜜蜂
    if (p.bees.length > 0) {
      const bf = atlas.frames.bee;
      for (const bee of p.bees) {
        batch.push({
          frame: 'bee',
          x: bee.x,
          y: bee.y + Math.sin(this.time * 12 + bee.angle) * 1.4,
          w: bf.w,
          h: bf.h,
          rot: Math.sin(this.time * 26 + bee.angle) * 0.14,
          order: -bee.y + 0.1,
        });
      }
    }

    // 稻草人
    for (const sc of this.scarecrows) {
      const sf = atlas.frames.scarecrow;
      const bob = Math.sin(this.time * 3 + sc.x) * 1;
      const fade = sc.life < 0.6 ? Math.max(0, sc.life / 0.6) : 1;
      batch.push({ frame: 'shadow', x: sc.x, y: sc.y - 10, w: 18, h: 9, alpha: 0.8 * fade, order: -sc.y - 0.2 });
      batch.push({
        frame: 'scarecrow',
        x: sc.x,
        y: sc.y + bob,
        w: sf.w,
        h: sf.h,
        rot: Math.sin(this.time * 3 + sc.x) * 0.04,
        alpha: fade,
        order: -sc.y,
      });
    }

    // 子弹
    for (const pr of this.projectiles) {
      if (pr.dead) continue;
      const kind: ProjectileKind = pr.kind ?? (pr.friendly ? 'seed' : 'enemy');
      if (kind === 'boomerang') {
        batch.push({ frame: 'frisbee', x: pr.x, y: pr.y, w: 13, h: 13, rot: this.time * 15, order: -pr.y + 0.2 });
      } else if (kind === 'chili') {
        const t = Math.min(1, (pr.age ?? 0) / CHILI_FUSE);
        const arc = Math.sin(t * Math.PI) * 14;
        batch.push({ frame: 'shadow', x: pr.x, y: pr.y - 2, w: 8, h: 4, alpha: 0.6, order: -pr.y - 0.1 });
        batch.push({ frame: 'projectile', x: pr.x, y: pr.y + arc, w: 9, h: 9, rot: this.time * 9, tint: 0xff6a4a, order: -pr.y + 0.2 });
      } else {
        batch.push({
          frame: 'projectile',
          x: pr.x,
          y: pr.y,
          w: 6 * pr.scale,
          h: 6 * pr.scale,
          rot: pr.friendly ? this.time * 10 : this.time * 4,
          tint: pr.friendly ? undefined : 0xff9a7a,
          order: -pr.y + 0.2,
        });
      }
    }

    // 攻击/预警特效
    for (const ef of this.effects) {
      if (ef.life <= 0) continue;
      const t = Math.max(0, ef.life / ef.maxLife);
      if (ef.kind === 'slash') {
        const size = (34 + (1 - t) * 26) * (ef.radius || 1);
        const swing = -0.45 + (1 - t) * 0.9;
        batch.push({
          frame: 'slash',
          x: ef.x,
          y: ef.y,
          rot: ef.rot + swing,
          w: size,
          h: size,
          alpha: Math.min(1, t * 1.3),
          tint: ef.color ?? 0xfff2b0,
          order: -ef.y + 0.3,
        });
      } else {
        const rr = ef.radius * (0.65 + 0.6 * (1 - t));
        batch.push({
          frame: 'ring',
          x: ef.x,
          y: ef.y,
          w: rr * 2,
          h: rr * 2,
          alpha: t * 0.85,
          tint: ef.color ?? 0xffe58a,
          order: -ef.y + 0.3,
        });
      }
    }

    // 粒子
    if (this.settings.particles) {
      for (const pt of this.particles) {
        if (pt.life <= 0) continue;
        const t = pt.life / pt.maxLife;
        batch.push({ frame: 'spark', x: pt.x, y: pt.y, w: pt.size, h: pt.size, alpha: Math.min(1, t * 1.6), tint: pt.color, order: 1000 });
      }
    }

    // 伤害飘字
    for (const ft of this.floatTexts) {
      if (ft.life <= 0) continue;
      const t = ft.life / ft.maxLife;
      const alpha = t < 0.35 ? t / 0.35 : 1;
      const pop = t > 0.82 ? 1 + (t - 0.82) * 1.6 : 1;
      const s = (ft.crit ? 2.1 : 1.6) * pop;
      const cw = 4 * s;
      const startX = ft.x - ((ft.text.length - 1) * cw) / 2;
      for (let i = 0; i < ft.text.length; i++) {
        const frame = 'd' + ft.text[i];
        const f = atlas.frames[frame];
        if (!f) continue;
        const dx = startX + i * cw;
        // 深色描影保证亮背景上可读
        batch.push({ frame, x: dx + 0.9, y: ft.y - 0.9, w: 3 * s, h: 5 * s, alpha: alpha * 0.75, tint: 0x3a2a2e, order: 2000 });
        batch.push({ frame, x: dx, y: ft.y, w: 3 * s, h: 5 * s, alpha, tint: ft.color, order: 2001 });
      }
    }

    // 环境飘浮花粉
    if (this.settings.particles) {
      const cx = r.camX;
      const cy = r.camY;
      for (let i = 0; i < 14; i++) {
        const t = this.time * (0.25 + (i % 3) * 0.08) + i * 1.9;
        const bx = cx + Math.sin(t + i) * 215 + Math.cos(t * 0.7 + i * 2.1) * 60;
        const by = cy + Math.cos(t * 0.8 + i * 1.3) * 120 + Math.sin(t + i * 0.5) * 30;
        const alpha = 0.22 + 0.22 * Math.sin(t * 2 + i);
        const sz = 2 + (i % 2);
        const pollenTint =
          this.currentRegion === 'summer'
            ? 0xb8f0ff
            : this.currentRegion === 'autumn'
              ? 0xffb36b
              : this.currentRegion === 'winter'
                ? 0xffffff
                : this.currentRegion === 'moon'
                  ? 0xd9c7ff
                  : 0xfff6c0;
        batch.push({
          frame: 'spark',
          x: bx,
          y: by,
          w: sz,
          h: sz,
          alpha,
          tint: i % 3 === 0 ? pollenTint : 0xffffff,
          order: 1500,
        });
      }
      // 季节漂落物：春花瓣 / 夏绿叶 / 秋落叶 / 冬雪花 / 月夜萤火
      const reg = this.currentRegion || 'spring';
      const sfFrame = reg === 'spring' ? 'petal' : reg === 'summer' ? 'leaf' : reg === 'autumn' ? 'leaf' : reg === 'winter' ? 'flake' : 'firefly';
      const sfTint = reg === 'summer' ? 0x9bd86b : reg === 'autumn' ? 0xffb347 : reg === 'moon' ? 0xfff3a8 : undefined;
      for (let i = 0; i < 9; i++) {
        const speed = reg === 'moon' ? -9 : 22 + (i % 3) * 7;
        const px = cx + Math.sin(this.time * 0.5 + i * 1.9) * 55 + (((i * 97) % 460) - 230);
        const span = 300;
        const py = cy + ((((i * 53 + this.time * speed) % span) + span) % span) - span / 2;
        const al = 0.45 + 0.3 * Math.sin(this.time * (reg === 'moon' ? 4 : 2) + i);
        batch.push({
          frame: sfFrame,
          x: px,
          y: py,
          w: sfFrame === 'leaf' ? 5 : 4,
          h: sfFrame === 'leaf' ? 4 : 4,
          alpha: Math.max(0.18, al),
          tint: sfTint,
          rot: reg === 'moon' ? 0 : Math.sin(this.time * 2 + i) * 0.6,
          order: 1600,
        });
      }
    }

    batch.end();
    r.render();

    // HUD
    if (this.state === 'playing' || this.state === 'levelup' || this.state === 'shop') {
      const def = waveDef(this.wave, this.mode);
      const boss = this.enemies.find((e) => e.boss && !e.dead);
      this.ui.updateHud({
        hp: p.hp,
        maxHp: p.stats.maxHp,
        level: p.level,
        xp: p.xp,
        xpNeed: xpToNext(p.level),
        wave: this.wave,
        waveTotal: maxWaves(this.mode),
        timeLeft: this.waveTime,
        isBoss: !!def?.boss,
        materials: p.materials,
        dashPct: Math.max(0, Math.min(1, 1 - p.dashCd / DASH_COOLDOWN)),
        weapons: p.weapons.map((w) => ({ id: w.id, name: WEAPONS[w.id]?.name ?? w.id, level: w.level })),
        boss: boss
          ? {
              name:
                (ENEMIES[boss.type]?.name ?? 'BOSS') +
                (boss.bossPhase === 2 ? ' · 狂怒' : boss.bossPhase >= 3 ? ' · 狂暴' : ''),
              hp: boss.hp,
              maxHp: boss.maxHp,
            }
          : undefined,
      });
    }
  }
}
