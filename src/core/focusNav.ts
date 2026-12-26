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
  let best: number | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < rects.length; i++) {
    if (i === current) continue;
    const r = rects[i];
    const bx = r.left + r.width / 2;
    const by = r.top + r.height / 2;
    const ddx = bx - cx;
    const ddy = by - cy;
    const along = ddx * ux + ddy * uy;
    if (along <= 2) continue;
    const perp = Math.abs(ddx * uy - ddy * ux);
    const score = along + perp * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}
