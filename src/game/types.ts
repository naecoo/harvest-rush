import type { ModeId, Stats } from './content';

export type State = 'menu' | 'playing' | 'levelup' | 'shop' | 'gameover' | 'win';

export interface Weapon {
  id: string;
  level: number;
  timer: number;
}

export interface Bee {
  angle: number;
  x: number;
  y: number;
  hitTimer: number;
  /** 俯冲蜇刺动画剩余时间（0 = 环绕待机） */
  lungeT: number;
  lungeDur: number;
  /** 本次俯冲是否已结算伤害 */
  stung: boolean;
  /** 俯冲目标坐标与结算目标 */
  tx: number;
  ty: number;
  pendingDmg: number;
  target?: Enemy | null;
}

export interface Enemy {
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

export interface AfterImage {
  x: number;
  y: number;
  frame: string;
  flip: boolean;
  rot: number;
  life: number;
  maxLife: number;
}

export type ProjectileKind = 'seed' | 'enemy' | 'boomerang' | 'chili';

export interface Projectile {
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

export interface Zone {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  tick: number;
}

export interface Pickup {
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  age: number;
  dead: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
}

export interface Effect {
  kind: 'slash' | 'ring';
  x: number;
  y: number;
  rot: number;
  life: number;
  maxLife: number;
  radius: number;
  color?: number;
}

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  text: string;
  color: number;
  crit: boolean;
}

export interface Decor {
  frame: string;
  x: number;
  y: number;
  scale: number;
  w: number;
  h: number;
}

export interface Offer {
  kind: 'weapon' | 'item';
  id: string;
  name: string;
  desc: string;
  price: number;
  tag: string;
  sold: boolean;
}

export interface PlayerState {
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

export interface ScarecrowUnit {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  timer: number;
  level: number;
}

export interface SettingsState {
  /** 主音量 0 关 / 1 低 / 2 中 / 3 高 */
  master: number;
  /** 音乐音量（BGM + 环境音）0~3 */
  music: number;
  /** 音效音量 0~3 */
  sfx: number;
  shake: boolean;
  /** 受击全屏红闪（无障碍：可关闭以减少闪光刺激） */
  flash: boolean;
  particles: boolean;
}

export interface MetaData {
  bestWave: number;
  wins: number;
  badges: number;
  unlocked: string[];
  selectedChar: string;
  mode: ModeId;
  dailyBest: { date: string; wave: number };
  discovered: { weapons: string[]; items: string[]; enemies: string[] };
}
