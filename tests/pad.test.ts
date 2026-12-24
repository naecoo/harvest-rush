import test from 'node:test';
import assert from 'node:assert/strict';
import { readGamepad, EMPTY_PAD } from '../src/core/pad.ts';

const pad = (axes: number[], pressed: number[]) => ({
  axes,
  buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
});

test('无手柄返回空状态', () => {
  assert.deepEqual(readGamepad(null), EMPTY_PAD);
});

test('摇杆死区与 Y 轴翻转', () => {
  const dead = readGamepad(pad([0.1, -0.1], []));
  assert.equal(dead.x, 0);
  assert.equal(dead.y, 0);
  assert.equal(dead.connected, true);
  const up = readGamepad(pad([0, -0.8], []));
  assert.equal(Math.round(up.y * 100) / 100, 0.8);
  assert.equal(up.dir.up, true);
  const diag = readGamepad(pad([1, 1], []));
  assert.ok(Math.hypot(diag.x, diag.y) <= 1.0001);
});

test('方向键与按钮映射', () => {
  const s = readGamepad(pad([0, 0], [0, 9, 15]));
  assert.equal(s.confirm, true);
  assert.equal(s.pause, true);
  assert.equal(s.dir.right, true);
  assert.equal(s.x, 1);
  assert.equal(s.y, 0);
  const s2 = readGamepad(pad([0, 0], [1, 2, 7, 12]));
  assert.equal(s2.cancel, true);
  assert.equal(s2.dash, true);
  assert.equal(s2.dir.up, true);
  assert.equal(s2.y, 1);
});
