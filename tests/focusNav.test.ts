import test from 'node:test';
import assert from 'node:assert/strict';
import { nextFocusIndex, type RectLike } from '../src/core/focusNav.ts';

// 2 行 3 列按钮
const grid: RectLike[] = [
  { left: 0, top: 0, width: 80, height: 30 },
  { left: 100, top: 0, width: 80, height: 30 },
  { left: 200, top: 0, width: 80, height: 30 },
  { left: 0, top: 50, width: 80, height: 30 },
  { left: 100, top: 50, width: 80, height: 30 },
  { left: 200, top: 50, width: 80, height: 30 },
];

test('网格方向导航', () => {
  assert.equal(nextFocusIndex(grid, 0, 1, 0), 1);
  assert.equal(nextFocusIndex(grid, 1, 0, 1), 4);
  assert.equal(nextFocusIndex(grid, 4, -1, 0), 3);
  assert.equal(nextFocusIndex(grid, 5, 0, -1), 2);
  assert.equal(nextFocusIndex(grid, 0, 0, -1), null);
  assert.equal(nextFocusIndex(grid, 0, -1, 0), null);
  assert.equal(nextFocusIndex(grid, 3, 1, 0), 4);
  // 非法 current 回退到第一个
  assert.equal(nextFocusIndex(grid, -1, 1, 0), 0);
  assert.equal(nextFocusIndex([], 0, 1, 0), null);
  // 对角方向优先同方向最近
  assert.equal(nextFocusIndex(grid, 0, 1, 1), 3);
  assert.equal(nextFocusIndex(grid, 2, 0, 1), 5);
});
