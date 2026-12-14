import { describe, expect, it } from 'vitest';
import { WHALE_STAGE_COUNT, replayWhaleActions, whaleStage } from './whale-city';
import { WHALE_SAVE_KEY, emptyWhaleSave, loadWhaleSave, parseWhaleSave, recordWhaleDaily, recordWhaleStage, storeWhaleSave, totalWhaleStars, whaleOpenVoyage, whaleUnlockedStage, type WhaleSave } from './whale-city-save';

function memory() {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('city on a whale save', () => {
  it('uses its own versioned key', () => {
    expect(WHALE_SAVE_KEY).toBe('oiyo:whale-city:v1');
  });

  it('round-trips stars, best, mute, the voyage in progress and dailies', () => {
    const store = memory();
    let save = recordWhaleStage(emptyWhaleSave(), 1, 2, 820);
    save = recordWhaleStage(save, 1, 3, 800);
    save = recordWhaleDaily(save, '2026-12-14', 2, 700);
    save = { ...save, muted: true, run: { mode: 'stage', stage: 2, actions: [{ t: 'm', id: 0, to: 3 }, { t: 'b', id: 1 }, { t: 's' }, { t: 'w' }] } };
    storeWhaleSave(save, store);
    const back = loadWhaleSave(store);
    expect(back).toEqual(save);
    expect(back.stars[0]).toBe(3);
    expect(back.best[0]).toBe(820);
    expect(totalWhaleStars(back)).toBe(3);
  });

  it('drops what does not check out and keeps the rest', () => {
    const save = parseWhaleSave({
      v: 1,
      stars: [3, 9, -1, 'x', 2],
      best: [900, 99999],
      muted: 'yes',
      run: { mode: 'stage', stage: 99, actions: [] },
      daily: { '2026-12-14': { stars: 2, score: 700 }, nope: { stars: 2, score: 1 }, '2026-12-15': { stars: 7, score: 1 } },
    });
    expect(save.stars.slice(0, 5)).toEqual([3, 0, 0, 0, 2]);
    expect(save.best.slice(0, 2)).toEqual([900, 0]);
    expect(save.stars).toHaveLength(WHALE_STAGE_COUNT);
    expect(save.muted).toBe(false);
    expect(save.run).toBeNull();
    expect(Object.keys(save.daily)).toEqual(['2026-12-14']);
    expect(parseWhaleSave({ v: 2, stars: [3] })).toEqual(emptyWhaleSave());
    expect(parseWhaleSave('garbage')).toEqual(emptyWhaleSave());
    expect(parseWhaleSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: [{ t: 'm', id: 0, to: 9 }] } }).run).toBeNull();
    expect(parseWhaleSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: [{ t: 'x' }] } }).run).toBeNull();
    expect(parseWhaleSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: Array(65).fill({ t: 'w' }) } }).run).toBeNull();
    expect(parseWhaleSave({ v: 1, run: { mode: 'daily', day: '2026-12-14', actions: [{ t: 'b', id: 2, extra: 1 }] } }).run).toEqual({ mode: 'daily', day: '2026-12-14', actions: [{ t: 'b', id: 2 }] });
  });

  it('survives broken JSON and missing storage', () => {
    const store = memory();
    store.data.set(WHALE_SAVE_KEY, '{not json');
    expect(loadWhaleSave(store)).toEqual(emptyWhaleSave());
    expect(loadWhaleSave(null)).toEqual(emptyWhaleSave());
    expect(() => storeWhaleSave(emptyWhaleSave(), { setItem: () => { throw new Error('full'); } })).not.toThrow();
  });

  it('unlocks stages in order', () => {
    let save = emptyWhaleSave();
    expect(whaleUnlockedStage(save)).toBe(1);
    save = recordWhaleStage(save, 1, 1, 500);
    save = recordWhaleStage(save, 3, 1, 500);
    expect(whaleUnlockedStage(save)).toBe(2);
    save = recordWhaleStage(save, 2, 1, 500);
    expect(whaleUnlockedStage(save)).toBe(4);
    for (let i = 1; i <= WHALE_STAGE_COUNT; i += 1) save = recordWhaleStage(save, i, 3, 900);
    expect(whaleUnlockedStage(save)).toBe(WHALE_STAGE_COUNT);
    expect(recordWhaleStage(save, 0, 3, 1)).toBe(save);
  });

  it('keeps only the newest 30 dailies', () => {
    let save = emptyWhaleSave();
    for (let d = 1; d <= 31; d += 1) save = recordWhaleDaily(save, `2027-01-${String(d).padStart(2, '0')}`, 1, d);
    save = recordWhaleDaily(save, '2027-02-01', 3, 990);
    expect(Object.keys(save.daily)).toHaveLength(30);
    expect(save.daily['2027-01-01']).toBeUndefined();
    expect(save.daily['2027-02-01']).toEqual({ stars: 3, score: 990 });
  });
});

describe('whale city: which voyage the page opens on', () => {
  const run = [{ t: 'w' as const }, { t: 'b' as const, id: 0 }];
  const withRun = (r: WhaleSave['run']): WhaleSave => ({ ...emptyWhaleSave(), run: r });
  const yes = () => true;
  const noLink = { stage: null, day: null };

  it('brings the voyage back with no link', () => {
    expect(whaleOpenVoyage(withRun({ mode: 'stage', stage: 1, actions: run }), noLink, yes)).toEqual({ mode: { kind: 'stage', n: 1 }, resume: run });
  });

  it('brings it back under its own ?stage= link (a refresh keeps the link)', () => {
    expect(whaleOpenVoyage(withRun({ mode: 'stage', stage: 1, actions: run }), { stage: 1, day: null }, yes).resume).toEqual(run);
    expect(whaleOpenVoyage(withRun({ mode: 'daily', day: '2026-12-14', actions: run }), { stage: null, day: '2026-12-14' }, yes).resume).toEqual(run);
  });

  it('a link to another stage or day starts that one fresh', () => {
    expect(whaleOpenVoyage(withRun({ mode: 'stage', stage: 1, actions: run }), { stage: 2, day: null }, yes)).toEqual({ mode: { kind: 'stage', n: 2 }, resume: null });
    expect(whaleOpenVoyage(withRun({ mode: 'stage', stage: 1, actions: run }), { stage: null, day: '2026-12-14' }, yes)).toEqual({ mode: { kind: 'daily', day: '2026-12-14' }, resume: null });
  });

  it('a voyage the rules refuse is dropped and the page opens on the highest unlocked stage', () => {
    expect(whaleOpenVoyage(withRun({ mode: 'stage', stage: 1, actions: run }), noLink, () => false)).toEqual({ mode: { kind: 'stage', n: 1 }, resume: null });
    expect(whaleOpenVoyage(withRun(null), noLink, yes)).toEqual({ mode: { kind: 'stage', n: 1 }, resume: null });
  });

  it('replays the real stage 1 voyage through the rules', () => {
    const actions = run;
    const opened = whaleOpenVoyage(withRun({ mode: 'stage', stage: 1, actions }), { stage: 1, day: null }, (m, a) => {
      const r = m.kind === 'stage' ? replayWhaleActions(whaleStage(m.n), a) : null;
      return r !== null && r.phase === 'sailing';
    });
    expect(opened.resume).toEqual(actions);
  });
});
