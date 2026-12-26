#!/usr/bin/env node
/**
 * 用本地 ACE-Step 1.5 API（http://127.0.0.1:8001）批量生成 BGM 原始音频到 assets/audio/raw/<id>.mp3。
 * 需先启动：cd /tmp/ACE-Step-1.5 && ./start_api_server_macos.sh（或 uv run acestep-api --host 127.0.0.1 --port 8001）
 * 用法: node scripts/gen-bgm-ace.mjs [--only menu,field] [--force] [--timeout 1200]
 * 之后再运行 node scripts/post-audio.mjs 做循环对齐/响度归一/112k。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(ROOT, 'assets/audio/bgm.json'), 'utf8'));
const RAW = join(ROOT, 'assets/audio/raw');
mkdirSync(RAW, { recursive: true });
const API = process.env.ACESTEP_API ?? 'http://127.0.0.1:8001';
const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const ONLY = onlyIdx >= 0 ? args[onlyIdx + 1].split(',') : null;
const FORCE = args.includes('--force');
const timeoutIdx = args.indexOf('--timeout');
const TIMEOUT = timeoutIdx >= 0 ? Number(args[timeoutIdx + 1]) : 1200;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function submit(tr) {
  const body = {
    task_type: 'text2music',
    prompt: tr.prompt,
    caption: tr.prompt,
    lyrics: '[instrumental]',
    thinking: false,
    audio_duration: tr.duration,
    bpm: tr.bpm,
    key_scale: tr.key,
    time_signature: '4',
    inference_steps: 8,
    batch_size: 1,
    audio_format: 'mp3',
    seed: tr.seed,
    use_random_seed: false,
    model: cfg.model ?? 'acestep-v15-turbo',
  };
  const res = await fetch(`${API}/release_task`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const j = await res.json();
  if (!j?.data?.task_id) throw new Error(`release_task failed: ${JSON.stringify(j).slice(0, 300)}`);
  return j.data.task_id;
}

async function query(taskId) {
  const res = await fetch(`${API}/query_result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ task_id_list: [taskId] }),
  });
  const j = await res.json();
  const row = j?.data?.[0];
  if (!row) return { status: 0, progress: 0, text: 'no result' };
  let inner = [];
  try {
    inner = typeof row.result === 'string' ? JSON.parse(row.result) : row.result ?? [];
  } catch {
    inner = [];
  }
  const item = inner[0] ?? {};
  return {
    status: row.status ?? item.status ?? 0,
    progress: row.progress ?? item.progress ?? 0,
    text: row.progress_text ?? item.stage ?? '',
    file: item.file ?? '',
    error: item.error ?? null,
  };
}

async function download(url, path) {
  const full = url.startsWith('http') ? url : `${API}${url}`;
  const res = await fetch(full);
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10_000) throw new Error(`download too small: ${buf.length}`);
  writeFileSync(path, buf);
  return buf.length;
}

for (const tr of cfg.tracks) {
  if (ONLY && !ONLY.includes(tr.id)) continue;
  const out = join(RAW, `${tr.id}.mp3`);
  if (existsSync(out) && !FORCE) {
    console.log(`[skip] ${tr.id}: ${out} exists (use --force to regenerate)`);
    continue;
  }
  console.log(`[gen] ${tr.id}: submitting (${tr.bpm} BPM, ${tr.duration}s)...`);
  const t0 = Date.now();
  const taskId = await submit(tr);
  let lastText = '';
  let done = false;
  while (Date.now() - t0 < TIMEOUT * 1000) {
    await sleep(5000);
    const st = await query(taskId);
    if (st.text && st.text !== lastText) {
      lastText = st.text;
      console.log(`  ${tr.id}: ${Math.round((st.progress ?? 0) * 100)}% ${st.text}`);
    }
    if (st.status === 1 && st.file) {
      const bytes = await download(st.file, out);
      console.log(`[done] ${tr.id}: ${(bytes / 1024 / 1024).toFixed(2)} MB in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      done = true;
      break;
    }
    if (st.status === 2) throw new Error(`${tr.id} failed: ${st.error ?? st.text ?? 'unknown'}`);
  }
  if (!done) throw new Error(`${tr.id} timed out after ${TIMEOUT}s`);
}
console.log('BGM raw generation complete. Next: node scripts/post-audio.mjs');
