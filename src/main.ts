import './style.css';
import { Renderer } from './render/renderer';
import { loadOverrides } from './render/overrides';
import { Input } from './core/input';
import { Sfx } from './core/audio';
import { Ui } from './game/ui';
import { Game } from './game/game';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const stage = document.querySelector<HTMLElement>('#stage')!;
const uiRoot = document.querySelector<HTMLElement>('#ui')!;

const overrides = await loadOverrides();
const renderer = new Renderer(canvas, overrides);
const input = new Input(window);
const sfx = new Sfx();
let game!: Game;

const ui = new Ui(uiRoot, {
  onStart: () => game.startRun(),
  onBuy: (i) => game.buyOffer(i),
  onReroll: () => game.reroll(),
  onNextWave: () => game.nextWave(),
  onChooseBoon: (i) => game.chooseBoon(i),
  onRestart: () => game.startRun(),
  onPause: () => game.pause(),
  onResume: () => game.resume(),
  onSelectChar: (id) => game.selectCharacter(id),
  onToggleMute: () => game.toggleSound(),
  onSelectMode: (id) => game.selectMode(id),
  onOpenSettings: () => game.openSettings(),
  onToggleSetting: (key) => game.toggleSetting(key),
  onCloseSettings: () => game.closeSettings(),
  onMenu: () => game.returnToMenu(),
  onOpenCompendium: () => game.openCompendium(),
  onCloseCompendium: () => game.closeCompendium(),
});

ui.setIconAtlas(renderer.atlas.frames, renderer.atlas.canvas);
input.onTouchDash = () => game.requestDash();
game = new Game(renderer, input, ui, sfx);
ui.updateMute(!game.soundEnabled);

// 首次用户手势解锁音频
const unlock = () => sfx.unlock();
window.addEventListener('pointerdown', unlock, { once: true });
window.addEventListener('keydown', unlock, { once: true });

function resize() {
  const rect = stage.getBoundingClientRect();
  const scale = rect.width / 480;
  uiRoot.style.setProperty('--px', `${scale}px`);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  input.pollGamepad();
  game.update(dt);
  game.render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 方便调试
(window as unknown as { game: Game }).game = game;
(window as unknown as { input: Input }).input = input;
