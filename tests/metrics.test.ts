import test from 'node:test';
import assert from 'node:assert/strict';
import { PerfSampler } from '../src/core/metrics.ts';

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
