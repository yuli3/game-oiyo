import { describe, expect, it } from 'vitest';
import { SHIP_STAGE_COUNT } from './one-room-spaceship';
import { SHIP_SAVE_KEY, emptyShipSave, loadShipSave, parseShipSave, recordShipDaily, recordShipStage, shipUnlockedStage, storeShipSave, totalShipStars } from './one-room-spaceship-save';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('one-room spaceship save', () => {
  it('uses its own versioned key', () => {
    expect(SHIP_SAVE_KEY).toBe('oiyo:one-room-spaceship:v1');
  });

  it('round-trips stars, best, mute, crew, the flight in progress and dailies', () => {
    const store = memory();
    let save = recordShipStage(emptyShipSave(), 1, 2, 195);
    save = recordShipStage(save, 1, 3, 150);
    save = recordShipDaily(save, '2026-12-14', 2, 180);
    save = { ...save, muted: true, crewMode: 'partner', run: { mode: 'stage', stage: 2, crewMode: 'partner', beat: 12, actions: [{ b: 0, w: 'power' }, { b: 4, c: 'oxygen' }] } };
    storeShipSave(save, store);
    const back = loadShipSave(store);
    expect(back).toEqual(save);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(195);
    expect(totalShipStars(back)).toBe(3);
  });

  it('drops what does not check out and keeps the rest', () => {
    const save = parseShipSave({
      v: 1,
      stars: [3, 9, -1, 'x', 2],
      best: [100, 20000],
      muted: 'yes',
      crewMode: 'robot',
      run: { mode: 'stage', stage: 99, crewMode: 'computer', beat: 3, actions: [] },
      daily: { '2026-12-14': { stars: 2, score: 70 }, nope: { stars: 2, score: 1 }, '2026-12-15': { stars: 7, score: 1 } },
    });
    expect(save.stars.slice(0, 5)).toEqual([3, 0, 0, 0, 2]);
    expect(save.best.slice(0, 2)).toEqual([100, 0]);
    expect(save.stars).toHaveLength(SHIP_STAGE_COUNT);
    expect(save.muted).toBe(false);
    expect(save.crewMode).toBe('computer');
    expect(save.run).toBeNull();
    expect(Object.keys(save.daily)).toEqual(['2026-12-14']);
    expect(parseShipSave({ v: 2, stars: [3] })).toEqual(emptyShipSave());
    expect(parseShipSave('garbage')).toEqual(emptyShipSave());
    const run = (r: unknown) => parseShipSave({ v: 1, run: r }).run;
    expect(run({ mode: 'daily', day: '2026-12-14', crewMode: 'computer', beat: 5, actions: [{ b: 2, c: 'warp' }] })).toBeNull();
    expect(run({ mode: 'daily', day: '2026-12-14', crewMode: 'computer', beat: 5, actions: [{ b: 6, c: 'oxygen' }] })).toBeNull();
    expect(run({ mode: 'daily', day: '2026-12-14', crewMode: 'computer', beat: 5, actions: [{ b: 3, c: 'oxygen' }, { b: 1, c: 'power' }] })).toBeNull();
    expect(run({ mode: 'daily', day: '2026-12-14', crewMode: 'computer', beat: 5, actions: [{ b: 3, c: 'oxygen', x: 1 }] })).toBeNull();
    expect(run({ mode: 'daily', day: '2026-12-14', crewMode: 'pilot', beat: 5, actions: [] })).toBeNull();
    expect(run({ mode: 'daily', day: '2026-12-14', crewMode: 'computer', beat: 5, actions: [{ b: 1, c: 'power' }] })).toEqual({ mode: 'daily', day: '2026-12-14', crewMode: 'computer', beat: 5, actions: [{ b: 1, c: 'power' }] });
  });

  it('survives broken JSON and missing storage', () => {
    const store = memory();
    store.data.set(SHIP_SAVE_KEY, '{not json');
    expect(loadShipSave(store)).toEqual(emptyShipSave());
    expect(loadShipSave(null)).toEqual(emptyShipSave());
  });

  it('unlocks stages in order', () => {
    let save = emptyShipSave();
    expect(shipUnlockedStage(save)).toBe(1);
    save = recordShipStage(save, 1, 1, 50);
    save = recordShipStage(save, 3, 1, 50);
    expect(shipUnlockedStage(save)).toBe(2);
    save = recordShipStage(save, 2, 1, 50);
    expect(shipUnlockedStage(save)).toBe(4);
    for (let i = 1; i <= SHIP_STAGE_COUNT; i += 1) save = recordShipStage(save, i, 3, 100);
    expect(shipUnlockedStage(save)).toBe(SHIP_STAGE_COUNT);
    expect(recordShipStage(save, 0, 3, 100)).toBe(save);
  });

  it('keeps only the newest 30 dailies', () => {
    let save = emptyShipSave();
    for (let d = 1; d <= 31; d += 1) save = recordShipDaily(save, `2027-01-${String(d).padStart(2, '0')}`, 1, d);
    save = recordShipDaily(save, '2027-02-01', 3, 99);
    expect(Object.keys(save.daily)).toHaveLength(30);
    expect(save.daily['2027-01-01']).toBeUndefined();
    expect(save.daily['2027-02-01']).toEqual({ stars: 3, score: 99 });
  });
});
