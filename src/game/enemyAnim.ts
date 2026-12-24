/** 敌人动作帧解析（纯逻辑，可单测） */
export type EnemyAnimKind = 'idle' | 'walk' | 'attack' | 'hurt';

export function resolveEnemyFrame(type: string, baseSprite: string, kind: EnemyAnimKind, phase: number, frames: Record<string, unknown>): string {
  const has = (n: string) => !!frames[n];
  if (kind === 'hurt') {
    const f = `${type}_hurt`;
    if (has(f)) return f;
  }
  if (kind === 'attack') {
    const f = `${type}_attack`;
    if (has(f)) return f;
  }
  if (kind === 'walk') {
    const f1 = `${type}_walk1`;
    const f2 = `${type}_walk2`;
    if (has(f1) && has(f2)) return Math.floor(phase) % 2 === 0 ? f1 : f2;
    if (has(f1)) return f1;
  }
  return has(baseSprite) ? baseSprite : 'aphid';
}
