/** 角色动作帧解析（纯逻辑，可单测） */
export type PlayerAnimKind = 'idle' | 'walk' | 'attack' | 'hurt' | 'dash' | 'death';

export interface FrameLookup {
  frames: Record<string, unknown>;
  overridden?: Record<string, unknown>;
}

export function resolvePlayerFrame(selectedChar: string, kind: PlayerAnimKind, phase: number, look: FrameLookup): string {
  const prefix = selectedChar === 'ahe' ? 'char_ahe' : `char_${selectedChar}`;
  const base = selectedChar === 'ahe' ? 'player' : `char_${selectedChar}`;
  const has = (n: string) => !!look.frames[n];
  if (kind === 'death') {
    const f = `${prefix}_death`;
    if (has(f)) return f;
  }
  if (kind === 'idle') {
    const f = `${prefix}_idle`;
    if (has(f)) return f;
  }
  if (kind === 'hurt') {
    const f = `${prefix}_hurt`;
    if (has(f)) return f;
  }
  if (kind === 'dash') {
    const f = `${prefix}_dash`;
    if (has(f)) return f;
  }
  if (kind === 'attack') {
    const f = `${prefix}_attack`;
    if (has(f)) return f;
  }
  if (kind === 'walk') {
    const f1 = `${prefix}_walk1`;
    const f2 = `${prefix}_walk2`;
    if (has(f1) && has(f2)) return Math.floor(phase) % 2 === 0 ? f1 : f2;
    if (has(f1)) return f1;
    if (!look.overridden?.[base] && selectedChar === 'ahe' && has('player_walk')) {
      return Math.floor(phase) % 2 === 0 ? 'player' : 'player_walk';
    }
  }
  return has(base) ? base : 'player';
}
