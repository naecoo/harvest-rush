/**
 * 字体子集化脚本（subset-font）
 * 用法：npm run fonts
 * 扫描 src/ 与 index.html 中出现的所有字符，将 Fusion Pixel 12px 中文字体裁剪为仅包含游戏用字的 WOFF2，
 * 输出到 src/assets/fonts/pixel.woff2（由 Vite 打包并带哈希）。
 */
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC_FONT = path.join(root, 'assets/fonts/fusion-pixel-12px-proportional-zh_hans.woff2');
const OUT_FONT = path.join(root, 'src/assets/fonts/pixel.woff2');

async function walk(dir) {
  const out = [];
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    if (ent.name === 'assets' || ent.name === 'node_modules' || ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(p)));
    else if (/\.(ts|css|html)$/.test(ent.name)) out.push(p);
  }
  return out;
}

const files = [...(await walk(path.join(root, 'src'))), path.join(root, 'index.html')];
const chars = new Set();
// 可打印 ASCII（数字、英文、标点）
for (let c = 32; c < 127; c++) chars.add(String.fromCharCode(c));
// 常用中文标点与符号（防止运行时拼接文本缺字）
for (const ch of '，。、；：？！“”‘’（）《》【】—…·×→←↑↓±％') chars.add(ch);

for (const file of files) {
  let text = '';
  try {
    text = await readFile(file, 'utf8');
  } catch {
    continue;
  }
  for (const ch of text) {
    if (ch.codePointAt(0) > 0x7f) chars.add(ch);
  }
}

const text = [...chars].join('');
const input = await readFile(SRC_FONT);
const output = await subsetFont(input, text, { targetFormat: 'woff2', keepFeatures: [] });
await mkdir(path.dirname(OUT_FONT), { recursive: true });
await writeFile(OUT_FONT, output);
console.log(
  `[font] ${chars.size} glyphs -> ${path.relative(root, OUT_FONT)}  ${(output.length / 1024).toFixed(1)} KB (source ${(input.length / 1024).toFixed(1)} KB)`,
);
