/** 纯视图数据类型：供 UI、流程层、视图模型共用，避免领域逻辑反向依赖 UI 类 */

export interface HudState {
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpNeed: number;
  wave: number;
  waveTotal: number;
  timeLeft: number;
  isBoss: boolean;
  materials: number;
  dashPct: number;
  dashSkill: string;
  weapons: { id: string; name: string; level: number }[];
  boss?: { name: string; hp: number; maxHp: number };
}

export interface ShopOfferView {
  id: string;
  kind: string;
  name: string;
  desc: string;
  price: number;
  sold: boolean;
  tag: string;
  affordable: boolean;
}

export interface ShopView {
  wave: number;
  materials: number;
  rerollCost: number;
  offers: ShopOfferView[];
}

export interface BoonView {
  id: string;
  name: string;
  desc: string;
}

export interface EndView {
  win: boolean;
  wave: number;
  waveTotal: number;
  level: number;
  kills: number;
  totalMaterials: number;
  badgesEarned: number;
  badgesTotal: number;
  seed: string;
  modeName: string;
}

export interface MenuCharView {
  id: string;
  portrait: string;
  name: string;
  cost: number;
  unlocked: boolean;
  selected: boolean;
}

export interface MenuModeView {
  id: string;
  name: string;
  unlocked: boolean;
  selected: boolean;
}

export interface MenuView {
  bestWave: number;
  wins: number;
  badges: number;
  chars: MenuCharView[];
  selectedDesc: string;
  modes: MenuModeView[];
  selectedModeDesc: string;
}

export interface SettingsView {
  master: number;
  music: number;
  sfx: number;
  shake: boolean;
  flash: boolean;
  particles: boolean;
}

export interface CodexEntry {
  icon: string;
  name: string;
  desc: string;
  found: boolean;
}

export interface CompendiumView {
  weapons: CodexEntry[];
  items: CodexEntry[];
  enemies: CodexEntry[];
  counts: { weapons: [number, number]; items: [number, number]; enemies: [number, number] };
}
