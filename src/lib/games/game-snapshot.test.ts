import { beforeEach, describe, expect, it } from 'vitest';
import { clearSnapshot, loadSnapshot, writeSnapshot } from './game-snapshot';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  });
});

const isScore = (d: unknown): d is { score: number } => typeof d === 'object' && d !== null && typeof (d as { score: unknown }).score === 'number';

describe('game snapshots', () => {
  it('round-trips a snapshot for the same version', () => {
    writeSnapshot('demo', 2, { score: 41 });
    expect(loadSnapshot('demo', 2, isScore)).toEqual({ score: 41 });
  });
  it('ignores another version and a snapshot that fails the check', () => {
    writeSnapshot('demo', 1, { score: 3 });
    expect(loadSnapshot('demo', 2, isScore)).toBeNull();
    writeSnapshot('demo', 2, { nope: true } as unknown as { score: number });
    expect(loadSnapshot('demo', 2, isScore)).toBeNull();
  });
  it('clears with null or clearSnapshot', () => {
    writeSnapshot('demo', 1, { score: 3 });
    writeSnapshot('demo', 1, null);
    expect(loadSnapshot('demo', 1, isScore)).toBeNull();
    writeSnapshot('demo', 1, { score: 3 });
    clearSnapshot('demo');
    expect(loadSnapshot('demo', 1, isScore)).toBeNull();
  });
});
