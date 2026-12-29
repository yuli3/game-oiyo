import { describe, expect, it } from 'vitest';
import {
  STAR_FLEET_SAVE_KEY,
  buildChallengeUrl,
  clearedStarFleetStages,
  emptyStarFleetSave,
  loadStarFleetSave,
  parseChallengeParams,
  parseStarFleetSave,
  recordStarFleetClear,
  storeStarFleetSave,
  totalStarFleetStars,
  unlockedStarFleetStage,
  withStarFleetMuted,
  withStarFleetRun,
} from './star-fleet-save';

describe('star-fleet persistent save & challenge links', () => {
  it('records clears, upgrades rank/stars monotonically, and unlocks next stage', () => {
    let save = emptyStarFleetSave();
    expect(unlockedStarFleetStage(save)).toBe(1);
    expect(clearedStarFleetStages(save)).toBe(0);

    save = recordStarFleetClear(save, 1, 2, 1450, 'A');
    expect(unlockedStarFleetStage(save)).toBe(2);
    expect(totalStarFleetStars(save)).toBe(2);
    expect(save.bestRank[0]).toBe('A');
    expect(save.beltsFormed).toBe(1);

    // Lower replay score does not overwrite best score or rank.
    save = recordStarFleetClear(save, 1, 1, 1100, 'B');
    expect(save.stars[0]).toBe(2);
    expect(save.bestScore[0]).toBe(1450);
    expect(save.bestRank[0]).toBe('A');
    expect(save.beltsFormed).toBe(2);

    // Higher replay upgrades both score and rank.
    save = recordStarFleetClear(save, 1, 3, 2240, 'S');
    expect(save.stars[0]).toBe(3);
    expect(save.bestScore[0]).toBe(2240);
    expect(save.bestRank[0]).toBe('S');
  });

  it('round-trips through storage and rejects corrupted payloads safely', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => { map.set(k, v); },
    };

    let save = emptyStarFleetSave();
    save = recordStarFleetClear(save, 1, 3, 2100, 'S');
    save = withStarFleetMuted(save, true);
    save = withStarFleetRun(save, {
      stage: 2,
      seed: 424242,
      actions: [{ type: 'formation', formation: 'polar' }, { type: 'deploy', sector: 0 }],
    });

    storeStarFleetSave(save, storage);
    expect(map.has(STAR_FLEET_SAVE_KEY)).toBe(true);
    expect(loadStarFleetSave(storage)).toEqual(save);

    // Corrupted JSON or invalid schema falls back cleanly.
    map.set(STAR_FLEET_SAVE_KEY, '{bad json');
    expect(loadStarFleetSave(storage)).toEqual(emptyStarFleetSave());
    expect(parseStarFleetSave({ v: 99, stars: [999] })).toEqual(emptyStarFleetSave());
  });

  it('builds and parses same-board challenge links accurately', () => {
    const url = buildChallengeUrl('https://game.oiyo.net', '/ko/orbit-fleet/', 7, 654321);
    const parsed = new URL(url);
    expect(parsed.pathname).toBe('/ko/orbit-fleet/');
    expect(parseChallengeParams(parsed.search)).toEqual({ stage: 7, seed: 654321 });
    expect(parseChallengeParams('?stage=99&seed=abc')).toEqual({ stage: null, seed: null });
  });
});
