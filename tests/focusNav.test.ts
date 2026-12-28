import test from 'node:test';
import assert from 'node:assert/strict';
import { isConfirmKey, keyNavDir, keyboardFocusTarget, nextFocusIndex, type RectLike } from '../src/core/focusNav.ts';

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


test('键盘方向映射与确认键', () => {
  assert.deepEqual(keyNavDir('KeyW'), { dx: 0, dy: -1 });
  assert.deepEqual(keyNavDir('ArrowDown'), { dx: 0, dy: 1 });
  assert.deepEqual(keyNavDir('KeyA'), { dx: -1, dy: 0 });
  assert.deepEqual(keyNavDir('ArrowRight'), { dx: 1, dy: 0 });
  assert.equal(keyNavDir('Enter'), null);
  assert.equal(isConfirmKey('Enter'), true);
  assert.equal(isConfirmKey('NumpadEnter'), true);
  assert.equal(isConfirmKey('Space'), true);
  assert.equal(isConfirmKey('KeyW'), false);
});

test('单行/单列布局键盘退化导航（升级三选一与设置列表）', () => {
  // 单行 3 张升级卡：左右正常切换，W/S 也前后切换
  const cards: RectLike[] = [0, 1, 2].map((i) => ({ left: i * 100, top: 10, width: 80, height: 40 }));
  assert.equal(keyboardFocusTarget(cards, 0, 1, 0), 1);
  assert.equal(keyboardFocusTarget(cards, 0, 0, 1), 1);
  assert.equal(keyboardFocusTarget(cards, 1, 0, -1), 0);
  assert.equal(keyboardFocusTarget(cards, 2, 0, 1), null);
  // 单列 5 行设置：上下正常，A/D 也上下移动
  const col: RectLike[] = [0, 1, 2, 3, 4].map((i) => ({ left: 10, top: i * 50, width: 120, height: 30 }));
  assert.equal(keyboardFocusTarget(col, 0, 1, 0), 1);
  assert.equal(keyboardFocusTarget(col, 1, -1, 0), 0);
  assert.equal(keyboardFocusTarget(col, 2, 0, 1), 3);
  // 多行多列不回退
  assert.equal(keyboardFocusTarget(grid, 0, 0, 1), 3);
  assert.equal(keyboardFocusTarget(grid, 0, -1, 0), null);
});


test('方向导航：同行优先与最近行优先（修复几何误跳）', () => {
  const shop: RectLike[] = [
    { left: 100, top: 50, width: 80, height: 40 }, // buy0
    { left: 300, top: 50, width: 80, height: 40 }, // buy1
    { left: 40, top: 140, width: 70, height: 30 }, // reroll
    { left: 500, top: 140, width: 80, height: 30 }, // next（远但在同一行）
  ];
  // 从“刷新”按右：应到同一行的“下一波”，而不是斜上方更近的购买按钮
  assert.equal(nextFocusIndex(shop, 2, 1, 0), 3);
  const menu: RectLike[] = [
    { left: 0, top: 0, width: 100, height: 100 }, // 角色卡
    { left: 140, top: 160, width: 60, height: 30 }, // 模式行（下一行）
    { left: 40, top: 260, width: 90, height: 40 }, // 操作按钮（更远行但横向更近）
  ];
  // 从角色卡按下：先去最近的一行（模式行），不跨行跳到操作按钮
  assert.equal(nextFocusIndex(menu, 0, 0, 1), 1);
  // 纯左右移动只在本行生效：行首再按左不应斜跳到下方操作按钮
  assert.equal(nextFocusIndex(menu, 1, -1, 0), null);
});
