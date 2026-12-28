/**
 * 世界（World）契约：一次运行的完整可变状态 + 系统可用的窄端口。
 *
 * Game 直接实现本接口并把自身传给流程/武器/敌人 AI/弹道系统，
 * 不再为每个系统构造重复的上下文对象或 FlowHost 字段镜像。
 */
import type { GameAudio } from '../core/audio';
import type { ItemDef, ModeId, RegionId } from './content';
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
import type { BoonView, EndView, ShopView } from './viewTypes';

/** 实体集合 */
export interface RunEntities {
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
}

/** 单局可变量与确定性/表现 RNG、模拟时钟 */
export interface RunFields {
  state: State;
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
  /** 模拟时钟：只在固定步内推进（驱动弹幕角度等玩法逻辑） */
  time: number;
  /** 玩法随机数（每日挑战确定性依赖它） */
  rng: () => number;
  /** 表现随机数（粒子/飘字/装饰，不影响玩法结果） */
  fx: () => number;
  fxRand(a: number, b: number): number;
  rand(a: number, b: number): number;
  particlesEnabled: boolean;
}

/** 流程层所需 UI 的窄端口（避免领域逻辑依赖具体 Ui 类） */
export interface FlowUiPort {
  hideOverlay(): void;
  showBanner(text: string): void;
  showShop(view: ShopView): void;
  showLevelUp(level: number, boons: BoonView[]): void;
  showBossCutin(frame: string, title: string, subtitle: string): void;
  showEnd(view: EndView): void;
}

/** 渲染区域切换的窄端口 */
export interface RegionPort {
  setRegion(region: RegionId): void;
}

/** 平台/表现/战斗回调：由 Game 实现 */
export interface WorldPorts {
  sfx: GameAudio;
  ui: FlowUiPort;
  renderer: RegionPort;
  playerFrame(kind: PlayerAnimKind, phase?: number): string;
  steerDir(): { x: number; y: number };
  seededRoll(key: number, fn: () => void): void;
  makeEnemy(type: string, x: number, y: number, elite: boolean): Enemy;
  spawnEnemy(type: string, elite: boolean): void;
  randomSpawnPos(minR?: number, maxR?: number): { x: number; y: number };
  discover(kind: 'weapons' | 'items' | 'enemies', id: string): string | void;
  finish(win: boolean): void;
  spawnSparks(x: number, y: number, color: number, count: number, speed: number): void;
  /** 统一的粒子入口：遵守粒子开关、使用表现 RNG */
  spawnParticle(p: Particle): void;
  hurtEnemy(e: Enemy, raw: number, fire?: boolean, knock?: number): void;
  hurtPlayer(raw: number, srcX?: number, srcY?: number): void;
  killEnemy(e: Enemy): void;
  nearestEnemy(x: number, y: number, maxDist: number): Enemy | null;
  updateBossPhase(e: Enemy): number;
  punch(amount: number): void;
  shake(mag: number, dur?: number): void;
}

export interface World extends RunEntities, RunFields, WorldPorts {}
