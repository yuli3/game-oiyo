import { describe, expect, it } from "vitest";
import {
  CITY_SAVE_KEY,
  createStarterCity,
  parseCitySave,
  placeCell,
  serializeCity,
  upgradeCell,
} from "./isometric-city";
import { CITY_GOAL_SLUG } from "./isometric-city-goals";
import {
  CITY_CAMPAIGN_SAVE_KEY,
  CITY_RUN_SAVE_KEY,
  emptyCampaignSave,
  loadCampaignSave,
  loadLegacySandboxCity,
  loadStageRun,
  parseCampaignSave,
  readLegacyCitySnapshot,
  recordStageClear,
  dropShelvedRun,
  shelveStageRun,
  shelvedRunKey,
  storeCampaignSave,
  storeLegacySandboxCity,
  storeStageRun,
  totalCampaignStars,
  unlockedStageNumber,
} from "./isometric-city-save";
import { CITY_STAGE_COUNT, applyStagePlace, startStageRun, tickStageRun } from "./isometric-city-stages";
import { stageKey } from "./stage-progress";

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

describe("isometric city save & legacy v1 compatibility", () => {
  it("reads an existing v1 sandbox save without altering its format or losing buildings", () => {
    // Simulate a real v1 player who built a residential block and upgraded a home, then saved under v1.
    let v1City = createStarterCity(0);
    v1City = placeCell(v1City, "residential", 2, 1).state;
    v1City = placeCell(v1City, "park", 4, 1).state;
    v1City = upgradeCell(v1City, 2, 1).state;
    const rawV1 = serializeCity(v1City);

    const storage = createMemoryStorage({
      [CITY_SAVE_KEY]: rawV1,
      [stageKey(CITY_GOAL_SLUG)]: JSON.stringify([0, 1, 2, 3, 4, 5]),
    });

    const snapshot = readLegacyCitySnapshot(storage);
    expect(snapshot.sandboxCity).toEqual(v1City);
    expect(snapshot.legacyClearedGoals).toEqual([0, 1, 2, 3, 4, 5]);

    const { campaign, legacy } = loadCampaignSave(storage);
    expect(legacy.sandboxCity).toEqual(v1City);
    // 6 cleared legacy goals -> credits 2 stages (1 star each) and marks onboarding done.
    expect(campaign.stars[0]).toBe(1);
    expect(campaign.stars[1]).toBe(1);
    expect(campaign.onboardingDone).toBe(true);
    expect(unlockedStageNumber(campaign)).toBe(3);

    // Storing v2 campaign progress never corrupts or overwrites the legacy v1 city key.
    storeCampaignSave(campaign, storage);
    expect(storage.getItem(CITY_SAVE_KEY)).toBe(rawV1);
    expect(parseCitySave(storage.getItem(CITY_SAVE_KEY))).toEqual(v1City);
  });

  it("round-trips legacy sandbox saves through loadLegacySandboxCity / storeLegacySandboxCity", () => {
    const storage = createMemoryStorage();
    const city = placeCell(createStarterCity(3), "commercial", 1, 3).state;
    storeLegacySandboxCity(city, storage);
    expect(loadLegacySandboxCity(storage)).toEqual(city);
    // Still readable by the original v1 parser directly.
    expect(parseCitySave(storage.getItem(CITY_SAVE_KEY))).toEqual(city);
  });

  it("records stage clears, keeps higher stars/scores/ranks, and unlocks sequentially", () => {
    let save = emptyCampaignSave();
    expect(unlockedStageNumber(save)).toBe(1);
    expect(totalCampaignStars(save)).toBe(0);

    save = recordStageClear(save, 1, 2, 2_450, "B");
    expect(save.stars[0]).toBe(2);
    expect(save.bestScore[0]).toBe(2_450);
    expect(save.bestRank[0]).toBe("B");
    expect(unlockedStageNumber(save)).toBe(2);

    // Replaying Stage 1 with a lower score never downgrades saved bests.
    const downgraded = recordStageClear(save, 1, 1, 1_900, "C");
    expect(downgraded.stars[0]).toBe(2);
    expect(downgraded.bestScore[0]).toBe(2_450);
    expect(downgraded.bestRank[0]).toBe("B");

    // Replaying Stage 1 with a better run upgrades stars, score, and rank.
    const upgraded = recordStageClear(save, 1, 3, 3_600, "S");
    expect(upgraded.stars[0]).toBe(3);
    expect(upgraded.bestScore[0]).toBe(3_600);
    expect(upgraded.bestRank[0]).toBe("S");
    expect(totalCampaignStars(upgraded)).toBe(3);

    const storage = createMemoryStorage();
    storeCampaignSave(upgraded, storage);
    const loaded = loadCampaignSave(storage).campaign;
    expect(loaded).toEqual(upgraded);
  });

  it("sanitizes corrupted or hostile v2 save payloads safely", () => {
    expect(parseCampaignSave(null)).toEqual(emptyCampaignSave());
    expect(parseCampaignSave({ v: 99, stars: [999] })).toEqual(emptyCampaignSave());

    const partial = parseCampaignSave({
      v: 2,
      stars: [3, -1, 99, "bad"],
      bestScore: [4200, Number.NaN, 9_999_999],
      bestRank: ["S", "ZZZ", "A"],
      lastStage: 999,
      lastSeed: -5,
      muted: true,
      mode: "sandbox",
    });
    expect(partial.stars).toHaveLength(CITY_STAGE_COUNT);
    expect(partial.stars[0]).toBe(3);
    expect(partial.stars[1]).toBe(0);
    expect(partial.stars[2]).toBe(0);
    expect(partial.bestScore[0]).toBe(4200);
    expect(partial.bestScore[2]).toBe(0);
    expect(partial.bestRank[0]).toBe("S");
    expect(partial.bestRank[1]).toBe("F");
    expect(partial.bestRank[2]).toBe("A");
    expect(partial.lastStage).toBe(1);
    expect(partial.lastSeed).toBeNull();
    expect(partial.muted).toBe(true);
    expect(partial.mode).toBe("sandbox");

    const brokenStorage = createMemoryStorage({ [CITY_CAMPAIGN_SAVE_KEY]: "{not-json" });
    expect(loadCampaignSave(brokenStorage).campaign).toEqual(emptyCampaignSave());
  });
});

describe("isometric city run in progress", () => {
  it("restores a half-built stage after a reload and rejects broken or expired runs", () => {
    const storage = createMemoryStorage();
    let run = startStageRun(4, 4_209);
    run = applyStagePlace(run, "residential", run.spec.hintCell.x, run.spec.hintCell.z).run;
    run = tickStageRun(run, 5);
    storeStageRun(run, storage);
    expect(loadStageRun(storage)).toEqual(run);

    const raw = JSON.parse(storage.getItem(CITY_RUN_SAVE_KEY)!);
    const broken = [
      "{nope",
      JSON.stringify({ ...raw, stage: 99 }),
      JSON.stringify({ ...raw, elapsed: 1e9 }),
      JSON.stringify({ ...raw, elapsed: -1 }),
      JSON.stringify({ ...raw, city: "{}" }),
    ];
    for (const value of broken) expect(loadStageRun(createMemoryStorage({ [CITY_RUN_SAVE_KEY]: value }))).toBeNull();
  });

  it("keeps a separate half-built city for every stage a player steps away from", () => {
    const storage = createMemoryStorage();
    const third = startStageRun(3, 11);
    const fourth = startStageRun(4, 4_209);
    storeStageRun(third, storage, shelvedRunKey(3));
    storeStageRun(fourth, storage, shelvedRunKey(4));
    expect(loadStageRun(storage)).toBeNull();
    expect(loadStageRun(storage, shelvedRunKey(3))).toEqual(third);
    expect(loadStageRun(storage, shelvedRunKey(4))).toEqual(fourth);
  });

  it("keeps my city when a challenge link of the same stage is played", () => {
    const storage = createMemoryStorage();
    const mine = startStageRun(3, 5);
    const linked = startStageRun(3, 777);
    shelveStageRun(mine, storage);
    shelveStageRun(linked, storage);
    dropShelvedRun(linked, storage);
    expect(loadStageRun(storage, shelvedRunKey(3))).toEqual(mine);
    dropShelvedRun(mine, storage);
    expect(loadStageRun(storage, shelvedRunKey(3))).toBeNull();
  });

  it("opens the old city first for people who only have a v1 save", () => {
    const old = createMemoryStorage({ [CITY_SAVE_KEY]: serializeCity(createStarterCity(0)) });
    expect(loadCampaignSave(old).campaign.mode).toBe("sandbox");
    expect(loadCampaignSave(createMemoryStorage()).campaign.mode).toBe("campaign");
  });

  it("round-trips Stage 5+ terrain runs (rivers, hills, broken roads) without breaking legacy saves", () => {
    const storage = createMemoryStorage();
    for (const stage of [5, 6, 7, 12]) {
      const run = startStageRun(stage, 4_209);
      expect(run.spec.terrain).not.toBe("open");
      storeStageRun(run, storage);
      const restored = loadStageRun(storage);
      expect(restored, `stage ${stage}`).toEqual(run);
    }
  });
});
