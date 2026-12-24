/** 手柄映射（纯逻辑，可单测）。标准布局：0=A/Cross 1=B/Circle 2=X/Square 7=RT 9=Start 12-15=方向键 */
export interface PadLike {
  axes?: ArrayLike<number>;
  buttons?: ArrayLike<{ pressed?: boolean; value?: number }>;
}

export interface PadState {
  connected: boolean;
  x: number;
  y: number;
  dash: boolean;
  confirm: boolean;
  cancel: boolean;
  pause: boolean;
  dir: { up: boolean; down: boolean; left: boolean; right: boolean };
}

export const PAD_DEADZONE = 0.24;

export const EMPTY_PAD: PadState = {
  connected: false,
  x: 0,
  y: 0,
  dash: false,
  confirm: false,
  cancel: false,
  pause: false,
  dir: { up: false, down: false, left: false, right: false },
};

export function readGamepad(pad: PadLike | null | undefined, deadzone = PAD_DEADZONE): PadState {
  if (!pad) return { ...EMPTY_PAD, dir: { ...EMPTY_PAD.dir } };
  const ax = Number(pad.axes?.[0] ?? 0);
  const ay = Number(pad.axes?.[1] ?? 0);
  let x = Math.abs(ax) > deadzone ? ax : 0;
  let y = Math.abs(ay) > deadzone ? -ay : 0; // 手柄 Y 轴向下为正，世界坐标向上为正
  const btn = (i: number) => {
    const b = pad.buttons?.[i];
    return !!b && (b.pressed === true || (b.value ?? 0) > 0.5);
  };
  const up = btn(12);
  const down = btn(13);
  const left = btn(14);
  const right = btn(15);
  if (up) y = 1;
  else if (down) y = -1;
  if (left) x = -1;
  else if (right) x = 1;
  const len = Math.hypot(x, y);
  if (len > 1) {
    x /= len;
    y /= len;
  }
  if (Math.hypot(x, y) < deadzone) {
    x = 0;
    y = 0;
  }
  return {
    connected: true,
    x,
    y,
    dash: btn(2) || btn(7),
    confirm: btn(0),
    cancel: btn(1),
    pause: btn(9),
    dir: { up: up || y > 0.5, down: down || y < -0.5, left: left || x < -0.5, right: right || x > 0.5 },
  };
}
