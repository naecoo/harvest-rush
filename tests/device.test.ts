import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDevice } from '../src/platform/device.ts';

test('设备分级', () => {
  assert.equal(classifyDevice({ reducedMotion: true, hardwareConcurrency: 16, deviceMemory: 16 }), 'low');
  assert.equal(classifyDevice({ hardwareConcurrency: 2, deviceMemory: 16 }), 'low');
  assert.equal(classifyDevice({ hardwareConcurrency: 16, deviceMemory: 2 }), 'low');
  assert.equal(classifyDevice({ hardwareConcurrency: 4, deviceMemory: 4 }), 'standard');
  assert.equal(classifyDevice({}), 'standard');
  assert.equal(classifyDevice({ hardwareConcurrency: 8, deviceMemory: 8 }), 'standard');
});
