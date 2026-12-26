import type { GameAudio } from '../core/audio';
import { Sfx } from '../core/audio';

/**
 * 平台音频后端工厂。
 * Web 端返回 WebAudio 程序化合成后端；接入小游戏（wx/tt）时可在此检测环境，
 * 返回基于平台音频 API（InnerAudioContext / WebAudioContext 等）的 GameAudio 实现。
 */
export function createAudioBackend(): GameAudio {
  return new Sfx();
}
