/** 元进度存储：集中管理存档字段、读写与发现记录（可从 Game 独立测试） */
import { storage, type KeyValueStore } from '../platform/storage.ts';
import type { ModeId } from './content.ts';
import { META_KEY, parseMeta, serializeMeta } from './meta.ts';
import type { MetaData } from './types.ts';

/** 临时开发开关：为 true 时开放全部角色与模式（不做徽章/通关前置校验），正式发布前可改回 false */
export const UNLOCK_ALL = false;

export class MetaStore {
  bestWave = 0;
  wins = 0;
  badges = 0;
  unlocked = new Set<string>();
  selectedChar = 'ahe';
  mode: ModeId = 'normal';
  dailyBest = { date: '', wave: 0 };
  discovered = {
    weapons: new Set<string>(),
    items: new Set<string>(),
    enemies: new Set<string>(),
  };
  onboarded = false;

  private store: KeyValueStore;

  constructor(store: KeyValueStore = storage) {
    this.store = store;
    this.load();
  }

  load(): void {
    const m = parseMeta(this.store.get(META_KEY), UNLOCK_ALL);
    this.bestWave = m.bestWave;
    this.wins = m.wins;
    this.badges = m.badges;
    this.unlocked = new Set(m.unlocked);
    this.selectedChar = m.selectedChar;
    this.mode = m.mode;
    this.dailyBest = m.dailyBest;
    this.onboarded = m.onboarded;
    this.discovered = {
      weapons: new Set(m.discovered.weapons),
      items: new Set(m.discovered.items),
      enemies: new Set(m.discovered.enemies),
    };
  }

  toData(): MetaData {
    return {
      bestWave: this.bestWave,
      wins: this.wins,
      badges: this.badges,
      unlocked: [...this.unlocked],
      selectedChar: this.selectedChar,
      mode: this.mode,
      dailyBest: this.dailyBest,
      onboarded: this.onboarded,
      discovered: {
        weapons: [...this.discovered.weapons],
        items: [...this.discovered.items],
        enemies: [...this.discovered.enemies],
      },
    };
  }

  save(): void {
    this.store.set(META_KEY, serializeMeta(this.toData()));
  }

  /** 标记新手引导已看完（只写一次存档） */
  markOnboarded(): void {
    if (this.onboarded) return;
    this.onboarded = true;
    this.save();
  }

  /** 记录首次发现；返回是否为新发现并立即持久化 */
  discover(kind: 'weapons' | 'items' | 'enemies', id: string): boolean {
    const set = this.discovered[kind];
    if (set.has(id)) return false;
    set.add(id);
    this.save();
    return true;
  }
}
