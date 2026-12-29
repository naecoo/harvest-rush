/** 设置控制器：读写设置存档、音量/静音/开关切换与设置页状态（可独立单测） */
import type { GameAudio } from '../core/audio';
import { detectDeviceTier } from '../platform/device.ts';
import { storage, type KeyValueStore } from '../platform/storage.ts';
import { parseSettings, serializeSettings, SETTINGS_KEY } from './meta.ts';
import type { SettingsState } from './types';

export class SettingsController {
  state: SettingsState;
  inSettings = false;
  returnTo: 'menu' | 'pause' = 'menu';
  private sfx: GameAudio;
  private store: KeyValueStore;
  private sfxRemember = 2;

  constructor(sfx: GameAudio, store: KeyValueStore = storage, initial?: SettingsState) {
    this.sfx = sfx;
    this.store = store;
    this.state = initial ?? parseSettings(store.get(SETTINGS_KEY), detectDeviceTier() === 'low');
  }

  /** 把当前设置应用到音频通道（初始化时调用一次） */
  applyVolumes(): void {
    this.sfx.setVolume('master', this.state.master);
    this.sfx.setVolume('music', this.state.music);
    this.sfx.setVolume('sfx', this.state.sfx);
  }

  get soundEnabled(): boolean {
    return this.state.sfx > 0;
  }

  private save(): void {
    this.store.set(SETTINGS_KEY, serializeSettings(this.state));
  }

  toggleSound(): void {
    if (this.state.sfx > 0) {
      this.sfxRemember = this.state.sfx;
      this.state.sfx = 0;
    } else {
      this.state.sfx = this.sfxRemember || 2;
    }
    this.sfx.setVolume('sfx', this.state.sfx);
    this.save();
  }

  /** 切换单个设置项；未知 key 忽略 */
  toggle(key: string): void {
    if (key === 'master' || key === 'music' || key === 'sfx') {
      const next = (this.state[key] + 1) % 4;
      this.state[key] = next;
      this.sfx.setVolume(key, next);
      if (key === 'sfx' && next > 0) this.sfxRemember = next;
      this.save();
    } else if (key === 'shake') {
      this.state.shake = !this.state.shake;
      this.save();
    } else if (key === 'flash') {
      this.state.flash = !this.state.flash;
      this.save();
    } else if (key === 'particles') {
      this.state.particles = !this.state.particles;
      this.save();
    }
  }

  open(returnTo: 'menu' | 'pause'): void {
    this.returnTo = returnTo;
    this.inSettings = true;
  }

  close(): 'menu' | 'pause' {
    this.inSettings = false;
    return this.returnTo;
  }
}
