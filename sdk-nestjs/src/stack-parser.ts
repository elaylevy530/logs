import { StackFrame } from './types';

const FRAME_RE = /^\s*at\s+(?:(.+?)\s+\()?(.+?):(\d+):(\d+)\)?\s*$/;

export function parseStack(stack: string | undefined): StackFrame[] {
  if (!stack) return [];
  const lines = stack.split('\n').slice(1, 51);
  const frames: StackFrame[] = [];
  for (const line of lines) {
    const m = FRAME_RE.exec(line);
    if (!m) continue;
    const fn = m[1] ?? undefined;
    const file = m[2] ?? '';
    const lineno = Number(m[3]);
    const colno = Number(m[4]);
    frames.push({ function: fn, file, lineno, colno, inApp: !file.includes('node_modules') });
  }
  return frames;
}

export function extractErrorType(err: unknown): string | null {
  if (err && typeof err === 'object' && 'name' in err) {
    const name = (err as { name?: unknown }).name;
    if (typeof name === 'string') return name;
  }
  if (err instanceof Error) return err.constructor.name;
  return null;
}

export function extractMessage(err: unknown, fallback = 'Unknown error'): string {
  if (err instanceof Error) return err.message || fallback;
  if (typeof err === 'string') return err;
  if (err && typeof err === 'object' && 'message' in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === 'string') return m;
  }
  return fallback;
}
