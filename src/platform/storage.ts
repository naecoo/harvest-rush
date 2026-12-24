/** 存储抽象：Web localStorage 优先，受限环境（隐私模式/小游戏）回退到内存实现。 */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const mem = new Map<string, string>();

export const memoryStore: KeyValueStore = {
  get: (k) => mem.get(k) ?? null,
  set: (k, v) => {
    mem.set(k, v);
  },
  remove: (k) => {
    mem.delete(k);
  },
};

export function pickStore(): KeyValueStore {
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = '__hr_probe__';
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return {
        get: (k) => localStorage.getItem(k),
        set: (k, v) => localStorage.setItem(k, v),
        remove: (k) => localStorage.removeItem(k),
      };
    }
  } catch {
    /* fall through to memory */
  }
  return memoryStore;
}

export const storage: KeyValueStore = pickStore();
