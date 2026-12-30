import { VOLUME_LABELS } from '../core/audio';
import { hasBodyClass } from '../platform/dom';

import type {
  HudState,
  ShopView,
  BoonView,
  EndView,
  MenuView,
  SettingsView,
  CodexEntry,
  CompendiumView,
} from './viewTypes';
export type {
  HudState,
  ShopOfferView,
  ShopView,
  BoonView,
  EndView,
  MenuCharView,
  MenuModeView,
  MenuView,
  SettingsView,
  CodexEntry,
  CompendiumView,
} from './viewTypes';

export interface UiCallbacks {
  onStart: () => void;
  onBuy: (index: number) => void;
  onReroll: () => void;
  onNextWave: () => void;
  onChooseBoon: (index: number) => void;
  onRestart: () => void;
  onPause: () => void;
  onResume: () => void;
  onSelectChar: (id: string) => void;
  onToggleMute: () => void;
  onSelectMode: (id: string) => void;
  onOpenSettings: () => void;
  onToggleSetting: (key: string) => void;
  onCloseSettings: () => void;
  onMenu: () => void;
  onOpenCompendium: () => void;
  onCloseCompendium: () => void;
  onOpenHelp: () => void;
  onCloseHelp: () => void;
  onOpenOnboarding: () => void;
  onCloseOnboarding: () => void;
  onUiSound: (kind: 'move' | 'click') => void;
}

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const kbd = (t: string) => `<kbd>${t}</kbd>`;
const helpRow = (keys: string, label: string) =>
  `<div class="help-row"><span class="help-keys">${keys}</span><span class="help-label">${label}</span></div>`;

const ONBOARDING_SLIDES: { kicker: string; title: string; body: string }[] = [
  {
    kicker: '序章 · 菜园告急',
    title: '丰收节的守望',
    body: `
    <div class="onboarding-story">
      <p>丰收节前夜，菜园里瓜果飘香，却引来了成群结队的<b>偷菜大军</b>——蜗牛、蚜虫、瓢虫、麻雀和刺猬正从四面八方涌来。</p>
      <p>你是新来的<b>守园人</b>。从 <b>春·菜园</b> 到 <b>夏·溪畔</b>、<b>秋·果园</b>、<b>冬·温室</b>，再到 <b>月夜花房</b>，你要守住每一季的庄稼，击退一波又一波怪潮。</p>
      <p>击败 <b>田鼠大王</b> 与 <b>乌鸦领主</b>，并在第 20 波直面 <b>丰收之神 · 金穗</b>——把丰收带回人间。</p>
    </div>
    <div class="help-tip">目标：在 20 波怪潮中活下来，并击败最终 Boss。</div>`,
  },
  {
    kicker: '第一章 · 怎么操作',
    title: '移动、冲刺与选择',
    body: `
    <div class="help-grid">
      <section class="help-card">
        <h3>键盘 / 鼠标</h3>
        ${helpRow(`${kbd('W')}${kbd('A')}${kbd('S')}${kbd('D')} / ${kbd('方向键')}`, '移动')}
        ${helpRow(`${kbd('空格')} / ${kbd('Shift')} / 鼠标右键`, '冲刺')}
        ${helpRow(`按住${kbd('左键')} 朝光标移动`, '单手鼠标')}
        ${helpRow(`${kbd('Esc')} / ${kbd('P')}`, '暂停 / 返回')}
        ${helpRow(`${kbd('1')} ${kbd('2')} ${kbd('3')}`, '升级快速选择')}
        ${helpRow(`${kbd('M')}`, '音效静音')}
      </section>
      <div class="help-col">
        <section class="help-card">
          <h3>手柄</h3>
          ${helpRow('左摇杆 / 十字键', '移动 / 菜单焦点')}
          ${helpRow(`${kbd('A')} / ${kbd('X')} / ${kbd('RT')}`, '确认 / 冲刺')}
          ${helpRow(`${kbd('B')} / ${kbd('Start')}`, '返回 / 暂停')}
        </section>
        <section class="help-card">
          <h3>触屏</h3>
          ${helpRow('按住屏幕拖动', '虚拟摇杆移动')}
          ${helpRow('右下角「冲刺」按钮', '冲刺')}
          ${helpRow('点击卡片 / 按钮', '选择与购买')}
        </section>
      </div>
    </div>
    <div class="help-tip">所有设备都可以独立完成 菜单 → 战斗 → 升级/商店 → 暂停 → 结算 的全流程。</div>`,
  },
  {
    kicker: '第二章 · 怎么玩',
    title: '自动攻击与构筑成长',
    body: `
    <div class="onboarding-points">
      <div class="onboarding-point"><b>自动攻击</b><span>武器会自动瞄准最近的敌人，你只需要专心走位、躲避弹幕。</span></div>
      <div class="onboarding-point"><b>冲刺与专属技</b><span>冲刺期间短暂无敌，并触发角色专属技能（范围斩+回血、冲撞击退、蜂群齐射、稻草替身）。</span></div>
      <div class="onboarding-point"><b>收集收成</b><span>击杀敌人会掉落收成，靠近自动吸取；收成既是经验，也是商店货币。</span></div>
      <div class="onboarding-point"><b>升级三选一</b><span>经验满后从 3 件道具中选择 1 件（同流派最多一项），按 ${kbd('1')} / ${kbd('2')} / ${kbd('3')} 可快速选择。</span></div>
      <div class="onboarding-point"><b>波间商店</b><span>每两波后进入商店，购买新武器、升级已有武器（Lv.1 → Lv.4）或购买道具，也可以花费收成刷新。</span></div>
      <div class="onboarding-point"><b>元素联动</b><span>水壶/捕虫网/洒水器/喷嘴会令敌人湿润减速；火焰油/火把附加灼烧；火命中湿润敌人会触发「蒸发」额外伤害。</span></div>
    </div>`,
  },
  {
    kicker: '第三章 · 目标与长线',
    title: '活下去，然后守住四季',
    body: `
    <div class="onboarding-points">
      <div class="onboarding-point"><b>Boss 节奏</b><span>第 10 波田鼠大王、第 15 波乌鸦领主、第 20 波丰收之神·金穗；普通模式共 20 波。</span></div>
      <div class="onboarding-point"><b>五种模式</b><span>普通、枯萎季（敌人更强、徽章更多）、短局（8 波）、每日挑战（固定种子冲分）、无尽（通关后继续）。</span></div>
      <div class="onboarding-point"><b>四名角色</b><span>阿禾、老田、小蜜、稻草，各自拥有不同起始武器与专属冲刺技；小蜜与稻草可用园丁徽章解锁。</span></div>
      <div class="onboarding-point"><b>元进度</b><span>每局结算都会按到达波次获得园丁徽章；图鉴会记录已发现的武器、道具与敌人。</span></div>
      <div class="onboarding-point"><b>遇到困难？</b><span>主菜单的「操作说明」和「新手引导」可随时重新查看；设置里可调整音量、震屏、受击闪屏与粒子。</span></div>
    </div>
    <div class="help-tip">准备好就出发吧——愿你的菜园四季丰登！</div>`,
  },
];


export class Ui {
  private hud: HTMLElement;
  private overlay: HTMLElement;
  private hpFill: HTMLElement;
  private hpLagEl: HTMLElement;
  private hpLag = 1;
  private hpText: HTMLElement;
  private xpFill: HTMLElement;
  private xpText: HTMLElement;
  private waveText: HTMLElement;
  private waveTimer: HTMLElement;
  private matText: HTMLElement;
  private weaponList: HTMLElement;
  private muteBtn: HTMLElement;
  private dashFill: HTMLElement;
  private dashText: HTMLElement;
  private dashBtn: HTMLElement;
  private banner: HTMLElement;
  private focusCursor: HTMLElement;
  private focusAnchor: HTMLElement | null = null;
  private bossCutin: HTMLElement;
  private hurtFlash: HTMLElement;
  private cutinTimer = 0;
  private bossWrap: HTMLElement;
  private bossName: HTMLElement;
  private bossFill: HTMLElement;
  private weaponSig = '';
  private onboardingPage = 0;
  private iconURL = '';
  private iconFrames: Record<string, { x: number; y: number; w: number; h: number }> | null = null;

  constructor(private root: HTMLElement, private cb: UiCallbacks) {
    root.innerHTML = `
      <div id="hud" class="hidden">
        <div class="hud-tl">
          <div class="bar hp"><div class="fill lag" id="hp-lag"></div><div class="fill" id="hp-fill"></div><span class="bar-text" id="hp-text">100 / 100</span></div>
          <div class="bar xp"><div class="fill" id="xp-fill"></div><span class="bar-text" id="xp-text">Lv.1</span></div>
          <div class="bar dash"><div class="fill" id="dash-fill"></div><span class="bar-text" id="dash-text">冲刺</span></div>
        </div>
        <div class="hud-tc">
          <div class="pill wave-pill"><span id="wave-text">第 1 / 20 波</span><span class="sep">·</span><span id="wave-timer">20s</span></div>
        </div>
        <div class="hud-tr">
          <div class="pill mat-pill">收成 <b id="mat-text">0</b></div>
          <button class="pause-btn" id="btn-mute" title="静音 (M)">♪</button>
          <button class="pause-btn" id="btn-pause" title="暂停 (Esc)">II</button>
        </div>
        <div class="hud-bl"><div class="weapon-list" id="weapon-list"></div></div>
        <div class="boss-wrap hidden" id="boss-wrap">
          <div class="boss-name" id="boss-name">田鼠大王</div>
          <div class="bar boss"><div class="fill" id="boss-fill"></div></div>
        </div>
      </div>
      <div id="wave-banner" class="wave-banner"></div>
      <div id="overlay" class="overlay hidden" role="dialog" aria-modal="true" aria-label="游戏菜单"></div>
      <div id="focus-cursor" class="hidden" aria-hidden="true">▼</div>
      <div id="boss-cutin" class="hidden" aria-hidden="true"></div>
      <div id="hurt-flash"></div>
      <div id="touch-ui">
        <div id="joy-base"><div id="joy-knob"></div></div>
        <button id="dash-btn" class="btn primary">冲刺</button>
      </div>
    `;
    this.hud = $('#hud');
    this.overlay = $('#overlay');
    this.hpFill = $('#hp-fill');
    this.hpLagEl = $('#hp-lag');
    this.hpText = $('#hp-text');
    this.xpFill = $('#xp-fill');
    this.xpText = $('#xp-text');
    this.waveText = $('#wave-text');
    this.waveTimer = $('#wave-timer');
    this.matText = $('#mat-text');
    this.weaponList = $('#weapon-list');
    this.dashFill = $('#dash-fill');
    this.dashText = $('#dash-text');
    this.dashBtn = $('#dash-btn');
    this.banner = $('#wave-banner');
    this.bossWrap = $('#boss-wrap');
    this.bossName = $('#boss-name');
    this.bossFill = $('#boss-fill');
    this.muteBtn = $('#btn-mute');
    this.focusCursor = $('#focus-cursor');
    this.bossCutin = $('#boss-cutin');
    this.hurtFlash = $('#hurt-flash');
    $('#btn-pause').addEventListener('click', () => this.cb.onPause());
    this.muteBtn.addEventListener('click', () => this.cb.onToggleMute());
    document.addEventListener('focusin', (e) => {
      const t = e.target as HTMLElement | null;
      this.updateFocusMarker(t);
      if (
        t instanceof HTMLButtonElement &&
        !t.disabled &&
        this.root.contains(t) &&
        (hasBodyClass('gamepad-on') || hasBodyClass('kb-nav') || t.matches(':focus-visible'))
      ) {
        this.cb.onUiSound('move');
      }
    });
    document.addEventListener('focusout', () => {
      setTimeout(() => this.updateFocusMarker(document.activeElement as HTMLElement | null), 0);
    });
    this.root.addEventListener(
      'click',
      (e) => {
        const btn = (e.target as HTMLElement | null)?.closest?.('button');
        if (btn instanceof HTMLButtonElement && !btn.disabled && this.root.contains(btn)) this.cb.onUiSound('click');
      },
      true,
    );
    window.addEventListener('resize', () => this.updateFocusMarker(document.activeElement as HTMLElement | null));
    this.overlay.addEventListener('scroll', () => this.updateFocusMarker(document.activeElement as HTMLElement | null), true);
  }

  /** 当前聚焦控件的醒目指示：定位箭头到卡片/行/按钮上方，并高亮容器 */
  private updateFocusMarker(el: HTMLElement | null): void {
    const valid =
      !!el &&
      el instanceof HTMLButtonElement &&
      !el.disabled &&
      this.overlay.contains(el) &&
      !this.overlay.classList.contains('hidden') &&
      el.getClientRects().length > 0;
    if (!valid) {
      this.clearFocusMarker();
      return;
    }
    const anchor = (el.closest('.card, .setting-row') as HTMLElement | null) ?? el;
    if (this.focusAnchor && this.focusAnchor !== anchor) this.focusAnchor.classList.remove('focus-anchor');
    this.focusAnchor = anchor;
    anchor.classList.add('focus-anchor');
    const rect = anchor.getBoundingClientRect();
    const rootRect = this.root.getBoundingClientRect();
    const x = rect.left - rootRect.left + rect.width / 2;
    const y = Math.max(0, rect.top - rootRect.top);
    this.focusCursor.style.left = `${x}px`;
    this.focusCursor.style.top = `${y}px`;
    this.focusCursor.classList.remove('hidden');
  }

  private clearFocusMarker(): void {
    if (this.focusAnchor) {
      this.focusAnchor.classList.remove('focus-anchor');
      this.focusAnchor = null;
    }
    this.focusCursor.classList.add('hidden');
  }

  updateMute(muted: boolean) {
    this.muteBtn.classList.toggle('off', muted);
  }

  setIconAtlas(frames: Record<string, { x: number; y: number; w: number; h: number }>, canvas: HTMLCanvasElement) {
    this.iconFrames = frames;
    this.iconURL = canvas.toDataURL('image/png');
  }

  private icon(name: string, scale = 1): string {
    return this.iconFrame('icon_' + name, scale);
  }

  private iconFrame(frameName: string, scale = 1): string {
    const f = this.iconFrames?.[frameName];
    if (!f || !this.iconURL) return '';
    const size = 512 * scale;
    const total = Math.max(1, 512 - f.w);
    const totalY = Math.max(1, 512 - f.h);
    const posX = (f.x / total) * 100;
    const posY = (f.y / totalY) * 100;
    return `<i class="ico" style="width:calc(var(--px) * ${f.w * scale});height:calc(var(--px) * ${f.h * scale});background-image:url(${this.iconURL});background-size:calc(var(--px) * ${size}) calc(var(--px) * ${size});background-position:${posX}% ${posY}%"></i>`;
  }

  showPause(stats: [string, string][]) {
    this.showOverlay();
    const rows = stats.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    this.overlay.innerHTML = `
      <div class="panel pause-panel">
        <div class="panel-title">暂停</div>
        <div class="stats stats-compact">${rows}</div>
        <div class="pause-actions">
          <button class="btn primary" id="btn-resume">继续</button>
          <button class="btn ghost" id="btn-settings-pause">设置</button>
          <button class="btn ghost" id="btn-restart">重新开始</button>
          <button class="btn ghost" id="btn-menu-pause">返回主页</button>
        </div>
      </div>
    `;
    this.overlay.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onResume());
    this.overlay.querySelector('#btn-settings-pause')?.addEventListener('click', () => this.cb.onOpenSettings());
    this.overlay.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onRestart());
    this.overlay.querySelector('#btn-menu-pause')?.addEventListener('click', () => this.cb.onMenu());
  }

  hideBanner() {
    this.banner.classList.remove('show');
    this.banner.textContent = '';
  }

  showBanner(text: string) {
    this.banner.textContent = text;
    this.banner.classList.remove('show');
    void this.banner.offsetWidth;
    this.banner.classList.add('show');
  }

  flashHurt() {
    this.hurtFlash.classList.remove('show');
    void this.hurtFlash.offsetWidth;
    this.hurtFlash.classList.add('show');
  }

  /** Boss 阶段切换：中央立绘/图标 cut-in（约 1.1s 后自动淡出） */
  showBossCutin(frame: string, title: string, subtitle: string) {
    if (!this.iconFrames?.[frame]) return;
    window.clearTimeout(this.cutinTimer);
    this.bossCutin.innerHTML = `
      <div class="cutin-art">${this.iconFrame(frame, 2.35)}</div>
      <div class="cutin-text"><b>${title}</b><span>${subtitle}</span></div>
    `;
    this.bossCutin.classList.remove('hidden', 'show');
    void this.bossCutin.offsetWidth;
    this.bossCutin.classList.add('show');
    this.cutinTimer = window.setTimeout(() => {
      this.bossCutin.classList.remove('show');
      this.bossCutin.classList.add('hidden');
    }, 1150);
  }

  private showOverlay() {
    if (this.overlay.classList.contains('hidden')) {
      this.overlay.classList.add('animate');
      this.overlay.classList.remove('hidden');
    } else {
      this.overlay.classList.remove('animate');
    }
    // 打开/切换面板后聚焦首个可用按钮（键盘/手柄可立即操作；界面重绘后也恢复焦点）
    setTimeout(() => {
      if (this.overlay.classList.contains('hidden')) return;
      const active = document.activeElement;
      if (!(active instanceof HTMLButtonElement) || !this.overlay.contains(active) || active.disabled) {
        this.overlay.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus({ preventScroll: true });
      }
      this.updateFocusMarker(document.activeElement as HTMLElement | null);
      // 面板入场动画结束后再校准一次位置
      setTimeout(() => this.updateFocusMarker(document.activeElement as HTMLElement | null), 220);
    }, 0);
  }

  refreshSettings(view: SettingsView) {
    this.overlay.querySelectorAll<HTMLButtonElement>('.toggle').forEach((btn) => {
      const key = btn.dataset.k ?? '';
      if (key === 'master' || key === 'music' || key === 'sfx') {
        const v = view[key];
        btn.textContent = VOLUME_LABELS[v] ?? '中';
        btn.classList.toggle('on', v > 0);
        return;
      }
      const map: Record<string, boolean> = {
        shake: view.shake,
        flash: view.flash,
        particles: view.particles,
      };
      const on = !!map[key];
      btn.textContent = on ? '开' : '关';
      btn.classList.toggle('on', on);
    });
  }

  showMenu(view: MenuView) {
    if (!view) return;
    const prev = document.activeElement as HTMLElement | null;
    const keepClass = prev?.classList.contains('char') ? 'char' : prev?.classList.contains('mode') ? 'mode' : '';
    const keepId = prev?.dataset.id ?? '';
    this.hideBanner();
    this.hud.classList.add('hidden');
    this.showOverlay();
    const chars = view.chars
      .map((c) => {
        const portrait = c.portrait;
        const canUnlock = !c.unlocked && view.badges >= c.cost;
        const lockedOut = !c.unlocked && !canUnlock;
        return `
      <button class="char ${c.selected ? 'selected' : ''} ${c.unlocked ? '' : 'locked'}" data-id="${c.id}" ${lockedOut ? 'disabled' : ''} title="${c.unlocked ? '' : `需要 ${c.cost} 徽章解锁`}">
        <span class="char-portrait">${this.iconFrame(portrait, 1.45)}</span>
        <span class="char-name">${c.name}</span>
        ${c.unlocked ? '' : `<span class="char-cost">${c.cost} 徽章</span>`}
      </button>`;
      })
      .join('');
    const modes = view.modes
      .map(
        (m) => `
      <button class="mode ${m.selected ? 'selected' : ''} ${m.unlocked ? '' : 'locked'}" data-id="${m.id}" ${m.unlocked ? '' : 'disabled'} title="${m.unlocked ? '' : '尚未解锁'}">
        ${m.name}${m.unlocked ? '' : '<span class="char-cost">锁</span>'}
      </button>`,
      )
      .join('');
    this.overlay.innerHTML = `
      <div class="panel menu-panel">
        <h1 class="title">丰收大作战</h1>
        <div class="char-row">${chars}</div>
        <div class="char-desc">${view.selectedDesc}</div>
        <div class="mode-row"><span class="row-label">模式</span>${modes}</div>
        <div class="mode-desc">${view.selectedModeDesc}</div>
        <div class="menu-meta">${view.badges} 徽章${view.bestWave > 0 ? ` · 最佳 第 ${view.bestWave} 波${view.wins > 0 ? ` · 通关 ${view.wins}` : ''}` : ''}</div>
        <div class="menu-actions">
          <button class="btn primary big" id="btn-start">开始游戏</button>
          <button class="btn ghost" id="btn-compendium">图鉴</button>
          <button class="btn ghost" id="btn-help">操作说明</button>
          <button class="btn ghost" id="btn-settings">设置</button>
        </div>
      </div>
    `;
    this.overlay.querySelectorAll<HTMLButtonElement>('.char').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.disabled) this.cb.onSelectChar(btn.dataset.id ?? '');
      });
    });
    this.overlay.querySelectorAll<HTMLButtonElement>('.mode').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.disabled) this.cb.onSelectMode(btn.dataset.id ?? '');
      });
    });
    $('#btn-start').addEventListener('click', () => this.cb.onStart());
    $('#btn-settings').addEventListener('click', () => this.cb.onOpenSettings());
    $('#btn-compendium').addEventListener('click', () => this.cb.onOpenCompendium());
    $('#btn-help').addEventListener('click', () => this.cb.onOpenHelp());
    if (keepClass && keepId) {
      this.overlay
        .querySelector<HTMLButtonElement>(`.${keepClass}[data-id="${keepId}"]`)
        ?.focus({ preventScroll: true });
    }
  }

  showOnboarding() {
    this.onboardingPage = 0;
    this.renderOnboarding();
  }

  private renderOnboarding() {
    const page = this.onboardingPage;
    const total = ONBOARDING_SLIDES.length;
    const slide = ONBOARDING_SLIDES[page];
    this.overlay.innerHTML = `
      <div class="panel onboarding-panel">
        <div class="onboarding-progress">${page + 1} / ${total}</div>
        <div class="onboarding-slide">
          <div class="onboarding-kicker">${slide.kicker}</div>
          <div class="panel-title">${slide.title}</div>
          ${slide.body}
        </div>
        <div class="onboarding-foot">
          <div class="onboarding-dots">${ONBOARDING_SLIDES.map((_, i) => `<span class="${i === page ? 'on' : ''}"></span>`).join('')}</div>
          <div class="onboarding-actions">
            <button class="btn ghost" id="onboarding-skip">跳过</button>
            ${page > 0 ? '<button class="btn ghost" id="onboarding-prev">上一步</button>' : ''}
            <button class="btn primary" id="onboarding-next">${page === total - 1 ? '开始冒险' : '下一步'}</button>
          </div>
        </div>
      </div>
    `;
    this.showOverlay();
    this.overlay.querySelector('#onboarding-skip')?.addEventListener('click', () => this.cb.onCloseOnboarding());
    this.overlay.querySelector('#onboarding-prev')?.addEventListener('click', () => {
      if (this.onboardingPage > 0) {
        this.onboardingPage -= 1;
        this.renderOnboarding();
      }
    });
    this.overlay.querySelector('#onboarding-next')?.addEventListener('click', () => {
      if (this.onboardingPage >= total - 1) {
        this.cb.onCloseOnboarding();
      } else {
        this.onboardingPage += 1;
        this.renderOnboarding();
      }
    });
    // 引导页默认聚焦主按钮（下一步 / 开始冒险），键盘与手柄可直接确认
    this.overlay.querySelector<HTMLButtonElement>('#onboarding-next')?.focus({ preventScroll: true });
  }

  showHelp() {
    this.showOverlay();
    const row = (keys: string, label: string) => `
      <div class="help-row"><span class="help-keys">${keys}</span><span class="help-label">${label}</span></div>`;
    const k = (text: string) => `<kbd>${text}</kbd>`;
    this.overlay.innerHTML = `
      <div class="panel help-panel">
        <div class="panel-title">操作说明</div>
        <div class="help-grid">
          <section class="help-card">
            <h3>键盘 / 鼠标</h3>
            ${row(`${k('W')}${k('A')}${k('S')}${k('D')} / ${k('方向键')}`, '移动 / 菜单焦点')}
            ${row(`${k('Enter')} / ${k('空格')}`, '界面确认')}
            ${row(`${k('空格')} / ${k('Shift')} / 鼠标右键`, '冲刺')}
            ${row(`按住${k('左键')} 朝光标移动`, '鼠标单手')}
            ${row(`${k('Esc')} / ${k('P')}`, '暂停 / 返回')}
            ${row(`${k('M')}`, '音效静音')}
            ${row(`${k('1')} ${k('2')} ${k('3')}`, '升级快速选择')}
          </section>
          <div class="help-col">
            <section class="help-card">
              <h3>手柄</h3>
              ${row(`左摇杆 / ${k('十字键')}`, '移动')}
              ${row(`${k('X')} / ${k('RT')}`, '冲刺')}
              ${row(`${k('A')}`, '确认')}
              ${row(`${k('B')} / ${k('Start')}`, '返回 / 暂停')}
              ${row(`${k('十字键')} / 左摇杆`, '界面移动焦点')}
            </section>
            <section class="help-card">
              <h3>触屏</h3>
              ${row('按住屏幕拖动', '虚拟摇杆移动')}
              ${row('右下角「冲刺」按钮', '冲刺')}
            </section>
          </div>
        </div>
        <div class="help-tip">目标：存活到第 20 波并击败 Boss。每波结束可升级三选一，双数波后进入商店；拾取收成、收集徽章解锁角色与模式。</div>
        <div class="help-tip help-skill-tip"><b>角色专属冲刺</b>：阿禾·回旋收割（范围斩+回血） · 老田·蛮牛冲撞（撞击击退） · 小蜜·蜂群突袭（齐射蜂刺） · 稻草·稻草替身（脉冲+护盾）</div>
        <div class="pause-actions">
          <button class="btn primary" id="btn-help-back">返回</button>
          <button class="btn ghost" id="btn-help-onboarding">新手引导</button>
        </div>
      </div>
    `;
    this.overlay.querySelector('#btn-help-back')?.addEventListener('click', () => this.cb.onCloseHelp());
    this.overlay.querySelector('#btn-help-onboarding')?.addEventListener('click', () => this.cb.onOpenOnboarding());
  }

  showCompendium(view: CompendiumView) {
    this.showOverlay();
    const section = (title: string, entries: CodexEntry[], counts: [number, number], kind: string) => `
      <div class="codex-section">
        <div class="codex-title">${title} <span>${counts[0]} / ${counts[1]}</span></div>
        <div class="codex-grid">
          ${entries
            .map(
              (e) => `
            <div class="codex-item ${e.found ? '' : 'locked'}" data-kind="${kind}">
              <div class="codex-icon">${e.found ? this.iconFrame(e.icon, 1.5) : '<span class="codex-q">?</span>'}</div>
              <div class="codex-text">
                <b>${e.found ? e.name : '???'}</b>
                <span>${e.found ? e.desc : ''}</span>
              </div>
            </div>`,
            )
            .join('')}
        </div>
      </div>`;
    this.overlay.innerHTML = `
      <div class="panel codex-panel">
        <div class="panel-title">图鉴</div>
        <div class="codex-scroll">
          ${section('武器', view.weapons, view.counts.weapons, 'weapon')}
          ${section('道具', view.items, view.counts.items, 'item')}
          ${section('敌人', view.enemies, view.counts.enemies, 'enemy')}
        </div>
        <div class="pause-actions">
          <button class="btn primary" id="btn-codex-back">返回</button>
        </div>
      </div>
    `;
    this.overlay.querySelector('#btn-codex-back')?.addEventListener('click', () => this.cb.onCloseCompendium());
  }

  showSettings(view: SettingsView) {
    this.showOverlay();
    const row = (label: string, key: string, on: boolean) => `
      <div class="setting-row"><span>${label}</span><button type="button" class="toggle ${on ? 'on' : ''}" data-k="${key}" aria-label="${label}">${on ? '开' : '关'}</button></div>`;
    const volRow = (label: string, key: string, v: number) => `
      <div class="setting-row"><span>${label}</span><button type="button" class="toggle ${v > 0 ? 'on' : ''}" data-k="${key}" aria-label="${label}">${VOLUME_LABELS[v] ?? '中'}</button></div>`;
    this.overlay.innerHTML = `
      <div class="panel settings-panel">
        <div class="panel-title">设置</div>
        <div class="setting-rows">
          ${volRow('主音量', 'master', view.master)}
          ${volRow('音乐', 'music', view.music)}
          ${volRow('音效', 'sfx', view.sfx)}
          ${row('震屏', 'shake', view.shake)}
          ${row('受击闪屏', 'flash', view.flash)}
          ${row('粒子', 'particles', view.particles)}
        </div>
        <div class="pause-actions">
          <button class="btn primary" id="btn-settings-back">返回</button>
        </div>
      </div>
    `;
    this.overlay.querySelectorAll<HTMLButtonElement>('.toggle').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onToggleSetting(btn.dataset.k ?? ''));
    });
    this.overlay.querySelector('#btn-settings-back')?.addEventListener('click', () => this.cb.onCloseSettings());
  }

  showHud() {
    this.hud.classList.remove('hidden');
  }

  hideOverlay() {
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.clearFocusMarker();
    this.overlay.classList.remove('animate');
    this.overlay.classList.add('hidden');
    this.overlay.innerHTML = '';
  }

  showShop(view: ShopView) {
    this.showOverlay();
    const cards = view.offers
      .map((o, i) => {
        const disabled = o.sold || !o.affordable;
        return `
        <div class="card ${o.sold ? 'sold' : ''}">
          <div class="card-tag">${o.tag}</div>
          <div class="card-icon">${this.icon(o.id, 1.25)}</div>
          <div class="card-name">${o.name}</div>
          <div class="card-desc">${o.desc}</div>
          <button class="btn buy" data-i="${i}" ${disabled ? 'disabled' : ''}>
            ${o.sold ? '已售出' : `${o.price} 收成`}
          </button>
        </div>`;
      })
      .join('');
    this.overlay.innerHTML = `
      <div class="panel shop-panel">
        <div class="shop-head">
          <div class="panel-title">商店</div>
          <div class="pill mat-pill">收成 <b>${Math.floor(view.materials)}</b></div>
        </div>
        <div class="cards">${cards}</div>
        <div class="shop-actions">
          <button class="btn" id="btn-reroll" ${view.materials < view.rerollCost ? 'disabled' : ''}>刷新 · ${view.rerollCost}</button>
          <button class="btn primary" id="btn-next">下一波</button>
        </div>
      </div>
    `;
    this.overlay.querySelectorAll<HTMLButtonElement>('.btn.buy').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        this.cb.onBuy(Number(btn.dataset.i));
      });
    });
    const reroll = this.overlay.querySelector<HTMLButtonElement>('#btn-reroll');
    reroll?.addEventListener('click', () => {
      if (reroll.disabled) return;
      this.cb.onReroll();
    });
    this.overlay.querySelector('#btn-next')?.addEventListener('click', () => this.cb.onNextWave());
  }

  showLevelUp(level: number, boons: BoonView[]) {
    this.showOverlay();
    this.overlay.innerHTML = `
      <div class="panel levelup-panel">
        <div class="panel-title">升级 · Lv.${level}</div>
        <div class="cards three">
          ${boons
            .map(
              (b, i) => `
            <button class="card boon" data-i="${i}">
              <div class="card-key">${i + 1}</div>
              <div class="card-icon">${this.icon(b.id, 1.35)}</div>
              <div class="card-name">${b.name}</div>
              <div class="card-desc">${b.desc}</div>
            </button>`,
            )
            .join('')}
        </div>
      </div>
    `;
    this.overlay.querySelectorAll<HTMLButtonElement>('.card.boon').forEach((btn) => {
      btn.addEventListener('click', () => this.cb.onChooseBoon(Number(btn.dataset.i)));
    });
  }

  showEnd(view: EndView) {
    this.hideBanner();
    this.hud.classList.add('hidden');
    this.showOverlay();
    this.overlay.innerHTML = `
      <div class="panel end-panel">
        <h1 class="title">${view.win ? '丰收成功' : '挑战失败'}</h1>
        <div class="end-badges">获得徽章 +${view.badgesEarned} · 共 ${view.badgesTotal}</div>
        <div class="end-meta">模式 ${view.modeName} · 种子 ${view.seed}</div>
        <div class="stats">
          <div><span>到达波次</span><b data-count="${view.wave}" data-suffix="${view.waveTotal > 0 ? ` / ${view.waveTotal}` : ''}">0</b></div>
          <div><span>等级</span><b data-count="${view.level}" data-prefix="Lv.">Lv.0</b></div>
          <div><span>击退敌人</span><b data-count="${view.kills}">0</b></div>
          <div><span>收获收成</span><b data-count="${Math.floor(view.totalMaterials)}">0</b></div>
        </div>
        <div class="pause-actions">
          <button class="btn primary big" id="btn-restart">再来一局</button>
          <button class="btn ghost" id="btn-menu">菜单</button>
        </div>
      </div>
    `;
    this.overlay.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onRestart());
    this.overlay.querySelector('#btn-menu')?.addEventListener('click', () => this.cb.onMenu());
    // 结算数字滚动（easeOutCubic，约 0.65s）
    const t0 = performance.now();
    const counts = Array.from(this.overlay.querySelectorAll<HTMLElement>('[data-count]'));
    const tick = (now: number) => {
      if (this.overlay.classList.contains('hidden') || this.overlay.children.length === 0) return;
      const t = Math.min(1, (now - t0) / 650);
      const ease = 1 - Math.pow(1 - t, 3);
      for (const el of counts) {
        const target = Number(el.dataset.count ?? 0);
        el.textContent = `${el.dataset.prefix ?? ''}${Math.round(target * ease)}${el.dataset.suffix ?? ''}`;
      }
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  private hudCache: Record<string, string> = {};

  private hudText(key: string, el: HTMLElement, text: string) {
    if (this.hudCache[key] === text) return;
    this.hudCache[key] = text;
    el.textContent = text;
  }

  private hudWidth(key: string, el: HTMLElement, pct: number) {
    const v = `${pct}%`;
    if (this.hudCache[key] === v) return;
    this.hudCache[key] = v;
    el.style.width = v;
  }

  updateHud(s: HudState) {
    const hpPct = Math.max(0, Math.min(100, (s.hp / s.maxHp) * 100));
    this.hudWidth('hpW', this.hpFill, hpPct);
    if (hpPct > this.hpLag) this.hpLag = hpPct;
    else this.hpLag = Math.max(hpPct, this.hpLag - 0.012);
    this.hudWidth('hpLagW', this.hpLagEl, this.hpLag);
    this.hudText('hpT', this.hpText, `${Math.ceil(Math.max(0, s.hp))} / ${Math.round(s.maxHp)}`);
    const xpPct = Math.max(0, Math.min(100, (s.xp / s.xpNeed) * 100));
    this.hudWidth('xpW', this.xpFill, xpPct);
    this.hudText('xpT', this.xpText, `Lv.${s.level}`);
    this.hudText('waveT', this.waveText, s.waveTotal > 0 ? `第 ${s.wave} / ${s.waveTotal} 波` : `第 ${s.wave} 波`);
    this.hudText('waveTimer', this.waveTimer, s.isBoss ? '击败 BOSS' : `${Math.max(0, Math.ceil(s.timeLeft))}s`);
    this.hudText('mat', this.matText, `${Math.floor(s.materials)}`);
    this.hudWidth('dashW', this.dashFill, Math.round(s.dashPct * 100));
    this.hudText('dashSkill', this.dashText, `冲刺·${s.dashSkill}`);
    this.hudText('dashBtn', this.dashBtn, s.dashSkill);
    const readyNow = s.dashPct >= 0.999;
    if (this.hudCache.dashReady !== String(readyNow)) {
      this.hudCache.dashReady = String(readyNow);
      this.dashFill.parentElement?.classList.toggle('ready', readyNow);
    }
    const sig = s.weapons.map((w) => `${w.name}${w.level}`).join('|');
    if (sig !== this.weaponSig) {
      this.weaponSig = sig;
      this.weaponList.innerHTML = s.weapons
        .map((w) => `<span class="chip">${this.icon(w.id, 1.1)}${w.name} <b>Lv.${w.level}</b></span>`)
        .join('');
    }
    if (s.boss) {
      if (this.hudCache.bossOn !== '1') {
        this.hudCache.bossOn = '1';
        this.bossWrap.classList.remove('hidden');
      }
      this.hudText('bossName', this.bossName, s.boss.name);
      this.hudWidth('bossW', this.bossFill, Math.max(0, Math.min(100, (s.boss.hp / s.boss.maxHp) * 100)));
    } else if (this.hudCache.bossOn !== '0') {
      this.hudCache.bossOn = '0';
      this.bossWrap.classList.add('hidden');
    }
  }
}
