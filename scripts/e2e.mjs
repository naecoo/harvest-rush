#!/usr/bin/env node
/**
 * 浏览器端到端冒烟（playwright-core + 已安装 Chrome，CI/本地零浏览器下载）：
 * 真实键盘/鼠标路径：菜单 → 开始 → 移动 → 冲刺 → 暂停/恢复 → 设置（Tab 焦点陷阱 + 闪屏开关）→ 帮助/图鉴 → HUD 静音 → 竖屏提示。
 * 运行前需 npm run build；脚本自行启动 vite preview（127.0.0.1:4173）。
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'test-results');
mkdirSync(OUT, { recursive: true });
const PORT = 4173;
const URL = `http://127.0.0.1:${PORT}/?e2e=1`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server = null;
let browser = null;
const errors = [];
const failedRequests = [];

function startServer() {
  const viteBin = join(ROOT, 'node_modules/vite/bin/vite.js');
  server = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT,
    stdio: 'ignore',
  });
}

async function waitServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) return;
    } catch {
      /* retry */
    }
    await sleep(250);
  }
  throw new Error('vite preview not ready on 127.0.0.1:4173');
}

async function launch() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
  ].filter(Boolean);
  const args = process.env.CI ? ['--no-sandbox'] : [];
  for (const exe of candidates) {
    if (existsSync(exe)) return chromium.launch({ executablePath: exe, headless: true, args });
  }
  return chromium.launch({ channel: 'chrome', headless: true, args });
}

const activeKey = (page) =>
  page.evaluate(() => document.activeElement?.id || document.activeElement?.dataset?.id || document.activeElement?.dataset?.k || '');

async function main() {
  startServer();
  await waitServer();
  browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  page.on('requestfailed', (r) => failedRequests.push(r.url()));

  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  // 0) 首次进入：新手引导自动展示，键盘 Enter 翻完 4 页后进入主菜单
  await page.waitForSelector('.onboarding-panel');
  assert.ok((await page.locator('.onboarding-kicker').textContent()).includes('序章'), '首页应为故事线');
  assert.equal(await activeKey(page), 'onboarding-next', '引导页默认聚焦下一步');
  await page.screenshot({ path: join(OUT, '00-onboarding.png') });
  await page.keyboard.press('Enter');
  await sleep(80);
  assert.ok((await page.locator('.onboarding-kicker').textContent()).includes('第一章'), '第二页应为操作说明');
  await page.keyboard.press('Enter');
  await sleep(80);
  await page.keyboard.press('Enter');
  await sleep(80);
  assert.ok((await page.locator('.onboarding-kicker').textContent()).includes('第三章'), '第四页应为目标与模式');
  await page.keyboard.press('Enter');
  await page.waitForSelector('#btn-start');
  // 操作说明页可重新打开引导并跳过
  await page.click('#btn-help');
  await page.waitForSelector('.help-panel');
  await page.click('#btn-help-onboarding');
  await page.waitForSelector('.onboarding-panel');
  await page.click('#onboarding-skip');
  await page.waitForSelector('#btn-start');
  await page.waitForFunction(() => !!window.game && !document.querySelector('#focus-cursor').classList.contains('hidden'));
  await page.screenshot({ path: join(OUT, '01-menu.png') });

  // 1) 纯键盘：菜单焦点导航到开始游戏（锁定项禁用且不可聚焦）
  assert.equal(await activeKey(page), 'ahe', '初始焦点应为阿禾');
  assert.equal(await page.locator('.char[data-id="xiaomi"]').isDisabled(), true, '未解锁角色应禁用');
  assert.equal(await page.locator('.char[data-id="daocao"]').isDisabled(), true, '未解锁角色应禁用');
  assert.equal(await page.locator('.mode[data-id="endless"]').isDisabled(), true, '未解锁模式应禁用');
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'laotian', '右方向键应到下一个已解锁角色');
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'laotian', '应跳过锁定角色');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await activeKey(page), 'ahe', '左方向键回到阿禾');
  await page.keyboard.press('ArrowDown');
  assert.equal(await activeKey(page), 'normal', '下方向键应到模式行');
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'hard', '模式行右移');
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'short', '应跳过锁定的无尽模式');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await activeKey(page), 'normal', '回到普通模式');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await activeKey(page), 'normal', '行首左移不应斜跳到操作按钮');
  await page.keyboard.press('ArrowDown');
  assert.equal(await activeKey(page), 'btn-start', '下方向键应到开始游戏');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.game.state === 'playing');
  assert.ok((await page.locator('#wave-text').textContent()).includes('第 1 / 20 波'));

  // 2) 真实键盘移动 + 冲刺
  const x0 = await page.evaluate(() => window.game.player.x);
  await page.keyboard.down('d');
  await sleep(280);
  await page.keyboard.up('d');
  const x1 = await page.evaluate(() => window.game.player.x);
  assert.ok(x1 > x0 + 10, `按住 D 应向右移动 (x ${x0} → ${x1})`);
  await page.keyboard.press('Shift');
  await sleep(60);
  assert.ok(await page.evaluate(() => window.game.player.dashCd > 0), 'Shift 应触发冲刺进入冷却');

  // 3) 暂停/恢复 + 弹窗 Tab 焦点陷阱
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.game.paused && !!document.querySelector('.pause-panel'));
  await page.waitForFunction(() => document.activeElement?.id === 'btn-resume');
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => !!document.activeElement?.closest('#overlay')), 'Tab 焦点必须留在弹窗内');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.game.paused);

  // 4) 暂停 → 设置：Tab 到「受击闪屏」并关闭
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => window.game.paused);
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeKey(page), 'btn-settings-pause');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.settings-panel');
  await page.waitForFunction(() => document.activeElement?.dataset?.k === 'master');
  const rowCount = await page.locator('.setting-row').count();
  assert.equal(rowCount, 6, '设置应有 6 行');
  for (let i = 0; i < 10 && (await activeKey(page)) !== 'flash'; i++) await page.keyboard.press('Tab');
  assert.equal(await activeKey(page), 'flash');
  await page.keyboard.press('Enter');
  await sleep(80);
  assert.equal(await page.evaluate(() => window.game.settings.flash), false, 'Enter 应关闭受击闪屏');
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => !!document.activeElement?.closest('#overlay')), '连续 Tab 不应逃出弹窗');
  }
  await page.keyboard.press('Escape');
  await sleep(160);
  await page.waitForFunction(() => document.activeElement?.id === 'btn-resume');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.game.paused);
  await page.screenshot({ path: join(OUT, '02-playing.png') });

  // 5) 鼠标路径：HUD 暂停/恢复/静音 + 菜单 帮助/图鉴
  const sound0 = await page.evaluate(() => window.game.soundEnabled);
  await page.click('#btn-mute');
  assert.notEqual(await page.evaluate(() => window.game.soundEnabled), sound0, 'HUD ♪ 应切换静音');
  await page.click('#btn-mute');
  await page.click('#btn-pause');
  await page.waitForFunction(() => window.game.paused);
  await page.click('#btn-resume');
  await page.waitForFunction(() => !window.game.paused);

  // 5b) 暂停菜单返回主页
  await page.click('#btn-pause');
  await page.waitForFunction(() => window.game.paused);
  await page.click('#btn-menu-pause');
  await page.waitForSelector('.menu-panel');
  assert.equal(await page.evaluate(() => window.game.state), 'menu', '暂停菜单应可返回主页');
  assert.equal(await page.evaluate(() => window.game.paused), false, '返回主页后应取消暂停');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#btn-help');
  await page.click('#btn-help');
  await page.waitForSelector('.help-panel');
  assert.equal(await page.locator('.help-row').count(), 14);
  await page.click('#btn-help-back');
  await page.waitForSelector('.menu-panel');
  await page.click('#btn-compendium');
  await page.waitForSelector('.codex-panel');
  await page.click('#btn-codex-back');
  await page.waitForSelector('.menu-panel');

  // 6) 视口巡检：横屏手机 / 竖屏提示
  await page.setViewportSize({ width: 844, height: 390 });
  await sleep(160);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#rotate-hint')).display), 'none');
  await page.screenshot({ path: join(OUT, '03-mobile-landscape.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await sleep(160);
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#rotate-hint')).display), 'flex');
  await page.screenshot({ path: join(OUT, '04-mobile-portrait.png') });

  assert.deepEqual(errors, [], '浏览器不应有 pageerror / console.error');
  assert.deepEqual(failedRequests, [], '不应有失败请求');
  await ctx.close();
  console.log('e2e ok: onboarding/keyboard/mouse/help/compendium/settings/tab-trap/mobile viewports; screenshots in test-results/');
}

try {
  await main();
} catch (e) {
  console.error('e2e failed:', e?.stack ?? e);
  if (errors.length) console.error('errors:', errors);
  if (failedRequests.length) console.error('failedRequests:', failedRequests);
  process.exitCode = 1;
} finally {
  try {
    await browser?.close();
  } catch {
    /* ignore */
  }
  try {
    server?.kill('SIGTERM');
  } catch {
    /* ignore */
  }
}
