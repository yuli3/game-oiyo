import { describe, expect, it } from 'vitest';
import { LIVING_STAGE_COUNT } from './living-maze';
import {
  LIVING_SAVE_KEY, emptyLivingSave, livingUnlockedStage, livingWallSeen, loadLivingSave, parseLivingSave, recordLivingDaily, recordLivingStage,
  rememberLivingWalls, storeLivingSave, totalLivingStars,
} from './living-maze-save';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('living maze save', () => {
  it('uses its own versioned key', () => {
    expect(LIVING_SAVE_KEY).toBe('oiyo:living-maze:v1');
  });

  it('round-trips stars, best, mute, the run, dailies and wall memory', () => {
    const store = memory();
    let save = recordLivingStage(emptyLivingSave(), 1, 2, 95);
    save = recordLivingStage(save, 1, 3, 90);
    save = recordLivingDaily(save, '2026-12-14', 2, 80);
    save = rememberLivingWalls(save, 's3', [true, false, true]);
    save = { ...save, muted: true, run: { mode: 'stage', stage: 2, actions: [{ t: 'm', d: 1 }, { t: 'o', g: 0 }, { t: 'l', g: 0 }, { t: 'w' }, { t: 's' }] } };
    storeLivingSave(save, store);
    const back = loadLivingSave(store);
    expect(back).toEqual(save);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(95);
    expect(totalLivingStars(back)).toBe(3);
    expect(livingWallSeen(back, 's3', 0)).toBe(true);
    expect(livingWallSeen(back, 's3', 1)).toBe(false);
    expect(livingWallSeen(back, 's3', 2)).toBe(true);
    expect(livingWallSeen(back, 's4', 0)).toBe(false);
  });

  it('drops what does not check out and keeps the rest', () => {
    const save = parseLivingSave({
      v: 1,
      stars: [3, 9, -1, 'x', 2],
      best: [100, 2000],
      muted: 'yes',
      run: { mode: 'stage', stage: 99, actions: [] },
      daily: { '2026-12-14': { stars: 2, score: 70 }, nope: { stars: 2, score: 1 }, '2026-12-15': { stars: 7, score: 1 } },
      seen: { s1: 1, s13: 1, s2: -4, 'd2026-12-14': 3, x: 1 },
    });
    expect(save.stars.slice(0, 5)).toEqual([3, 0, 0, 0, 2]);
    expect(save.best.slice(0, 2)).toEqual([100, 0]);
    expect(save.stars).toHaveLength(LIVING_STAGE_COUNT);
    expect(save.muted).toBe(false);
    expect(save.run).toBeNull();
    expect(Object.keys(save.daily)).toEqual(['2026-12-14']);
    expect(save.seen).toEqual({ s1: 1, 'd2026-12-14': 3 });
    expect(parseLivingSave({ v: 2, stars: [3] })).toEqual(emptyLivingSave());
    expect(parseLivingSave('garbage')).toEqual(emptyLivingSave());
    expect(parseLivingSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: [{ t: 'm', d: 7 }] } }).run).toBeNull();
    expect(parseLivingSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: Array(200).fill({ t: 'w' }) } }).run).toBeNull();
    expect(parseLivingSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: [{ t: 'w', extra: 1 }] } }).run).toEqual({ mode: 'daily', day: '2026-12-14', actions: [{ t: 'w' }] });
  });

  it('survives broken JSON and missing storage', () => {
    const store = memory();
    store.data.set(LIVING_SAVE_KEY, '{not json');
    expect(loadLivingSave(store)).toEqual(emptyLivingSave());
    expect(loadLivingSave(null)).toEqual(emptyLivingSave());
  });

  it('unlocks stages in order', () => {
    let save = emptyLivingSave();
    expect(livingUnlockedStage(save)).toBe(1);
    save = recordLivingStage(save, 1, 1, 50);
    save = recordLivingStage(save, 3, 1, 50);
    expect(livingUnlockedStage(save)).toBe(2);
    save = recordLivingStage(save, 2, 1, 50);
    expect(livingUnlockedStage(save)).toBe(4);
    for (let i = 1; i <= LIVING_STAGE_COUNT; i += 1) save = recordLivingStage(save, i, 3, 100);
    expect(livingUnlockedStage(save)).toBe(LIVING_STAGE_COUNT);
    expect(recordLivingStage(save, 99, 3, 1)).toBe(save);
  });

  it('keeps the newest 30 dailies and the newest 7 daily memories', () => {
    let save = emptyLivingSave();
    for (let d = 1; d <= 31; d += 1) {
      const day = `2027-01-${String(d).padStart(2, '0')}`;
      save = recordLivingDaily(save, day, 1, d);
      save = rememberLivingWalls(save, `d${day}`, [true]);
    }
    save = recordLivingDaily(save, '2027-02-01', 3, 99);
    expect(Object.keys(save.daily)).toHaveLength(30);
    expect(save.daily['2027-01-01']).toBeUndefined();
    expect(save.daily['2027-02-01']).toEqual({ stars: 3, score: 99 });
    expect(Object.keys(save.seen)).toHaveLength(7);
    expect(rememberLivingWalls(save, 'nope', [true])).toBe(save);
    expect(rememberLivingWalls(save, 's1', [false])).toBe(save);
  });
});
