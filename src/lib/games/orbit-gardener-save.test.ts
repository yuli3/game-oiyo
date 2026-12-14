import { describe, expect, it } from 'vitest';
import { GARDEN_STAGE_COUNT } from './orbit-gardener';
import {
  GARDEN_SAVE_KEY, emptyGardenSave, gardenUnlockedStage, loadGardenSave, parseGardenSave, recordGardenDaily, recordGardenStage,
  storeGardenSave, totalGardenStars,
} from './orbit-gardener-save';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('orbit gardener save', () => {
  it('uses its own versioned key', () => {
    expect(GARDEN_SAVE_KEY).toBe('oiyo:orbit-gardener:v1');
  });

  it('round-trips stars, best, mute, the garden in progress and dailies', () => {
    const store = memory();
    let save = recordGardenStage(emptyGardenSave(), 1, 2, 300);
    save = recordGardenStage(save, 1, 3, 250);
    save = recordGardenDaily(save, '2026-12-14', 2, 180);
    save = { ...save, muted: true, run: { mode: 'stage', stage: 2, plan: [3, 2, 1] } };
    storeGardenSave(save, store);
    const back = loadGardenSave(store);
    expect(back).toEqual(save);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(300);
    expect(totalGardenStars(back)).toBe(3);
  });

  it('drops what does not check out and keeps the rest', () => {
    const save = parseGardenSave({
      v: 1,
      stars: [3, 9, -1, 'x', 2],
      best: [100, 2000],
      muted: 'yes',
      run: { mode: 'stage', stage: 99, plan: [1, 1, 1] },
      daily: { '2026-12-14': { stars: 2, score: 70 }, nope: { stars: 2, score: 1 }, '2026-12-15': { stars: 7, score: 1 } },
    });
    expect(save.stars.slice(0, 5)).toEqual([3, 0, 0, 0, 2]);
    expect(save.best.slice(0, 2)).toEqual([100, 0]);
    expect(save.stars).toHaveLength(GARDEN_STAGE_COUNT);
    expect(save.muted).toBe(false);
    expect(save.run).toBeNull();
    expect(save.daily).toEqual({ '2026-12-14': { stars: 2, score: 70 } });
    expect(parseGardenSave({ v: 1, run: { mode: 'stage', stage: 2, plan: [1, 1] } }).run).toBeNull();
    expect(parseGardenSave({ v: 1, run: { mode: 'stage', stage: 2, plan: [1, -1, 1] } }).run).toBeNull();
    expect(parseGardenSave({ v: 1, run: { mode: 'daily', day: '2026-02-30x', plan: [1, 1, 1] } }).run).toBeNull();
    expect(parseGardenSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', plan: [1, 1, 1] } }).run).toEqual({ mode: 'daily', day: '2026-12-14', plan: [1, 1, 1] });
    // A turning garden keeps the whole day it reached; a bad day is dropped, the garden kept.
    expect(parseGardenSave({ v: 1, run: { mode: 'stage', stage: 2, plan: [3, 2, 1], orbitDay: 12 } }).run).toEqual({ mode: 'stage', stage: 2, plan: [3, 2, 1], orbitDay: 12 });
    expect(parseGardenSave({ v: 1, run: { mode: 'stage', stage: 2, plan: [3, 2, 1], orbitDay: 1.5 } }).run).toEqual({ mode: 'stage', stage: 2, plan: [3, 2, 1] });
    expect(parseGardenSave({ v: 1, run: { mode: 'stage', stage: 2, plan: [3, 2, 1], orbitDay: -1 } }).run).toEqual({ mode: 'stage', stage: 2, plan: [3, 2, 1] });
  });

  it('survives junk, another version and broken storage', () => {
    expect(parseGardenSave(null)).toEqual(emptyGardenSave());
    expect(parseGardenSave({ v: 2, stars: [3] })).toEqual(emptyGardenSave());
    expect(loadGardenSave({ getItem: () => '{not json' })).toEqual(emptyGardenSave());
    expect(loadGardenSave({ getItem: () => { throw new Error('denied'); } })).toEqual(emptyGardenSave());
    expect(() => storeGardenSave(emptyGardenSave(), { setItem: () => { throw new Error('full'); } })).not.toThrow();
    expect(loadGardenSave(null)).toEqual(emptyGardenSave());
  });

  it('unlocks stages in order and keeps the better result', () => {
    let save = emptyGardenSave();
    expect(gardenUnlockedStage(save)).toBe(1);
    save = recordGardenStage(save, 1, 1, 120);
    save = recordGardenStage(save, 3, 3, 200);
    expect(gardenUnlockedStage(save)).toBe(2);
    save = recordGardenStage(save, 2, 2, 150);
    expect(gardenUnlockedStage(save)).toBe(4);
    expect(recordGardenStage(save, 0, 3, 1)).toBe(save);
    expect(recordGardenStage(save, GARDEN_STAGE_COUNT + 1, 3, 1)).toBe(save);
    for (let i = 1; i <= GARDEN_STAGE_COUNT; i += 1) save = recordGardenStage(save, i, 3, 300);
    expect(gardenUnlockedStage(save)).toBe(GARDEN_STAGE_COUNT);
    expect(totalGardenStars(save)).toBe(GARDEN_STAGE_COUNT * 3);
  });

  it('keeps the 30 newest dailies and the better daily result', () => {
    let save = emptyGardenSave();
    for (let d = 1; d <= 31; d += 1) save = recordGardenDaily(save, `2027-01-${String(d).padStart(2, '0')}`, 1, d);
    save = recordGardenDaily(save, '2027-02-01', 1, 5);
    expect(Object.keys(save.daily)).toHaveLength(30);
    expect(save.daily['2027-01-01']).toBeUndefined();
    save = recordGardenDaily(save, '2027-02-01', 3, 2);
    expect(save.daily['2027-02-01']).toEqual({ stars: 3, score: 5 });
  });
});
