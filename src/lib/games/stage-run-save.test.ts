import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSkater, RACES, stroke, stepSkater } from './speed-skate';
import { createWave, step, submit } from './typing-defense';
import { isSkateRun, isTypingRun, readRun, SKATE_RUN_KEY, typingRunKey, watchRunSave, writeRun } from './stage-run-save';
import { AIM_RUN_KEY, isAimRun, type AimRun } from './aim-run-save';

let values: Map<string, string>;
beforeEach(() => {
  values = new Map([['oiyo:stages:speed-skate', '[0,1]'], ['legacy', 'old-save'], ['oiyo:game-records:v1', '{"speed-skate":{"w":5,"l":2,"d":0}}'], ['oiyo:game-daily-streaks:v1', '{"done":true}']]);
  vi.stubGlobal('window', { localStorage: {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => values.set(k, v),
    removeItem: (k: string) => values.delete(k),
  } });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

function aim(mode: AimRun['mode'] = 'gridshot'): AimRun {
  return { mode, diff: 'normal', course: 0, remainingMs: 21_235, hits: 4, misses: 1,
    reactions: [200, 250, 280, 310], targets: [{ id: 8, x: 22, y: 37, size: 60, ageMs: 47 }],
    tracking: { x: 60, y: 40, vx: 1, vy: -1, size: 74 }, trackingMs: 1000, streak: 3,
    recoveryMs: mode === 'recovery' ? 250 : null,
    flash: mode === 'flash' ? { yaw: 150, stage: 'live', round: { delayMs: 900, flashYaw: 25 }, facedMs: 950, stageAgeMs: 100, blindness: 0.1 } : null };
}

describe('active run storage, independent of records and daily results', () => {
  it('speed skate reload preserves the rolled race, position, cadence, strokes and exact next action', () => {
    const source = newSkater(RACES[8]);
    stroke(source, -1); stepSkater(source, 0.5);
    const protectedValues = new Map(values);
    writeRun(SKATE_RUN_KEY, source);
    const restored = readRun(SKATE_RUN_KEY, isSkateRun)!;
    expect(restored).toEqual(source);
    expect(restored).not.toBe(source);
    expect(stroke(restored, 1)).toBe(stroke(source, 1));
    stepSkater(restored, 0.2); stepSkater(source, 0.2);
    expect(restored).toEqual(source);
    writeRun(SKATE_RUN_KEY, null);
    expect(readRun(SKATE_RUN_KEY, isSkateRun)).toBeNull();
    expect(values).toEqual(protectedValues);
  });

  it.each(['ko', 'en', 'ja', 'zh', 'fr', 'es'] as const)('typing reload preserves the full wave and draft in %s', lang => {
    let state = step(createWave(12, lang, 1234), 1);
    const hit = state.words.find(w => w.spawned)!;
    state = submit(state, hit.text).state;
    const run = { state, typed: 'draft' };
    writeRun(typingRunKey(lang), run);
    const restored = readRun(typingRunKey(lang), isTypingRun)!;
    expect(restored).toEqual(run);
    expect(step(restored.state, 0.1)).toEqual(step(state, 0.1));
    expect(readRun(typingRunKey(lang === 'en' ? 'ko' : 'en'), isTypingRun)).toBeNull();
  });

  it.each(['gridshot', 'flick', 'tracking', 'precision', 'recovery', 'flash'] as const)('aim reload retains score, clock, targets and %s state', mode => {
    const protectedValues = new Map(values);
    const run = aim(mode);
    expect(isAimRun(run)).toBe(true);
    writeRun(AIM_RUN_KEY, run);
    expect(readRun(AIM_RUN_KEY, isAimRun)).toEqual(run);
    writeRun(AIM_RUN_KEY, null);
    expect(values).toEqual(protectedValues);
  });

  it('rejects a finished or damaged run, unknown versions and non-finite values', () => {
    for (const run of [{ ...newSkater(RACES[0]), over: true }, { ...newSkater(RACES[0]), d: -1 }, { ...newSkater(RACES[0]), race: {} }]) {
      writeRun(SKATE_RUN_KEY, run);
      expect(readRun(SKATE_RUN_KEY, isSkateRun)).toBeNull();
    }
    expect(isTypingRun({ state: { ...createWave(0, 'ko'), status: 'won' }, typed: '' })).toBe(false);
    expect(isAimRun({ ...aim(), remainingMs: 0 })).toBe(false);
    expect(isAimRun({ ...aim(), targets: [{ id: 0, x: NaN }] })).toBe(false);
    values.set(AIM_RUN_KEY, '{broken');
    expect(readRun(AIM_RUN_KEY, isAimRun)).toBeNull();
    values.set(AIM_RUN_KEY, JSON.stringify({ version: 2, run: aim() }));
    expect(readRun(AIM_RUN_KEY, isAimRun)).toBeNull();
  });

  it('blocked storage and SSR do not throw or destroy older keys', () => {
    vi.stubGlobal('window', { get localStorage() { throw new Error('blocked'); } });
    expect(readRun(AIM_RUN_KEY, isAimRun)).toBeNull();
    expect(() => writeRun(AIM_RUN_KEY, aim())).not.toThrow();
    vi.stubGlobal('window', undefined);
    expect(readRun(AIM_RUN_KEY, isAimRun)).toBeNull();
    expect(() => writeRun(AIM_RUN_KEY, null)).not.toThrow();
  });

  it('pagehide saves the live frame immediately and cleanup removes listeners', () => {
    vi.useFakeTimers();
    const win = new EventTarget(), doc = new EventTarget();
    Object.assign(win, { setInterval, clearInterval });
    vi.stubGlobal('window', win); vi.stubGlobal('document', doc);
    let frame = 1;
    const save = vi.fn(() => frame);
    const stop = watchRunSave(save);
    frame = 7; win.dispatchEvent(new Event('pagehide'));
    expect(save).toHaveLastReturnedWith(7);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(save).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(500);
    expect(save).toHaveBeenCalledTimes(3);
    stop(); win.dispatchEvent(new Event('pagehide'));
    vi.advanceTimersByTime(1000);
    expect(save).toHaveBeenCalledTimes(3);
  });
});
