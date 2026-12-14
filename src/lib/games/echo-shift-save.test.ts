import { describe, expect, it } from 'vitest';
import { ECHO_STAGE_COUNT } from './echo-shift';
import { ECHO_SAVE_KEY, echoUnlockedStage, emptyEchoSave, loadEchoSave, parseEchoSave, recordEchoDaily, recordEchoStage, storeEchoSave, totalEchoStars } from './echo-shift-save';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('echo shift save', () => {
  it('uses its own versioned key', () => {
    expect(ECHO_SAVE_KEY).toBe('oiyo:echo-shift:v1');
  });

  it('round-trips stars, fewest turns, mute, the run and dailies', () => {
    const store = memory();
    let save = recordEchoStage(emptyEchoSave(), 1, 2, 30);
    save = recordEchoStage(save, 1, 3, 34);
    save = recordEchoStage(save, 1, 1, 25);
    save = recordEchoDaily(save, '2026-12-14', 2, 40);
    save = { ...save, muted: true, run: { mode: 'stage', stage: 2, moves: 'uurs' } };
    storeEchoSave(save, store);
    const back = loadEchoSave(store);
    expect(back).toEqual(save);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(25);
    expect(totalEchoStars(back)).toBe(3);
  });

  it('drops what does not check out and keeps the rest', () => {
    const save = parseEchoSave({
      v: 1,
      stars: [3, 9, -1, 'x', 2],
      best: [20, 9999],
      muted: 'yes',
      run: { mode: 'stage', stage: 99, moves: 'uu' },
      daily: { '2026-12-14': { stars: 2, turns: 40 }, nope: { stars: 2, turns: 1 }, '2026-12-15': { stars: 7, turns: 1 } },
    });
    expect(save.stars.slice(0, 5)).toEqual([3, 0, 0, 0, 2]);
    expect(save.best.slice(0, 2)).toEqual([20, 0]);
    expect(save.stars).toHaveLength(ECHO_STAGE_COUNT);
    expect(save.muted).toBe(false);
    expect(save.run).toBeNull();
    expect(Object.keys(save.daily)).toEqual(['2026-12-14']);
    expect(parseEchoSave({ v: 2, stars: [3] })).toEqual(emptyEchoSave());
    expect(parseEchoSave('garbage')).toEqual(emptyEchoSave());
    expect(parseEchoSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', moves: 'uzq' } }).run).toBeNull();
    expect(parseEchoSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', moves: 'sL' } }).run).toEqual({ mode: 'daily', day: '2026-12-14', moves: 'sL' });
  });

  it('survives broken JSON and missing storage', () => {
    const store = memory();
    store.data.set(ECHO_SAVE_KEY, '{not json');
    expect(loadEchoSave(store)).toEqual(emptyEchoSave());
    expect(loadEchoSave(null)).toEqual(emptyEchoSave());
  });

  it('unlocks floors in order', () => {
    let save = emptyEchoSave();
    expect(echoUnlockedStage(save)).toBe(1);
    save = recordEchoStage(save, 1, 1, 50);
    save = recordEchoStage(save, 3, 1, 50);
    expect(echoUnlockedStage(save)).toBe(2);
    save = recordEchoStage(save, 2, 1, 50);
    expect(echoUnlockedStage(save)).toBe(4);
    for (let i = 1; i <= ECHO_STAGE_COUNT; i += 1) save = recordEchoStage(save, i, 3, 30);
    expect(echoUnlockedStage(save)).toBe(ECHO_STAGE_COUNT);
  });

  it('keeps only the newest 30 dailies', () => {
    let save = emptyEchoSave();
    for (let d = 1; d <= 31; d += 1) save = recordEchoDaily(save, `2027-01-${String(d).padStart(2, '0')}`, 1, 40);
    save = recordEchoDaily(save, '2027-02-01', 3, 33);
    expect(Object.keys(save.daily)).toHaveLength(30);
    expect(save.daily['2027-01-01']).toBeUndefined();
    expect(save.daily['2027-02-01']).toEqual({ stars: 3, turns: 33 });
  });
});
