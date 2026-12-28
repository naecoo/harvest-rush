import { readGamepad, type PadState } from './pad';
import { isConfirmKey, keyNavDir, keyboardFocusTarget } from './focusNav';

export class Input {
  private down = new Set<string>();
  hasGamepad = false;
  gamepadId = '';

  private padIndex: number | null = null;
  private padState: PadState = readGamepad(null);
  private padPrev = { dash: false, confirm: false, cancel: false, pause: false };
  private dpadPrev = { up: false, down: false, left: false, right: false };

  onPress: ((code: string) => void) | null = null;
  onTouchDash: (() => void) | null = null;

  private mouseDown = false;
  private mouseX = 0;
  private mouseY = 0;
  private lastMouseMoveX = 0;
  private lastMouseMoveY = 0;
  private lastTouchAt = 0;
  private active: 'keyboard' | 'mouse' | 'gamepad' | 'touch' = 'keyboard';
  private padAxisActive = false;
  private lastKeyNavAt = 0;
  private stickNav = { x: 0, y: 0 };
  private stickNextAt = 0;

  /** 当前生效的唯一输入设备（最后使用的那一套） */
  get activeDevice() {
    return this.active;
  }

  get isUsingMouse() {
    return this.active === 'mouse';
  }

  private touchId: number | null = null;
  private touchStartX = 0;
  private touchStartY = 0;
  private joyX = 0;
  private joyY = 0;

  constructor(target: Window) {
    target.addEventListener('keydown', (e) => {
      this.active = 'keyboard';
      document.body.classList.add('kb-nav');
      // 弹窗/菜单打开时：WASD/方向键移动焦点，Enter/空格确认
      if (this.handleOverlayKey(e)) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.onPress?.(e.code);
      }
      this.down.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    target.addEventListener('blur', () => {
      this.down.clear();
      this.mouseDown = false;
    });
    target.addEventListener('contextmenu', (e) => e.preventDefault());

    target.addEventListener('mousedown', (e) => this.onMouseDown(e as MouseEvent));
    target.addEventListener('mouseup', (e) => this.onMouseUp(e as MouseEvent));
    target.addEventListener('mousemove', (e) => this.onMouseMove(e as MouseEvent));
    document.addEventListener('mouseleave', () => {
      this.mouseDown = false;
    });
    target.addEventListener('pointerdown', (e) => this.onPointerDown(e as PointerEvent));
    target.addEventListener('pointermove', (e) => this.onPointerMove(e as PointerEvent));
    target.addEventListener('pointerup', (e) => this.onPointerUp(e as PointerEvent));
    target.addEventListener('pointercancel', (e) => this.onPointerUp(e as PointerEvent));

    target.addEventListener('gamepadconnected', (e) => {
      const ev = e as GamepadEvent;
      if (ev.gamepad) this.padIndex = ev.gamepad.index;
      this.hasGamepad = true;
    });
    target.addEventListener('gamepaddisconnected', (e) => {
      const ev = e as GamepadEvent;
      if (ev.gamepad && this.padIndex === ev.gamepad.index) this.padIndex = null;
    });
  }

  private stageRect() {
    return (document.getElementById('stage') ?? document.body).getBoundingClientRect();
  }

  private onMouseDown(e: MouseEvent) {
    if (performance.now() - this.lastTouchAt < 800) return;
    this.active = 'mouse';
    document.body.classList.remove('kb-nav');
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    const el = e.target as HTMLElement | null;
    if (el && typeof el.closest === 'function' && el.closest('button, a, input, .overlay')) return;
    if (e.button === 0) {
      this.mouseDown = true;
      e.preventDefault();
    } else if (e.button === 2) {
      // 右键 = 冲刺；原生 mousedown 在按住右键时仍会触发左键按下（避免指针事件和弦丢按键）
      e.preventDefault();
      this.onPress?.('Space');
    }
  }

  private onMouseUp(e: MouseEvent) {
    if (e.button === 0) this.mouseDown = false;
  }

  private onMouseMove(e: MouseEvent) {
    if (performance.now() - this.lastTouchAt < 800) return;
    const dx = e.clientX - this.lastMouseMoveX;
    const dy = e.clientY - this.lastMouseMoveY;
    this.lastMouseMoveX = e.clientX;
    this.lastMouseMoveY = e.clientY;
    this.mouseX = e.clientX;
    this.mouseY = e.clientY;
    // 仅按住鼠标按键时才切换为鼠标设备；单纯移动光标不会抢走键盘/手柄/触屏
    if (this.mouseDown && dx * dx + dy * dy >= 16) this.active = 'mouse';
  }

  private onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    this.lastTouchAt = performance.now();
    this.active = 'touch';
    document.body.classList.remove('kb-nav');
    document.body.classList.add('touch-mode');
    const el = e.target as HTMLElement | null;
    if (el && el.closest('#dash-btn')) {
      e.preventDefault();
      this.onTouchDash?.();
      return;
    }
    if (this.touchId !== null) return;
    if (el && el.closest('button, .overlay')) return;
    this.touchId = e.pointerId;
    this.touchStartX = e.clientX;
    this.touchStartY = e.clientY;
    this.joyX = 0;
    this.joyY = 0;
    const rect = this.stageRect();
    const base = document.getElementById('joy-base');
    if (base) {
      base.style.display = 'flex';
      base.style.left = `${e.clientX - rect.left}px`;
      base.style.top = `${e.clientY - rect.top}px`;
    }
    const knob = document.getElementById('joy-knob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
  }

  private onPointerMove(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    if (this.touchId !== e.pointerId) return;
    this.lastTouchAt = performance.now();
    this.active = 'touch';
    const dx = e.clientX - this.touchStartX;
    const dy = e.clientY - this.touchStartY;
    const rect = this.stageRect();
    const maxR = Math.max(36, rect.width * 0.075);
    const len = Math.hypot(dx, dy);
    const k = len > maxR ? maxR / len : 1;
    const kx = dx * k;
    const ky = dy * k;
    const knob = document.getElementById('joy-knob');
    if (knob) knob.style.transform = `translate(${kx}px, ${ky}px)`;
    this.joyX = kx / maxR;
    this.joyY = -ky / maxR;
  }

  private onPointerUp(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    if (this.touchId !== e.pointerId) return;
    this.touchId = null;
    this.joyX = 0;
    this.joyY = 0;
    const base = document.getElementById('joy-base');
    if (base) base.style.display = 'none';
  }

  get isMouseDown() {
    return this.mouseDown;
  }

  /** 鼠标左键按住时，把光标位置换算成世界坐标目标点；未按住返回 null */
  mouseWorldTarget(camX: number, camY: number, viewW: number, viewH: number, force = false): { x: number; y: number } | null {
    if (!force && !this.mouseDown) return null;
    const rect = this.stageRect();
    if (!rect.width || !rect.height) return null;
    const nx = (this.mouseX - rect.left) / rect.width;
    const ny = (this.mouseY - rect.top) / rect.height;
    return {
      x: camX + (nx - 0.5) * viewW,
      y: camY - (ny - 0.5) * viewH,
    };
  }

  isDown(...codes: string[]) {
    return codes.some((c) => this.down.has(c));
  }

  /** 每帧轮询手柄：自动检测、手柄 UI 焦点导航、A 确认 / B 返回 / X·RT 冲刺 / Start 暂停 */
  pollGamepad() {
    const nav = navigator as Navigator & { getGamepads?: () => (Gamepad | null)[] };
    const pads = nav.getGamepads ? nav.getGamepads() : [];
    let pad: Gamepad | null = null;
    if (this.padIndex !== null) pad = pads[this.padIndex] ?? null;
    if (!pad) {
      for (const p of pads) {
        if (p && p.connected) {
          pad = p;
          this.padIndex = p.index;
          break;
        }
      }
    }
    if (!pad) {
      const was = this.hasGamepad;
      this.hasGamepad = false;
      this.padState = readGamepad(null);
      this.dpadPrev = { up: false, down: false, left: false, right: false };
      if (was) document.body.classList.remove('gamepad-on');
      return;
    }
    this.hasGamepad = true;
    this.gamepadId = pad.id;
    document.body.classList.add('gamepad-on');
    const s = readGamepad(pad);
    this.padState = s;
    const prev = this.padPrev;
    const rawBtn = (i: number) => {
      const b = pad.buttons?.[i];
      return !!b && (b.pressed === true || (b.value ?? 0) > 0.5);
    };
    const dpad = { up: rawBtn(12), down: rawBtn(13), left: rawBtn(14), right: rawBtn(15) };
    const stickX = Number(pad.axes?.[0] ?? 0);
    const stickY = -Number(pad.axes?.[1] ?? 0);
    const padActive =
      (s.confirm && !prev.confirm) ||
      (s.cancel && !prev.cancel) ||
      (s.dash && !prev.dash) ||
      (s.pause && !prev.pause) ||
      (dpad.up && !this.dpadPrev.up) ||
      (dpad.down && !this.dpadPrev.down) ||
      (dpad.left && !this.dpadPrev.left) ||
      (dpad.right && !this.dpadPrev.right) ||
      ((s.x !== 0 || s.y !== 0) && !this.padAxisActive);
    this.padAxisActive = s.x !== 0 || s.y !== 0;
    if (padActive) {
      this.active = 'gamepad';
      document.body.classList.remove('kb-nav');
    }
    const overlay = document.getElementById('overlay');
    const menuOpen = !!overlay && !overlay.classList.contains('hidden') && overlay.innerHTML.trim().length > 0;
    if (menuOpen && overlay) {
      if (s.confirm && !prev.confirm) {
        this.ensureFocus(overlay)?.click();
      }
      if (s.cancel && !prev.cancel) this.onPress?.('Escape');
      if (s.pause && !prev.pause) this.onPress?.('Escape');
      this.navFocus(dpad, overlay);
      this.navStick(overlay, stickX, stickY);
    } else {
      this.stickNav = { x: 0, y: 0 };
      if (s.confirm && !prev.confirm) this.onPress?.('Space');
      if (s.dash && !prev.dash) this.onPress?.('Space');
      if (s.pause && !prev.pause) this.onPress?.('KeyP');
      if (s.cancel && !prev.cancel) this.onPress?.('Escape');
    }
    this.padPrev = {
      dash: s.dash,
      confirm: s.confirm,
      cancel: s.cancel,
      pause: s.pause,
    };
    this.dpadPrev = dpad;
  }

  private focusables(overlay: HTMLElement): HTMLButtonElement[] {
    return Array.from(overlay.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).filter(
      (b) => b.getClientRects().length > 0,
    );
  }

  private ensureFocus(overlay: HTMLElement): HTMLButtonElement | null {
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && overlay.contains(active) && !active.disabled) return active;
    const list = this.focusables(overlay);
    if (list.length === 0) return null;
    list[0].focus({ preventScroll: true });
    return list[0];
  }

  /** 十字键（物理按键 12-15）边沿触发焦点移动；左摇杆交给 navStick（支持长推连发） */
  private navFocus(dpad: { up: boolean; down: boolean; left: boolean; right: boolean }, overlay: HTMLElement) {
    const steps: [boolean, boolean, number, number][] = [
      [dpad.up, this.dpadPrev.up, 0, -1],
      [dpad.down, this.dpadPrev.down, 0, 1],
      [dpad.left, this.dpadPrev.left, -1, 0],
      [dpad.right, this.dpadPrev.right, 1, 0],
    ];
    for (const [now, was, dx, dy] of steps) {
      if (!now || was) continue;
      this.moveFocus(overlay, dx, dy);
      break;
    }
  }

  /** 左摇杆在弹窗内移动焦点：首次推杆立即移动，长推按 160ms 连发 */
  private navStick(overlay: HTMLElement, x: number, y: number) {
    let sx = 0;
    let sy = 0;
    if (Math.abs(x) > 0.55 || Math.abs(y) > 0.55) {
      if (Math.abs(x) >= Math.abs(y)) sx = x > 0 ? 1 : -1;
      else sy = y > 0 ? -1 : 1; // 世界坐标向上为正 → 焦点 dy 向下为正
    }
    const now = performance.now();
    if (sx !== this.stickNav.x || sy !== this.stickNav.y) {
      this.stickNav = { x: sx, y: sy };
      if (sx !== 0 || sy !== 0) {
        this.moveFocus(overlay, sx, sy);
        this.stickNextAt = now + 320;
      }
      return;
    }
    if ((sx !== 0 || sy !== 0) && now >= this.stickNextAt) {
      this.moveFocus(overlay, sx, sy);
      this.stickNextAt = now + 160;
    }
  }

  /** 弹窗内按方向移动焦点（键盘与手柄共用；含单行/单列退化） */
  private moveFocus(overlay: HTMLElement, dx: number, dy: number) {
    const cur = this.ensureFocus(overlay);
    if (!cur) return;
    const list = this.focusables(overlay);
    const curIdx = list.indexOf(cur);
    if (curIdx < 0) return;
    const rects = list.map((b) => {
      const r = b.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    });
    const idx = keyboardFocusTarget(rects, curIdx, dx, dy);
    if (idx !== null && list[idx]) list[idx].focus({ preventScroll: true });
  }

  private overlayEl(): HTMLElement | null {
    const overlay = document.getElementById('overlay');
    if (!overlay || overlay.classList.contains('hidden') || overlay.innerHTML.trim().length === 0) return null;
    return overlay;
  }

  /**
   * 键盘在弹窗内闭环操作：WASD/方向键移动焦点，Enter/空格确认当前焦点。
   * 返回 true 表示该按键已被弹窗处理，不再传给游戏（避免切卡片时还触发冲刺/移动）。
   */
  private handleOverlayKey(e: KeyboardEvent): boolean {
    const overlay = this.overlayEl();
    if (!overlay) return false;
    if (e.code === 'Tab') {
      // 焦点陷阱：模态弹窗内 Tab / Shift+Tab 只在可用按钮间循环，不逃到 HUD
      e.preventDefault();
      const list = this.focusables(overlay);
      if (list.length === 0) return true;
      const cur = this.ensureFocus(overlay) ?? list[0];
      const idx = list.indexOf(cur);
      const step = e.shiftKey ? -1 : 1;
      const next = list[(idx + step + list.length) % list.length] ?? list[0];
      next.focus({ preventScroll: true });
      return true;
    }
    const dir = keyNavDir(e.code);
    if (dir) {
      e.preventDefault();
      const now = performance.now();
      if (e.repeat && now - this.lastKeyNavAt < 70) return true;
      this.lastKeyNavAt = now;
      this.moveFocus(overlay, dir.dx, dir.dy);
      return true;
    }
    if (isConfirmKey(e.code)) {
      e.preventDefault();
      if (!e.repeat) {
        const cur = this.ensureFocus(overlay);
        cur?.click();
      }
      return true;
    }
    return false;
  }

  axis(): { x: number; y: number } {
    // 键盘按键按下即最高优先级：避免鼠标轻微移动把 active 切回 mouse 后 WASD 失效
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA', 'ArrowLeft')) x -= 1;
    if (this.isDown('KeyD', 'ArrowRight')) x += 1;
    if (this.isDown('KeyW', 'ArrowUp')) y += 1;
    if (this.isDown('KeyS', 'ArrowDown')) y -= 1;
    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    }
    if (this.active === 'gamepad') {
      if (this.hasGamepad && (this.padState.x !== 0 || this.padState.y !== 0)) {
        return { x: this.padState.x, y: this.padState.y };
      }
      return { x: 0, y: 0 };
    }
    if (this.active === 'touch') {
      if (this.touchId !== null) {
        const tx = this.joyX;
        const ty = this.joyY;
        if (Math.hypot(tx, ty) < 0.16) return { x: 0, y: 0 };
        return { x: tx, y: ty };
      }
      return { x: 0, y: 0 };
    }
    return { x: 0, y: 0 };
  }
}
