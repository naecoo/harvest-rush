export interface Stats {
  maxHp: number;
  damageMult: number;
  attackSpeed: number;
  moveSpeed: number;
  crit: number;
  critDmg: number;
  armor: number;
  pickupRange: number;
  regen: number;
  harvest: number;
  /** 受击时对周围敌人造成的反伤 */
  thorns: number;
  /** 击杀时向四周迸发的种子数量 */
  dandelion: number;
  /** 额外蜜蜂数量 */
  beeBonus: number;
  /** 蜜蜂伤害倍率 */
  beeDmgMult: number;
  /** 攻击附带的灼烧（每秒伤害） */
  burn: number;
  /** 蒸发伤害倍率 */
  evapMult: number;
  /** 自动洒水器数量（每 4 秒湿润周围敌人） */
  sprinkler: number;
  /** 攻击命中使敌人湿润的概率（0~1，喷嘴） */
  wetChance: number;
  /** 对湿润敌人的伤害倍率（1 = 100%，雨滴瓶） */
  wetDamageMult: number;
}

export function baseStats(): Stats {
  return {
    maxHp: 100,
    damageMult: 1,
    attackSpeed: 1,
    moveSpeed: 1,
    crit: 0.05,
    critDmg: 1.5,
    armor: 0,
    pickupRange: 75,
    regen: 0,
    harvest: 0,
    thorns: 0,
    dandelion: 0,
    beeBonus: 0,
    beeDmgMult: 1,
    burn: 0,
    evapMult: 1,
    sprinkler: 0,
    wetChance: 0,
    wetDamageMult: 1,
  };
}

export interface ItemDef {
  id: string;
  name: string;
  desc: string;
  price: number;
  /** 流派分组：升级三选一同组最多出一项，避免同质选项互相压制 */
  family: string;
  apply: (s: Stats, heal: (n: number) => void) => void;
}

export const ITEMS: ItemDef[] = [
  { id: 'hat', name: '草帽', desc: '最大生命 +20', price: 16, family: 'vitality', apply: (s, heal) => { s.maxHp += 20; heal(20); } },
  { id: 'honey', name: '蜂蜜罐', desc: '每秒回复 +0.5 · 最大生命 +5', price: 18, family: 'sustain', apply: (s, heal) => { s.regen += 0.5; s.maxHp += 5; heal(5); } },
  { id: 'scissors', name: '剪刀', desc: '暴击率 +8%', price: 18, family: 'crit', apply: (s) => { s.crit += 0.08; } },
  { id: 'pumpkin', name: '南瓜灯', desc: '伤害 +10%', price: 20, family: 'attack', apply: (s) => { s.damageMult += 0.1; } },
  { id: 'brush', name: '蜂蜜刷', desc: '攻击速度 +8% · 暴击率 +3%', price: 20, family: 'attack', apply: (s) => { s.attackSpeed += 0.08; s.crit += 0.03; } },
  { id: 'cart', name: '小推车', desc: '移动速度 +8% · 拾取范围 +15', price: 16, family: 'move', apply: (s) => { s.moveSpeed += 0.08; s.pickupRange += 15; } },
  { id: 'bucket', name: '铁皮桶', desc: '护甲 +5', price: 18, family: 'defense', apply: (s) => { s.armor += 5; } },
  { id: 'telescope', name: '望远镜', desc: '拾取范围 +25', price: 14, family: 'pickup', apply: (s) => { s.pickupRange += 25; } },
  { id: 'coin', name: '幸运硬币', desc: '暴击伤害 +25%', price: 18, family: 'crit', apply: (s) => { s.critDmg += 0.25; } },
  { id: 'fertilizer', name: '肥料袋', desc: '每波结束收获 +4', price: 16, family: 'harvest', apply: (s) => { s.harvest += 4; } },
  { id: 'thorn', name: '荆棘藤', desc: '受击反伤 +25', price: 18, family: 'thorns', apply: (s) => { s.thorns += 25; } },
  { id: 'dandelion', name: '蒲公英', desc: '击杀迸发 4 颗种子', price: 22, family: 'burst', apply: (s) => { s.dandelion += 4; } },
  { id: 'queen', name: '蜂后', desc: '蜜蜂 +1 · 蜜蜂伤害 +10%', price: 22, family: 'bee', apply: (s) => { s.beeBonus += 1; s.beeDmgMult += 0.1; } },
  { id: 'oil', name: '火焰油', desc: '攻击附带灼烧 3/秒', price: 20, family: 'fire', apply: (s) => { s.burn += 3; } },
  { id: 'sprinkler', name: '洒水器', desc: '每 4 秒湿润周围敌人', price: 22, family: 'water', apply: (s) => { s.sprinkler += 1; } },
  { id: 'raincloud', name: '雨云', desc: '蒸发伤害 +50%', price: 20, family: 'water', apply: (s) => { s.evapMult += 0.5; } },
  { id: 'compost', name: '堆肥', desc: '最大生命 +30 · 移动速度 -5%', price: 24, family: 'vitality', apply: (s, heal) => { s.maxHp += 30; s.moveSpeed -= 0.05; heal(30); } },
  { id: 'boots', name: '雨靴', desc: '移动速度 +15%', price: 18, family: 'move', apply: (s) => { s.moveSpeed += 0.15; } },
  { id: 'strawhat', name: '农夫斗笠', desc: '护甲 +3 · 最大生命 +15', price: 22, family: 'defense', apply: (s, heal) => { s.armor += 3; s.maxHp += 15; heal(15); } },
  { id: 'copper', name: '铜护符', desc: '受击反伤 +12 · 护甲 +3', price: 20, family: 'thorns', apply: (s) => { s.thorns += 12; s.armor += 3; } },
  { id: 'beeswax', name: '蜂蜡', desc: '蜜蜂伤害 +45%', price: 22, family: 'bee', apply: (s) => { s.beeDmgMult += 0.45; } },
  { id: 'mead', name: '蜂蜜酒', desc: '攻击速度 +8% · 伤害 +5%', price: 24, family: 'attack', apply: (s) => { s.attackSpeed += 0.08; s.damageMult += 0.05; } },
  { id: 'torch', name: '火把', desc: '灼烧 +1/秒 · 暴击率 +4%', price: 20, family: 'fire', apply: (s) => { s.burn += 1; s.crit += 0.04; } },
  { id: 'raindrop', name: '雨滴瓶', desc: '湿润敌人受到伤害 +15%', price: 18, family: 'water', apply: (s) => { s.wetDamageMult += 0.15; } },
  { id: 'nozzle', name: '喷嘴', desc: '攻击命中 20% 概率湿润敌人', price: 20, family: 'water', apply: (s) => { s.wetChance += 0.2; } },
  { id: 'clover', name: '四叶草', desc: '暴击率 +4% · 暴击伤害 +12%', price: 18, family: 'crit', apply: (s) => { s.crit += 0.04; s.critDmg += 0.12; } },
  { id: 'luckystar', name: '幸运星', desc: '收获 +2 · 拾取范围 +15', price: 18, family: 'pickup', apply: (s) => { s.harvest += 2; s.pickupRange += 15; } },
  { id: 'wristband', name: '稻草护腕', desc: '伤害 +6% · 攻击速度 +4%', price: 20, family: 'attack', apply: (s) => { s.damageMult += 0.06; s.attackSpeed += 0.04; } },
  { id: 'dew', name: '露珠', desc: '每秒回复 +1', price: 22, family: 'sustain', apply: (s) => { s.regen += 1; } },
  { id: 'horn', name: '丰收号角', desc: '击杀迸发 +2 · 每波收获 +2', price: 24, family: 'burst', apply: (s) => { s.dandelion += 2; s.harvest += 2; } },
];

export const ITEM_MAP: Record<string, ItemDef> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export interface WeaponDef {
  id: string;
  name: string;
  desc: string;
  price: number;
}

export const WEAPONS: Record<string, WeaponDef> = {
  sickle: { id: 'sickle', name: '镰刀', desc: '近战扇形', price: 22 },
  slingshot: { id: 'slingshot', name: '弹弓', desc: '远程自动', price: 24 },
  beehive: { id: 'beehive', name: '蜂巢', desc: '蜜蜂俯冲蜇刺附近敌人', price: 28 },
  frisbee: { id: 'frisbee', name: '回旋飞盘', desc: '回旋穿透', price: 26 },
  chili: { id: 'chili', name: '辣椒炸弹', desc: '范围爆炸灼烧', price: 28 },
  watering: { id: 'watering', name: '水壶', desc: '扇形湿润减速', price: 20 },
  mallet: { id: 'mallet', name: '南瓜锤', desc: '重击范围击退', price: 30 },
  scarecrow: { id: 'scarecrow', name: '稻草人', desc: '放置范围脉冲', price: 30 },
  pitchfork: { id: 'pitchfork', name: '草叉', desc: '直线穿透 3 敌', price: 26 },
  peashooter: { id: 'peashooter', name: '豌豆枪', desc: '三连速射', price: 26 },
  bugnet: { id: 'bugnet', name: '捕虫网', desc: '大范围缠绕减速', price: 22 },
  sunflower: { id: 'sunflower', name: '太阳花', desc: '环形花瓣弹幕', price: 30 },
};

export const WEAPON_IDS = Object.keys(WEAPONS);

export const MAX_WEAPON_SLOTS = 6;

export function upgradePrice(level: number, base: number): number {
  return Math.round(base * 0.6 + 10 * level);
}

export interface EnemyDef {
  type: string;
  name: string;
  hp: number;
  speed: number;
  damage: number;
  radius: number;
  drop: number;
  sprite: string;
  scale: number;
}

export const ENEMIES: Record<string, EnemyDef> = {
  snail: { type: 'snail', name: '蜗牛', hp: 26, speed: 26, damage: 8, radius: 8, drop: 4, sprite: 'snail', scale: 1 },
  aphid: { type: 'aphid', name: '蚜虫', hp: 7, speed: 60, damage: 4, radius: 5, drop: 1, sprite: 'aphid', scale: 1 },
  ladybug: { type: 'ladybug', name: '瓢虫', hp: 18, speed: 42, damage: 6, radius: 7, drop: 3, sprite: 'ladybug', scale: 1 },
  sparrow: { type: 'sparrow', name: '麻雀', hp: 14, speed: 46, damage: 6, radius: 7, drop: 3, sprite: 'sparrow', scale: 1 },
  hedgehog: { type: 'hedgehog', name: '刺猬', hp: 36, speed: 30, damage: 8, radius: 8, drop: 5, sprite: 'hedgehog', scale: 1 },
  vole: { type: 'vole', name: '田鼠大王', hp: 520, speed: 30, damage: 14, radius: 20, drop: 40, sprite: 'vole', scale: 2 },
  crow: { type: 'crow', name: '乌鸦领主', hp: 1150, speed: 42, damage: 12, radius: 18, drop: 60, sprite: 'crow', scale: 2.4 },
  kingsui: { type: 'kingsui', name: '丰收之神 · 金穗', hp: 2000, speed: 34, damage: 14, radius: 20, drop: 80, sprite: 'kingsui', scale: 2.2 },
};

export interface WaveDef {
  duration: number;
  interval: number;
  count: number;
  types: { type: string; w: number }[];
  elite?: number;
  boss?: string;
}

const mix = (...types: [string, number][]) => types.map(([type, w]) => ({ type, w }));

export const WAVES: WaveDef[] = [
  { duration: 24, interval: 1.45, count: 2, types: mix(['aphid', 7], ['snail', 3]) },
  { duration: 24, interval: 1.35, count: 2, types: mix(['aphid', 6], ['snail', 3], ['ladybug', 1]) },
  { duration: 26, interval: 1.2, count: 2, types: mix(['aphid', 5], ['snail', 3], ['ladybug', 2]) },
  { duration: 26, interval: 1.05, count: 2, types: mix(['aphid', 5], ['snail', 3], ['ladybug', 2], ['sparrow', 1]) },
  { duration: 28, interval: 1.5, count: 3, types: mix(['aphid', 4], ['snail', 3], ['ladybug', 2], ['sparrow', 2]), elite: 1 },
  { duration: 28, interval: 1.25, count: 3, types: mix(['aphid', 4], ['snail', 2], ['ladybug', 2], ['sparrow', 2], ['hedgehog', 1]) },
  { duration: 30, interval: 1.1, count: 3, types: mix(['aphid', 4], ['snail', 2], ['ladybug', 2], ['sparrow', 2], ['hedgehog', 1]) },
  { duration: 30, interval: 1.4, count: 4, types: mix(['aphid', 4], ['snail', 2], ['ladybug', 2], ['sparrow', 3], ['hedgehog', 1]) },
  { duration: 32, interval: 1.2, count: 4, types: mix(['aphid', 4], ['snail', 2], ['ladybug', 2], ['sparrow', 2], ['hedgehog', 2]) },
  { duration: 45, interval: 1.1, count: 3, types: mix(['aphid', 4], ['snail', 2], ['ladybug', 2], ['sparrow', 2]), elite: 1, boss: 'vole' },
  { duration: 32, interval: 1.1, count: 4, types: mix(['aphid', 4], ['ladybug', 2], ['sparrow', 2], ['snail', 1], ['hedgehog', 1]) },
  { duration: 32, interval: 1.0, count: 4, types: mix(['aphid', 4], ['ladybug', 2], ['sparrow', 3], ['hedgehog', 1]) },
  { duration: 34, interval: 0.95, count: 4, types: mix(['aphid', 4], ['ladybug', 2], ['sparrow', 2], ['snail', 2], ['hedgehog', 1]), elite: 1 },
  { duration: 34, interval: 0.85, count: 4, types: mix(['aphid', 4], ['ladybug', 2], ['sparrow', 2], ['snail', 2], ['hedgehog', 1]) },
  { duration: 48, interval: 1.1, count: 4, types: mix(['aphid', 4], ['ladybug', 3], ['sparrow', 2], ['snail', 2], ['hedgehog', 1]), elite: 1, boss: 'crow' },
  { duration: 34, interval: 0.95, count: 5, types: mix(['aphid', 4], ['ladybug', 3], ['sparrow', 3], ['snail', 2], ['hedgehog', 2]) },
  { duration: 36, interval: 0.85, count: 5, types: mix(['aphid', 4], ['ladybug', 3], ['sparrow', 3], ['snail', 2], ['hedgehog', 2]) },
  { duration: 36, interval: 1.0, count: 6, types: mix(['aphid', 4], ['ladybug', 3], ['sparrow', 3], ['snail', 2], ['hedgehog', 2]), elite: 1 },
  { duration: 36, interval: 0.9, count: 6, types: mix(['aphid', 4], ['ladybug', 3], ['sparrow', 3], ['snail', 2], ['hedgehog', 2]) },
  { duration: 50, interval: 1.05, count: 4, types: mix(['aphid', 4], ['ladybug', 2], ['sparrow', 2]), elite: 2, boss: 'kingsui' },
];

export interface CharacterDef {
  id: string;
  name: string;
  /** 角色卡简介：专属冲刺技 + 起始武器 */
  desc: string;
  cost: number;
  weapon: string;
  /** 专属冲刺技名称（HUD 与说明页展示，机制见 characterSkills.ts） */
  skill: string;
  apply: (s: Stats) => void;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'ahe',
    name: '阿禾',
    desc: '回旋收割 · 镰刀｜冲刺范围斩，命中回血',
    cost: 0,
    weapon: 'sickle',
    skill: '回旋收割',
    apply: () => {},
  },
  {
    id: 'laotian',
    name: '老田',
    desc: '蛮牛冲撞 · 南瓜锤｜冲刺撞击，重击退',
    cost: 0,
    weapon: 'mallet',
    skill: '蛮牛冲撞',
    apply: (s) => {
      s.damageMult += 0.15;
      s.maxHp += 20;
    },
  },
  {
    id: 'xiaomi',
    name: '小蜜',
    desc: '蜂群突袭 · 蜂巢｜冲刺向敌人齐射蜂刺',
    cost: 30,
    weapon: 'beehive',
    skill: '蜂群突袭',
    apply: (s) => {
      s.beeBonus += 1;
      s.beeDmgMult += 0.3;
      s.maxHp += 10;
    },
  },
  {
    id: 'daocao',
    name: '稻草',
    desc: '稻草替身 · 草叉｜冲刺留替身脉冲+护盾',
    cost: 80,
    weapon: 'pitchfork',
    skill: '稻草替身',
    apply: (s) => {
      s.armor += 8;
      s.maxHp += 30;
    },
  },
];

export type ModeId = 'normal' | 'hard' | 'endless' | 'short' | 'daily';

export interface ModeDef {
  id: ModeId;
  name: string;
  desc: string;
  winReq: number;
}

export const MODES: ModeDef[] = [
  { id: 'normal', name: '普通', desc: '标准 20 波', winReq: 0 },
  { id: 'hard', name: '枯萎季', desc: '敌人更强 · 收成 +20%', winReq: 0 },
  { id: 'endless', name: '无尽', desc: '通关后仍可继续挑战', winReq: 1 },
  { id: 'short', name: '短局', desc: '8 波快速一局', winReq: 0 },
  { id: 'daily', name: '每日', desc: '固定种子 · 每日冲分', winReq: 0 },
];

/** 各模式通关所需波数（无尽模式为 0 表示不设上限） */
export function maxWaves(mode: ModeId): number {
  if (mode === 'short') return 8;
  if (mode === 'daily') return 10;
  if (mode === 'endless') return 0;
  return 20;
}

/** 每日挑战的日期键与种子 */
export function dailyKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dailySeed(d = new Date()): number {
  const key = dailyKey(d);
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** 获取波次定义：前 20 波固定，短局在第 8 波放 Boss，之后为无尽模式生成 */
export function waveDef(n: number, mode: ModeId = 'normal'): WaveDef {
  if (n <= WAVES.length) {
    if (mode === 'short' && n === 8) return { ...WAVES[7], duration: 40, boss: 'vole' };
    return WAVES[n - 1];
  }
  const boss = n % 20 === 0 ? 'kingsui' : n % 20 === 15 ? 'crow' : n % 10 === 0 ? 'vole' : undefined;
  return {
    duration: boss ? 50 : 35,
    interval: Math.max(0.45, 0.56 - n * 0.001),
    count: Math.min(8, 4 + Math.floor(Math.max(0, n - 20) / 8)),
    types: mix(['aphid', 4], ['ladybug', 3], ['sparrow', 3], ['snail', 2], ['hedgehog', 2]),
    elite: !boss ? (n % 5 === 0 ? 2 : n % 3 === 0 ? 1 : undefined) : undefined,
    boss,
  };
}

/** 波次敌人成长：HP 每波 +10%（20 波后每波再 ×1.06），伤害每波 +1.5%，移速最多 +20% */
export function waveHpMult(wave: number): number {
  const w = Math.max(1, Math.round(wave));
  const linear = 1 + 0.1 * (w - 1);
  return w > 20 ? linear * Math.pow(1.06, w - 20) : linear;
}

export function waveDamageMult(wave: number): number {
  return 1 + 0.015 * Math.max(0, wave - 1);
}

export function waveSpeedMult(wave: number): number {
  return Math.min(1.2, 1 + 0.006 * Math.max(0, wave - 1));
}

/** 同屏敌人上限：防止极端怪潮拖垮移动端（Brotato/Survivors 式压测上限） */
export const MAX_ACTIVE_ENEMIES = 260;

export type RegionId = 'spring' | 'summer' | 'autumn' | 'winter' | 'moon';

export const REGIONS: { id: RegionId; name: string; from: number }[] = [
  { id: 'spring', name: '春 · 菜园', from: 1 },
  { id: 'summer', name: '夏 · 溪畔', from: 5 },
  { id: 'autumn', name: '秋 · 果园', from: 9 },
  { id: 'winter', name: '冬 · 温室', from: 13 },
  { id: 'moon', name: '月 · 花房', from: 17 },
];

export function regionForWave(wave: number): RegionId {
  if (wave >= 17) return 'moon';
  if (wave >= 13) return 'winter';
  if (wave >= 9) return 'autumn';
  if (wave >= 5) return 'summer';
  return 'spring';
}

export function xpToNext(level: number): number {
  return Math.floor(16 * Math.pow(1.16, level - 1));
}

export function pickWeighted(types: { type: string; w: number }[], rnd: () => number = Math.random): string {
  const total = types.reduce((a, b) => a + b.w, 0);
  let r = rnd() * total;
  for (const t of types) {
    r -= t.w;
    if (r <= 0) return t.type;
  }
  return types[types.length - 1].type;
}
