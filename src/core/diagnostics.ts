import { storage } from '../platform/storage.ts';

export interface ErrorRecord {
  time: number;
  message: string;
  source?: string;
}

export const DIAG_KEY = 'hr-errors-v1';
const MAX_ERRORS = 10;

export function readErrors(): ErrorRecord[] {
  try {
    const raw = storage.get(DIAG_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as unknown;
    if (!Array.isArray(arr)) return [];
    return arr.filter((x): x is ErrorRecord => !!x && typeof (x as ErrorRecord).message === 'string' && typeof (x as ErrorRecord).time === 'number').slice(-MAX_ERRORS);
  } catch {
    return [];
  }
}

export function recordError(rec: { message: string; source?: string; time?: number }): ErrorRecord[] {
  const entry: ErrorRecord = { time: rec.time ?? Date.now(), message: String(rec.message).slice(0, 300), source: rec.source };
  const list = [...readErrors(), entry].slice(-MAX_ERRORS);
  try {
    storage.set(DIAG_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export function clearErrors() {
  try {
    storage.remove(DIAG_KEY);
  } catch {
    /* ignore */
  }
}

export interface ErrorTarget {
  addEventListener(type: string, fn: (e: unknown) => void): void;
  removeEventListener(type: string, fn: (e: unknown) => void): void;
}

/** 全局错误采集：记录未捕获错误/未处理 Promise 拒绝，并回调致命错误提示 */
export function installDiagnostics(target: ErrorTarget, onFatal?: (msg: string) => void): () => void {
  const onError = (e: unknown) => {
    const ev = e as { message?: string; filename?: string };
    const msg = ev?.message ?? 'Unknown error';
    recordError({ message: msg, source: ev?.filename });
    console.error('[diagnostics]', msg);
    onFatal?.(msg);
  };
  const onRejection = (e: unknown) => {
    const reason = (e as { reason?: unknown })?.reason;
    const msg = reason instanceof Error ? reason.message : String(reason ?? 'Unhandled rejection');
    recordError({ message: msg, source: 'unhandledrejection' });
    console.error('[diagnostics]', msg);
    onFatal?.(msg);
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}
