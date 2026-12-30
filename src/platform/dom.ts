/** DOM 适配层：集中页面元素访问、body 状态类与摇杆/焦点操作，避免核心层散落 DOM 细节 */

export function bodyClass(name: string, on: boolean): void {
  document.body.classList.toggle(name, on);
}

export function hasBodyClass(name: string): boolean {
  return document.body.classList.contains(name);
}

export function stageRect(): DOMRect {
  return (document.getElementById('stage') ?? document.body).getBoundingClientRect();
}

/** 当前可见且已填充内容的弹窗（#overlay） */
export function activeOverlay(): HTMLElement | null {
  const el = document.getElementById('overlay');
  if (!el || el.classList.contains('hidden') || el.innerHTML.trim().length === 0) return null;
  return el;
}

export function isOverlayOpen(el: HTMLElement | null): el is HTMLElement {
  return !!el && !el.classList.contains('hidden') && el.innerHTML.trim().length > 0;
}

export function isUiTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && typeof el.closest === 'function' && !!el.closest('button, a, input, .overlay');
}

export function isDashButtonTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && typeof el.closest === 'function' && !!el.closest('#dash-btn');
}

export function showJoystick(clientX: number, clientY: number): void {
  const rect = stageRect();
  const base = document.getElementById('joy-base');
  if (base) {
    base.style.display = 'flex';
    base.style.left = `${clientX - rect.left}px`;
    base.style.top = `${clientY - rect.top}px`;
  }
  moveJoystick(0, 0);
}

export function moveJoystick(x: number, y: number): void {
  const knob = document.getElementById('joy-knob');
  if (knob) knob.style.transform = `translate(${x}px, ${y}px)`;
}

export function hideJoystick(): void {
  const base = document.getElementById('joy-base');
  if (base) base.style.display = 'none';
}

export function onDocumentMouseLeave(handler: () => void): void {
  document.addEventListener('mouseleave', handler);
}

export function focusedElement(): Element | null {
  return document.activeElement;
}

export function isButtonElement(el: Element | null): el is HTMLButtonElement {
  return el instanceof HTMLButtonElement;
}

export function focusableButtons(root: HTMLElement): HTMLButtonElement[] {
  return Array.from(root.querySelectorAll<HTMLButtonElement>('button:not([disabled])')).filter(
    (b) => b.getClientRects().length > 0,
  );
}

export function focusElement(el: HTMLElement): void {
  el.focus({ preventScroll: true });
}
