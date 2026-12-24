/**
 * 生成《丰收大作战》像素 favicon：public/favicon.svg / favicon.ico / favicon-16/32.png / apple-touch-icon.png
 * 用法：node scripts/build-favicon.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createImage, encodePng } from './png.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(root, 'public');
fs.mkdirSync(PUBLIC, { recursive: true });

const W = 16;
const H = 16;
// 调色板（与游戏 UI 一致）
const PAL = {
  '#': '#57a64b', // 菜园绿
  '+': '#74bf5c', // 高光绿
  '-': '#3f8b3c', // 暗部绿
  o: '#3a2a2e',   // 深棕描边
  h: '#f7d65c',   // 草帽亮
  H: '#cfa233',   // 草帽暗
  b: '#e4572e',   // 红领巾/帽带
  B: '#b23a1f',   // 深红
  s: '#f4c98f',   // 肤色
  S: '#d69f6b',   // 肤色暗
  e: '#2b1d24',   // 眼睛
  y: '#ffe58a',   // 上衣黄
  w: '#fff6dc',   // 高光
};

const g = Array.from({ length: H }, () => Array(W).fill('.'));

// 1) 圆角方块底（2px 切角）
for (let y = 1; y <= 14; y++) {
  for (let x = 1; x <= 14; x++) {
    const cx = Math.min(x - 1, 14 - x);
    const cy = Math.min(y - 1, 14 - y);
    if (cx + cy < 2) continue;
    g[y][x] = '#';
  }
}
// 底边高光/暗部（轻微立体）
for (let x = 1; x <= 14; x++) {
  if (g[1][x] === '#') g[1][x] = '+';
  if (g[2][x] === '#') g[2][x] = '+';
  if (g[14][x] === '#') g[14][x] = '-';
  if (g[13][x] === '#') g[13][x] = '-';
}
for (let y = 1; y <= 14; y++) {
  if (g[y][1] === '#') g[y][1] = '+';
  if (g[y][14] === '#') g[y][14] = '-';
}

const fill = []; // 记录图标主体区域，稍后自动描边
const set = (x, y, ch) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  g[y][x] = ch;
  fill.push([x, y]);
};

// 2) 草帽：帽冠 + 红色帽带 + 宽帽檐
for (let y = 2; y <= 5; y++) for (let x = 5; x <= 10; x++) g[y][x] = y === 2 || x === 5 || x === 10 || y === 5 ? 'o' : 'h';
for (let y = 2; y <= 5; y++) for (let x = 6; x <= 9; x++) fill.push([x, y]);
for (let x = 6; x <= 9; x++) set(x, 5, 'b');
// 帽檐（宽 12，含描边）
for (let x = 2; x <= 13; x++) g[6][x] = 'H';
for (let x = 2; x <= 13; x++) g[7][x] = 'H';
for (let x = 3; x <= 12; x++) g[6][x] = 'h';
fill.push([2, 6], [13, 6], [2, 7], [13, 7]);
for (let x = 3; x <= 12; x++) fill.push([x, 6], [x, 7]);

// 3) 脸
for (let y = 8; y <= 11; y++) for (let x = 4; x <= 11; x++) g[y][x] = y === 11 ? 'S' : 's';
for (let y = 8; y <= 11; y++) for (let x = 4; x <= 11; x++) fill.push([x, y]);
g[9][6] = 'e';
g[9][9] = 'e';
g[10][7] = 'B';
g[10][8] = 'B';
g[9][4] = 'w';
g[9][11] = 'w';

// 4) 红领巾 + 黄上衣
for (let x = 4; x <= 11; x++) set(x, 12, x === 5 || x === 10 ? 'B' : 'b');
for (let x = 5; x <= 10; x++) set(x, 13, 'y');

// 5) 自动描边（主体相邻的底色格 → 深棕 o）
const isBody = new Set(fill.map(([x, y]) => `${x},${y}`));
for (let y = 1; y <= 14; y++) {
  for (let x = 1; x <= 14; x++) {
    if (isBody.has(`${x},${y}`)) continue;
    if ('#+-'.includes(g[y][x]) || g[y][x] === '.') {
      const near = [
        [x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1],
      ].some(([nx, ny]) => ny >= 0 && ny < H && nx >= 0 && nx < W && isBody.has(`${nx},${ny}`));
      if (near && g[y][x] !== '.') g[y][x] = 'o';
    }
  }
}

// 输出 SVG（按行合并连续同色格）
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">\n`;
for (let y = 0; y < H; y++) {
  let x = 0;
  while (x < W) {
    const ch = g[y][x];
    if (ch === '.') { x++; continue; }
    let x2 = x + 1;
    while (x2 < W && g[y][x2] === ch) x2++;
    svg += `  <rect x="${x}" y="${y}" width="${x2 - x}" height="1" fill="${PAL[ch]}"/>\n`;
    x = x2;
  }
}
svg += '</svg>\n';
fs.writeFileSync(path.join(PUBLIC, 'favicon.svg'), svg);

function render(scale) {
  const img = createImage(W * scale, H * scale, [0, 0, 0, 0]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const ch = g[y][x];
      if (ch === '.') continue;
      const hex = PAL[ch];
      const r = parseInt(hex.slice(1, 3), 16);
      const gg = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const i = ((y * scale + dy) * W * scale + (x * scale + dx)) * 4;
          img.data[i] = r;
          img.data[i + 1] = gg;
          img.data[i + 2] = b;
          img.data[i + 3] = 255;
        }
      }
    }
  }
  return encodePng(img.width, img.height, img.data);
}

const png16 = render(1);
const png32 = render(2);

function makeIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);
  const dir = Buffer.alloc(16 * entries.length);
  let offset = 6 + dir.length;
  const datas = [];
  entries.forEach((e, i) => {
    const o = i * 16;
    dir[o] = e.size >= 256 ? 0 : e.size;
    dir[o + 1] = e.size >= 256 ? 0 : e.size;
    dir[o + 2] = 0;
    dir[o + 3] = 0;
    dir.writeUInt16LE(1, o + 4);
    dir.writeUInt16LE(32, o + 6);
    dir.writeUInt32LE(e.data.length, o + 8);
    dir.writeUInt32LE(offset, o + 12);
    offset += e.data.length;
    datas.push(e.data);
  });
  return Buffer.concat([header, dir, ...datas]);
}

fs.writeFileSync(path.join(PUBLIC, 'favicon-16x16.png'), png16);
fs.writeFileSync(path.join(PUBLIC, 'favicon-32x32.png'), png32);
fs.writeFileSync(path.join(PUBLIC, 'favicon.ico'), makeIco([
  { size: 16, data: png16 },
  { size: 32, data: png32 },
]));

// apple-touch-icon：180×180，绿色圆角底铺满 + 居中 11× 像素图
const at = 180;
const atScale = 11; // 16*11=176，居中留 2px
const atImg = createImage(at, at, [87, 166, 75, 255]);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const ch = g[y][x];
    if (ch === '.') continue;
    const hex = PAL[ch];
    const r = parseInt(hex.slice(1, 3), 16);
    const gg = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    for (let dy = 0; dy < atScale; dy++) {
      for (let dx = 0; dx < atScale; dx++) {
        const px = 2 + x * atScale + dx;
        const py = 2 + y * atScale + dy;
        const i = (py * at * px) * 4;
        atImg.data[i] = r;
        atImg.data[i + 1] = gg;
        atImg.data[i + 2] = b;
        atImg.data[i + 3] = 255;
      }
    }
  }
}
fs.writeFileSync(path.join(PUBLIC, 'apple-touch-icon.png'), encodePng(at, at, atImg.data));

// 预览图（透明底 → 浅色/深色两种标签栏对比）写到 /tmp
const prev = createImage(W * 8 * 2 + 24, H * 8 + 16, [245, 245, 248, 255]);
const blit = (dx, dy, bg) => {
  for (let y = 0; y < H * 8; y++) for (let x = 0; x < W * 8; x++) {
    const i = (dy + y) * prev.width * 4 + (dx + x) * 4;
    prev.data[i] = bg[0]; prev.data[i + 1] = bg[1]; prev.data[i + 2] = bg[2]; prev.data[i + 3] = 255;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ch = g[y][x];
    if (ch === '.') continue;
    const hex = PAL[ch];
    const r = parseInt(hex.slice(1, 3), 16), gg = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    for (let dy = 0; dy < 8; dy++) for (let dx = 0; dx < 8; dx++) {
      const px = dx0 + x * 8 + dx, py = 8 + y * 8 + dy;
      const i = (py * prev.width + px) * 4;
      prev.data[i] = r; prev.data[i + 1] = gg; prev.data[i + 2] = b; prev.data[i + 3] = 255;
    }
  }
};
let dx0 = 8;
blit(8, 8, [255, 255, 255]);
dx0 = 8 + W * 8 + 8;
blit(dx0, 8, [32, 33, 36]);
fs.writeFileSync('/tmp/favicon-preview.png', encodePng(prev.width, prev.height, prev.data));
console.log('favicon built:', fs.readdirSync(PUBLIC).join(', '));
