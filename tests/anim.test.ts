import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlayerFrame } from '../src/game/playerAnim.ts';
import { resolveEnemyFrame } from '../src/game/enemyAnim.ts';

const playerFrames = {
  player: 1,
  char_ahe_walk1: 1,
  char_ahe_walk2: 1,
  char_ahe_attack: 1,
  char_ahe_hurt: 1,
  char_ahe_dash: 1,
  char_xiaomi: 1,
  char_xiaomi_walk1: 1,
  char_xiaomi_walk2: 1,
  char_xiaomi_attack: 1,
  char_xiaomi_hurt: 1,
};

test('玩家动作帧：按状态优先级解析', () => {
  const look = { frames: playerFrames, overridden: { player: true } };
  assert.equal(resolvePlayerFrame('ahe', 'idle', 0, look), 'player');
  assert.equal(resolvePlayerFrame('ahe', 'walk', 0, look), 'char_ahe_walk1');
  assert.equal(resolvePlayerFrame('ahe', 'walk', 1, look), 'char_ahe_walk2');
  assert.equal(resolvePlayerFrame('ahe', 'attack', 0, look), 'char_ahe_attack');
  assert.equal(resolvePlayerFrame('ahe', 'hurt', 0, look), 'char_ahe_hurt');
  assert.equal(resolvePlayerFrame('ahe', 'dash', 0, look), 'char_ahe_dash');
  assert.equal(resolvePlayerFrame('xiaomi', 'idle', 0, look), 'char_xiaomi');
  // 缺 dash 帧时回落到基础帧
  assert.equal(resolvePlayerFrame('xiaomi', 'dash', 0, look), 'char_xiaomi');
});

test('程序化兜底：无 AI 帧时的 player_walk 交替', () => {
  const look = { frames: { player: 1, player_walk: 1 }, overridden: {} };
  assert.equal(resolvePlayerFrame('ahe', 'walk', 0, look), 'player');
  assert.equal(resolvePlayerFrame('ahe', 'walk', 1, look), 'player_walk');
  assert.equal(resolvePlayerFrame('ahe', 'attack', 0, look), 'player');
});

test('敌人动作帧解析与兜底', () => {
  const frames = {
    snail: 1,
    snail_walk1: 1,
    snail_walk2: 1,
    snail_attack: 1,
    snail_hurt: 1,
    aphid: 1,
  };
  assert.equal(resolveEnemyFrame('snail', 'snail', 'idle', 0, frames), 'snail');
  assert.equal(resolveEnemyFrame('snail', 'snail', 'walk', 0, frames), 'snail_walk1');
  assert.equal(resolveEnemyFrame('snail', 'snail', 'walk', 1, frames), 'snail_walk2');
  assert.equal(resolveEnemyFrame('snail', 'snail', 'attack', 0, frames), 'snail_attack');
  assert.equal(resolveEnemyFrame('snail', 'snail', 'hurt', 0, frames), 'snail_hurt');
  assert.equal(resolveEnemyFrame('aphid', 'aphid', 'walk', 0, frames), 'aphid');
  assert.equal(resolveEnemyFrame('ghost', 'missing', 'idle', 0, frames), 'aphid');
});


test('角色待机/倒地动作帧解析', () => {
  const look = {
    frames: {
      char_xiaomi: 1,
      char_xiaomi_idle: 1,
      char_xiaomi_death: 1,
      char_xiaomi_hurt: 1,
      char_xiaomi_walk1: 1,
    },
    overridden: { char_xiaomi: true },
  };
  assert.equal(resolvePlayerFrame('xiaomi', 'idle', 0, look), 'char_xiaomi_idle');
  assert.equal(resolvePlayerFrame('xiaomi', 'death', 0, look), 'char_xiaomi_death');
  // 缺帧时安全回退
  const base = { frames: { player: 1, player_walk: 1 }, overridden: {} };
  assert.equal(resolvePlayerFrame('ahe', 'death', 0, base), 'player');
  assert.equal(resolvePlayerFrame('ahe', 'idle', 0, base), 'player');
});
