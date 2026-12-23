/** 统一暖色田园调色板（用于 AI 原图量化到像素风配色） */
export const PALETTE_HEX = [
  '#3a2a2e', '#4a3222', '#6b4a2f', '#8a6a45', '#b07d4f', '#c9a06a', '#e0cba0', '#e8d7b0', '#fff6dc', '#fffdf2',
  '#f4c98f', '#d69f6b', '#e4572e', '#b23a1f', '#ff7a5c', '#f26d9c', '#c79bf0', '#9a6bd0', '#734aa8', '#574a6b',
  '#5fb8e8', '#3f8cc2', '#8fd3f4', '#bfe6ff', '#74bf4d', '#6fb94a', '#5fa63c', '#4e9239', '#3f7a2e', '#9bd86b',
  '#82cc5a', '#a6e07f', '#f7d65c', '#cfa233', '#ffe58a', '#f5b942', '#d99a22', '#c98a1f', '#ffe3ae', '#ff9a4a',
  '#b9b3a8', '#8a8377', '#5c665d', '#2f4a2a', '#35586e', '#26404f', '#7a5a3a', '#4a7c59',
];

export const PALETTE_RGB = PALETTE_HEX.map((h) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
]);

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function nearestColor(r, g, b) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i];
    // 加权 RGB 距离（近似人眼）
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return PALETTE_RGB[best];
}
