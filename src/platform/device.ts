/** 设备分级：低端设备/减少动态效果偏好 → 默认关闭粒子以保帧率 */
export type DeviceTier = 'low' | 'standard';

export interface DeviceSpec {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  reducedMotion?: boolean;
}

export function classifyDevice(spec: DeviceSpec): DeviceTier {
  if (spec.reducedMotion) return 'low';
  const cores = spec.hardwareConcurrency ?? 8;
  const mem = spec.deviceMemory ?? 8;
  if (cores <= 2 || mem <= 2) return 'low';
  return 'standard';
}

export function detectDeviceTier(): DeviceTier {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    let reducedMotion = false;
    try {
      reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      /* ignore */
    }
    return classifyDevice({
      hardwareConcurrency: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined,
      deviceMemory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
      reducedMotion,
    });
  } catch {
    return 'standard';
  }
}
