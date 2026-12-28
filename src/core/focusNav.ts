/** 弹窗内几何焦点导航（手柄/键盘方向键）：从 current 沿 dir 方向找最近的按钮 */
export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function nextFocusIndex(rects: RectLike[], current: number, dx: number, dy: number): number | null {
  if (current < 0 || current >= rects.length) return rects.length > 0 ? 0 : null;
  // 允许传入方向向量（不要求单位长度）
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const cur = rects[current];
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;
  type Cand = { i: number; along: number; perp: number; ddy: number; score: number };
  const cands: Cand[] = [];
  for (let i = 0; i < rects.length; i++) {
    if (i === current) continue;
    const r = rects[i];
    const bx = r.left + r.width / 2;
    const by = r.top + r.height / 2;
    const ddx = bx - cx;
    const ddy = by - cy;
    const along = ddx * ux + ddy * uy;
    // 方向轴上的最小位移：避免同一行/列内几像素的缩放/悬停偏移把邻居误判成“下方/右方”
    const minAlong = Math.abs(ux) >= Math.abs(uy)
      ? Math.min(cur.width, r.width) * 0.25
      : Math.min(cur.height, r.height) * 0.25;
    if (along <= Math.max(2, minAlong)) continue;
    const perp = Math.abs(ddx * uy - ddy * ux);
    const score = along + perp * 2.2;
    cands.push({ i, along, perp, ddy, score });
  }
  if (cands.length === 0) return null;
  const bestOf = (arr: Cand[]): number | null => {
    let best: Cand | null = null;
    for (const c of arr) if (!best || c.score < best.score) best = c;
    return best ? best.i : null;
  };
  // 纯水平：只在本行内移动（商店“刷新”右键直达同排“下一波”）；到行首/行尾停住，不再斜跳到其他行
  if (dy === 0 && dx !== 0) {
    const sameRow = cands.filter((c) => Math.abs(c.ddy) <= Math.max(cur.height, rects[c.i].height) * 0.45);
    return sameRow.length > 0 ? bestOf(sameRow) : null;
  }
  // 纯垂直：最近的一行优先（避免从角色卡向下直接跨过模式行跳到更近的操作按钮）
  if (dx === 0 && dy !== 0) {
    let minRow = Infinity;
    for (const c of cands) minRow = Math.min(minRow, Math.abs(c.ddy));
    const tol = Math.max(12, Math.min(cur.height, 80) * 0.35);
    const nearRow = cands.filter((c) => Math.abs(c.ddy) <= minRow + tol);
    if (nearRow.length > 0) return bestOf(nearRow);
  }
  return bestOf(cands);
}

export interface NavDir {
  dx: number;
  dy: number;
}

/** 键盘方向键 / WASD → 焦点移动方向（dy：向下为正） */
export function keyNavDir(code: string): NavDir | null {
  switch (code) {
    case 'ArrowUp':
    case 'KeyW':
      return { dx: 0, dy: -1 };
    case 'ArrowDown':
    case 'KeyS':
      return { dx: 0, dy: 1 };
    case 'ArrowLeft':
    case 'KeyA':
      return { dx: -1, dy: 0 };
    case 'ArrowRight':
    case 'KeyD':
      return { dx: 1, dy: 0 };
    default:
      return null;
  }
}

/** 键盘确认键：Enter / 小键盘 Enter / 空格 */
export function isConfirmKey(code: string): boolean {
  return code === 'Enter' || code === 'NumpadEnter' || code === 'Space';
}

/**
 * 带单行/单列退化的焦点目标：
 * - 单行布局（升级三选一 / 暂停 / 结算）里按 W/S 或上下键沿该行前后切换
 * - 单列布局（设置列表）里按 A/D 或左右键沿该列上下切换
 * - 多行多列保持标准几何方向导航
 */
export function keyboardFocusTarget(rects: RectLike[], current: number, dx: number, dy: number): number | null {
  const idx = nextFocusIndex(rects, current, dx, dy);
  if (idx !== null) return idx;
  if (current < 0 || current >= rects.length) return null;
  const cur = rects[current];
  const cx = cur.left + cur.width / 2;
  const cy = cur.top + cur.height / 2;
  const oneRow = rects.every((r) => Math.abs(r.top + r.height / 2 - cy) <= Math.max(r.height, cur.height) * 0.6);
  const oneCol = rects.every((r) => Math.abs(r.left + r.width / 2 - cx) <= Math.max(r.width, cur.width) * 0.6);
  if (dy !== 0 && oneRow) return nextFocusIndex(rects, current, dy > 0 ? 1 : -1, 0);
  if (dx !== 0 && oneCol) return nextFocusIndex(rects, current, 0, dx > 0 ? 1 : -1);
  return null;
}
