import type { Atlas } from '../render/atlas';
import { ARENA_W, ARENA_H } from '../render/renderer';
import type { Decor } from './types';

/** 程序化场景装饰：公共草坪装饰 + 5 个区域专属装饰（花圃/池塘睡莲/南瓜地/雪堆/月见花） */
export function buildDecorations(atlas: Atlas): { decor: Decor[]; regionDecor: Record<string, Decor[]> } {
    let seed = 1357911;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const decor: Decor[] = [];
    const regionDecor: Record<string, Decor[]> = {};
    const add = (frame: string, x: number, y: number, scale: number) => {
      const f = atlas.frames[frame];
      if (!f) return;
      decor.push({ frame, x, y, scale, w: f.w * scale, h: f.h * scale });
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
      (regionDecor[region] ??= []).push({ frame, x, y, scale, w: f.w * scale, h: f.h * scale });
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

    // AI 区域建筑/地标（每个区域 2 处固定落点，避开中央出生点）
    addReg('spring', 'decor_flower_arch', -255, -160, 1.05);
    addReg('spring', 'decor_flower_arch', 265, 155, 1.0);
    addReg('summer', 'decor_waterwheel', -300, -165, 1.15);
    addReg('summer', 'decor_waterwheel', 292, 165, 1.05);
    addReg('autumn', 'decor_scarecrow_farm', 270, -150, 1.1);
    addReg('autumn', 'decor_scarecrow_farm', -275, 155, 1.0);
    addReg('winter', 'decor_winter_greenhouse', -270, -165, 1.05);
    addReg('winter', 'decor_winter_greenhouse', 265, 160, 1.0);
    addReg('moon', 'decor_moon_greenhouse', 250, -170, 1.05);
    addReg('moon', 'decor_moon_greenhouse', -275, 160, 1.0);

  return { decor, regionDecor };
}
