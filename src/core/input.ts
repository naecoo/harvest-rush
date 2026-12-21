export class Input {
  private down = new Set<string>();
  onPress: ((code: string) => void) | null = null;
  onTouchDash: (() => void) | null = null;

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
      if (!e.repeat) {
        this.onPress?.(e.code);
      }
      this.down.add(e.code);
    });
    target.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
    });
    target.addEventListener('blur', () => this.down.clear());

    target.addEventListener('pointerdown', (e) => this.onPointerDown(e as PointerEvent));
    target.addEventListener('pointermove', (e) => this.onPointerMove(e as PointerEvent));
    target.addEventListener('pointerup', (e) => this.onPointerUp(e as PointerEvent));
    target.addEventListener('pointercancel', (e) => this.onPointerUp(e as PointerEvent));
  }

  private stageRect() {
    return (document.getElementById('stage') ?? document.body).getBoundingClientRect();
  }

  private onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse') return;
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
    if (this.touchId !== e.pointerId) return;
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
    if (this.touchId !== e.pointerId) return;
    this.touchId = null;
    this.joyX = 0;
    this.joyY = 0;
    const base = document.getElementById('joy-base');
    if (base) base.style.display = 'none';
  }

  isDown(...codes: string[]) {
    return codes.some((c) => this.down.has(c));
  }

  axis(): { x: number; y: number } {
    if (this.touchId !== null) {
      const x = this.joyX;
      const y = this.joyY;
      if (Math.hypot(x, y) < 0.16) return { x: 0, y: 0 };
      return { x, y };
    }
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
