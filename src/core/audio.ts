/**
 * 音频后端接口与共享类型。
 * - Web 端由 platform/audio.ts 的 WebAudio 后端实现（文件素材 + WebAudio 程序化合成兜底）
 * - 小游戏端实现同一接口即可接入平台音频
 */
export type Mood = 'menu' | 'field' | 'summer' | 'autumn' | 'winter' | 'moon' | 'boss';
export type AmbienceId = 'spring' | 'summer' | 'autumn' | 'winter' | 'moon';
export type VolumeChannel = 'master' | 'music' | 'sfx';
export type SfxName =
  | 'mallet'
  | 'frisbee'
  | 'scarecrow'
  | 'heartbeat'
  | 'splash'
  | 'dash'
  | 'explode'
  | 'pickup'
  | 'slash'
  | 'shoot'
  | 'hit'
  | 'crit'
  | 'enemyDie'
  | 'hurt'
  | 'bossDie'
  | 'levelUp'
  | 'waveStart'
  | 'buy'
  | 'gameOver'
  | 'win'
  | 'uiMove'
  | 'uiClick';

/** 音量档位：0 关 / 1 低 / 2 中 / 3 高 */
export const VOLUME_MAX = 3;
export const VOLUME_LABELS = ['关', '低', '中', '高'];
/** 档位 → 线性增益（0~1） */
export const VOLUME_GAIN = [0, 0.32, 0.62, 0.95];

export function clampVolume(level: number): number {
  return Math.max(0, Math.min(VOLUME_MAX, Math.round(Number.isFinite(level) ? level : 2)));
}

export function volumeGain(level: number): number {
  return VOLUME_GAIN[clampVolume(level)] ?? 0;
}

/** 每个音效事件的变体数量（与 scripts/gen-audio.mjs / public/audio/manifest.json 对齐） */
export const SFX_VARIANTS: Record<SfxName, number> = {
  mallet: 3,
  frisbee: 2,
  scarecrow: 2,
  heartbeat: 1,
  splash: 3,
  dash: 2,
  explode: 2,
  pickup: 3,
  slash: 3,
  shoot: 3,
  hit: 3,
  crit: 2,
  enemyDie: 3,
  hurt: 2,
  bossDie: 1,
  levelUp: 1,
  waveStart: 1,
  buy: 1,
  gameOver: 1,
  win: 1,
  uiMove: 2,
  uiClick: 2,
};

export interface GameAudio {
  /** 首次用户手势解锁音频（创建/恢复 AudioContext） */
  unlock(): void;
  setVolume(channel: VolumeChannel, level: number): void;
  /** 切换 BGM（同情绪不重启；未解锁时记为待播放） */
  startMusic(mood?: Mood): void;
  /** 停止 BGM 与环境音（结算/结束） */
  stopMusic(): void;
  /** 切换区域环境音（null 停止；随音乐音量） */
  setAmbience(region: AmbienceId | null): void;
  /** 暂停时压低音乐（BGM/环境音） */
  setPaused(paused: boolean): void;
  /** Boss 血条阶段（0 非 Boss / 1 / 2 / 3）：阶段 2 叠加鼓组，阶段 3 再叠加高频弦乐 */
  setBossPhase(phase: number): void;

  mallet(): void;
  frisbee(): void;
  scarecrow(): void;
  heartbeat(): void;
  splash(): void;
  dash(): void;
  explode(): void;
  pickup(): void;
  slash(): void;
  shoot(): void;
  hit(): void;
  crit(): void;
  enemyDie(): void;
  hurt(): void;
  bossDie(): void;
  levelUp(): void;
  waveStart(): void;
  buy(): void;
  gameOver(): void;
  win(): void;
  uiMove(): void;
  uiClick(): void;
}
