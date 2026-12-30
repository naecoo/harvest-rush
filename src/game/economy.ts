import { FAMILY_BONUSES, type ItemDef, type ModeId } from './content.ts';
import type { Offer, PlayerState } from './types.ts';

export function rerollCost(rerolls: number): number {
  return 10 + 8 * rerolls;
}

export function badgesEarned(wave: number, win: boolean, mode: ModeId): number {
  return Math.round((Math.max(1, wave) + (win ? 20 : 0)) * (mode === 'hard' ? 1.25 : 1));
}

export interface OfferSeed {
  kind: 'weapon' | 'item';
  id: string;
  name: string;
  desc: string;
  price: number;
  tag: string;
}

export interface WeaponLike {
  name: string;
  desc: string;
  price: number;
}

export interface ItemLike {
  id: string;
  name: string;
  desc: string;
  price: number;
}

export function buildOfferPool(opts: {
  weaponIds: string[];
  weapons: Record<string, WeaponLike>;
  items: ItemLike[];
  owned: { id: string; level: number }[];
  maxSlots: number;
  upgradePrice: (level: number, base: number) => number;
}): OfferSeed[] {
  const pool: OfferSeed[] = [];
  for (const id of opts.weaponIds) {
    const def = opts.weapons[id];
    if (!def) continue;
    const owned = opts.owned.find((w) => w.id === id);
    if (owned) {
      if (owned.level < 4) {
        pool.push({
          kind: 'weapon',
          id,
          name: def.name,
          desc: `升级 Lv.${owned.level} → Lv.${owned.level + 1}`,
          price: opts.upgradePrice(owned.level, def.price),
          tag: '升级',
        });
      }
    } else if (opts.owned.length < opts.maxSlots) {
      pool.push({ kind: 'weapon', id, name: def.name, desc: def.desc, price: def.price, tag: '武器' });
    }
  }
  for (const it of opts.items) pool.push({ kind: 'item', id: it.id, name: it.name, desc: it.desc, price: it.price, tag: '道具' });
  return pool;
}

export function shuffle<T>(rng: () => number, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickOffers(rng: () => number, pool: OfferSeed[], count = 4): OfferSeed[] {
  return shuffle(rng, pool)
    .slice(0, count)
    .map((o) => ({ ...o }));
}

export function pickBoons<T>(rng: () => number, items: T[], count = 3): T[] {
  const pool = shuffle(rng, items);
  const out: T[] = [];
  const families = new Set<string>();
  for (const it of pool) {
    const family = (it as { family?: string } | null)?.family;
    if (family && families.has(family)) continue;
    out.push(it);
    if (family) families.add(family);
    if (out.length >= count) break;
  }
  // 可选池不足时再回填，保证始终返回 count 项（若总数足够）
  if (out.length < count) {
    for (const it of pool) {
      if (out.includes(it)) continue;
      out.push(it);
      if (out.length >= count) break;
    }
  }
  return out;
}

export function toOffer(o: OfferSeed): Offer {
  return { ...o, sold: false };
}

/** 获得一件道具：应用基础属性，并在达到同流派件数阈值时触发流派共鸣 */
export function acquireItem(p: PlayerState, item: ItemDef): string | null {
  const heal = (n: number) => {
    p.hp = Math.max(0, Math.min(p.stats.maxHp, p.hp + n));
  };
  item.apply(p.stats, heal);
  const count = (p.familyCounts[item.family] = (p.familyCounts[item.family] ?? 0) + 1);
  const bonus = FAMILY_BONUSES[item.family];
  if (bonus && count === bonus.threshold) {
    bonus.apply(p.stats, heal);
    return item.family;
  }
  return null;
}
