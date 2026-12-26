import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { clampVolume, volumeGain, VOLUME_LABELS, VOLUME_GAIN, SFX_VARIANTS, type Mood, type AmbienceId } from '../src/core/audio.ts';

const AUDIO_DIR = fileURLToPath(new URL('../public/audio/', import.meta.url));
const manifest = JSON.parse(readFileSync(AUDIO_DIR + 'manifest.json', 'utf8')) as {
  generator: string;
  license: string;
  bgm: string[];
  ambience: string[];
  sfx: Record<string, string[]>;
};

test('音量档位：0 关 / 1 低 / 2 中 / 3 高 与增益映射', () => {
  assert.equal(VOLUME_LABELS.length, 4);
  assert.equal(clampVolume(-5), 0);
  assert.equal(clampVolume(99), 3);
  assert.equal(clampVolume(1.6), 2);
  assert.equal(clampVolume(Number.NaN), 2);
  assert.equal(volumeGain(0), 0);
  assert.ok(volumeGain(1) > 0 && volumeGain(2) > volumeGain(1) && volumeGain(3) > volumeGain(2));
  assert.deepEqual(VOLUME_GAIN.slice(1).every((g) => g > 0 && g <= 1), true);
});

test('音频清单：7 首 BGM + 5 区域环境音 + 20 类音效文件齐全且非空', () => {
  const bgm: Mood[] = ['menu', 'field', 'summer', 'autumn', 'winter', 'moon', 'boss'];
  assert.deepEqual(manifest.bgm, bgm);
  for (const mood of bgm) {
    const path = AUDIO_DIR + `bgm/${mood}.mp3`;
    assert.ok(existsSync(path), `missing bgm ${mood}`);
    assert.ok(statSync(path).size > 20_000, `bgm ${mood} too small`);
    const head = readFileSync(path).subarray(0, 2);
    assert.ok(head[0] === 0x49 && head[1] === 0x44 || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0), `bgm ${mood} not mp3`);
  }
  const ambience: AmbienceId[] = ['spring', 'summer', 'autumn', 'winter', 'moon'];
  assert.deepEqual(manifest.ambience, ambience);
  for (const region of ambience) {
    const path = AUDIO_DIR + `ambience/${region}.mp3`;
    assert.ok(existsSync(path), `missing ambience ${region}`);
    assert.ok(statSync(path).size > 30_000, `ambience ${region} too small`);
  }
});

test('音效清单与后端变体表保持一致，所有文件存在且非空', () => {
  const names = Object.keys(SFX_VARIANTS);
  assert.equal(names.length, 22);
  assert.deepEqual(Object.keys(manifest.sfx).sort(), [...names].sort());
  let files = 0;
  for (const name of names) {
    const variants = manifest.sfx[name];
    assert.equal(variants.length, SFX_VARIANTS[name as keyof typeof SFX_VARIANTS], `variant count ${name}`);
    for (let v = 1; v <= SFX_VARIANTS[name as keyof typeof SFX_VARIANTS]; v++) {
      const path = AUDIO_DIR + `sfx/${name}_${v}.mp3`;
      assert.ok(existsSync(path), `missing sfx ${name}_${v}`);
      assert.ok(statSync(path).size > 500, `sfx ${name}_${v} too small`);
      files++;
    }
  }
  assert.equal(files, 44);
});
