/** 键盘输入路由：把按键 + 当前界面状态映射为动作（纯函数，便于单测） */
import type { State } from './types.ts';

export interface KeyRouteContext {
  state: State;
  paused: boolean;
  helpOpen: boolean;
  compendiumOpen: boolean;
  inSettings: boolean;
  onboardingOpen: boolean;
}

export type KeyAction =
  | { type: 'toggle-sound' }
  | { type: 'open-help' }
  | { type: 'close-help' }
  | { type: 'close-compendium' }
  | { type: 'close-settings' }
  | { type: 'close-onboarding' }
  | { type: 'toggle-pause' }
  | { type: 'dash' }
  | { type: 'choose-boon'; index: number }
  | { type: 'ignore' };

const BOON_KEYS: Record<string, number> = {
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  Numpad1: 0,
  Numpad2: 1,
  Numpad3: 2,
};

const IGNORE: KeyAction = { type: 'ignore' };

export function routeGameKey(code: string, ctx: KeyRouteContext): KeyAction {
  if (code === 'KeyM') return { type: 'toggle-sound' };
  if (ctx.onboardingOpen) return code === 'Escape' ? { type: 'close-onboarding' } : IGNORE;
  if (code === 'KeyH' && ctx.state === 'menu' && !ctx.compendiumOpen && !ctx.inSettings && !ctx.helpOpen) {
    return { type: 'open-help' };
  }
  if (ctx.helpOpen) return code === 'Escape' ? { type: 'close-help' } : IGNORE;
  if (ctx.compendiumOpen) return code === 'Escape' ? { type: 'close-compendium' } : IGNORE;
  if (ctx.inSettings) return code === 'Escape' ? { type: 'close-settings' } : IGNORE;
  if (code === 'Escape' || code === 'KeyP') {
    return ctx.state === 'playing' ? { type: 'toggle-pause' } : IGNORE;
  }
  if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
    return ctx.state === 'playing' && !ctx.paused ? { type: 'dash' } : IGNORE;
  }
  if (ctx.state === 'levelup' && code in BOON_KEYS) {
    return { type: 'choose-boon', index: BOON_KEYS[code] };
  }
  return IGNORE;
}
