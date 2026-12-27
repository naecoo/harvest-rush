import test from 'node:test';
import assert from 'node:assert/strict';
import { PerfSampler, appendPerfHistory } from '../src/core/metrics.ts';

test('性能采样：平均 FPS / 最差帧 / 重置', () => {
  const p = new PerfSampler();
  for (let i = 0; i < 60; i++) p.push(1 / 60);
  p.push(0.1);
  p.push(0);
  p.push(-1);
  const s = p.summary();
  assert.equal(s.frames, 61);
  assert.ok(Math.abs(s.worstMs - 100) < 1e-9);
  assert.ok(s.avgFps > 20 && s.avgFps < 60);
  p.reset();
  assert.deepEqual(p.summary(), { frames: 0, avgFps: 0, worstMs: 0 });
});


test('性能历史聚合：裁剪最近 30 条、平均 FPS/最差帧/低帧数统计、损坏数据回退', () => {
  let raw: string | null = null;
  for (let i = 0; i < 35; i++) {
    const h = appendPerfHistory(raw, { avgFps: i % 5 === 0 ? 30 : 60, worstMs: 16 + (i % 3) }, 1000 + i);
    raw = JSON.stringify(h);
  }
  const h = JSON.parse(raw!) as { samples: { t: number }[]; avgFps: number; worstMs: number; lowFps: number };
  assert.equal(h.samples.length, 30);
  assert.equal(h.samples[0].t, 1005);
  assert.equal(h.samples[h.samples.length - 1].t, 1034);
  assert.equal(h.lowFps, 6);
  assert.equal(h.worstMs, 18);
  assert.ok(h.avgFps > 50 && h.avgFps <= 60);
  const bad = appendPerfHistory('not-json', { avgFps: 58, worstMs: 20 }, 5000, 2);
  assert.equal(bad.samples.length, 1);
  const limited = appendPerfHistory(JSON.stringify({ samples: [{ t: 1, fps: 60, worstMs: 16 }, { t: 2, fps: 50, worstMs: 20 }] }), { avgFps: 40, worstMs: 30 }, 3, 2);
  assert.deepEqual(limited.samples.map((x) => x.t), [2, 3]);
  assert.equal(limited.lowFps, 1);
});
