import test from 'node:test';
import assert from 'node:assert/strict';
import { createImage, encodePng, decodePng } from '../scripts/png.mjs';
import { nearestColor, PALETTE_RGB } from '../scripts/palette.mjs';

test('PNG 编解码往返（含透明像素）', () => {
  const img = createImage(5, 3, [0, 0, 0, 0]);
  img.data[0] = 228; img.data[1] = 87; img.data[2] = 46; img.data[3] = 255;
  const i = (2 * 5 + 4) * 4;
  img.data[i] = 10; img.data[i + 1] = 20; img.data[i + 2] = 30; img.data[i + 3] = 128;
  const png = encodePng(5, 3, img.data);
  const out = decodePng(png);
  assert.equal(out.width, 5);
  assert.equal(out.height, 3);
  assert.deepEqual(Array.from(out.data.subarray(0, 4)), [228, 87, 46, 255]);
  const j = (2 * 5 + 4) * 4;
  assert.deepEqual(Array.from(out.data.subarray(j, j + 4)), [10, 20, 30, 128]);
});

test('调色板量化命中已有颜色', () => {
  for (const c of [PALETTE_RGB[0], PALETTE_RGB[10], PALETTE_RGB[30]]) {
    assert.deepEqual(nearestColor(c[0], c[1], c[2]), c);
  }
  assert.ok(nearestColor(250, 250, 250).length === 3);
});
