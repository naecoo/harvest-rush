import test from 'node:test';
import assert from 'node:assert/strict';
import { readErrors, recordError, clearErrors, installDiagnostics } from '../src/core/diagnostics.ts';
import { memoryStore } from '../src/platform/storage.ts';
import { storage } from '../src/platform/storage.ts';

test('错误环形缓冲：最多保留 10 条、可清空、损坏容忍', () => {
  clearErrors();
  assert.deepEqual(readErrors(), []);
  for (let i = 0; i < 13; i++) recordError({ message: `err-${i}`, time: 1000 + i });
  const list = readErrors();
  assert.equal(list.length, 10);
  assert.equal(list[0].message, 'err-3');
  assert.equal(list[9].message, 'err-12');
  storage.set('hr-errors-v1', '{bad');
  assert.deepEqual(readErrors(), []);
  clearErrors();
  assert.equal(memoryStore.get('hr-errors-v1'), null);
});

test('全局错误安装：记录 error 与 unhandledrejection，可卸载', () => {
  clearErrors();
  const handlers: Record<string, ((e: unknown) => void)[]> = {};
  const fakeTarget = {
    addEventListener(type: string, fn: (e: unknown) => void) {
      (handlers[type] ??= []).push(fn);
    },
    removeEventListener(type: string, fn: (e: unknown) => void) {
      handlers[type] = (handlers[type] ?? []).filter((f) => f !== fn);
    },
  };
  const fatals: string[] = [];
  const uninstall = installDiagnostics(fakeTarget, (m) => fatals.push(m));
  handlers['error'][0]({ message: 'boom', filename: 'game.js' });
  handlers['unhandledrejection'][0]({ reason: new Error('async-boom') });
  assert.deepEqual(fatals, ['boom', 'async-boom']);
  const list = readErrors();
  assert.equal(list.length, 2);
  assert.equal(list[0].source, 'game.js');
  assert.equal(list[1].message, 'async-boom');
  uninstall();
  assert.equal(handlers['error'].length, 0);
  assert.equal(handlers['unhandledrejection'].length, 0);
  clearErrors();
});
