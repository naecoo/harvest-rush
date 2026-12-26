/**
 * AI 原图 → 像素资产规范化流水线（零依赖）
 * 用法：node scripts/conform-art.mjs [--only id1,id2] [--all]
 * 输入：assets/raw/<id>.png（gen-art 生成或手工放置）
 * 输出：assets/conformed/<id>.png、assets/conformed/_contact.png、assets/generated-assets.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodePng, encodePng, createImage } from './png.mjs';
import { nearestColor, hexToRgb } from './palette.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(root, 'assets/raw');
const OUT_DIR = path.join(root, 'assets/conformed');
const RECIPE = path.join(root, 'assets/recipes/art.json');
const MANIFEST = path.join(root, 'assets/generated-assets.json');

const dist2 = (a, b) => {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
};

/** 自动去背（从边缘 flood fill 近似底色）+ alpha 检测 */
function removeBackground(img, tol = 58) {
  const { width: w, height: h, data } = img;
  // 统计已有透明像素
  let transparent = 0;
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] < 128) transparent++;
  if (transparent > w * h * 0.02) return img;

  // 采样边缘平均色作为底色
  let sr = 0;
  let sg = 0;
  let sb = 0;
  let n = 0;
  const sample = (x, y) => {
    const i = (y * w + x) * 4;
    sr += data[i];
    sg += data[i + 1];
    sb += data[i + 2];
    n++;
  };
  for (let x = 0; x < w; x++) {
    sample(x, 0);
    sample(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    sample(0, y);
    sample(w - 1, y);
  }
  const bg = [sr / n, sg / n, sb / n];
  const visited = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const idx = y * w + x;
    if (visited[idx]) return;
    const i = idx * 4;
    if (dist2([data[i], data[i + 1], data[i + 2]], bg) > tol * tol * 3) return;
    visited[idx] = 1;
    stack.push(idx);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length) {
    const idx = stack.pop();
    data[idx * 4 + 3] = 0;
    const x = idx % w;
    const y = (idx - x) / w;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  return img;
}

function contentBounds(img, alphaMin = 24) {
  const { width: w, height: h, data } = img;
  let x0 = w;
  let y0 = h;
  let x1 = 0;
  let y1 = 0;
  let found = false;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= alphaMin) {
        found = true;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  if (!found) return { x0: 0, y0: 0, x1: w - 1, y1: h - 1 };
  return { x0, y0, x1, y1 };
}

/**
 * 规范化单张图：去背 → 裁剪 → 最近邻缩放 → 调色板量化 → 可选描边
 */
export function conformImage(rawImg, opts) {
  const { target, outline } = opts;
  const [tw, th] = target;
  const img = removeBackground(rawImg);
  const b = contentBounds(img);
  const sw = b.x1 - b.x0 + 1;
  const sh = b.y1 - b.y0 + 1;
  const pad = outline ? 1 : 0;
  const availW = tw - pad * 2;
  const availH = th - pad * 2;
  // fitHeight（动作帧）：统一按高度缩放并底部对齐，避免抬腿等动作造成整个人忽大忽小
  let scale = Math.min(availW / sw, availH / sh);
  if (opts.forcedScale) scale = opts.forcedScale;
  const dw = Math.max(1, Math.min(availW, Math.round(sw * scale)));
  const dh = Math.max(1, Math.min(availH, Math.round(sh * scale)));
  const out = createImage(tw, th, [0, 0, 0, 0]);
  const ox = Math.floor((tw - dw) / 2);
  const oy = opts.fitHeight ? th - pad - dh : Math.floor((th - dh) / 2);

  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const sx = b.x0 + Math.min(sw - 1, Math.floor(((x + 0.5) / dw) * sw));
      const sy = b.y0 + Math.min(sh - 1, Math.floor(((y + 0.5) / dh) * sh));
      const si = (sy * img.width + sx) * 4;
      if (img.data[si + 3] < 128) continue;
      const [r, g, bl] = nearestColor(img.data[si], img.data[si + 1], img.data[si + 2]);
      // 轻微量化抖动，避免大块完全平涂
      const di = ((oy + y) * tw + (ox + x)) * 4;
      out.data[di] = r;
      out.data[di + 1] = g;
      out.data[di + 2] = bl;
      out.data[di + 3] = 255;
    }
  }

  if (outline) {
    const [or, og, ob] = hexToRgb(outline);
    const solid = (x, y) => x >= 0 && y >= 0 && x < tw && y < th && out.data[(y * tw + x) * 4 + 3] > 0;
    const toSet = [];
    for (let y = 0; y < th; y++) {
      for (let x = 0; x < tw; x++) {
        if (solid(x, y)) continue;
        if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) toSet.push([x, y]);
      }
    }
    for (const [x, y] of toSet) {
      const di = (y * tw + x) * 4;
      out.data[di] = or;
      out.data[di + 1] = og;
      out.data[di + 2] = ob;
      out.data[di + 3] = 255;
    }
  }
  return out;
}

function blitScaled(dst, src, dx, dy, scale) {
  for (let y = 0; y < src.height; y++) {
    for (let x = 0; x < src.width; x++) {
      const si = (y * src.width + x) * 4;
      if (src.data[si + 3] < 128) continue;
      for (let yy = 0; yy < scale; yy++) {
        for (let xx = 0; xx < scale; xx++) {
          const px = dx + x * scale + xx;
          const py = dy + y * scale + yy;
          if (px < 0 || py < 0 || px >= dst.width || py >= dst.height) continue;
          const di = (py * dst.width + px) * 4;
          dst.data[di] = src.data[si];
          dst.data[di + 1] = src.data[si + 1];
          dst.data[di + 2] = src.data[si + 2];
          dst.data[di + 3] = 255;
        }
      }
    }
  }
}

function buildContactSheet(entries, sprites) {
  const cols = 6;
  const cell = 96;
  const rows = Math.ceil(entries.length / cols) || 1;
  const W = cols * cell;
  const H = rows * cell;
  const sheet = createImage(W, H, [116, 191, 77, 255]);
  const done = [];
  entries.forEach((entry, idx) => {
    const sprite = sprites[entry.id];
    if (!sprite) return;
    const scale = Math.max(1, Math.floor(Math.min((cell - 16) / sprite.width, (cell - 16) / sprite.height)));
    const cx = (idx % cols) * cell;
    const cy = Math.floor(idx / cols) * cell;
    blitScaled(sheet, sprite, cx + Math.floor((cell - sprite.width * scale) / 2), cy + Math.floor((cell - sprite.height * scale) / 2), scale);
    done.push(`${idx}:${entry.id}`);
  });
  return { sheet, order: done };
}

function main() {
  const args = process.argv.slice(2);
  const onlyArg = args.indexOf('--only');
  const only = onlyArg >= 0 ? new Set((args[onlyArg + 1] ?? '').split(',').filter(Boolean)) : null;
  const recipe = JSON.parse(fs.readFileSync(RECIPE, 'utf8'));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  let manifest = { assets: [] };
  if (fs.existsSync(MANIFEST)) {
    try {
      manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
      if (!Array.isArray(manifest.assets)) manifest.assets = [];
    } catch {
      manifest = { assets: [] };
    }
  }
  const sprites = {};
  const allEntries = recipe.entries;
  const entries = allEntries.filter((e) => !only || only.has(e.id));
  // group 共享缩放（同一角色的基准帧与动作帧用同一比例、底部对齐，避免忽大忽小）
  // 注意：即使只 --only 部分帧，也要用整个 group 计算比例
  const prepared = new Map();
  for (const entry of allEntries) {
    const rawPath = path.join(RAW_DIR, `${entry.id}.png`);
    if (!fs.existsSync(rawPath)) continue;
    try {
      const img = removeBackground(decodePng(fs.readFileSync(rawPath)));
      const b = contentBounds(img);
      prepared.set(entry.id, { img, sw: b.x1 - b.x0 + 1, sh: b.y1 - b.y0 + 1 });
    } catch {
      /* 后面循环里会报错 */
    }
  }
  const groupScale = {};
  for (const entry of allEntries) {
    if (!entry.group || groupScale[entry.group] !== undefined) continue;
    let sc = Infinity;
    for (const e2 of allEntries) {
      if (e2.group !== entry.group) continue;
      const pr = prepared.get(e2.id);
      if (!pr) continue;
      const [tw, th] = e2.target;
      const pad = e2.outline ? 1 : 0;
      sc = Math.min(sc, (tw - pad * 2) / pr.sw, (th - pad * 2) / pr.sh);
    }
    if (Number.isFinite(sc)) groupScale[entry.group] = sc;
  }
  for (const entry of entries) {
    const rawPath = path.join(RAW_DIR, `${entry.id}.png`);
    if (!fs.existsSync(rawPath)) {
      console.log(`[skip] ${entry.id}: no raw image (${path.relative(root, rawPath)})`);
      continue;
    }
    try {
      const pr = prepared.get(entry.id);
      const raw = pr ? pr.img : decodePng(fs.readFileSync(rawPath));
      const out = conformImage(raw, {
        ...entry,
        forcedScale: entry.group && groupScale[entry.group] ? groupScale[entry.group] : undefined,
      });
      fs.writeFileSync(path.join(OUT_DIR, `${entry.id}.png`), encodePng(out.width, out.height, out.data));
      sprites[entry.id] = out;
      const at = new Date().toISOString();
      const rec = {
        id: entry.id,
        kind: entry.kind ?? 'sprite',
        raw: path.relative(root, rawPath),
        file: path.relative(root, path.join(OUT_DIR, `${entry.id}.png`)),
        target: entry.target,
        status: 'conformed',
        updatedAt: at,
      };
      const i = manifest.assets.findIndex((a) => a.id === entry.id);
      if (i >= 0) manifest.assets[i] = { ...manifest.assets[i], ...rec };
      else manifest.assets.push(rec);
      console.log(`[ok] ${entry.id} -> ${out.width}x${out.height}`);
    } catch (e) {
      console.error(`[fail] ${entry.id}:`, e.message);
    }
  }
  if (Object.keys(sprites).length > 0) {
    // 合并已有 conformed 以便联系表完整
    for (const entry of recipe.entries) {
      if (sprites[entry.id]) continue;
      const p = path.join(OUT_DIR, `${entry.id}.png`);
      if (fs.existsSync(p)) {
        try {
          sprites[entry.id] = decodePng(fs.readFileSync(p));
        } catch {
          /* ignore */
        }
      }
    }
    const { sheet, order } = buildContactSheet(
      recipe.entries.filter((e) => sprites[e.id]),
      sprites,
    );
    fs.writeFileSync(path.join(OUT_DIR, '_contact.png'), encodePng(sheet.width, sheet.height, sheet.data));
    console.log('[contact] assets/conformed/_contact.png  order:', order.join(' '));
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  console.log('[manifest] assets/generated-assets.json updated');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
