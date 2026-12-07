import { describe, expect, it } from 'vitest';
import { RUMOR_STAGE_COUNT } from './rumor-network';
import { RUMOR_SAVE_KEY, emptyRumorSave, loadRumorSave, parseRumorSave, recordRumorDaily, recordRumorStage, rumorUnlockedStage, storeRumorSave, totalRumorStars } from './rumor-network-save';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('rumor network save', () => {
  it('uses its own versioned key', () => {
    expect(RUMOR_SAVE_KEY).toBe('oiyo:rumor-network:v1');
  });

  it('round-trips stars, best, mute, the run and dailies', () => {
    const store = memory();
    let save = recordRumorStage(emptyRumorSave(), 1, 2, 95);
    save = recordRumorStage(save, 1, 3, 90);
    save = recordRumorDaily(save, '2026-12-08', 2, 80);
    save = { ...save, muted: true, run: { mode: 'stage', stage: 2, actions: [{ t: 's', n: 1 }, { t: 'c', f: 0 }] } };
    storeRumorSave(save, store);
    const back = loadRumorSave(store);
    expect(back).toEqual(save);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(95);
    expect(totalRumorStars(back)).toBe(3);
  });

  it('drops what does not check out and keeps the rest', () => {
    const save = parseRumorSave({
      v: 1,
      stars: [3, 9, -1, 'x', 2],
      best: [100, 2000],
      muted: 'yes',
      run: { mode: 'stage', stage: 99, actions: [] },
      daily: { '2026-12-08': { stars: 2, score: 70 }, 'nope': { stars: 2, score: 1 }, '2026-12-09': { stars: 7, score: 1 } },
    });
    expect(save.stars.slice(0, 5)).toEqual([3, 0, 0, 0, 2]);
    expect(save.best.slice(0, 2)).toEqual([100, 0]);
    expect(save.stars).toHaveLength(RUMOR_STAGE_COUNT);
    expect(save.muted).toBe(false);
    expect(save.run).toBeNull();
    expect(Object.keys(save.daily)).toEqual(['2026-12-08']);
    expect(parseRumorSave({ v: 2, stars: [3] })).toEqual(emptyRumorSave());
    expect(parseRumorSave('garbage')).toEqual(emptyRumorSave());
    expect(parseRumorSave({ v: 1, run: { mode: 'daily', day: '2026-12-08', actions: [{ t: 'c', f: 7 }] } }).run).toBeNull();
    expect(parseRumorSave({ v: 1, run: { mode: 'daily', day: '2026-12-08', actions: [{ t: 'c', f: 1 }] } }).run).toEqual({ mode: 'daily', day: '2026-12-08', actions: [{ t: 'c', f: 1 }] });
  });

  it('survives broken JSON and missing storage', () => {
    const store = memory();
    store.data.set(RUMOR_SAVE_KEY, '{not json');
    expect(loadRumorSave(store)).toEqual(emptyRumorSave());
    expect(loadRumorSave(null)).toEqual(emptyRumorSave());
  });

  it('unlocks stages in order', () => {
    let save = emptyRumorSave();
    expect(rumorUnlockedStage(save)).toBe(1);
    save = recordRumorStage(save, 1, 1, 50);
    save = recordRumorStage(save, 3, 1, 50);
    expect(rumorUnlockedStage(save)).toBe(2);
    save = recordRumorStage(save, 2, 1, 50);
    expect(rumorUnlockedStage(save)).toBe(4);
    for (let i = 1; i <= RUMOR_STAGE_COUNT; i += 1) save = recordRumorStage(save, i, 3, 100);
    expect(rumorUnlockedStage(save)).toBe(RUMOR_STAGE_COUNT);
  });

  it('keeps only the newest 30 dailies', () => {
    let save = emptyRumorSave();
    for (let d = 1; d <= 31; d += 1) save = recordRumorDaily(save, `2027-01-${String(d).padStart(2, '0')}`, 1, d);
    save = recordRumorDaily(save, '2027-02-01', 3, 99);
    expect(Object.keys(save.daily)).toHaveLength(30);
    expect(save.daily['2027-01-01']).toBeUndefined();
    expect(save.daily['2027-02-01']).toEqual({ stars: 3, score: 99 });
  });
});
