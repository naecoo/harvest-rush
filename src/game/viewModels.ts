/** 纯视图模型构建（角色属性面板 / 图鉴），无 DOM 依赖便于单测与复用 */
import { CHARACTERS, ENEMIES, FAMILY_BONUSES, ITEMS, MODES, WEAPON_IDS, WEAPONS, maxWaves, waveDef, xpToNext, dailyKey, type Stats, type ModeId } from './content.ts';
import { DASH_COOLDOWN } from './rules.ts';
import type { Enemy, PlayerState } from './types';
import { bossPhaseLabel } from './rules.ts';
import type { CompendiumView, HudState, MenuView } from './viewTypes.ts';

export interface DiscoveredSets {
  weapons: Set<string>;
  items: Set<string>;
  enemies: Set<string>;
}

export function buildCompendiumView(discovered: DiscoveredSets, hasCrowSprite: boolean): CompendiumView {
  const weapons = WEAPON_IDS.map((id) => {
    const def = WEAPONS[id];
    return { icon: 'icon_' + id, name: def.name, desc: def.desc, found: discovered.weapons.has(id) };
  });
  const items = ITEMS.map((it) => ({
    icon: 'icon_' + it.id,
    name: it.name,
    desc: it.desc,
    found: discovered.items.has(it.id),
  }));
  const enemySprites: Record<string, string> = { crow: hasCrowSprite ? 'crow' : 'sparrow' };
  const enemies = Object.keys(ENEMIES).map((type) => {
    const def = ENEMIES[type];
    return {
      icon: enemySprites[type] ?? def.sprite,
      name: def.name,
      desc: `生命 ${def.hp}`,
      found: discovered.enemies.has(type),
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

export interface MenuInput {
  unlocked: Set<string>;
  selectedChar: string;
  wins: number;
  mode: ModeId;
  badges: number;
  bestWave: number;
  dailyBest: { date: string; wave: number };
  unlockAll?: boolean;
  now?: Date;
}

/** 主菜单视图模型（纯函数，无 DOM/存档依赖，便于单测） */
export function buildMenuView(input: MenuInput): MenuView {
  const unlockAll = !!input.unlockAll;
  const chars = CHARACTERS.map((c) => ({
    id: c.id,
    portrait: c.frameBase,
    name: c.name,
    cost: c.cost,
    unlocked: unlockAll || input.unlocked.has(c.id),
    selected: input.selectedChar === c.id,
  }));
  const sel = CHARACTERS.find((c) => c.id === input.selectedChar) ?? CHARACTERS[0];
  const modes = MODES.map((m) => ({
    id: m.id,
    name: m.name,
    unlocked: unlockAll || input.wins >= m.winReq,
    selected: input.mode === m.id,
  }));
  const selMode = MODES.find((m) => m.id === input.mode) ?? MODES[0];
  let modeDesc = `${selMode.name} · ${selMode.desc}`;
  if (input.mode === 'daily') {
    const today = dailyKey(input.now);
    const best = input.dailyBest.date === today ? input.dailyBest.wave : 0;
    modeDesc = `每日 · 今日最佳 ${best > 0 ? `第 ${best} 波` : '—'}`;
  }
  return {
    bestWave: input.bestWave,
    wins: input.wins,
    badges: input.badges,
    chars,
    selectedDesc: `${sel.name} · ${sel.desc}`,
    modes,
    selectedModeDesc: modeDesc,
  };
}

export interface HudInput {
  player: PlayerState;
  enemies: Enemy[];
  wave: number;
  waveTime: number;
  mode: ModeId;
  selectedChar: string;
}

/** 纯 HUD 视图模型构建（无 DOM / 渲染依赖，便于单测） */
export function buildHudState(view: HudInput): HudState {
  const p = view.player;
  const def = waveDef(view.wave, view.mode);
  const boss = view.enemies.find((e) => e.boss && !e.dead);
  const charDef = CHARACTERS.find((c) => c.id === view.selectedChar) ?? CHARACTERS[0];
  const label = boss ? bossPhaseLabel(boss.bossPhase) : '';
  return {
    hp: p.hp,
    maxHp: p.stats.maxHp,
    level: p.level,
    xp: p.xp,
    xpNeed: xpToNext(p.level),
    wave: view.wave,
    waveTotal: maxWaves(view.mode),
    timeLeft: view.waveTime,
    isBoss: !!def?.boss,
    materials: p.materials,
    dashPct: Math.max(0, Math.min(1, 1 - p.dashCd / DASH_COOLDOWN)),
    dashSkill: charDef.skill,
    weapons: p.weapons.map((w) => ({ id: w.id, name: WEAPONS[w.id]?.name ?? w.id, level: w.level })),
    boss: boss
      ? {
          name: (ENEMIES[boss.type]?.name ?? 'BOSS') + (label ? ` · ${label}` : ''),
          hp: boss.hp,
          maxHp: boss.maxHp,
        }
      : undefined,
  };
}

export function buildStatsView(stats: Stats, selectedChar: string, familyCounts?: Record<string, number>): [string, string][] {
  const s = stats;
  const ch = CHARACTERS.find((c) => c.id === selectedChar);
  const rows: [string, string][] = [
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
    ['湿润概率', `${Math.round(s.wetChance * 100)}%`],
    ['湿润增伤', `+${Math.round((s.wetDamageMult - 1) * 100)}%`],
    ['蜜蜂', `${s.beeBonus} · +${Math.round((s.beeDmgMult - 1) * 100)}%`],
  ];
  if (familyCounts) {
    for (const [family, count] of Object.entries(familyCounts)) {
      const bonus = FAMILY_BONUSES[family];
      if (!bonus) continue;
      const active = count >= bonus.threshold;
      rows.push([`共鸣·${bonus.name}`, active ? `${count}/${bonus.threshold} · ${bonus.desc}` : `${count}/${bonus.threshold}`]);
    }
  }
  return rows;
}
