/**
 * Draw Things 本地 HTTP API 批量出图（零费用）
 *
 * 准备：
 *   1) 打开 Draw Things → 设置（⌘,）→ API Server → 启用 HTTP API（默认端口 7860）
 *   2) 在 Draw Things 模型列表下载一个模型（推荐 Apache-2.0：FLUX.2 klein 4B 6-bit 或 Z-Image Turbo）
 *
 * 用法：
 *   node scripts/gen-art.mjs --probe          # 检查 API 与当前模型
 *   node scripts/gen-art.mjs --only char_ahe  # 只生成某张
 *   node scripts/gen-art.mjs --all            # 生成全部（已存在则跳过）
 *   node scripts/gen-art.mjs --all --force
 *
 * 动作帧：entry.init = '<raw id>' 时走 /sdapi/v1/img2img，以原图为基准生成同一角色的动作变体。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW_DIR = path.join(root, 'assets/raw');
const RECIPE = path.join(root, 'assets/recipes/art.json');
const MANIFEST = path.join(root, 'assets/generated-assets.json');

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};

const recipe = JSON.parse(fs.readFileSync(RECIPE, 'utf8'));
const cfg = recipe.drawthings ?? {};
const baseUrl = opt('--url', cfg.baseUrl ?? process.env.DRAWTHINGS_URL ?? 'http://127.0.0.1:7860').replace(/\/$/, '');

async function probe() {
  try {
    const res = await fetch(`${baseUrl}/sdapi/v1/options`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = await res.json();
    const keys = ['sd_model_checkpoint', 'model', 'width', 'height', 'steps', 'cfg_scale', 'sampler_name'];
    console.log(`[probe] OK ${baseUrl}`);
    for (const k of keys) if (k in j) console.log(`  ${k}: ${JSON.stringify(j[k])}`);
    return true;
  } catch (e) {
    console.log(`[probe] Draw Things API 不可用（${e.message}）`);
    console.log('  请打开 Draw Things → 设置（⌘,）→ 启用 API Server（HTTP，端口 7860），并先下载一个模型。');
    return false;
  }
}

async function generate(entry) {
  const gen = entry.gen ?? [cfg.width ?? 512, cfg.height ?? 512];
  const payload = {
    prompt: `${recipe.style}, ${entry.prompt}`,
    negative_prompt: [cfg.negative, entry.negative].filter(Boolean).join(', '),
    width: gen[0],
    height: gen[1],
    steps: entry.steps ?? cfg.steps ?? 24,
    cfg_scale: entry.cfgScale ?? cfg.cfgScale ?? 5,
    sampler_name: cfg.sampler ?? 'Euler a',
    seed: entry.seed ?? -1,
    batch_size: 1,
    n_iter: 1,
  };
  let endpoint = '/sdapi/v1/txt2img';
  if (entry.init) {
    const initFile = path.join(RAW_DIR, `${entry.init}.png`);
    if (!fs.existsSync(initFile)) throw new Error(`init image missing: ${entry.init}`);
    payload.init_images = [fs.readFileSync(initFile).toString('base64')];
    // Draw Things 使用 `strength` 字段（denoising_strength 会被忽略）
    payload.strength = entry.strength ?? 0.9;
    endpoint = '/sdapi/v1/img2img';
  }
  const t0 = Date.now();
  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(240000),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const j = await res.json();
  const b64 = j.images?.[0];
  if (!b64) throw new Error('no image in response');
  const buf = Buffer.from(b64.replace(/^data:image\/\w+;base64,/, ''), 'base64');
  fs.mkdirSync(RAW_DIR, { recursive: true });
  const file = path.join(RAW_DIR, `${entry.id}.png`);
  fs.writeFileSync(file, buf);
  return { file, ms: Date.now() - t0 };
}

function saveManifest(entry, extra) {
  let manifest = { assets: [] };
  if (fs.existsSync(MANIFEST)) {
    try {
      manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    } catch {
      manifest = { assets: [] };
    }
  }
  if (!Array.isArray(manifest.assets)) manifest.assets = [];
  const rec = {
    id: entry.id,
    kind: entry.kind,
    prompt: entry.prompt,
    raw: `assets/raw/${entry.id}.png`,
    gen: entry.gen ?? [cfg.width ?? 512, cfg.height ?? 512],
    init: entry.init,
    strength: entry.strength,
    target: entry.target,
    status: 'generated',
    generator: `draw-things@${baseUrl}`,
    model: cfg.model ?? 'unknown',
    license: cfg.license ?? 'unknown (verify before release)',
    updatedAt: new Date().toISOString(),
    ...extra,
  };
  const i = manifest.assets.findIndex((a) => a.id === entry.id);
  if (i >= 0) manifest.assets[i] = { ...manifest.assets[i], ...rec };
  else manifest.assets.push(rec);
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
}

async function main() {
  if (flag('--probe')) {
    await probe();
    return;
  }
  if (!(await probe())) process.exit(1);
  const onlyArg = opt('--only', '');
  const only = new Set(onlyArg.split(',').filter(Boolean));
  const force = flag('--force');
  const dry = flag('--dry');
  const targets = recipe.entries.filter((e) => only.size === 0 || only.has(e.id));
  console.log(`[gen] ${targets.length} entries, dry=${dry}`);
  for (const entry of targets) {
    const rawPath = path.join(RAW_DIR, `${entry.id}.png`);
    if (fs.existsSync(rawPath) && !force) {
      console.log(`[skip] ${entry.id} (exists, use --force)`);
      continue;
    }
    if (dry) {
      console.log(`[dry] ${entry.id}: ${entry.prompt.slice(0, 60)}...`);
      continue;
    }
    try {
      const { ms } = await generate(entry);
      saveManifest(entry);
      console.log(`[ok] ${entry.id} (${(ms / 1000).toFixed(1)}s)`);
    } catch (e) {
      console.error(`[fail] ${entry.id}: ${e.message}`);
    }
  }
}

main();
