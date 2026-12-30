import './style.css';
import { Renderer } from './render/renderer';
import { loadOverrides } from './render/overrides';
import { Input } from './core/input';
import { createAudioBackend } from './platform/audio';
import { Ui } from './game/ui';
import { Game } from './game/game';
import { installDiagnostics } from './core/diagnostics';
import { PerfSampler, PERF_KEY, PERF_HISTORY_KEY, appendPerfHistory } from './core/metrics';
import { storage } from './platform/storage';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const stage = document.querySelector<HTMLElement>('#stage')!;
const uiRoot = document.querySelector<HTMLElement>('#ui')!;

const overrides = await loadOverrides();
const renderer = new Renderer(canvas, overrides);
const input = new Input(window);
const sfx = createAudioBackend();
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
  onOpenHelp: () => game.openHelp(),
  onCloseHelp: () => game.closeHelp(),
  onOpenOnboarding: () => game.openOnboarding(),
  onCloseOnboarding: () => game.closeOnboarding(),
  onUiSound: (kind) => (kind === 'move' ? sfx.uiMove() : sfx.uiClick()),
});

ui.setIconAtlas(renderer.atlas.frames, renderer.atlas.canvas, renderer.atlas.width, renderer.atlas.height);
input.onTouchDash = () => game.requestDash();
game = new Game(renderer, input, ui, sfx);
ui.updateMute(!game.soundEnabled);

// 切后台/隐藏页签时自动暂停进行中的对局（避免音频与计时在后台继续）
document.addEventListener('visibilitychange', () => {
  if (document.hidden) game.pause();
});

// 全局错误采集 + 致命错误提示条
let fatalShown = false;
installDiagnostics(window, () => {
  if (fatalShown) return;
  fatalShown = true;
  const el = document.createElement('div');
  el.id = 'fatal-banner';
  el.innerHTML = '<span>运行出错，已记录诊断信息</span><button class="btn" id="fatal-reload">刷新页面</button>';
  document.body.appendChild(el);
  el.querySelector('#fatal-reload')?.addEventListener('click', () => location.reload());
});

// 性能采样：每 5 秒记录一次平均 FPS/最差帧到本地
const perf = new PerfSampler();
let perfAcc = 0;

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
  perf.push(dt);
  perfAcc += dt;
  if (perfAcc >= 5) {
    perfAcc = 0;
    try {
      const summary = perf.summary();
      storage.set(PERF_KEY, JSON.stringify(summary));
      const history = appendPerfHistory(storage.get(PERF_HISTORY_KEY), summary, Date.now());
      storage.set(PERF_HISTORY_KEY, JSON.stringify(history));
    } catch {
      /* ignore */
    }
    perf.reset();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 方便调试
(window as unknown as { game: Game }).game = game;
(window as unknown as { input: Input }).input = input;
