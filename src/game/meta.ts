import { clampVolume } from '../core/audio.ts';
import { CHARACTERS, MODES, type ModeId } from './content.ts';
import type { MetaData, SettingsState } from './types.ts';

export const META_KEY = 'harvest_rush_meta_v1';
export const SETTINGS_KEY = '{{SECRET_kw8j06fe}}';

export const DEFAULT_SETTINGS: SettingsState = { master: 2, music: 2, sfx: 2, shake: true, flash: true, particles: true };

export function parseSettings(raw: string | null, lowEndDefault = false): SettingsState {
  const def: SettingsState = { ...DEFAULT_SETTINGS, particles: !lowEndDefault };
  if (!raw) return def;
  try {
    const d = JSON.parse(raw) as Partial<SettingsState> & { volume?: unknown; sound?: unknown };
    const level = (v: unknown, fallback: number) =>
      typeof v === 'number' && Number.isFinite(v) ? clampVolume(v) : fallback;
    const legacyMaster =
      typeof d.volume === 'number' && Number.isFinite(d.volume) ? clampVolume(d.volume + 1) : def.master;
    const music =
      typeof d.music === 'number'
        ? level(d.music, def.music)
        : typeof d.music === 'boolean'
          ? d.music
            ? def.music
            : 0
          : def.music;
    const sfx =
      typeof d.sfx === 'number'
        ? level(d.sfx, def.sfx)
        : typeof d.sound === 'boolean'
          ? d.sound
            ? def.sfx
            : 0
          : def.sfx;
    return {
      master: d.master !== undefined ? level(d.master, def.master) : legacyMaster,
      music,
      sfx,
      shake: typeof d.shake === 'boolean' ? d.shake : def.shake,
      flash: typeof d.flash === 'boolean' ? d.flash : def.flash,
      particles: typeof d.particles === 'boolean' ? d.particles : def.particles,
    };
  } catch {
    return def;
  }
}

export function serializeSettings(s: SettingsState): string {
  return JSON.stringify(s);
}

export function defaultMeta(): MetaData {
  return {
    bestWave: 0,
    wins: 0,
    badges: 0,
    unlocked: [],
    selectedChar: 'ahe',
    mode: 'normal',
    dailyBest: { date: '', wave: 0 },
    discovered: { weapons: [], items: [], enemies: [] },
    onboarded: false,
  };
}

export function sanitizeMode(mode: unknown, wins: number, unlockAll: boolean): ModeId {
  const ids = MODES.map((m) => m.id as string);
  if (typeof mode === 'string' && ids.includes(mode)) {
    const def = MODES.find((m) => m.id === mode)!;
    if (unlockAll || wins >= def.winReq) return mode as ModeId;
  }
  return 'normal';
}

export function parseMeta(raw: string | null, unlockAll = false): MetaData {
  const out = defaultMeta();
  if (raw) {
    try {
      const d = JSON.parse(raw) as Record<string, unknown>;
      const num = (v: unknown, dflt: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : dflt);
      const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
      out.bestWave = num(d.bestWave, 0);
      out.wins = num(d.wins, 0);
      out.badges = num(d.badges, 0);
      out.unlocked = arr(d.unlocked);
      out.selectedChar = typeof d.selected === 'string' ? d.selected : typeof d.selectedChar === 'string' ? d.selectedChar : 'ahe';
      out.mode = sanitizeMode(d.mode, out.wins, unlockAll);
      const db = (d.dailyBest ?? {}) as Record<string, unknown>;
      out.dailyBest = { date: typeof db.date === 'string' ? db.date : '', wave: num(db.wave, 0) };
      const disc = (d.discovered ?? {}) as Record<string, unknown>;
      out.discovered = { weapons: arr(disc.weapons), items: arr(disc.items), enemies: arr(disc.enemies) };
      out.onboarded = d.onboarded === true;
    } catch {
      /* corrupted save → defaults */
    }
  }
  for (const c of CHARACTERS) {
    if ((c.cost === 0 || unlockAll) && !out.unlocked.includes(c.id)) out.unlocked.push(c.id);
  }
  if (!out.unlocked.includes(out.selectedChar)) out.selectedChar = 'ahe';
  return out;
}

export function serializeMeta(m: MetaData): string {
  return JSON.stringify(m);
}
