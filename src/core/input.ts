import { readGamepad, type PadState } from './pad';

export class Input {
  private down = new Set<string>();
  hasGamepad = false;
  gamepadId = '';

  private padIndex: number | null = null;
  private padState: PadState = readGamepad(null);
  private padPrev = { dash: false, confirm: false, cancel: false, pause: false, up: false, down: false, left: false, right: false };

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
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      this.active = 'keyboard';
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
    if (dx * dx + dy * dy >= 16) this.active = 'mouse';
  }

  private onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
    this.lastTouchAt = performance.now();
    this.active = 'touch';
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
      if (was) document.body.classList.remove('gamepad-on');
      return;
    }
    this.hasGamepad = true;
    this.gamepadId = pad.id;
    document.body.classList.add('gamepad-on');
    const s = readGamepad(pad);
    this.padState = s;
    const prev = this.padPrev;
    const padActive =
      (s.confirm && !prev.confirm) ||
      (s.cancel && !prev.cancel) ||
      (s.dash && !prev.dash) ||
      (s.pause && !prev.pause) ||
      (s.dir.up && !prev.up) ||
      (s.dir.down && !prev.down) ||
      (s.dir.left && !prev.left) ||
      (s.dir.right && !prev.right) ||
      ((s.x !== 0 || s.y !== 0) && !this.padAxisActive);
    this.padAxisActive = s.x !== 0 || s.y !== 0;
    if (padActive) this.active = 'gamepad';
    const overlay = document.getElementById('overlay');
    const menuOpen = !!overlay && !overlay.classList.contains('hidden') && overlay.innerHTML.trim().length > 0;
    if (menuOpen && overlay) {
      if (s.confirm && !prev.confirm) {
        this.ensureFocus(overlay)?.click();
      }
      if (s.cancel && !prev.cancel) this.onPress?.('Escape');
      if (s.pause && !prev.pause) this.onPress?.('Escape');
      this.navFocus(s, prev, overlay);
    } else {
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
      up: s.dir.up,
      down: s.dir.down,
      left: s.dir.left,
      right: s.dir.right,
    };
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

  private navFocus(s: PadState, prev: typeof this.padPrev, overlay: HTMLElement) {
    const steps: [boolean, boolean, number, number][] = [
      [s.dir.up, prev.up, 0, -1],
      [s.dir.down, prev.down, 0, 1],
      [s.dir.left, prev.left, -1, 0],
      [s.dir.right, prev.right, 1, 0],
    ];
    for (const [now, was, dx, dy] of steps) {
      if (!now || was) continue;
      const cur = this.ensureFocus(overlay);
      if (!cur) continue;
      const list = this.focusables(overlay);
      const c = cur.getBoundingClientRect();
      const cx = c.left + c.width / 2;
      const cy = c.top + c.height / 2;
      let best: HTMLButtonElement | null = null;
      let bestScore = Infinity;
      for (const b of list) {
        if (b === cur) continue;
        const r = b.getBoundingClientRect();
        const bx = r.left + r.width / 2;
        const by = r.top + r.height / 2;
        const ddx = bx - cx;
        const ddy = by - cy;
        const along = ddx * dx + ddy * dy;
        if (along <= 2) continue;
        const perp = Math.abs(ddx * dy - ddy * dx);
        const score = along + perp * 2.2;
        if (score < bestScore) {
          bestScore = score;
          best = b;
        }
      }
      best?.focus({ preventScroll: true });
      break;
    }
  }

  axis(): { x: number; y: number } {
    if (this.active === 'gamepad') {
      if (this.hasGamepad && (this.padState.x !== 0 || this.padState.y !== 0)) {
        return { x: this.padState.x, y: this.padState.y };
      }
      return { x: 0, y: 0 };
    }
    if (this.active === 'touch') {
      if (this.touchId !== null) {
        const x = this.joyX;
        const y = this.joyY;
        if (Math.hypot(x, y) < 0.16) return { x: 0, y: 0 };
        return { x, y };
      }
      return { x: 0, y: 0 };
    }
    if (this.active === 'mouse') return { x: 0, y: 0 };
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA', 'ArrowLeft')) x -= 1;
    if (this.isDown('KeyD', 'ArrowRight')) x += 1;
    if (this.isDown('KeyW', 'ArrowUp')) y += 1;
    if (this.isDown('KeyS', 'ArrowDown')) y -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }
}
