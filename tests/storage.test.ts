import test from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore } from '../src/platform/storage.ts';

test('memoryStore 读写删除', () => {
  memoryStore.set('k', 'v');
  assert.equal(memoryStore.get('k'), 'v');
  memoryStore.remove('k');
  assert.equal(memoryStore.get('k'), null);
});
